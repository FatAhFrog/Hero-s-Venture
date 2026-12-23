(() => {
  const ZONES = {
    home: { label: "HOME", color: "#2dd4bf", edge: "#99f6e4", spriteKey: "zone_home" },
    wilds: { label: "WILD", color: "#d97706", edge: "#fbbf24", spriteKey: "zone_wilds" },
    rift: { label: "RIFT", color: "#9333ea", edge: "#c084fc", spriteKey: "zone_rift" },
    demon: { label: "DEMON", color: "#dc2626", edge: "#f87171", spriteKey: "zone_demon" }
  };

  const NODES = [
    { id: "home_1", zone: "home", x: 450, y: 500, neighbors: ["home_2", "home_3", "wilds_1", "rift_1"], type: "camp" },
    { id: "home_2", zone: "home", x: 350, y: 450, neighbors: ["home_1", "home_3", "wilds_1"], type: "shop" },
    { id: "home_3", zone: "home", x: 550, y: 450, neighbors: ["home_1", "home_2", "rift_1"], type: "safe" },
    { id: "wilds_1", zone: "wilds", x: 270, y: 350, neighbors: ["home_1", "home_2", "wilds_2", "wilds_3"], type: "combat" },
    { id: "wilds_2", zone: "wilds", x: 220, y: 230, neighbors: ["wilds_1", "wilds_3", "demon_1"], type: "combat" },
    { id: "wilds_3", zone: "wilds", x: 360, y: 250, neighbors: ["wilds_1", "wilds_2", "wilds_4", "demon_1"], type: "combat" },
    { id: "wilds_4", zone: "wilds", x: 430, y: 330, neighbors: ["wilds_3", "wilds_5", "rift_1"], type: "combat" },
    { id: "wilds_5", zone: "wilds", x: 500, y: 250, neighbors: ["wilds_4", "demon_1", "rift_2"], type: "combat" },
    { id: "rift_1", zone: "rift", x: 650, y: 350, neighbors: ["home_1", "home_3", "wilds_4", "wheel", "rift_2"], type: "combat" },
    { id: "rift_2", zone: "rift", x: 680, y: 230, neighbors: ["wilds_5", "rift_1", "rift_3", "wheel"], type: "combat" },
    { id: "rift_3", zone: "rift", x: 780, y: 160, neighbors: ["rift_2", "rift_4", "demon_1"], type: "combat" },
    { id: "rift_4", zone: "rift", x: 800, y: 300, neighbors: ["rift_3", "wheel", "demon_1"], type: "combat" },
    { id: "wheel", zone: "rift", x: 730, y: 400, neighbors: ["rift_1", "rift_2", "rift_4"], type: "wheel" },
    { id: "demon_1", zone: "demon", x: 480, y: 80, neighbors: ["wilds_2", "wilds_3", "wilds_5", "rift_3", "rift_4"], type: "spawn" }
  ];

  const HEROES = {
    ALPHA: {
      id: "ALPHA",
      code: "ALPHA",
      spriteKey: "hero_sentinel",
      portraitKey: "hero_sentinel_portrait",
      resourceType: "WILL",
      power: 28n,
      permaPower: 4n,
      resource: 8,
      resourceMax: 12,
      regen: 3,
      speed: 3,
      gold: 6,
      dieSpec: { sides: 6, count: 1, bonus: 0 },
      nodeId: "home_1"
    },
    BETA: {
      id: "BETA",
      code: "BETA",
      spriteKey: "hero_rizzard",
      portraitKey: "hero_rizzard_portrait",
      resourceType: "MANA",
      power: 22n,
      permaPower: 5n,
      resource: 10,
      resourceMax: 14,
      regen: 4,
      speed: 4,
      gold: 5,
      dieSpec: { sides: 8, count: 1, bonus: 0 },
      nodeId: "home_2"
    },
    GAMMA: {
      id: "GAMMA",
      code: "GAMMA",
      spriteKey: "hero_imposter",
      portraitKey: "hero_imposter_portrait",
      resourceType: "MANA",
      power: 16n,
      permaPower: 6n,
      resource: 9,
      resourceMax: 13,
      regen: 3,
      speed: 5,
      gold: 4,
      dieSpec: { sides: 6, count: 1, bonus: 1 },
      nodeId: "home_3"
    }
  };

  const DEMON = {
    id: "DEMON",
    code: "DEMON",
    spriteKey: "demon_ashbound",
    portraitKey: "demon_ashbound_portrait",
    resourceType: "MANA",
    power: 90n,
    permaPower: 8n,
    resource: 6,
    resourceMax: 30,
    income: 2,
    speed: 2,
    gold: 0,
    dieSpec: { sides: 8, count: 1, bonus: 1 },
    nodeId: "demon_1"
  };

  const MONSTERS = {
    ECHO: {
      typeId: "ECHO",
      code: "ECHO",
      spriteKey: "monster_echo",
      portraitKey: "monster_echo_portrait",
      power: 10n,
      permaPower: 2n,
      speed: 2,
      summonCost: 1,
      goldReward: 3,
      permaReward: 1n,
      dieSpec: { sides: 6, count: 1, bonus: 0 }
    },
    PULSE: {
      typeId: "PULSE",
      code: "PULSE",
      spriteKey: "monster_pulse",
      portraitKey: "monster_pulse_portrait",
      power: 14n,
      permaPower: 3n,
      speed: 3,
      summonCost: 2,
      goldReward: 5,
      permaReward: 1n,
      dieSpec: { sides: 6, count: 1, bonus: 1 }
    },
    VEIL: {
      typeId: "VEIL",
      code: "VEIL",
      spriteKey: "monster_veil",
      portraitKey: "monster_veil_portrait",
      power: 20n,
      permaPower: 4n,
      speed: 2,
      summonCost: 3,
      goldReward: 8,
      permaReward: 2n,
      dieSpec: { sides: 8, count: 1, bonus: 1 }
    }
  };

  const STARTER_MONSTERS = [
    { typeId: "ECHO", nodeId: "wilds_2" },
    { typeId: "PULSE", nodeId: "rift_2" }
  ];

  const WHEEL_OUTCOMES = [
    { id: "GOLD", weight: 60, label: "GOLD" },
    { id: "AMBUSH", weight: 30, label: "AMBUSH" },
    { id: "DEATH", weight: 10, label: "DEATH" }
  ];

  const DOOMSDAY_ITEMS = {
    VOID: {
      id: "VOID",
      code: "VOID",
      spriteKey: "item_void",
      portraitKey: "item_void_portrait",
      goldCost: 20,
      resourceCost: 4,
      target: "GLOBAL"
    }
  };

  globalThis.HV_DATA = Object.freeze({
    ZONES,
    NODES,
    HEROES,
    DEMON,
    MONSTERS,
    STARTER_MONSTERS,
    WHEEL_OUTCOMES,
    DOOMSDAY_ITEMS
  });
})();
