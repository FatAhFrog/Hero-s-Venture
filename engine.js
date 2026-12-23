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
      dormant: Boolean(template.dormant)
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
      nodeId: "casino_r1c5",
      board: "casino"
    });
    return {
      round: 1,
      turnQueue: [...heroIds, DATA.DEMON.id],
      turnIndex: 0,
      heroes,
      demon,
      monsters: {},
      board: "pleasure",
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
    if (board === "casino") return DATA.casinoNeighbors;
    return DATA.neighbors;
  }

  function moveActor(state, actorId, nodeId) {
    const actor = getActorById(state, actorId);
    if (!actor || !actor.alive) return false;
    if (actor.moveRemaining < 1) return false;
    const neighborMap = getNeighborMap(actor.board);
    if (!(neighborMap[actor.nodeId] || []).includes(nodeId)) return false;
    actor.nodeId = nodeId;
    actor.moveRemaining = 0;
    state.log.unshift(`${actor.name} moved.`);
    if (state.heroes[actor.id]) {
      wakeDormantMonsters(state, actor.board, nodeId);
    }
    if (actor.board === "pleasure" && nodeId === "r4c2") {
      enterVoid(state, actor);
    } else if (actor.board === "pleasure" && nodeId === "r2c3") {
      enterCasino(state, actor);
    } else if (actor.board === "void" && nodeId === "void_r3c4") {
      enterCasino(state, actor);
    } else if (actor.board === "casino" && nodeId === "casino_r1c1") {
      exitCasino(state, actor);
    }
    state.board = actor.board;
    return true;
  }

  function enterVoid(state, enteringActor) {
    enteringActor.board = "void";
    enteringActor.nodeId = "void_r2c5";
    state.board = "void";
    wakeDormantMonsters(state, "void", enteringActor.nodeId);
    state.log.unshift(`${enteringActor.name} entered the Void.`);
  }

  function enterCasino(state, enteringActor) {
    enteringActor.returnBoard = enteringActor.board;
    enteringActor.returnNodeId = enteringActor.nodeId;
    enteringActor.board = "casino";
    enteringActor.nodeId = "casino_r3c3";
    state.board = "casino";
    wakeDormantMonsters(state, "casino", enteringActor.nodeId);
    state.log.unshift(`${enteringActor.name} entered the Casino.`);
  }

  function exitCasino(state, exitingActor) {
    const returnBoard = exitingActor.returnBoard || "pleasure";
    const returnNodeId = exitingActor.returnNodeId || "r2c3";
    exitingActor.board = returnBoard;
    exitingActor.nodeId = returnNodeId;
    delete exitingActor.returnBoard;
    delete exitingActor.returnNodeId;
    state.board = returnBoard;
    state.log.unshift(`${exitingActor.name} left the Casino.`);
  }

  function findMonsterStart(board) {
    const tiles = DATA.BOARDS[board];
    return tiles ? tiles.find((tile) => tile.monsterStart) : null;
  }

  function summonMonster(state, monsterId, nodeId = null) {
    const template = DATA.MONSTERS[monsterId];
    if (!template || !state.demon.alive) return null;
    const boardTiles = DATA.BOARDS[state.demon.board];
    if (!boardTiles) return null;
    const start = nodeId
      ? boardTiles.find((tile) => tile.id === nodeId && tile.monsterStart)
      : findMonsterStart(state.demon.board);
    if (!start) return null;

    const id = `MONSTER_${state.monsterCounter || 1}`;
    state.monsterCounter = (state.monsterCounter || 1) + 1;
    const monster = cloneMonster(template, {
      id,
      nodeId: start.id,
      board: state.demon.board
    });
    state.monsters[id] = monster;
    state.turnQueue.push(id);
    state.log.unshift(`${state.demon.name} summoned ${monster.name}.`);
    return monster;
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

  function spinWheel(state, actorId, random = Math.random) {
    const actor = getActorById(state, actorId);
    if (!actor || !actor.alive) return null;
    const rewards = [
      { type: "gold", amount: 2, label: "2 GOLD" },
      { type: "gold", amount: 3, label: "3 GOLD" },
      { type: "gold", amount: 4, label: "4 GOLD" },
      { type: "power", amount: 1, label: "1 POWER" },
      { type: "power", amount: 1, label: "1 POWER" },
      { type: "permaPower", amount: 1, label: "1 PERMA POWER" }
    ];
    const reward = rewards[Math.min(rewards.length - 1, Math.floor(random() * rewards.length))];
    actor[reward.type] += reward.amount;
    state.log.unshift(`${actor.name} spun the Button and gained ${reward.label}.`);
    return reward;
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
        }
      });
      state.demon.moveRemaining = state.demon.speed;
      state.demon.attacked = false;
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
    enterCasino,
    exitCasino,
    summonMonster,
    wakeDormantMonsters,
    spinWheel,
    markAttackUsed,
    createCombat,
    rollCombat,
    finishTurn
  });
})();
