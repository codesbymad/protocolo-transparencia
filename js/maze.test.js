
import {
    MAZE_BLOCK,
    createMaze,
    getMazeNode,
    getMazeNodeAtPosition,
    getAdjacentNodes,
    areConnected,
    isJunction,
    isDeadEnd,
    validatePath,
    getReachableNodes,
} from "./maze.js";

let failures = 0;

function check(label, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected);

    if (!ok) failures++;

    console.log(
        `${ok ? "OK    " : "FALHOU"} ${label}`,
        ok ? "" : `-> recebido ${JSON.stringify(actual)}, esperado ${JSON.stringify(expected)}`
    );
}

function checkThrows(label, fn) {
    let threw = false;

    try {
        fn();
    } catch (error) {
        threw = true;
    }

    if (!threw) failures++;

    console.log(`${threw ? "OK    " : "FALHOU"} ${label}`);
}

const maze = createMaze({
    nodes: [
        { id: "A", row: 0, col: 0, zoneOrder: 1 },
        { id: "B", row: 0, col: 1, zoneOrder: 1 },
        { id: "C", row: 1, col: 1, zoneOrder: 1 },
        { id: "D", row: 0, col: 2, zoneOrder: 2 },
        { id: "E", row: 0, col: 3, zoneOrder: 2 },
        { id: "F", row: 1, col: 2, zoneOrder: 2 },
    ],
    connections: [
        { from: "A", to: "B" },
        { from: "B", to: "C" },
        { from: "B", to: "D" },
        { from: "D", to: "E" },
        { from: "D", to: "F" },
    ],
});

check("quantidade de casas", maze.nodes.length, 6);
check("quantidade de conexões", maze.connections.length, 5);
check("casas congeladas", Object.isFrozen(maze.nodes), true);
check("conexões congeladas", Object.isFrozen(maze.connections), true);

check("buscar casa A", getMazeNode(maze, "A").id, "A");
check("casa inexistente", getMazeNode(maze, "Z"), null);
check("buscar posição (1, 1)", getMazeNodeAtPosition(maze, 1, 1).id, "C");
check("posição inexistente", getMazeNodeAtPosition(maze, 9, 9), null);

check("vizinhos de B", getAdjacentNodes(maze, "B").map((n) => n.id), ["A", "C", "D"]);
check("vizinhos de E", getAdjacentNodes(maze, "E").map((n) => n.id), ["D"]);
check("vizinhos de casa inexistente", getAdjacentNodes(maze, "Z"), []);

check("A e B conectadas", areConnected(maze, "A", "B"), true);
check("B e A são bidirecionais", areConnected(maze, "B", "A"), true);
check("A e D não conectadas", areConnected(maze, "A", "D"), false);
check("casa inexistente não conecta", areConnected(maze, "A", "Z"), false);

check("B é bifurcação", isJunction(maze, "B"), true);
check("D é bifurcação", isJunction(maze, "D"), true);
check("A não é bifurcação", isJunction(maze, "A"), false);
check("E é beco sem saída", isDeadEnd(maze, "E"), true);
check("A é beco sem saída", isDeadEnd(maze, "A"), true);
check("B não é beco sem saída", isDeadEnd(maze, "B"), false);
check("casa inexistente não é beco", isDeadEnd(maze, "Z"), false);

check("caminho A-B-D-E", validatePath(maze, ["A", "B", "D", "E"]), {
    valid: true,
    reason: null,
    index: -1,
});

check("caminho A-B-C", validatePath(maze, ["A", "B", "C"]), {
    valid: true,
    reason: null,
    index: -1,
});

check("caminho com conexão inexistente", validatePath(maze, ["A", "D"]), {
    valid: false,
    reason: MAZE_BLOCK.INVALID_PATH,
    index: 0,
});

check("caminho com casa desconhecida", validatePath(maze, ["A", "Z"]), {
    valid: false,
    reason: MAZE_BLOCK.UNKNOWN_NODE,
    index: 1,
});

