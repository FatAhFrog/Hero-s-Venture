(() => {
  const HEROES = {
    hallsworth: {
      id: "hallsworth",
      name: "Hallsworth",
      title: "THE KNIGHT",
      role: "Knight",
      power: 10,
      permaPower: 4,
      speed: 1,
      description: "Steady and dependable. A strong guardian for the first expedition."
    },
    churuk: {
      id: "churuk",
      name: "Churuk",
      title: "THE ORC ROGUE",
      role: "Orc Rogue",
      power: 10,
      permaPower: 5,
      speed: 1,
      description: "Fast, fearless, and ready to strike from the forest shadows."
    },
    elandis: {
      id: "elandis",
      name: "Elandis",
      title: "THE ELVIN WIZARD",
      role: "Elvin Wizard",
      power: 10,
      permaPower: 6,
      speed: 1,
      description: "A precise wielder of ancient forest magic and pure damage."
    }
  };

  const DEMON = {
    id: "dragon",
    name: "The Dragon",
    title: "THE FIRST DEMON",
    role: "Demon",
    power: 300,
    permaPower: 10,
    speed: 1
  };

  const MONSTERS = {
    goblin: {
      id: "goblin",
      name: "Goblin",
      title: "THE GOBLIN",
      role: "Monster",
      power: 15,
      permaPower: 2,
      speed: 1,
      dormant: false
    },
    skeleton: {
      id: "skeleton",
      name: "Skeleton",
      title: "THE SKELETON",
      role: "Monster",
      power: 30,
      permaPower: 3,
      speed: 1,
      dormant: true
    }
  };

  const BOARD = [
    { id: "r1c1", row: 1, col: 1, label: "GROUP HOME", kind: "home", nodeId: "home" },
    { id: "r1c2", row: 1, col: 2, label: "FOREST", kind: "forest" },
    { id: "r1c3", row: 1, col: 3, label: "FOREST", kind: "forest" },
    { id: "r1c4", row: 1, col: 4, label: "FOREST", kind: "forest" },
    { id: "r1c5", row: 1, col: 5, label: "DEMON SPAWN", kind: "danger", nodeId: "demon_spawn" },
    { id: "r2c1", row: 2, col: 1, label: "FOREST", kind: "forest" },
    { id: "r2c2", row: 2, col: 2, label: "FOREST", kind: "forest" },
    { id: "r2c3", row: 2, col: 3, label: "CASINO", kind: "special", nodeId: "casino_entrance" },
    { id: "r2c4", row: 2, col: 4, label: "FOREST", kind: "forest" },
    { id: "r2c5", row: 2, col: 5, label: "MONSTER START 1", kind: "danger", monsterStart: true },
    { id: "r3c1", row: 3, col: 1, label: "FOREST", kind: "forest" },
    { id: "r3c2", row: 3, col: 2, label: "FOREST", kind: "forest" },
    { id: "r3c3", row: 3, col: 3, label: "FOREST", kind: "forest" },
    { id: "r3c4", row: 3, col: 4, label: "FOREST", kind: "forest" },
    { id: "r3c5", row: 3, col: 5, label: "FOREST", kind: "forest" },
    { id: "r4c1", row: 4, col: 1, label: "FOREST", kind: "forest" },
    { id: "r4c2", row: 4, col: 2, label: "THE VOID", kind: "danger", nodeId: "void_entrance" },
    { id: "r4c3", row: 4, col: 3, label: "FOREST", kind: "forest" },
    { id: "r4c4", row: 4, col: 4, label: "FOREST", kind: "forest" },
    { id: "r4c5", row: 4, col: 5, label: "FOREST", kind: "forest" }
  ];

  const VOID_BOARD = [
    { id: "void_r1c1", row: 1, col: 1, label: "", kind: "void" },
    { id: "void_r1c2", row: 1, col: 2, label: "", kind: "void" },
    { id: "void_r1c3", row: 1, col: 3, label: "FOR FIGHTS: MY ROLLER", kind: "special" },
    { id: "void_r1c4", row: 1, col: 4, label: "", kind: "void" },
    { id: "void_r1c5", row: 1, col: 5, label: "", kind: "void" },
    { id: "void_r2c1", row: 2, col: 1, label: "", kind: "void" },
    { id: "void_r2c2", row: 2, col: 2, label: "", kind: "void" },
    { id: "void_r2c3", row: 2, col: 3, label: "", kind: "void" },
    { id: "void_r2c4", row: 2, col: 4, label: "", kind: "void" },
    { id: "void_r2c5", row: 2, col: 5, label: "START 2", kind: "special", nodeId: "void_start" },
    { id: "void_r3c1", row: 3, col: 1, label: "MONSTER START 2", kind: "danger", monsterStart: true },
    { id: "void_r3c2", row: 3, col: 2, label: "THE WHEEL", kind: "special", nodeId: "wheel" },
    { id: "void_r3c3", row: 3, col: 3, label: "", kind: "void" },
    { id: "void_r3c4", row: 3, col: 4, label: "CASINO", kind: "special", nodeId: "casino_entrance" },
    { id: "void_r3c5", row: 3, col: 5, label: "", kind: "void" }
  ];

  const CASINO_BOARD = [
    { id: "casino_r1c1", row: 1, col: 1, label: "EXIT/ENTER", kind: "special", nodeId: "casino_exit" },
    { id: "casino_r1c2", row: 1, col: 2, label: "", kind: "casino" },
    { id: "casino_r1c3", row: 1, col: 3, label: "FOR FIGHTS: MY ROLLER", kind: "special" },
    { id: "casino_r1c4", row: 1, col: 4, label: "", kind: "casino" },
    { id: "casino_r1c5", row: 1, col: 5, label: "DEMON SPAWN", kind: "danger", nodeId: "demon_spawn" },
    { id: "casino_r2c1", row: 2, col: 1, label: "", kind: "casino" },
    { id: "casino_r2c2", row: 2, col: 2, label: "", kind: "casino" },
    { id: "casino_r2c3", row: 2, col: 3, label: "", kind: "casino" },
    { id: "casino_r2c4", row: 2, col: 4, label: "", kind: "casino" },
    { id: "casino_r2c5", row: 2, col: 5, label: "", kind: "casino" },
    { id: "casino_r3c1", row: 3, col: 1, label: "MONSTER START 3", kind: "danger", monsterStart: true },
    { id: "casino_r3c2", row: 3, col: 2, label: "", kind: "casino" },
    { id: "casino_r3c3", row: 3, col: 3, label: "START 3", kind: "special", nodeId: "casino_start" },
    { id: "casino_r3c4", row: 3, col: 4, label: "CASINO", kind: "special", nodeId: "casino" },
    { id: "casino_r3c5", row: 3, col: 5, label: "", kind: "casino" }
  ];

  const neighbors = {};
  BOARD.forEach((tile) => {
    neighbors[tile.id] = BOARD
      .filter((candidate) =>
        Math.abs(candidate.row - tile.row) + Math.abs(candidate.col - tile.col) === 1
      )
      .map((candidate) => candidate.id);
  });

  const voidNeighbors = {};
  VOID_BOARD.forEach((tile) => {
    voidNeighbors[tile.id] = VOID_BOARD
      .filter((candidate) =>
        Math.abs(candidate.row - tile.row) + Math.abs(candidate.col - tile.col) === 1
      )
      .map((candidate) => candidate.id);
  });

  const casinoNeighbors = {};
  CASINO_BOARD.forEach((tile) => {
    casinoNeighbors[tile.id] = CASINO_BOARD
      .filter((candidate) =>
        Math.abs(candidate.row - tile.row) + Math.abs(candidate.col - tile.col) === 1
      )
      .map((candidate) => candidate.id);
  });

  globalThis.HV_DATA = Object.freeze({
    HEROES,
    DEMON,
    MONSTERS,
    BOARD,
    VOID_BOARD,
    CASINO_BOARD,
    neighbors,
    voidNeighbors,
    casinoNeighbors,
    BOARDS: {
      pleasure: BOARD,
      void: VOID_BOARD,
      casino: CASINO_BOARD
    }
  });
})();
