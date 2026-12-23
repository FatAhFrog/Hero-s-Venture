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
      alive: true
    };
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
    const demon = cloneActor(DATA.DEMON, { nodeId: "r1c5" });
    return {
      round: 1,
      turnQueue: [...heroIds, DATA.DEMON.id],
      turnIndex: 0,
      heroes,
      demon,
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
        : state.heroes[id] || null;
      if (actor && actor.alive) {
        state.turnIndex = index;
        return actor;
      }
    }
    return null;
  }

  function getActorById(state, id) {
    if (id === DATA.DEMON.id) return state.demon;
    return state.heroes[id] || null;
  }

  function getActorsAtNode(state, nodeId, board = state.board) {
    return [
      ...Object.values(state.heroes),
      state.demon
    ].filter((actor) => actor.alive && actor.board === board && actor.nodeId === nodeId);
  }

  function getReachableNodes(state, actorId) {
    const actor = getActorById(state, actorId);
    if (!actor || actor.moveRemaining < 1) return [];
    const neighborMap = actor.board === "void" ? DATA.voidNeighbors : DATA.neighbors;
    return neighborMap[actor.nodeId] || [];
  }

  function moveActor(state, actorId, nodeId) {
    const actor = getActorById(state, actorId);
    if (!actor || !actor.alive) return false;
    if (actor.moveRemaining < 1) return false;
    const neighborMap = actor.board === "void" ? DATA.voidNeighbors : DATA.neighbors;
    if (!(neighborMap[actor.nodeId] || []).includes(nodeId)) return false;
    actor.nodeId = nodeId;
    actor.moveRemaining = 0;
    state.log.unshift(`${actor.name} moved.`);
    if (actor.board === "pleasure" && nodeId === "r4c2") {
      enterVoid(state, actor);
    }
    return true;
  }

  function enterVoid(state, enteringActor) {
    state.board = "void";
    [...Object.values(state.heroes), state.demon].forEach((actor) => {
      if (!actor.alive) return;
      actor.board = "void";
      actor.nodeId = "void_r1c1";
    });
    state.log.unshift(`${enteringActor.name} entered the Void.`);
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
    if (attacker.id === DATA.DEMON.id && target.id !== DATA.DEMON.id) {
      // Demon may attack any hero.
    } else if (target.id === DATA.DEMON.id) {
      // A hero may attack the demon.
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
    }
  }

  globalThis.HV_ENGINE = Object.freeze({
    createInitialState,
    getActiveActor,
    getActorById,
    getActorsAtNode,
    getReachableNodes,
    moveActor,
    spinWheel,
    markAttackUsed,
    createCombat,
    rollCombat,
    finishTurn
  });
})();
