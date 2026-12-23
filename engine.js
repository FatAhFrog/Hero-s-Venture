(() => {
  const DATA = globalThis.HV_DATA;
  if (!DATA) {
    throw new Error("HV_DATA is required before engine.js");
  }

  function computePowerScore(actor) {
    return BigInt(actor.power) * BigInt(actor.permaPower);
  }

  function formatBig(n) {
    let value = BigInt(n);
    const negative = value < 0n;
    value = negative ? -value : value;
    const units = [
      { divisor: 1_000_000_000_000n, suffix: "T" },
      { divisor: 1_000_000_000n, suffix: "B" },
      { divisor: 1_000_000n, suffix: "M" },
      { divisor: 1_000n, suffix: "K" }
    ];
    const unit = units.find((entry) => value >= entry.divisor);
    if (value >= 1_000_000_000_000_000n) {
      const digits = value.toString();
      const exponent = digits.length - 1;
      const mantissa = `${digits[0]}${digits.length > 1 ? `.${digits.slice(1, 3)}` : ""}`;
      return `${negative ? "-" : ""}${mantissa}e${exponent}`;
    }
    if (!unit) {
      return `${negative ? "-" : ""}${value.toString()}`;
    }

    const whole = value / unit.divisor;
    const fraction = (value % unit.divisor) * 100n / unit.divisor;
    let decimal = fraction.toString().padStart(2, "0").replace(/0+$/, "");
    const number = decimal ? `${whole}.${decimal}` : whole.toString();
    return `${negative ? "-" : ""}${number}${unit.suffix}`;
  }

  function resolveBurn(actor, cost) {
    const requested = Math.max(0, Number(cost));
    if (actor.resource >= requested) {
      actor.resource -= requested;
      return { multiplier: 1, fizzled: false };
    }
    const ratio = requested > 0 ? actor.resource / requested : 0;
    actor.resource = 0;
    return { multiplier: Math.max(0, ratio * 0.4), fizzled: true };
  }

  function rollDie(dieSpec, random = Math.random) {
    return rollDieDetails(dieSpec, random).total;
  }

  function rollDieDetails(dieSpec, random = Math.random) {
    const sides = Math.max(1, Number(dieSpec.sides));
    const count = Math.max(1, Number(dieSpec.count));
    const bonus = Number(dieSpec.bonus || 0);
    let total = bonus;
    const rolls = [];
    for (let i = 0; i < count; i += 1) {
      const roll = Math.floor(random() * sides) + 1;
      rolls.push(roll);
      total += roll;
    }
    return { rolls, bonus, total };
  }

  function emit(state, type, payload = {}) {
    if (!Array.isArray(state._presentationEvents)) {
      state._presentationEvents = [];
    }
    state._presentationEvents.push({ type, ...payload });
  }

  function scaledBigInt(value, multiplier) {
    const precision = 1000n;
    const scaled = BigInt(Math.floor(Math.max(0, multiplier) * 1000));
    return BigInt(value) * scaled / precision;
  }

  function cloneActor(template, overrides = {}) {
    return {
      ...template,
      ...overrides,
      power: BigInt(template.power),
      permaPower: BigInt(template.permaPower),
      dieSpec: { ...template.dieSpec },
      alive: true,
      moveRemaining: template.speed
    };
  }

  function createMonster(typeId, nodeId, id) {
    const template = DATA.MONSTERS[typeId];
    if (!template) {
      throw new Error(`Unknown monster type: ${typeId}`);
    }
    return {
      ...cloneActor(template, {
        id,
        typeId,
        nodeId,
        moveRemaining: template.speed
      }),
      goldReward: template.goldReward,
      permaReward: BigInt(template.permaReward)
    };
  }

  function createInitialState() {
    const heroes = {};
    Object.values(DATA.HEROES).forEach((template) => {
      heroes[template.id] = cloneActor(template, {
        nodeId: template.nodeId,
        moveRemaining: template.speed
      });
    });

    const demon = cloneActor(DATA.DEMON, {
      nodeId: DATA.DEMON.nodeId,
      moveRemaining: DATA.DEMON.speed
    });
    const monsters = {};
    DATA.STARTER_MONSTERS.forEach((entry, index) => {
      const id = `MONSTER_${index + 1}`;
      monsters[id] = createMonster(entry.typeId, entry.nodeId, id);
    });

    const state = {
      round: 1,
      turnQueue: [],
      turnIndex: 0,
      heroes,
      demon,
      monsters,
      nextMonsterId: DATA.STARTER_MONSTERS.length + 1,
      nodes: DATA.NODES,
      log: [],
      gameOver: null,
      doomsday: {
        itemId: "VOID",
        armed: false,
        ownerId: null,
        used: false
      }
    };
    startRound(state, Math.random);
    addLog(state, "ROUND 1 — queue shuffled.");
    return state;
  }

  function addLog(state, text) {
    state.log.unshift({ round: state.round, text });
    state.log = state.log.slice(0, 60);
  }

  function shuffle(items, random) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function startRound(state, random = Math.random) {
    const livingHeroes = Object.values(state.heroes)
      .filter((hero) => hero.alive)
      .map((hero) => hero.id);
    state.turnQueue = [...shuffle(livingHeroes, random), DATA.DEMON.id];
    state.turnIndex = 0;
    Object.values(state.heroes).forEach((hero) => {
      if (hero.alive) {
        hero.resource = Math.min(hero.resourceMax, hero.resource + hero.regen);
        hero.moveRemaining = hero.speed;
      }
    });
    state.demon.resource = Math.min(
      state.demon.resourceMax,
      state.demon.resource + state.demon.income
    );
    state.demon.moveRemaining = state.demon.speed;
    Object.values(state.monsters).forEach((monster) => {
      monster.moveRemaining = monster.speed;
    });
    addLog(state, `ROUND ${state.round} — ${state.turnQueue.join(" → ")}`);
  }

  function getActiveActor(state) {
    for (let index = state.turnIndex; index < state.turnQueue.length; index += 1) {
      const id = state.turnQueue[index];
      const actor = id === DATA.DEMON.id
        ? state.demon
        : state.heroes[id] || null;
      if (actor && actor.alive !== false) {
        state.turnIndex = index;
        return actor;
      }
    }
    return null;
  }

  function getActorById(state, id) {
    if (id === DATA.DEMON.id) return state.demon;
    if (state.heroes[id]) return state.heroes[id];
    return state.monsters[id] || null;
  }

  function getActorsAtNode(state, nodeId) {
    const units = [
      ...Object.values(state.heroes),
      state.demon,
      ...Object.values(state.monsters)
    ];
    return units.filter((unit) => unit.alive !== false && unit.nodeId === nodeId);
  }

  function getNode(state, nodeId) {
    return state.nodes.find((node) => node.id === nodeId) || null;
  }

  function getReachableNodesFor(state, actor, maximumDistance) {
    if (!actor || !actor.nodeId) return [];
    const limit = Math.max(0, Number(maximumDistance));
    const visited = new Map([[actor.nodeId, 0]]);
    const queue = [actor.nodeId];
    while (queue.length) {
      const current = queue.shift();
      const distance = visited.get(current);
      if (distance >= limit) continue;
      const node = getNode(state, current);
      node.neighbors.forEach((neighborId) => {
        if (!visited.has(neighborId)) {
          visited.set(neighborId, distance + 1);
          queue.push(neighborId);
        }
      });
    }
    return [...visited.keys()].filter((id) => id !== actor.nodeId);
  }

  function getDistanceToNode(state, actor, nodeId, maximumDistance) {
    if (!actor || !actor.nodeId) return undefined;
    const limit = Math.max(0, Number(maximumDistance));
    const visited = new Map([[actor.nodeId, 0]]);
    const queue = [actor.nodeId];
    while (queue.length) {
      const current = queue.shift();
      const distance = visited.get(current);
      if (distance >= limit) continue;
      const node = getNode(state, current);
      node.neighbors.forEach((neighborId) => {
        if (!visited.has(neighborId)) {
          visited.set(neighborId, distance + 1);
          queue.push(neighborId);
        }
      });
    }
    return visited.get(nodeId);
  }

  function getReachableNodes(state, actorId) {
    const actor = getActorById(state, actorId);
    return getReachableNodesFor(state, actor, actor ? actor.moveRemaining : 0);
  }

  function invalid(state, message) {
    addLog(state, `BLOCKED — ${message}`);
    return state;
  }

  function isDemon(actor) {
    return actor && actor.id === DATA.DEMON.id;
  }

  function isHero(actor) {
    return actor && Object.prototype.hasOwnProperty.call(DATA.HEROES, actor.id);
  }

  function requireActive(state, expectedId = null) {
    const actor = getActiveActor(state);
    if (!actor || actor.alive === false) return null;
    if (expectedId && actor.id !== expectedId) return null;
    return actor;
  }

  function requireDemonResource(state, cost) {
    const actor = requireActive(state, DATA.DEMON.id);
    if (!actor) return null;
    if (actor.resource < cost) {
      invalid(state, `DEMON needs ${cost} MANA.`);
      return null;
    }
    return actor;
  }

  function moveActor(state, actor, nodeId, cost = 0) {
    const target = getNode(state, nodeId);
    if (!target) return invalid(state, `Unknown node ${nodeId}.`);
    const reachable = getReachableNodesFor(state, actor, actor.moveRemaining);
    if (!reachable.includes(nodeId)) {
      return invalid(state, `${actor.code} cannot reach ${nodeId}.`);
    }
    if (isDemon(actor) && actor.resource < cost) {
      return invalid(state, `DEMON needs ${cost} MANA.`);
    }
    const current = getNode(state, actor.nodeId);
    const actualDistance = getDistanceToNode(
      state,
      actor,
      nodeId,
      actor.moveRemaining
    );
    actor.nodeId = nodeId;
    actor.moveRemaining -= actualDistance;
    if (isDemon(actor)) actor.resource -= cost;
    addLog(state, `${actor.code} moved ${current.id} → ${nodeId}.`);
    if (isDemon(actor) && nodeId === "home_1") {
      const defenders = Object.values(state.heroes).filter(
        (hero) => hero.alive && hero.nodeId === "home_1"
      );
      if (!defenders.length) {
        state.gameOver = "DEMON";
        addLog(state, "DEMON breached HOME.");
      }
    }
    return state;
  }

  function resolveAttack(state, actor, target, random) {
    if (!actor || !target || target.alive === false) {
      return invalid(state, "No valid target.");
    }
    if (actor.nodeId !== target.nodeId) {
      return invalid(state, "Target is not at this node.");
    }
    if (isHero(actor) && isHero(target)) {
      return invalid(state, "Heroes cannot attack each other.");
    }
    if (isDemon(actor) && !isHero(target)) {
      return invalid(state, "DEMON can only attack a hero.");
    }
    if (isHero(actor) && isDemon(target) === false && target.id.startsWith("MONSTER_") === false) {
      return invalid(state, "Hero target is not an enemy.");
    }

    const attackCost = isDemon(actor) ? 2 : 1;
    const burn = resolveBurn(actor, attackCost);
    const diceResult = rollDieDetails(actor.dieSpec, random);
    const dice = diceResult.total;
    const pureDamage = scaledBigInt(actor.permaPower, burn.multiplier);
    const damage = BigInt(dice) + pureDamage;
    emit(state, "DICE_ROLL", {
      actorId: actor.id,
      targetId: target.id,
      rolls: diceResult.rolls,
      bonus: diceResult.bonus,
      total: dice,
      pureDamage: pureDamage.toString()
    });
    if (burn.fizzled) {
      emit(state, "BURN_FIZZLE", {
        actorId: actor.id,
        ratio: burn.multiplier
      });
    }
    let executed = false;

    if (
      actor.id === "GAMMA" &&
      target.id !== DATA.DEMON.id &&
      actor.power * 2n < target.power
    ) {
      target.power = 0n;
      executed = true;
      actor.power *= 2n;
      actor.permaPower *= 2n;
      addLog(state, `GAMMA EXECUTED ${target.code}; power doubled.`);
    } else {
      target.power = target.power > damage ? target.power - damage : 0n;
      addLog(
        state,
        `${actor.code} hit ${target.code} for ${formatBig(damage)} (${dice} dice + ${formatBig(pureDamage)} pure${burn.fizzled ? ", FIZZLE" : ""}).`
      );
    }

    if (target.power === 0n) {
      target.alive = false;
      if (target.id === DATA.DEMON.id) {
        state.gameOver = "HEROES";
        addLog(state, "DEMON defeated — HEROES WIN.");
      } else if (target.id.startsWith("MONSTER_")) {
        delete state.monsters[target.id];
        actor.gold += target.goldReward;
        if (!executed) actor.permaPower += target.permaReward;
        addLog(state, `${actor.code} cleared ${target.code}; +${target.goldReward} gold.`);
      } else {
        addLog(state, `${target.code} fell.`);
        if (!Object.values(state.heroes).some((hero) => hero.alive)) {
          state.gameOver = "DEMON";
          addLog(state, "No heroes remain — DEMON WINS.");
        }
      }
    }
    return state;
  }

  function rollWeighted(outcomes, random) {
    const total = outcomes.reduce((sum, outcome) => sum + outcome.weight, 0);
    let roll = random() * total;
    for (const outcome of outcomes) {
      roll -= outcome.weight;
      if (roll < 0) return outcome;
    }
    return outcomes[outcomes.length - 1];
  }

  function spinWheel(state, actor, random) {
    if (!isHero(actor)) return invalid(state, "Only a hero can spin.");
    if (getNode(state, actor.nodeId).type !== "wheel") {
      return invalid(state, "Wheel is not at this node.");
    }
    const outcome = rollWeighted(DATA.WHEEL_OUTCOMES, random);
    emit(state, "WHEEL_OUTCOME", {
      actorId: actor.id,
      outcomeId: outcome.id,
      label: outcome.label
    });
    if (outcome.id === "GOLD") {
      actor.gold += 8;
      addLog(state, `${actor.code} spun GOLD (+8).`);
    } else if (outcome.id === "AMBUSH") {
      const id = `MONSTER_${state.nextMonsterId}`;
      state.nextMonsterId += 1;
      state.monsters[id] = createMonster("PULSE", actor.nodeId, id);
      addLog(state, `${actor.code} spun AMBUSH; PULSE appeared.`);
    } else {
      actor.power = 0n;
      actor.alive = false;
      addLog(state, `${actor.code} spun DEATH.`);
      if (!Object.values(state.heroes).some((hero) => hero.alive)) {
        state.gameOver = "DEMON";
      }
    }
    return state;
  }

  function summon(state, actor, typeId, nodeId) {
    const template = DATA.MONSTERS[typeId];
    if (!template) return invalid(state, `Unknown monster ${typeId}.`);
    if (!getNode(state, nodeId)) return invalid(state, `Unknown node ${nodeId}.`);
    if (actor.resource < template.summonCost) {
      return invalid(state, `DEMON needs ${template.summonCost} MANA.`);
    }
    const id = `MONSTER_${state.nextMonsterId}`;
    state.nextMonsterId += 1;
    state.monsters[id] = createMonster(typeId, nodeId, id);
    actor.resource -= template.summonCost;
    addLog(state, `DEMON summoned ${template.code} at ${nodeId}.`);
    return state;
  }

  function buyDoomsday(state, actor, itemId) {
    const item = DATA.DOOMSDAY_ITEMS[itemId];
    if (!item) return invalid(state, `Unknown item ${itemId}.`);
    if (!isHero(actor)) return invalid(state, "Only a hero can buy VOID.");
    if (actor.nodeId !== "home_1") return invalid(state, "VOID is only bought at HOME.");
    if (actor.gold < item.goldCost) return invalid(state, `VOID needs ${item.goldCost} gold.`);
    if (state.doomsday.armed) return invalid(state, "VOID is already armed.");
    actor.gold -= item.goldCost;
    state.doomsday.armed = true;
    state.doomsday.ownerId = actor.id;
    state.doomsday.itemId = item.id;
    emit(state, "DOOMSDAY_ARMED", {
      actorId: actor.id,
      zoneId: "home_1"
    });
    addLog(state, `${actor.code} bought and armed VOID.`);
    return state;
  }

  function useDoomsday(state, actor) {
    const item = DATA.DOOMSDAY_ITEMS[state.doomsday.itemId];
    if (!state.doomsday.armed || state.doomsday.used) {
      return invalid(state, "VOID is not armed.");
    }
    if (state.doomsday.ownerId !== actor.id) {
      return invalid(state, "Only the owner can trigger VOID.");
    }
    if (actor.resource < item.resourceCost) {
      return invalid(state, `VOID needs ${item.resourceCost} ${actor.resourceType}.`);
    }
    actor.resource -= item.resourceCost;
    state.doomsday.used = true;
    Object.values(state.heroes).forEach((hero) => {
      hero.power = 0n;
      hero.alive = false;
    });
    state.monsters = {};
    state.gameOver = "DEMON";
    emit(state, "DOOMSDAY_TRIGGERED", {
      actorId: actor.id
    });
    addLog(state, "VOID triggered — all non-DEMON units erased.");
    return state;
  }

  function executeStep(state, action, random = Math.random) {
    if (state.gameOver) return state;
    if (!action || !action.type) return invalid(state, "Missing action.");
    const actor = getActiveActor(state);
    if (!actor) return invalid(state, "No active actor.");

    if (action.type === "MOVE") {
      if (isDemon(actor)) {
        if (actor.resource < 1) return invalid(state, "DEMON needs 1 MANA.");
        return moveActor(state, actor, action.nodeId, 1);
      }
      return moveActor(state, actor, action.nodeId, 0);
    }
    if (action.type === "MOVE_MONSTER") {
      const demon = requireActive(state, DATA.DEMON.id);
      if (!demon) return invalid(state, "Only DEMON can move monsters.");
      const monster = state.monsters[action.monsterId];
      if (!monster) return invalid(state, `Unknown monster ${action.monsterId}.`);
      if (demon.resource < 1) return invalid(state, "DEMON needs 1 MANA.");
      const target = getNode(state, action.nodeId);
      if (!target) return invalid(state, `Unknown node ${action.nodeId}.`);
      const reachable = getReachableNodesFor(state, monster, monster.moveRemaining);
      if (!reachable.includes(action.nodeId)) {
        return invalid(state, `${monster.code} cannot reach ${action.nodeId}.`);
      }
      const distance = getDistanceToNode(
        state,
        monster,
        action.nodeId,
        monster.moveRemaining
      );
      monster.nodeId = action.nodeId;
      monster.moveRemaining -= distance;
      demon.resource -= 1;
      addLog(state, `DEMON moved ${monster.code} to ${action.nodeId}.`);
      return state;
    }
    if (action.type === "ATTACK") {
      const target = getActorById(state, action.targetId);
      return resolveAttack(state, actor, target, random);
    }
    if (action.type === "SPIN_WHEEL") {
      return spinWheel(state, actor, random);
    }
    if (action.type === "SUMMON") {
      const demon = requireActive(state, DATA.DEMON.id);
      if (!demon) return invalid(state, "Only DEMON can summon.");
      return summon(state, demon, action.monsterId, action.nodeId);
    }
    if (action.type === "BUY_DOOMSDAY") {
      return buyDoomsday(state, actor, action.itemId);
    }
    if (action.type === "USE_DOOMSDAY") {
      if (!isHero(actor)) return invalid(state, "Only a hero can trigger VOID.");
      return useDoomsday(state, actor);
    }
    if (action.type === "END_TURN") {
      state.turnIndex += 1;
      if (state.turnIndex >= state.turnQueue.length) {
        state.round += 1;
        startRound(state, random);
      } else {
        addLog(state, `${getActiveActor(state).code}'s turn.`);
      }
      return state;
    }
    return invalid(state, `Unknown action ${action.type}.`);
  }

  function step(state, action, random = Math.random) {
    state._presentationEvents = [];
    const nextState = executeStep(state, action, random);
    const events = state._presentationEvents.slice();
    delete state._presentationEvents;
    return { nextState, events };
  }

  globalThis.HV_ENGINE = Object.freeze({
    computePowerScore,
    formatBig,
    resolveBurn,
    rollDie,
    rollDieDetails,
    createInitialState,
    startRound,
    getActiveActor,
    getActorById,
    getActorsAtNode,
    getReachableNodes,
    step
  });
})();
