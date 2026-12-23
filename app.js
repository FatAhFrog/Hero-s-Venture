(() => {
  const DATA = globalThis.HV_DATA;
  const ENGINE = globalThis.HV_ENGINE;
  if (!DATA || !ENGINE) {
    throw new Error("data.js and engine.js must load before app.js");
  }

  const screens = [...document.querySelectorAll(".screen")];
  const titleScreen = document.getElementById("title-screen");
  const menuScreen = document.getElementById("menu-screen");
  const demonScreen = document.getElementById("demon-screen");
  const heroScreen = document.getElementById("hero-screen");
  const gameScreen = document.getElementById("game-screen");
  const combatScreen = document.getElementById("combat-screen");
  const settingsScreen = document.getElementById("settings-screen");
  const menuOptions = [...document.querySelectorAll(".menu-option")];
  const heroOptions = document.getElementById("hero-options");
  const heroPlayerLabel = document.getElementById("hero-player-label");
  const partyStatus = document.getElementById("party-status");
  const board = document.getElementById("board");
  const actorPortrait = document.getElementById("actor-portrait");
  const actorRole = document.getElementById("actor-role");
  const actorName = document.getElementById("actor-name");
  const actorPower = document.getElementById("actor-power");
  const actorPerma = document.getElementById("actor-perma");
  const actorGold = document.getElementById("actor-gold");
  const actorMana = document.getElementById("actor-mana");
  const actorSpeed = document.getElementById("actor-speed");
  const actorMessage = document.getElementById("actor-message");
  const turnName = document.getElementById("turn-name");
  const turnCount = document.getElementById("turn-count");
  const moveButton = document.getElementById("move-button");
  const attackButton = document.getElementById("attack-button");
  const summonPanel = document.getElementById("summon-panel");
  const summonBoard = document.getElementById("summon-board");
  const summonOptions = document.getElementById("summon-options");
  const finishButton = document.getElementById("finish-button");
  const rollButton = document.getElementById("roll-button");
  const dice = document.getElementById("dice");
  const damageReadout = document.getElementById("damage-readout");
  const combatPhase = document.getElementById("combat-phase");
  const combatLog = document.getElementById("combat-log");
  const combatAttackerName = document.getElementById("combat-attacker-name");
  const combatDefenderName = document.getElementById("combat-defender-name");
  const combatAttackerPower = document.getElementById("combat-attacker-power");
  const combatDefenderPower = document.getElementById("combat-defender-power");
  const combatAttackerRole = document.getElementById("combat-attacker-role");
  const combatDefenderRole = document.getElementById("combat-defender-role");
  const combatAttackerArt = document.getElementById("combat-attacker-art");
  const combatDefenderArt = document.getElementById("combat-defender-art");
  const toast = document.getElementById("toast");
  const zoneLabel = document.getElementById("zone-label");
  const zoneTitle = document.getElementById("zone-title");
  const shopModal = document.getElementById("shop-modal");
  const shopItems = document.getElementById("shop-items");
  const shopClose = document.getElementById("shop-close");

  let currentScreen = "title";
  let menuIndex = 0;
  let selectedHeroIds = [];
  let state = null;
  let pendingMove = false;
  let pendingAttack = false;
  let combat = null;
  let combatJustEnded = false;
  let toastTimer = null;

  function showScreen(id) {
    currentScreen = id;
    screens.forEach((screen) => {
      screen.classList.toggle("active", screen.id === `${id}-screen`);
    });
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 1300);
  }

  function openMenu() {
    showScreen("menu");
    menuIndex = 0;
    updateMenuSelection();
  }

  function updateMenuSelection() {
    menuOptions.forEach((option, index) => {
      option.classList.toggle("selected", index === menuIndex);
    });
  }

  function runMenuAction(action) {
    if (action === "play") {
      selectedHeroIds = [];
      showScreen("demon");
    } else if (action === "settings") {
      showScreen("settings");
    } else if (action === "exit") {
      window.close();
      showToast("THE TAB CAN ONLY CLOSE WHEN THE BROWSER ALLOWS IT.");
    }
  }

  function renderHeroOptions() {
    heroOptions.replaceChildren();
    Object.values(DATA.HEROES).forEach((hero) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "hero-card";
      card.dataset.hero = hero.id;
      card.disabled = selectedHeroIds.includes(hero.id);
      if (card.disabled) card.classList.add("taken");

      const portrait = document.createElement("div");
      portrait.className = "portrait";
      const figure = document.createElement("span");
      figure.className = "figure";
      portrait.appendChild(figure);

      const copy = document.createElement("div");
      copy.className = "hero-copy";
      copy.innerHTML =
        `<strong>${hero.name.toUpperCase()}</strong>` +
        `<em>${hero.title}</em>` +
        `<p>${hero.description}</p>`;

      card.append(portrait, copy);
      card.addEventListener("click", () => selectHero(hero.id));
      heroOptions.appendChild(card);
    });
  }

  function selectHero(heroId) {
    if (selectedHeroIds.includes(heroId)) return;
    selectedHeroIds.push(heroId);
    const playerNumber = selectedHeroIds.length;
    if (playerNumber < 3) {
      heroPlayerLabel.textContent = `PLAYER ${playerNumber + 1} · CHOOSE YOUR HERO`;
      partyStatus.textContent =
        `PARTY: ${selectedHeroIds.map((id) => DATA.HEROES[id].name).join(" · ")}`;
      renderHeroOptions();
    } else {
      partyStatus.textContent =
        `PARTY: ${selectedHeroIds.map((id) => DATA.HEROES[id].name).join(" · ")}`;
      state = ENGINE.createInitialState(selectedHeroIds);
      showScreen("game");
      renderGame();
    }
  }

  function beginHeroSelection() {
    selectedHeroIds = [];
    heroPlayerLabel.textContent = "PLAYER 1 · CHOOSE YOUR HERO";
    partyStatus.textContent = "PARTY: NONE SELECTED";
    renderHeroOptions();
    showScreen("hero");
  }

  function getActiveActor() {
    return state ? ENGINE.getActiveActor(state) : null;
  }

  function getTargetFor(actor) {
    if (!actor) return null;
    const units = ENGINE.getActorsAtNode(state, actor.nodeId, actor.board);
    if (actor.id === DATA.DEMON.id || actor.id.startsWith("MONSTER_")) {
      return units.find((unit) =>
        unit.alive &&
        unit.id !== DATA.DEMON.id &&
        !unit.id.startsWith("MONSTER_")
      ) || null;
    }
    return units.find((unit) =>
      unit.id === DATA.DEMON.id || unit.id.startsWith("MONSTER_")
    ) || null;
  }

  function renderBoard() {
    board.replaceChildren();
    const active = getActiveActor();
    if (!active) return;
    const boardData = DATA.BOARDS[active.board];
    state.board = active.board;
    const reachable = pendingMove && active
      ? ENGINE.getReachableNodes(state, active.id)
      : [];
    const target = pendingAttack ? getTargetFor(active) : null;
    const actorsByNode = new Map();
    boardData.forEach((tile) => {
      const actors = ENGINE.getActorsAtNode(state, tile.id, active.board);
      actorsByNode.set(tile.id, actors);
    });

    board.style.gridTemplateRows = `repeat(${Math.max(...boardData.map((tile) => tile.row))}, 1fr)`;
    board.setAttribute("aria-label", `${active.board} board`);
    if (active.board === "void") {
      zoneLabel.textContent = "FLOOR 2 · THE SHATTERED HALLS";
      zoneTitle.textContent = "SHATTERED HALLS";
    } else if (active.board === "dungeon") {
      zoneLabel.textContent = "DEMON'S DOMAIN";
      zoneTitle.textContent = "DUNGEONS OF SOLITARX";
    } else {
      zoneLabel.textContent = "ROOM 1 · THE FOREST";
      zoneTitle.textContent = "PLEASURE DOME OF XEROS · FOREST";
    }
    boardData.forEach((tile, index) => {
      const element = document.createElement("button");
      element.type = "button";
      element.className = `forest-tile ${tile.kind}`;
      element.dataset.node = tile.id;
      element.setAttribute("aria-label", `${tile.label}, tile ${index + 1}`);
      if (reachable.includes(tile.id)) element.classList.add("reachable");
      if (target && target.nodeId === tile.id) element.classList.add("targetable");

      const number = document.createElement("span");
      number.className = "tile-number";
      number.textContent = String(index + 1).padStart(2, "0");
      const label = document.createElement("span");
      label.className = "tile-label";
      label.textContent = tile.label;
      element.append(number, label);

      const actors = actorsByNode.get(tile.id) || [];
      actors.forEach((actor) => {
        const token = document.createElement("span");
        token.className =
          `tile-token ${actor.id === DATA.DEMON.id ? "demon" : actor.id.startsWith("MONSTER_") ? "monster" : "hero"}`;
        token.textContent = actor.id === DATA.DEMON.id
          ? "D"
          : actor.id.startsWith("MONSTER_")
            ? "M"
            : actor.name[0].toUpperCase();
        token.title = actor.name;
        element.appendChild(token);
      });

      element.addEventListener("click", () => handleTileClick(tile.id));
      board.appendChild(element);
    });
  }

  function handleTileClick(nodeId) {
    const active = getActiveActor();
    if (!active || state.gameOver) return;
    if (pendingMove) {
      if (ENGINE.moveActor(state, active.id, nodeId)) {
        const buttonOutcome = state.buttonOutcome;
        state.buttonOutcome = null;
        pendingMove = false;
        actorMessage.textContent = `${active.name} moved. You may attack once.`;
        renderGame();
        if (buttonOutcome) showToast(buttonOutcome.message);
        const tile = DATA.BOARDS[active.board]?.find((entry) => entry.id === nodeId);
        if (tile?.shop) openShop(active.id);
      } else {
        showToast("THAT TILE IS NOT REACHABLE.");
      }

      return;
    }
    if (pendingAttack) {
      const target = getTargetFor(active);
      if (target && target.nodeId === nodeId) {
        openCombat(target);
      } else {
        showToast("CHOOSE THE ENEMY TILE.");
      }
    }

    function openShop(actorId) {
      shopItems.replaceChildren();
      const actor = ENGINE.getActorById(state, actorId);
      Object.values(DATA.SHOP_ITEMS).forEach((item) => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent =
          `${item.name} · ${item.cost} GOLD`;
        button.disabled = !actor || actor.gold < item.cost;
        button.addEventListener("click", () => {
          const purchased = ENGINE.buyShopItem(state, actorId, item.id);
          if (!purchased) {
            showToast("NOT ENOUGH GOLD.");
            return;
          }
          showToast(`${purchased.name} PURCHASED.`);
          renderGame();
          openShop(actorId);
        });
        shopItems.appendChild(button);
      });
      shopModal.hidden = false;
    }
  }

  function renderActorPanel() {
    const active = getActiveActor();
    if (!active) {
      if (state?.gameOver) {
        actorMessage.textContent =
          state.gameOver === "HEROES"
            ? "THE DEMON HAS FALLEN."
            : "THE PARTY HAS FALLEN.";
        moveButton.disabled = true;
        attackButton.disabled = true;
        finishButton.disabled = true;
        summonPanel.hidden = true;
      }
      return;
    }
    actorPortrait.classList.toggle("demon", active.id === DATA.DEMON.id);
    actorPortrait.classList.toggle("monster", active.id.startsWith("MONSTER_"));
    actorRole.textContent =
      active.id === DATA.DEMON.id ? "DEMON" :
      active.id.startsWith("MONSTER_") ? "MONSTER" : "HERO";
    actorName.textContent = active.name;
    actorPower.textContent = active.power;
    actorPerma.textContent = active.permaPower;
    actorGold.textContent = active.gold ?? 0;
    actorMana.textContent = active.mana ?? 0;
    actorSpeed.textContent = active.moveRemaining;
    turnName.textContent = active.name.toUpperCase();
    turnCount.textContent = `ROUND ${state.round}`;

    moveButton.disabled =
      state.gameOver || active.dormant || active.moveRemaining < 1 || pendingMove;
    attackButton.disabled =
      state.gameOver || active.dormant || active.attacked || !getTargetFor(active);
    finishButton.disabled = Boolean(state.gameOver);
    summonPanel.hidden = active.id !== DATA.DEMON.id;
    renderSummonOptions();

    if (state.gameOver) {
      actorMessage.textContent =
        state.gameOver === "HEROES" ? "THE DEMON HAS FALLEN." : "THE PARTY HAS FALLEN.";
      moveButton.disabled = true;
      attackButton.disabled = true;
      finishButton.disabled = true;
    } else if (active.dormant) {
      actorMessage.textContent = "DORMANT · A player must step into this monster's tile.";
    } else if (pendingMove) {
      actorMessage.textContent = "Choose a highlighted adjacent tile.";
    } else if (pendingAttack) {
      actorMessage.textContent = "Choose the enemy tile to begin combat.";
    } else if (combatJustEnded) {
      actorMessage.textContent = "Combat ended. Finish your turn.";
    } else {
      actorMessage.textContent =
        active.moveRemaining > 0
          ? "Move one tile, attack once, or finish your turn."
          : "Movement spent. You may attack once.";
    }

  }

  function renderSummonOptions() {
    summonOptions.replaceChildren();
    const demon = state && state.demon;
    if (!demon || demon.id !== DATA.DEMON.id) return;
    Object.values(DATA.MONSTERS).forEach((monster) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = `${monster.name.toUpperCase()} · ${monster.manaCost} MANA`;
      button.disabled =
        state.gameOver ||
        demon.summonedThisTurn ||
        demon.mana < monster.manaCost ||
        !DATA.BOARDS[summonBoard.value]?.some((tile) => tile.monsterStart);
      button.addEventListener("click", () => {
        const summoned = ENGINE.summonMonster(
          state,
          monster.id,
          summonBoard.value
        );
        if (!summoned) {
          showToast("SUMMON FAILED · CHECK MANA AND BOARD.");
          return;
        }
        showToast(`${summoned.name.toUpperCase()} SUMMONED.`);
        renderGame();
      });
      summonOptions.appendChild(button);
    });
  }

  function renderGame() {
    renderBoard();
    renderActorPanel();
  }

  function openCombat(target) {
    const active = getActiveActor();
    if (!active || !ENGINE.markAttackUsed(state, active.id)) return;
    combat = ENGINE.createCombat(state, active.id, target.id);
    if (!combat) return;
    pendingAttack = false;
    pendingMove = false;
    renderCombat();
    showScreen("combat");
  }

  function renderCombat() {
    const attacker = ENGINE.getActorById(state, combat.attackerId);
    const defender = ENGINE.getActorById(state, combat.defenderId);
    combatAttackerName.textContent = attacker.name;
    combatDefenderName.textContent = defender.name;
    combatAttackerPower.textContent = attacker.power;
    combatDefenderPower.textContent = defender.power;
    combatAttackerRole.textContent =
      attacker.id === DATA.DEMON.id ? "DEMON" :
      attacker.id.startsWith("MONSTER_") ? "MONSTER" : "HERO";
    combatDefenderRole.textContent =
      defender.id === DATA.DEMON.id ? "DEMON" :
      defender.id.startsWith("MONSTER_") ? "MONSTER" : "HERO";
    combatAttackerArt.classList.toggle("demon", attacker.id === DATA.DEMON.id);
    combatDefenderArt.classList.toggle("demon", defender.id === DATA.DEMON.id);
    combatPhase.textContent =
      combat.side === "attacker" ? `${attacker.name.toUpperCase()} · YOUR TURN` : `${defender.name.toUpperCase()} · THEIR TURN`;
    dice.innerHTML = "<span>?</span>";
    damageReadout.textContent =
      `${attacker.name.toUpperCase()} PURE POWER ${attacker.permaPower}`;
    combatLog.textContent =
      combat.log.length ? combat.log[combat.log.length - 1] : "The clash begins.";
    rollButton.disabled = false;
  }

  function finishCombat() {
    combatJustEnded = true;
    combat = null;
    showScreen("game");
    renderGame();
    finishButton.classList.add("primary");
  }

  function rollDice() {
    if (!combat || combat.complete) return;
    rollButton.disabled = true;
    dice.classList.remove("rolling");
    void dice.offsetWidth;
    dice.classList.add("rolling");
    const rolling = ENGINE.getActorById(state, combat.side === "attacker"
      ? combat.attackerId
      : combat.defenderId);
    const target = ENGINE.getActorById(state, combat.side === "attacker"
      ? combat.defenderId
      : combat.attackerId);
    ENGINE.rollCombat(state, combat);
    dice.innerHTML = `<span>${combat.roll}</span>`;
    damageReadout.textContent =
      `${combat.roll} + ${rolling.permaPower} PURE POWER = ${combat.damage} DAMAGE`;
    combatLog.textContent =
      `${rolling.name} rolled ${combat.roll} + ${rolling.permaPower} = ${combat.damage}. ${target.name} now has ${target.power} power.`;
    combatAttackerPower.textContent =
      ENGINE.getActorById(state, combat.attackerId).power;
    combatDefenderPower.textContent =
      ENGINE.getActorById(state, combat.defenderId).power;

    if (combat.complete) {
      combatPhase.textContent = "COMBAT ENDED";
      rollButton.disabled = true;
      setTimeout(finishCombat, 1050);
      return;
    }

    combatPhase.textContent =
      `${ENGINE.getActorById(state, combat.defenderId).name.toUpperCase()} · THEIR TURN`;
    damageReadout.textContent =
      `${ENGINE.getActorById(state, combat.defenderId).name.toUpperCase()} PURE POWER ` +
      `${ENGINE.getActorById(state, combat.defenderId).permaPower}`;
    setTimeout(() => {
      if (!combat) return;
      rollButton.disabled = false;
    }, 500);
  }

  function finishTurn() {
    if (!state || state.gameOver) return;
    ENGINE.finishTurn(state);
    pendingMove = false;
    pendingAttack = false;
    combatJustEnded = false;
    finishButton.classList.remove("primary");
    renderGame();
  }

  document.addEventListener("keydown", (event) => {
    if (currentScreen === "title") {
      event.preventDefault();
      openMenu();
      return;
    }
    if (currentScreen !== "menu") return;
    if (event.key === "ArrowDown") {
      menuIndex = (menuIndex + 1) % menuOptions.length;
      updateMenuSelection();
    } else if (event.key === "ArrowUp") {
      menuIndex = (menuIndex - 1 + menuOptions.length) % menuOptions.length;
      updateMenuSelection();
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      runMenuAction(menuOptions[menuIndex].dataset.action);
    }
  });

  document.addEventListener("click", () => {
    if (currentScreen === "title") openMenu();
  });

  menuOptions.forEach((option, index) => {
    option.addEventListener("mouseenter", () => {
      menuIndex = index;
      updateMenuSelection();
    });
    option.addEventListener("click", () => runMenuAction(option.dataset.action));
  });

  document.querySelectorAll("[data-demon='dragon']").forEach((card) => {
    card.addEventListener("click", beginHeroSelection);
  });

  document.querySelectorAll("[data-back]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.back === "menu") openMenu();
      if (button.dataset.back === "demon") showScreen("demon");
    });
  });

  moveButton.addEventListener("click", () => {
    pendingMove = true;
    pendingAttack = false;
    renderGame();
  });

  attackButton.addEventListener("click", () => {
    pendingAttack = true;
    pendingMove = false;
    renderGame();
  });

  finishButton.addEventListener("click", finishTurn);
  summonBoard.addEventListener("change", renderSummonOptions);
  shopClose.addEventListener("click", () => {
    shopModal.hidden = true;
  });
  rollButton.addEventListener("click", rollDice);

  showScreen("title");
})();
