#!/usr/bin/env node
const fs = require("fs");
const vm = require("vm");

function loadScript(context, path) {
  vm.runInContext(fs.readFileSync(path, "utf8"), context, { filename: path });
}

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function runMatch(seed = 1, maxRounds = 80) {
  const random = seededRandom(seed);
  const context = vm.createContext({
    console,
    BigInt,
    Map,
    Set,
    Object,
    Array,
    Math: Object.assign(Object.create(Math), { random })
  });
  context.globalThis = context;
  loadScript(context, "./data.js");
  loadScript(context, "./engine.js");
  loadScript(context, "./bots.js");

  const ENGINE = context.HV_ENGINE;
  const BOTS = context.HV_BOTS;
  let state = ENGINE.createInitialState();
  let fizzleCount = 0;
  let attackCount = 0;
  let peakPowerScore = 0n;
  let demonThreatRound = null;
  let doomsdayDispersion = false;
  let actionCount = 0;
  let actionLimitReached = false;

  const assert = (condition, message) => {
    if (!condition) throw new Error(`Seed ${seed}: ${message}`);
  };

  while (!state.gameOver && state.round <= maxRounds && actionCount < 500) {
    actionCount += 1;
    const actor = ENGINE.getActiveActor(state);
    assert(actor && actor.alive !== false, "dead actor became active");
    assert(actor.resource >= 0, "negative resource");
    assert(state.turnQueue[state.turnQueue.length - 1] === "DEMON",
      "turn queue does not end with Demon");

    const actions = BOTS.legalActions(state, actor.id);
    const action = BOTS.chooseAction(state, actor.id, actions);
    const beforeResource = actor.resource;
    const result = ENGINE.step(state, action, random);
    state = result.nextState;

    if (action.type === "ATTACK") {
      attackCount += 1;
      if (result.events.some((event) => event.type === "BURN_FIZZLE")) fizzleCount += 1;
    }
    if (state.doomsday.armed && state.doomsday.used) doomsdayDispersion = true;
    if (!demonThreatRound && state.demon.nodeId !== "demon_1") {
      demonThreatRound = state.round;
    }
    Object.values(state.heroes).forEach((hero) => {
      assert(hero.resource >= 0, "hero resource became negative");
      peakPowerScore = peakPowerScore > ENGINE.computePowerScore(hero)
        ? peakPowerScore
        : ENGINE.computePowerScore(hero);
    });
    assert(state.demon.resource >= 0, "Demon resource became negative");
    assert(BigInt(state.demon.power).toString() !== "", "BigInt conversion failed");
    assert(actor.resource <= actor.resourceMax || action.type === "END_TURN",
      "resource exceeded maximum");
    if (action.type === "ATTACK") assert(actor.resource <= beforeResource, "attack added resource");
  }
  actionLimitReached = actionCount >= 500 && !state.gameOver;

  return {
    seed,
    rounds: state.round,
    gameOver: state.gameOver,
    demonThreatRound,
    fizzleRate: attackCount ? fizzleCount / attackCount : 0,
    peakPowerScore: peakPowerScore.toString(),
    doomsdayDispersion,
    actionLimitReached
  };
}

if (require.main === module) {
  const seeds = process.argv.slice(2).map(Number).filter(Number.isFinite);
  const selected = seeds.length ? seeds : [1, 2, 3, 4, 5];
  const reports = selected.map((seed) => runMatch(seed));
  console.log(JSON.stringify(reports, null, 2));
}

module.exports = { runMatch, seededRandom };
