(() => {
  function getActiveActor(state) {
    const id = state.turnQueue[state.turnIndex];
    if (id === "DEMON") return state.demon;
    return state.heroes[id] || null;
  }

  function legalActions(state, actorId) {
    const actor = actorId === "DEMON"
      ? state.demon
      : state.heroes[actorId];
    if (!actor || actor.alive === false) return [];

    const actions = [{ type: "END_TURN" }];
    if (actorId === "DEMON") {
      const reachable = globalThis.HV_ENGINE.getReachableNodes(state, actor.id);
      reachable.forEach((nodeId) => {
        if (actor.resource >= 1) actions.push({ type: "MOVE", nodeId });
      });
      Object.values(state.monsters).forEach((monster) => {
        const monsterReachable = globalThis.HV_ENGINE.getReachableNodes(state, monster.id);
        monsterReachable.forEach((nodeId) => {
          if (actor.resource >= 1) {
            actions.push({ type: "MOVE_MONSTER", monsterId: monster.id, nodeId });
          }
        });
      });
      Object.keys(globalThis.HV_DATA.MONSTERS).forEach((monsterId) => {
        const template = globalThis.HV_DATA.MONSTERS[monsterId];
        if (actor.resource >= template.summonCost) {
          state.nodes.forEach((node) => {
            actions.push({ type: "SUMMON", monsterId, nodeId: node.id });
          });
        }
      });
      Object.values(state.heroes).forEach((hero) => {
        if (hero.alive && hero.nodeId === actor.nodeId && actor.resource >= 2) {
          actions.push({ type: "ATTACK", targetId: hero.id });
        }
      });
    } else {
      const reachable = globalThis.HV_ENGINE.getReachableNodes(state, actor.id);
      reachable.forEach((nodeId) => actions.push({ type: "MOVE", nodeId }));
      const attacked = state.log.some(
        (entry) =>
          entry.round === state.round &&
          (entry.text.includes(`${actor.code} hit`) ||
            entry.text.includes(`${actor.code} EXECUTED`))
      );
      if (!attacked) {
        const enemies = globalThis.HV_ENGINE.getActorsAtNode(state, actor.nodeId)
          .filter((unit) =>
            unit.id === "DEMON" || unit.id.startsWith("MONSTER_")
          );
        enemies.forEach((enemy) => actions.push({ type: "ATTACK", targetId: enemy.id }));
      }
      const wheelSpun = state.log.some(
        (entry) => entry.round === state.round && entry.text.includes(`${actor.code} spun`)
      );
      if (actor.nodeId === "wheel" && !wheelSpun) {
        actions.push({ type: "SPIN_WHEEL" });
      }
      if (actor.nodeId === "home_1" && actor.gold >= 20 && !state.doomsday.armed) {
        actions.push({ type: "BUY_DOOMSDAY", itemId: "VOID" });
      }
      if (
        state.doomsday.armed &&
        state.doomsday.ownerId === actor.id &&
        actor.resource >= 4
      ) {
        actions.push({ type: "USE_DOOMSDAY" });
      }
    }
    return actions;
  }

  function distance(state, fromId, toId) {
    const from = state.nodes.find((node) => node.id === fromId);
    const to = state.nodes.find((node) => node.id === toId);
    if (!from || !to) return 99;
    const queue = [[fromId, 0]];
    const visited = new Set([fromId]);
    while (queue.length) {
      const [current, distanceSoFar] = queue.shift();
      if (current === toId) return distanceSoFar;
      const node = state.nodes.find((entry) => entry.id === current);
      node.neighbors.forEach((neighborId) => {
        if (!visited.has(neighborId)) {
          visited.add(neighborId);
          queue.push([neighborId, distanceSoFar + 1]);
        }
      });
    }
    return 99;
  }

  function chooseAction(state, actorId, actions = legalActions(state, actorId)) {
    const actor = actorId === "DEMON" ? state.demon : state.heroes[actorId];
    if (!actor || !actions.length) return { type: "END_TURN" };

    const scoreAction = (action) => {
      if (action.type === "END_TURN") return -1;
      if (actorId === "DEMON") {
        if (action.type === "MOVE") {
          return 8 - distance(state, action.nodeId, "home_1");
        }
        if (action.type === "SUMMON") {
          const lanePressure = distance(state, action.nodeId, "home_1");
          return 10 - lanePressure + (actor.resource > 8 ? 2 : 0);
        }
        if (action.type === "MOVE_MONSTER") return 4;
        if (action.type === "ATTACK") return 12;
      } else {
        if (action.type === "MOVE") {
          const wheelBonus = action.nodeId === "wheel" && actor.resource > 4 ? 6 : 0;
          const monsterBonus = Object.values(state.monsters).some(
            (monster) => monster.nodeId === action.nodeId
          ) ? 8 : 0;
          return 4 + wheelBonus + monsterBonus;
        }
        if (action.type === "ATTACK") {
          const target = globalThis.HV_ENGINE.getActorById(state, action.targetId);
          const resourceBefore = actor.resource;
          const burn = globalThis.HV_ENGINE.resolveBurn(actor, 1);
          actor.resource = resourceBefore;
          const fizzlePenalty = burn.fizzled ? 10 : 0;
          return target && target.power > actor.power ? 2 - fizzlePenalty : 8;
        }
        if (action.type === "SPIN_WHEEL") return 5;
        if (action.type === "BUY_DOOMSDAY") return 3;
        if (action.type === "USE_DOOMSDAY") {
          const demonCluster = Object.values(state.monsters)
            .filter((monster) => monster.nodeId !== "home_1").length;
          return demonCluster >= 2 ? 20 : -20;
        }
      }
      return 0;
    };

    return actions
      .map((action) => ({ action, score: scoreAction(action) }))
      .reduce((best, entry) => entry.score > best.score ? entry : best, {
        action: actions[0],
        score: scoreAction(actions[0])
      }).action;
  }

  globalThis.HV_BOTS = Object.freeze({ legalActions, chooseAction, getActiveActor });
})();
