(() => {
  const DATA = globalThis.HV_DATA;
  const ENGINE = globalThis.HV_ENGINE;
  const ASSETS = globalThis.HV_ASSETS;
  const BOTS = globalThis.HV_BOTS;
  if (!DATA || !ENGINE || !ASSETS || !BOTS) {
    throw new Error("data.js, assets.js, engine.js, and bots.js must load before app.js");
  }

  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");
  const boardHint = document.getElementById("board-hint");
  const nodeMap = new Map(DATA.NODES.map((node) => [node.id, node]));
  let state = ENGINE.createInitialState();
  let pendingAction = null;
  let selectedMonsterId = null;
  let pendingAttackTargetId = null;
  let eventTimer = null;

  const elements = {
    round: document.getElementById("round-value"),
    active: document.getElementById("active-value"),
    queue: document.getElementById("queue-value"),
    actorName: document.getElementById("actor-name"),
    actorType: document.getElementById("actor-type"),
    resourceLabel: document.getElementById("resource-label"),
    resourceValue: document.getElementById("resource-value"),
    resourceBar: document.getElementById("resource-bar"),
    power: document.getElementById("power-value"),
    perma: document.getElementById("perma-value"),
    score: document.getElementById("score-value"),
    gold: document.getElementById("gold-value"),
    node: document.getElementById("node-value"),
    doomsdayBadge: document.getElementById("doomsday-badge"),
    log: document.getElementById("event-log"),
    move: document.getElementById("move-btn"),
    attack: document.getElementById("attack-btn"),
    spin: document.getElementById("spin-btn"),
    summon: document.getElementById("summon-btn"),
    summonSelect: document.getElementById("summon-select"),
    moveMonster: document.getElementById("move-monster-btn"),
    buyDoomsday: document.getElementById("buy-doomsday-btn"),
    useDoomsday: document.getElementById("use-doomsday-btn"),
    endTurn: document.getElementById("end-turn-btn"),
    reset: document.getElementById("reset-btn")
    ,
    seatAlpha: document.getElementById("seat-alpha"),
    seatBeta: document.getElementById("seat-beta"),
    seatGamma: document.getElementById("seat-gamma"),
    seatDemon: document.getElementById("seat-demon"),
    confirmMove: document.getElementById("confirm-move"),
    save: document.getElementById("save-btn"),
    load: document.getElementById("load-btn"),
    copyState: document.getElementById("copy-state-btn"),
    pasteState: document.getElementById("paste-state-btn"),
    eventBanner: document.getElementById("event-banner"),
    combatModal: document.getElementById("combat-modal"),
    combatTitle: document.getElementById("combat-title"),
    combatAttacker: document.getElementById("combat-attacker"),
    combatTarget: document.getElementById("combat-target"),
    combatDie: document.getElementById("combat-die"),
    combatPure: document.getElementById("combat-pure"),
    combatResource: document.getElementById("combat-resource"),
    combatFizzle: document.getElementById("combat-fizzle"),
    combatAbility: document.getElementById("combat-ability"),
    combatConfirm: document.getElementById("combat-confirm")
  };

  function setText(element, text) {
    element.textContent = text;
  }

  function isDemon(actor) {
    return actor && actor.id === DATA.DEMON.id;
  }

  function isHero(actor) {
    return actor && Object.prototype.hasOwnProperty.call(DATA.HEROES, actor.id);
  }

  function getCanvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * canvas.width / rect.width,
      y: (event.clientY - rect.top) * canvas.height / rect.height
    };
  }

  function findNodeAt(point) {
    return DATA.NODES.find((node) => Math.hypot(point.x - node.x, point.y - node.y) <= 29);
  }

  function findActorAtNode(nodeId) {
    const units = ENGINE.getActorsAtNode(state, nodeId);
    const active = ENGINE.getActiveActor(state);
    return units.find((unit) => unit.id !== active.id) || null;
  }

  function eventText(event) {
    if (event.type === "DICE_ROLL") {
      return `DICE ${event.rolls.join(" + ")}${event.bonus ? ` + ${event.bonus}` : ""} = ${event.total} · PURE ${ENGINE.formatBig(event.pureDamage)}`;
    }
    if (event.type === "BURN_FIZZLE") return `BURN FIZZLE · ${Math.round(event.ratio * 100)}% POWER`;
    if (event.type === "WHEEL_OUTCOME") return `THE WHEEL · ${event.label}`;
    if (event.type === "DOOMSDAY_ARMED") return "VOID ARMED";
    if (event.type === "DOOMSDAY_TRIGGERED") return "WHY ARE WE HERE? · GLOBAL WIPE";
    return event.type;
  }

  function drainEvents(events) {
    if (!events.length) return;
    let index = 0;
    const showNext = () => {
      if (index >= events.length) {
        eventTimer = null;
        return;
      }
      elements.eventBanner.textContent = eventText(events[index]);
      elements.eventBanner.classList.add("show");
      index += 1;
      eventTimer = setTimeout(() => {
        elements.eventBanner.classList.remove("show");
        eventTimer = setTimeout(showNext, 240);
      }, 1050);
    };
    if (eventTimer) clearTimeout(eventTimer);
    showNext();
  }

  function dispatch(action, random) {
    const result = ENGINE.step(state, action, random);
    state = result.nextState;
    pendingAction = null;
    selectedMonsterId = null;
    pendingAttackTargetId = null;
    drainEvents(result.events);
    render();
    scheduleCpuTurn();
  }

  function setPending(action, hint) {
    pendingAction = action;
    boardHint.textContent = hint;
    render();
  }

  function resetMatch() {
    state = ENGINE.createInitialState();
    pendingAction = null;
    selectedMonsterId = null;
    pendingAttackTargetId = null;
    render();
  }

  function getSeat(actorId) {
    const seat = actorId === "DEMON"
      ? elements.seatDemon
      : actorId === "ALPHA"
        ? elements.seatAlpha
        : actorId === "BETA"
          ? elements.seatBeta
          : elements.seatGamma;
    return seat.value;
  }

  function scheduleCpuTurn() {
    const active = ENGINE.getActiveActor(state);
    if (!active || state.gameOver || getSeat(active.id) !== "CPU") return;
    setTimeout(() => {
      const current = ENGINE.getActiveActor(state);
      if (!current || state.gameOver || getSeat(current.id) !== "CPU") return;
      const actions = BOTS.legalActions(state, current.id);
      dispatch(BOTS.chooseAction(state, current.id, actions));
    }, 520);
  }

  function openCombatPreview(target) {
    const actor = ENGINE.getActiveActor(state);
    if (!actor || !target) return;
    const resourceBefore = actor.resource;
    const burn = ENGINE.resolveBurn(actor, 1);
    actor.resource = resourceBefore;
    const executeEligible =
      actor.id === "GAMMA" &&
      target.id !== DATA.DEMON.id &&
      actor.power * 2n < target.power;

    elements.combatTitle.textContent = `${actor.code} VS ${target.code}`;
    elements.combatAttacker.textContent = actor.code;
    elements.combatTarget.textContent = target.code;
    elements.combatDie.textContent =
      `${actor.dieSpec.count}D${actor.dieSpec.sides}${actor.dieSpec.bonus ? ` +${actor.dieSpec.bonus}` : ""}`;
    elements.combatPure.textContent = ENGINE.formatBig(
      actor.permaPower * BigInt(Math.floor(burn.multiplier * 1000)) / 1000n
    );
    elements.combatResource.textContent =
      `${actor.resource} ${actor.resourceType} · ${burn.fizzled ? "STARVED" : "FULL"}`;
    elements.combatFizzle.textContent = burn.fizzled
      ? `${Math.round(burn.multiplier * 100)}%`
      : "NO";
    elements.combatAbility.textContent = executeEligible
      ? "ANCIENT EYE EXECUTE WINDOW · target power is more than twice your power."
      : actor.id === "GAMMA"
        ? "ANCIENT EYE EXECUTE · disabled on the Demon."
        : "No special combat hook.";
    pendingAttackTargetId = target.id;
    elements.combatModal.showModal();
  }

  function drawPolygon(x, y, radius, sides, rotation = 0) {
    ctx.beginPath();
    for (let i = 0; i < sides; i += 1) {
      const angle = rotation + i * Math.PI * 2 / sides;
      const px = x + Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawNode(node, reachable) {
    const zone = DATA.ZONES[node.zone];
    ctx.save();
    ctx.lineWidth = reachable ? 5 : 2;
    ctx.strokeStyle = reachable ? "#ffffff" : zone.edge;
    ctx.fillStyle = zone.color;
    ctx.shadowBlur = reachable ? 18 : 7;
    ctx.shadowColor = reachable ? "#ffffff" : zone.color;

    if (node.zone === "home") {
      ctx.beginPath();
      ctx.arc(node.x, node.y, 25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (node.zone === "wilds") {
      drawPolygon(node.x, node.y, 28, 4, Math.PI / 4);
      ctx.fill();
      ctx.stroke();
    } else if (node.zone === "rift") {
      drawPolygon(node.x, node.y, 28, 6, Math.PI / 6);
      ctx.fill();
      ctx.stroke();
    } else {
      drawPolygon(node.x, node.y, 31, 8, Math.PI / 8);
      ctx.fill();
      ctx.stroke();
    }

    ctx.shadowBlur = 0;
    ctx.fillStyle = "#f8fafc";
    ctx.font = "800 10px Arial";
    ctx.textAlign = "center";
    ctx.fillText(node.id.toUpperCase(), node.x, node.y + 43);
    if (node.type === "wheel") {
      ctx.strokeStyle = "#fef3c7";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(node.x, node.y, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#fef3c7";
      ctx.fillText("W", node.x, node.y + 4);
    }
    ctx.restore();
  }

  function drawBackdrop() {
    const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
    sky.addColorStop(0, "#2d3560");
    sky.addColorStop(.32, "#7b4f65");
    sky.addColorStop(.58, "#b85f50");
    sky.addColorStop(.59, "#172130");
    sky.addColorStop(1, "#090b10");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.globalAlpha = .78;
    ctx.fillStyle = "#222944";
    ctx.beginPath();
    ctx.moveTo(0, 285);
    for (let x = 0; x <= canvas.width; x += 55) {
      const peak = 245 + Math.sin(x * .026) * 28 + (x % 110 === 0 ? 38 : 0);
      ctx.lineTo(x, peak);
    }
    ctx.lineTo(canvas.width, canvas.height);
    ctx.lineTo(0, canvas.height);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = .54;
    ctx.fillStyle = "#101725";
    ctx.beginPath();
    ctx.moveTo(0, 342);
    for (let x = 0; x <= canvas.width; x += 38) {
      ctx.lineTo(x, 310 + Math.sin(x * .043) * 34);
    }
    ctx.lineTo(canvas.width, canvas.height);
    ctx.lineTo(0, canvas.height);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = .18;
    ctx.fillStyle = "#ffb66d";
    ctx.beginPath();
    ctx.arc(740, 130, 53, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,.66)";
    ctx.font = "800 11px Arial";
    ctx.textAlign = "left";
    ctx.fillText("HOME", 82, 492);
    ctx.fillText("THE WILD", 116, 235);
    ctx.fillText("THE VOID", 620, 282);
    ctx.fillText("DEMON SPAWN", 398, 55);
    ctx.restore();
  }

  function drawActor(unit, index, node) {
    const offset = (index - 0.5) * 24;
    const x = node.x + offset;
    const y = node.y - 2;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const active = ENGINE.getActiveActor(state);
    if (active && active.id === unit.id) {
      ctx.save();
      ctx.strokeStyle = "#f7d77b";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, 25, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (isDemon(unit)) {
      ctx.fillStyle = "#dc2626";
      ctx.strokeStyle = "#fecaca";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y - 20);
      ctx.lineTo(x + 18, y + 17);
      ctx.lineTo(x - 18, y + 17);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 14px Arial";
      ctx.fillText("D", x, y + 5);
    } else if (isHero(unit)) {
      ctx.fillStyle = "#0284c7";
      ctx.strokeStyle = "#bae6fd";
      ctx.lineWidth = 2;
      ctx.fillRect(x - 17, y - 17, 34, 34);
      ctx.strokeRect(x - 17, y - 17, 34, 34);
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 13px Arial";
      ctx.fillText(unit.code[0], x, y + 1);
    } else {
      ctx.fillStyle = "#f97316";
      ctx.strokeStyle = "#fed7aa";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 11px Arial";
      ctx.fillText(unit.code[0], x, y + 1);
      ctx.fillStyle = "#ffedd5";
      ctx.font = "800 10px Arial";
      ctx.fillText(ENGINE.formatBig(unit.power), x, y + 29);
    }
    const sprite = ASSETS.get(`${unit.spriteKey || "shape"}_${unit.alive === false ? "dead" : "idle"}`);
    if (sprite) {
      ctx.drawImage(sprite, x - 20, y - 20, 40, 40);
    }
    const powerRatio = Math.min(1, Number(unit.power) / 100);
    ctx.fillStyle = "rgba(0,0,0,.72)";
    ctx.fillRect(x - 21, y + 23, 42, 5);
    ctx.fillStyle = powerRatio > .35 ? "#78bd55" : "#f05a34";
    ctx.fillRect(x - 20, y + 24, 40 * powerRatio, 3);
    ctx.restore();
  }

  function drawBoard() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawBackdrop();

    ctx.save();
    ctx.strokeStyle = "rgba(240, 210, 150, .34)";
    ctx.lineWidth = 3;
    ctx.setLineDash([9, 7]);
    DATA.NODES.forEach((node) => {
      node.neighbors.forEach((neighborId) => {
        const neighbor = nodeMap.get(neighborId);
        if (node.id < neighborId) {
          ctx.beginPath();
          ctx.moveTo(node.x, node.y);
          ctx.lineTo(neighbor.x, neighbor.y);
          ctx.stroke();
        }
      });
    });
    ctx.restore();

    const active = ENGINE.getActiveActor(state);
    let reachable = [];
    if (active && (pendingAction === "move" || pendingAction === "moveMonsterDest")) {
      const actor = pendingAction === "moveMonsterDest"
        ? state.monsters[selectedMonsterId]
        : active;
      if (actor) {
        reachable = ENGINE.getReachableNodes(state, actor.id);
      }
    }

    DATA.NODES.forEach((node) => drawNode(node, reachable.includes(node.id)));

    DATA.NODES.forEach((node) => {
      const units = ENGINE.getActorsAtNode(state, node.id);
      units.forEach((unit, index) => drawActor(unit, index, node));
    });

    if (state.doomsday.armed) {
      ctx.save();
      ctx.fillStyle = "#991b1b";
      ctx.strokeStyle = "#fecaca";
      ctx.lineWidth = 2;
      ctx.fillRect(18, 18, 126, 34);
      ctx.strokeRect(18, 18, 126, 34);
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 13px Arial";
      ctx.textAlign = "center";
      ctx.fillText("VOID ARMED", 81, 40);
      ctx.restore();
    }

    if (state.gameOver) {
      ctx.save();
      ctx.fillStyle = "rgba(9, 10, 15, 0.78)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 42px Arial";
      ctx.textAlign = "center";
      ctx.fillText(`${state.gameOver} WINS`, canvas.width / 2, canvas.height / 2);
      ctx.restore();
    }
  }

  function renderInspector() {
    const active = ENGINE.getActiveActor(state);
    elements.round.textContent = state.round;
    elements.queue.textContent = `QUEUE ${state.turnQueue.join(" → ")}`;

    if (!active) {
      elements.active.textContent = "—";
      elements.actorName.textContent = "—";
      return;
    }

    elements.active.textContent = active.code;
    elements.actorName.textContent = active.code;
    elements.actorType.textContent =
      `${isDemon(active) ? "DEMON" : "HERO"} / ${getSeat(active.id)}`;
    elements.resourceLabel.textContent = active.resourceType;
    elements.resourceValue.textContent = `${active.resource} / ${active.resourceMax}`;
    elements.resourceBar.style.width = `${Math.min(100, active.resource / active.resourceMax * 100)}%`;
    elements.power.textContent = ENGINE.formatBig(active.power);
    elements.perma.textContent = ENGINE.formatBig(active.permaPower);
    elements.score.textContent = ENGINE.formatBig(ENGINE.computePowerScore(active));
    elements.gold.textContent = active.gold;
    elements.node.textContent = active.nodeId;

    const armed = state.doomsday.armed;
    elements.doomsdayBadge.textContent = armed
      ? `VOID ARMED / ${state.doomsday.ownerId}`
      : "VOID / SAFE";
    elements.doomsdayBadge.className = armed ? "armed" : "";
  }

  function renderButtons() {
    const active = ENGINE.getActiveActor(state);
    const demon = isDemon(active);
    const hero = isHero(active);
    const inWheel = hero && active.nodeId === "wheel";
    const atHome = hero && active.nodeId === "home_1";
    const enemyAtNode = hero
      ? ENGINE.getActorsAtNode(state, active.nodeId).some((unit) => !isHero(unit) && unit.id !== active.id)
      : false;
    const monsters = Object.values(state.monsters);
    const item = DATA.DOOMSDAY_ITEMS.VOID;
    const reachable = active ? ENGINE.getReachableNodes(state, active.id) : [];

    elements.move.disabled = state.gameOver || !active || (demon ? active.resource < 1 : reachable.length === 0);
    elements.attack.disabled = state.gameOver || !active || (demon ? active.resource < 2 : !enemyAtNode);
    elements.spin.disabled = state.gameOver || !inWheel;
    elements.summon.disabled = state.gameOver || !demon || active.resource < 1;
    elements.moveMonster.disabled = state.gameOver || !demon || active.resource < 1 || monsters.length === 0;
    elements.buyDoomsday.disabled = state.gameOver || !hero || !atHome ||
      active.gold < item.goldCost || state.doomsday.armed;
    elements.useDoomsday.disabled = state.gameOver || !hero ||
      !state.doomsday.armed || state.doomsday.ownerId !== active.id ||
      active.resource < item.resourceCost;
    elements.endTurn.disabled = Boolean(state.gameOver);
  }

  function renderLog() {
    elements.log.replaceChildren();
    state.log.forEach((entry) => {
      const li = document.createElement("li");
      li.textContent = `R${entry.round} — ${entry.text}`;
      elements.log.appendChild(li);
    });
  }

  function render() {
    drawBoard();
    renderInspector();
    renderButtons();
    renderLog();
  }

  function serializeState(value) {
    return JSON.stringify(value, (_, item) =>
      typeof item === "bigint" ? { __bigint: item.toString() } : item
    );
  }

  function hydrateState(text) {
    return JSON.parse(text, (_, item) =>
      item && typeof item === "object" && typeof item.__bigint === "string"
        ? BigInt(item.__bigint)
        : item
    );
  }

  canvas.addEventListener("click", (event) => {
    if (state.gameOver) return;
    const point = getCanvasPoint(event);
    const node = findNodeAt(point);
    if (!node) return;

    if (pendingAction === "move") {
      if (
        elements.confirmMove.checked &&
        !globalThis.confirm(`Confirm move to ${node.id}?`)
      ) {
        return;
      }
      dispatch({ type: "MOVE", nodeId: node.id });
      boardHint.textContent = "Choose an action.";
      return;
    }
    if (pendingAction === "attack") {
      const target = findActorAtNode(node.id);
      if (target) openCombatPreview(target);
      return;
    }
    if (pendingAction === "summon") {
      dispatch({
        type: "SUMMON",
        monsterId: elements.summonSelect.value,
        nodeId: node.id
      });
      boardHint.textContent = "Choose an action.";
      return;
    }
    if (pendingAction === "selectMonster") {
      const monster = ENGINE.getActorsAtNode(state, node.id)
        .find((unit) => unit.id.startsWith("MONSTER_"));
      if (monster) {
        selectedMonsterId = monster.id;
        pendingAction = "moveMonsterDest";
        boardHint.textContent = `MOVE ${monster.code}: choose a reachable node.`;
        render();
      }
      return;
    }
    if (pendingAction === "moveMonsterDest") {
      dispatch({ type: "MOVE_MONSTER", monsterId: selectedMonsterId, nodeId: node.id });
      boardHint.textContent = "Choose an action.";
    }
  });

  elements.move.addEventListener("click", () => setPending("move", "MOVE: choose a highlighted node."));
  elements.attack.addEventListener("click", () => setPending("attack", "ATTACK: choose an enemy at the active node."));
  elements.spin.addEventListener("click", () => dispatch({ type: "SPIN_WHEEL" }));
  elements.summon.addEventListener("click", () => setPending("summon", "SUMMON: choose a node."));
  elements.moveMonster.addEventListener("click", () => setPending("selectMonster", "MOVE MONSTER: choose a monster token."));
  elements.buyDoomsday.addEventListener("click", () => dispatch({ type: "BUY_DOOMSDAY", itemId: "VOID" }));
  elements.useDoomsday.addEventListener("click", () => dispatch({ type: "USE_DOOMSDAY" }));
  elements.endTurn.addEventListener("click", () => dispatch({ type: "END_TURN" }));
  elements.reset.addEventListener("click", resetMatch);
  elements.combatConfirm.addEventListener("click", () => {
    if (pendingAttackTargetId) {
      dispatch({ type: "ATTACK", targetId: pendingAttackTargetId });
    }
  });

  elements.save.addEventListener("click", () => {
    localStorage.setItem("heroesVentureState", serializeState(state));
    elements.eventBanner.textContent = "STATE SAVED LOCALLY";
    elements.eventBanner.classList.add("show");
    setTimeout(() => elements.eventBanner.classList.remove("show"), 1100);
  });
  elements.load.addEventListener("click", () => {
    const saved = localStorage.getItem("heroesVentureState");
    if (!saved) return;
    state = hydrateState(saved);
    pendingAction = null;
    render();
  });
  elements.copyState.addEventListener("click", async () => {
    const text = serializeState(state);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      globalThis.prompt("Copy debug state:", text);
    }
  });
  elements.pasteState.addEventListener("click", () => {
    const text = globalThis.prompt("Paste debug state:");
    if (!text) return;
    try {
      state = hydrateState(text);
      pendingAction = null;
      render();
    } catch {
      globalThis.alert("Invalid debug state.");
    }
  });

  globalThis.HV = Object.freeze({
    get state() {
      return state;
    },
    step(action, random) {
      const result = ENGINE.step(state, action, random);
      state = result.nextState;
      drainEvents(result.events);
      render();
      scheduleCpuTurn();
    },
    reset: resetMatch,
    createInitialState: ENGINE.createInitialState,
    formatBig: ENGINE.formatBig,
    computePowerScore: ENGINE.computePowerScore
  });

  render();
})();