check("caminho vazio", validatePath(maze, []), {
    valid: false,
    reason: MAZE_BLOCK.INVALID_PATH,
    index: -1,
});

check(
    "uma casa de distância a partir de A",
    getReachableNodes(maze, "A", 1).map((r) => r.node.id),
    ["B"]
);

check(
    "duas casas de distância a partir de A",
    getReachableNodes(maze, "A", 2).map((r) => [r.node.id, r.steps]),
    [["B", 1], ["C", 2], ["D", 2]]
);

check(
    "três casas de distância a partir de A",
    getReachableNodes(maze, "A", 3).map((r) => [r.node.id, r.steps]),
    [["B", 1], ["C", 2], ["D", 2], ["E", 3], ["F", 3]]
);

check(
    "caminho encontrado até E",
    getReachableNodes(maze, "A", 3).find((r) => r.node.id === "E").path,
    ["A", "B", "D", "E"]
);

check(
    "não atravessa casa da Zona 2 bloqueada",
    getReachableNodes(maze, "A", 4, {
        canEnter: (node) => node.zoneOrder === 1,
    }).map((r) => r.node.id),
    ["B", "C"]
);

check(
    "pode entrar na Zona 2 quando liberada",
    getReachableNodes(maze, "A", 3, {
        canEnter: () => true,
    }).some((r) => r.node.id === "E"),
    true
);

checkThrows("sem conexão com casa inexistente", () => createMaze({
    nodes: [{ id: "A", row: 0, col: 0 }],
    connections: [{ from: "A", to: "B" }],
}));

checkThrows("casa duplicada", () => createMaze({
    nodes: [
        { id: "A", row: 0, col: 0 },
        { id: "A", row: 0, col: 1 },
    ],
}));

checkThrows("posição duplicada", () => createMaze({
    nodes: [
        { id: "A", row: 0, col: 0 },
        { id: "B", row: 0, col: 0 },
    ],
}));

checkThrows("casa sem id", () => createMaze({
    nodes: [{ row: 0, col: 0 }],
}));

check(
    "aceita id especial __proto__",
    getMazeNode(
        createMaze({
            nodes: [{ id: "__proto__", row: 0, col: 0 }],
        }),
        "__proto__"
    ).id,
    "__proto__"
);

checkThrows("posição inválida", () => createMaze({
    nodes: [{ id: "A", row: -1, col: 0 }],
}));

checkThrows("zona inexistente", () => createMaze({
    nodes: [{ id: "A", row: 0, col: 0, zoneOrder: 6 }],
}));

checkThrows("conexão duplicada", () => createMaze({
    nodes: [
        { id: "A", row: 0, col: 0 },
        { id: "B", row: 0, col: 1 },
    ],
    connections: [
        { from: "A", to: "B" },
        { from: "B", to: "A" },
    ],
}));

check(
    "identifica conexões com ids contendo separador",
    createMaze({
        nodes: [
            { id: "a|b", row: 0, col: 0 },
            { id: "c", row: 0, col: 1 },
            { id: "a", row: 1, col: 0 },
            { id: "b|c", row: 1, col: 1 },
        ],
        connections: [
            { from: "a|b", to: "c" },
            { from: "a", to: "b|c" },
        ],
    }).connections.length,
    2
);

checkThrows("conexão da casa com ela mesma", () => createMaze({
    nodes: [{ id: "A", row: 0, col: 0 }],
    connections: [{ from: "A", to: "A" }],
}));

checkThrows("distância zero", () => getReachableNodes(maze, "A", 0));
checkThrows("distância negativa", () => getReachableNodes(maze, "A", -1));
checkThrows("casa inicial inexistente", () => getReachableNodes(maze, "Z", 2));

if (failures > 0) {
    console.log(`\n${failures} teste(s) falharam.`);
    process.exitCode = 1;
} else {
    console.log("\nTodos os testes passaram.");
}
