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

  const BOARD = [
    { id: "r1c1", row: 1, col: 1, label: "GROUP HOME", kind: "home", nodeId: "home" },
    { id: "r1c2", row: 1, col: 2, label: "FOREST", kind: "forest" },
    { id: "r1c3", row: 1, col: 3, label: "FOREST", kind: "forest" },
    { id: "r1c4", row: 1, col: 4, label: "FOREST", kind: "forest" },
    { id: "r1c5", row: 1, col: 5, label: "DEMON SPAWN", kind: "danger", nodeId: "demon_spawn" },
    { id: "r2c1", row: 2, col: 1, label: "START 1", kind: "special" },
    { id: "r2c2", row: 2, col: 2, label: "FOREST", kind: "forest" },
    { id: "r2c3", row: 2, col: 3, label: "THE WHEEL", kind: "special" },
    { id: "r2c4", row: 2, col: 4, label: "FOREST", kind: "forest" },
    { id: "r2c5", row: 2, col: 5, label: "MONSTER START 1", kind: "danger" },
    { id: "r3c1", row: 3, col: 1, label: "FOREST", kind: "forest" },
    { id: "r3c2", row: 3, col: 2, label: "FOREST", kind: "forest" },
    { id: "r3c3", row: 3, col: 3, label: "THE VOID", kind: "danger" },
    { id: "r3c4", row: 3, col: 4, label: "FOREST", kind: "forest" },
    { id: "r3c5", row: 3, col: 5, label: "FOREST", kind: "forest" },
    { id: "r4c1", row: 4, col: 1, label: "FOREST", kind: "forest" },
    { id: "r4c2", row: 4, col: 2, label: "FOREST", kind: "forest" },
    { id: "r4c3", row: 4, col: 3, label: "FOREST", kind: "forest" },
    { id: "r4c4", row: 4, col: 4, label: "FOREST", kind: "forest" },
    { id: "r4c5", row: 4, col: 5, label: "FOREST", kind: "forest" }
  ];

  const neighbors = {};
  BOARD.forEach((tile) => {
    neighbors[tile.id] = BOARD
      .filter((candidate) =>
        Math.abs(candidate.row - tile.row) + Math.abs(candidate.col - tile.col) === 1
      )
      .map((candidate) => candidate.id);
  });

  globalThis.HV_DATA = Object.freeze({
    HEROES,
    DEMON,
    BOARD,
    neighbors
  });
})();
