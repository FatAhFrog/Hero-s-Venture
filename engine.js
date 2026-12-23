(() => {
  const DATA = globalThis.HV_DATA;
  if (!DATA) throw new Error("HV_DATA must load before engine.js");

  function cloneActor(template, overrides = {}) {
    return {
      ...template,
      ...overrides,
      nodeId: overrides.nodeId || "home",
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

  function getActorsAtNode(state, nodeId) {
    return [
      ...Object.values(state.heroes),
      state.demon
    ].filter((actor) => actor.alive && actor.nodeId === nodeId);
  }

  function getReachableNodes(state, actorId) {
    const actor = getActorById(state, actorId);
    if (!actor || actor.moveRemaining < 1) return [];
    return DATA.neighbors[actor.nodeId] || [];
  }

  function moveActor(state, actorId, nodeId) {
    const actor = getActorById(state, actorId);
    if (!actor || !actor.alive) return false;
    if (actor.moveRemaining < 1) return false;
    if (!(DATA.neighbors[actor.nodeId] || []).includes(nodeId)) return false;
    actor.nodeId = nodeId;
    actor.moveRemaining = 0;
    state.log.unshift(`${actor.name} moved.`);
    return true;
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
    markAttackUsed,
    createCombat,
    rollCombat,
    finishTurn
  });
})();
