(() => {
  const DATA = globalThis.HV_DATA;
  if (!DATA) throw new Error("HV_DATA must load before engine.js");

  function cloneActor(template, overrides = {}) {
    return {
      ...template,
      ...overrides,
      nodeId: overrides.nodeId || "home",
      board: overrides.board || "pleasure",
      gold: overrides.gold ?? 0,
      moveRemaining: template.speed,
      attacked: false,
      alive: true,
      dormant: Boolean(template.dormant),
      downUntilRound: 0
    };
  }

  function cloneMonster(template, overrides = {}) {
    const actor = cloneActor(template, overrides);
    actor.moveRemaining = actor.dormant ? 0 : actor.speed;
    return actor;
  }

  function createInitialState(heroIds) {
    if (!Array.isArray(heroIds) || heroIds.length !== 3) {
      throw new Error("A classic match requires three selected heroes.");
    }
    const heroes = {};
    heroIds.forEach((id) => {
      const template = DATA.HEROES[id];
      if (!template) throw new Error(`Unknown hero: ${id}`);
      heroes[id] = cloneActor(template, { nodeId: "r1c1" });
    });
    const demon = cloneActor(DATA.DEMON, {
      nodeId: "dungeon_r1c5",
      board: "dungeon"
    });
    demon.summonedThisTurn = false;
    return {
      round: 1,
      turnQueue: [...heroIds, DATA.DEMON.id],
      turnIndex: 0,
      heroes,
      demon,
      monsters: {},
      board: "pleasure",
      buttonOutcome: null,
      log: ["The party entered the Pleasure Dome of Xeros."],
      gameOver: null
    };
  }

  function getActiveActor(state) {
    for (let index = state.turnIndex; index < state.turnQueue.length; index += 1) {
      const id = state.turnQueue[index];
      const actor = id === DATA.DEMON.id
        ? state.demon
        : state.heroes[id] || state.monsters[id] || null;
      if (actor && actor.alive) {
        state.turnIndex = index;
        return actor;
      }
    }
    return null;
  }

  function getActorById(state, id) {
    if (id === DATA.DEMON.id) return state.demon;
    return state.heroes[id] || state.monsters[id] || null;
  }

  function getActorsAtNode(state, nodeId, board = state.board) {
    return [
      ...Object.values(state.heroes),
      state.demon,
      ...Object.values(state.monsters)
    ].filter((actor) => actor.alive && actor.board === board && actor.nodeId === nodeId);
  }

  function getReachableNodes(state, actorId) {
    const actor = getActorById(state, actorId);
    if (!actor || actor.moveRemaining < 1) return [];
    const neighborMap = getNeighborMap(actor.board);
    return neighborMap[actor.nodeId] || [];
  }

  function getNeighborMap(board) {
    if (board === "void") return DATA.voidNeighbors;
    if (board === "dungeon") return DATA.dungeonNeighbors;
    return DATA.neighbors;
  }

  function moveActor(state, actorId, nodeId, random = Math.random) {
    const actor = getActorById(state, actorId);
    if (!actor || !actor.alive) return false;
    state.buttonOutcome = null;
    if (actor.moveRemaining < 1) return false;
    const neighborMap = getNeighborMap(actor.board);
    if (!(neighborMap[actor.nodeId] || []).includes(nodeId)) return false;
    actor.nodeId = nodeId;
    actor.moveRemaining = 0;
    state.log.unshift(`${actor.name} moved.`);
    if (state.heroes[actor.id]) {
      wakeDormantMonsters(state, actor.board, nodeId);
    }
    if (state.heroes[actor.id] && actor.board === "pleasure" && nodeId === "r4c2") {
      enterVoid(state, actor);
    } else if (state.heroes[actor.id] && actor.board === "void" && nodeId === "void_r3c4") {
      enterDungeon(state, actor);
    } else if (actor.board === "dungeon" && nodeId === "dungeon_r1c1") {
      exitDungeon(state, actor);
    }
    if (
      actor.board === "pleasure" && nodeId === "r2c3" ||
      actor.board === "void" && nodeId === "void_r2c3" ||
      actor.board === "dungeon" && nodeId === "dungeon_r2c3"
    ) {
      spinButton(state, actor.id, random);
    }
    state.board = actor.board;
    return true;
  }

  function enterVoid(state, enteringActor) {
    enteringActor.board = "void";
    enteringActor.nodeId = "void_r2c5";
    state.board = "void";
    wakeDormantMonsters(state, "void", enteringActor.nodeId);
    state.log.unshift(`${enteringActor.name} entered the Shattered Halls.`);
  }

  function enterDungeon(state, enteringActor) {
    enteringActor.returnBoard = enteringActor.board;
    enteringActor.returnNodeId = enteringActor.nodeId;
    enteringActor.board = "dungeon";
    enteringActor.nodeId = "dungeon_r3c3";
    state.board = "dungeon";
    wakeDormantMonsters(state, "dungeon", enteringActor.nodeId);
    state.log.unshift(`${enteringActor.name} entered the Dungeons of Solitarx.`);
  }

  function exitDungeon(state, exitingActor) {
    const isDemon = exitingActor.id === DATA.DEMON.id;
    const returnBoard = isDemon
      ? "pleasure"
      : exitingActor.returnBoard || "void";
    const returnNodeId = isDemon
      ? "r1c1"
      : exitingActor.returnNodeId || "void_r3c4";
    exitingActor.board = returnBoard;
    exitingActor.nodeId = returnNodeId;
    delete exitingActor.returnBoard;
    delete exitingActor.returnNodeId;
    state.board = returnBoard;
    state.log.unshift(
      isDemon
        ? `${exitingActor.name} reached the player base.`
        : `${exitingActor.name} left the Dungeons of Solitarx.`
    );
  }

  function findMonsterStart(board) {
    const tiles = DATA.BOARDS[board];
    return tiles ? tiles.find((tile) => tile.monsterStart) : null;
  }

  function createMonster(state, template, board, nodeId) {
    const id = `MONSTER_${state.monsterCounter || 1}`;
    state.monsterCounter = (state.monsterCounter || 1) + 1;
    const monster = cloneMonster(template, {
      id,
      nodeId,
      board
    });
    state.monsters[id] = monster;
    state.turnQueue.push(id);
    state.log.unshift(`${monster.name} appeared.`);
    return monster;
  }

  function summonMonster(state, monsterId, board = state.demon.board, nodeId = null) {
    const template = DATA.MONSTERS[monsterId];
    if (!template || !state.demon.alive) return null;
    if (state.demon.summonedThisTurn) return null;
    if (state.demon.mana < template.manaCost) return null;
    const boardTiles = DATA.BOARDS[board];
    if (!boardTiles) return null;
    const start = nodeId
      ? boardTiles.find((tile) => tile.id === nodeId && tile.monsterStart)
      : findMonsterStart(board);
    if (!start) return null;

    const monster = createMonster(state, template, board, start.id);
    state.demon.mana -= template.manaCost;
    state.demon.summonedThisTurn = true;
    state.log.unshift(`${state.demon.name} summoned ${monster.name}.`);
    return monster;
  }

  function spawnMonsterAt(state, monsterId, board, nodeId) {
    const template = DATA.BUTTON_MONSTERS[monsterId];
    if (!template || !DATA.BOARDS[board]?.some((tile) => tile.id === nodeId)) {
      return null;
    }
    return createMonster(state, template, board, nodeId);
  }

  function pickWeighted(outcomes, random) {
    const total = outcomes.reduce((sum, outcome) => sum + outcome.weight, 0);
    let roll = Math.min(total - 1, Math.floor(random() * total));
    for (const outcome of outcomes) {
      if (roll < outcome.weight) return outcome;
      roll -= outcome.weight;
    }
    return outcomes[outcomes.length - 1];
  }

  function spinButton(state, actorId, random = Math.random) {
    const actor = getActorById(state, actorId);
    if (!actor || !actor.alive || actor.id.startsWith("MONSTER_")) return null;
    const outcomes = actor.board === "void"
      ? DATA.SHATTERED_HALLS_BUTTON_OUTCOMES
      : DATA.BUTTON_BOONS;
    const outcome = pickWeighted(outcomes, random);

    if (outcome.type === "strongMonster") {
      spawnMonsterAt(state, "void_horror", actor.board, actor.nodeId);
    } else if (outcome.type === "death" && state.heroes[actor.id]) {
      actor.alive = false;
      actor.power = 0;
      actor.downUntilRound = state.round + 3;
      if (!Object.values(state.heroes).some((hero) => hero.alive)) {
        state.gameOver = "DEMON";
      }
    } else {
      actor[outcome.type] += outcome.amount;
    }

    state.buttonOutcome = {
      message: `THE BUTTON: ${outcome.label}`
    };
    state.log.unshift(`${actor.name} spun The Button: ${outcome.label}.`);
    return outcome;
  }

  function buyShopItem(state, actorId, itemId) {
    const actor = getActorById(state, actorId);
    const item = DATA.SHOP_ITEMS[itemId];
    if (!actor || !actor.alive || !item || actor.gold < item.cost) return null;
    actor.gold -= item.cost;
    actor[item.effect] += item.amount;
    state.log.unshift(`${actor.name} bought ${item.name}.`);
    return item;
  }

  function wakeDormantMonsters(state, board, nodeId) {
    Object.values(state.monsters).forEach((monster) => {
      if (
        monster.alive &&
        monster.dormant &&
        monster.board === board &&
        monster.nodeId === nodeId
      ) {
        monster.dormant = false;
        monster.moveRemaining = monster.speed;
        state.log.unshift(`${monster.name} awakened.`);
      }
    });
  }

  function markAttackUsed(state, actorId) {
    const actor = getActorById(state, actorId);
    if (!actor || actor.attacked) return false;
    actor.attacked = true;
    return true;
  }

  function createCombat(state, attackerId, targetId) {
    const attacker = getActorById(state, attackerId);
    const target = getActorById(state, targetId);
    if (!attacker || !target || attacker.nodeId !== target.nodeId) return null;
    if (attacker.id === target.id) return null;
    if (attacker.board !== target.board || attacker.nodeId !== target.nodeId) return null;
    if (
      attacker.id === DATA.DEMON.id &&
      target.id !== DATA.DEMON.id &&
      !target.id.startsWith("MONSTER_")
    ) {
      // Demon may attack any hero.
    } else if (
      attacker.id.startsWith("MONSTER_") &&
      target.id !== DATA.DEMON.id &&
      !target.id.startsWith("MONSTER_")
    ) {
      // A monster may attack a hero.
    } else if (
      state.heroes[attacker.id] &&
      (target.id === DATA.DEMON.id || target.id.startsWith("MONSTER_"))
    ) {
      // A hero may attack the demon or a monster.
    } else {
      return null;
    }
    return {
      attackerId,
      defenderId: targetId,
      side: "attacker",
      complete: false,
      winnerId: null,
      roll: null,
      damage: null,
      log: []
    };
  }

  function rollCombat(state, combat, random = Math.random) {
    if (!combat || combat.complete) return combat;
    const attacker = getActorById(state, combat.attackerId);
    const defender = getActorById(state, combat.defenderId);
    const rolling = combat.side === "attacker" ? attacker : defender;
    const target = combat.side === "attacker" ? defender : attacker;
    const roll = Math.floor(random() * 6) + 1;
    const damage = roll + rolling.permaPower;
    target.power = Math.max(0, target.power - damage);
    combat.roll = roll;
    combat.damage = damage;
    combat.log.push(`${rolling.name} rolled ${roll} + ${rolling.permaPower} = ${damage} damage.`);

    if (target.power <= 0) {
      target.alive = false;
      combat.complete = true;
      combat.winnerId = rolling.id;
      if (target.id === DATA.DEMON.id) {
        state.gameOver = "HEROES";
      } else {
        const heroesAlive = Object.values(state.heroes).some((hero) => hero.alive);
        if (!heroesAlive) state.gameOver = "DEMON";
      }
      return combat;
    }

    if (combat.side === "attacker") {
      combat.side = "defender";
    } else {
      combat.complete = true;
      combat.winnerId = null;
    }
    return combat;
  }

  function finishTurn(state) {
    if (state.gameOver) return;
    state.turnIndex += 1;
    if (state.turnIndex >= state.turnQueue.length) {
      state.round += 1;
      state.turnIndex = 0;
      Object.values(state.heroes).forEach((hero) => {
        if (hero.alive) {
          hero.moveRemaining = hero.speed;
          hero.attacked = false;
        } else if (
          hero.downUntilRound > 0 &&
          state.round >= hero.downUntilRound
        ) {
          hero.alive = true;
          hero.power = Math.max(1, hero.permaPower);
          hero.moveRemaining = hero.speed;
          hero.attacked = false;
          hero.downUntilRound = 0;
        }
      });
      state.demon.moveRemaining = state.demon.speed;
      state.demon.attacked = false;
      state.demon.summonedThisTurn = false;
      state.demon.mana = Math.min(
        state.demon.manaMax,
        state.demon.mana + state.demon.manaPerTurn
      );
      Object.values(state.monsters).forEach((monster) => {
        if (monster.alive) {
          monster.moveRemaining = monster.dormant ? 0 : monster.speed;
          monster.attacked = false;
        }
      });
    }
  }

  globalThis.HV_ENGINE = Object.freeze({
    createInitialState,
    getActiveActor,
    getActorById,
    getActorsAtNode,
    getReachableNodes,
    moveActor,
    enterVoid,
    enterDungeon,
    exitDungeon,
    summonMonster,
    spawnMonsterAt,
    spinButton,
    buyShopItem,
    wakeDormantMonsters,
    markAttackUsed,
    createCombat,
    rollCombat,
    finishTurn
  });
})();
