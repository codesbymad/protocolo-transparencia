
export const MAZE_BLOCK = Object.freeze({
    INVALID_MAZE: "invalidMaze",
    INVALID_NODE: "invalidNode",
    INVALID_CONNECTION: "invalidConnection",
    UNKNOWN_NODE: "unknownNode",
    INVALID_PATH: "invalidPath",
    INVALID_DISTANCE: "invalidDistance",
});

const MIN_ZONE_ORDER = 1;
const MAX_ZONE_ORDER = 5;

function isValidPosition(value) {
    return Number.isInteger(value) && value >= 0;
}

function validateNode(node) {
    if (!node || typeof node !== "object" || Array.isArray(node)) {
        throw new Error("Cada casa precisa ser um objeto.");
    }

    if (typeof node.id !== "string" || node.id.trim() === "") {
        throw new Error("Toda casa precisa ter um id válido.");
    }

    if (!isValidPosition(node.row) || !isValidPosition(node.col)) {
        throw new Error(`Posição inválida na casa ${node.id}.`);
    }

    if (
        node.zoneOrder !== undefined &&
        node.zoneOrder !== null &&
        (!Number.isInteger(node.zoneOrder) ||
            node.zoneOrder < MIN_ZONE_ORDER ||
            node.zoneOrder > MAX_ZONE_ORDER)
    ) {
        throw new Error(`Zona inválida na casa ${node.id}.`);
    }
}

function connectionKey(firstId, secondId) {
    return JSON.stringify([firstId, secondId].sort());
}

export function createMaze({ nodes = [], connections = [] } = {}) {
    if (!Array.isArray(nodes) || !Array.isArray(connections)) {
        throw new Error(MAZE_BLOCK.INVALID_MAZE);
    }

    const casasPorId = new Map();

    const posicoesOcupadas = new Set();

    for (const node of nodes) {
        validateNode(node);

        if (casasPorId.has(node.id)) {
            throw new Error(`Casa duplicada: ${node.id}.`);
        }

        const positionKey = `${node.row},${node.col}`;

        if (posicoesOcupadas.has(positionKey)) {
            throw new Error(
                `Posição duplicada: (${node.row}, ${node.col}).`
            );
        }

        posicoesOcupadas.add(positionKey);

        casasPorId.set(node.id, Object.freeze({ ...node }));
    }

    const adjacencias = Object.create(null);

    for (const id of casasPorId.keys()) {
        adjacencias[id] = [];
    }

    const conexoesRegistradas = new Set();
    const conexoes = [];

    for (const connection of connections) {
        if (
            !connection ||
            typeof connection.from !== "string" ||
            typeof connection.to !== "string"
        ) {
            throw new Error(MAZE_BLOCK.INVALID_CONNECTION);
        }

        const { from, to } = connection;

        if (from === to) {
            throw new Error("Uma casa não pode se conectar a ela mesma.");
        }

        if (!casasPorId.has(from) || !casasPorId.has(to)) {
            throw new Error(
                `Conexão inválida entre ${from} e ${to}: casa inexistente.`
            );
        }

        const key = connectionKey(from, to);

        if (conexoesRegistradas.has(key)) {
            throw new Error(`Conexão duplicada entre ${from} e ${to}.`);
        }

        conexoesRegistradas.add(key);

        adjacencias[from].push(to);
        adjacencias[to].push(from);

        conexoes.push(Object.freeze({ from, to }));
    }

    for (const id of Object.keys(adjacencias)) {
        Object.freeze(adjacencias[id]);
    }

    return Object.freeze({
        nodes: Object.freeze([...casasPorId.values()]),
        connections: Object.freeze(conexoes),
        adjacency: Object.freeze(adjacencias),
    });
}

export function getMazeNode(maze, nodeId) {
    if (!maze || !maze.adjacency) return null;

    return maze.nodes.find((node) => node.id === nodeId) || null;
}

export function getMazeNodeAtPosition(maze, row, col) {
    if (!maze || !Array.isArray(maze.nodes)) return null;

    return maze.nodes.find(
        (node) => node.row === row && node.col === col
    ) || null;
}

export function getAdjacentNodes(maze, nodeId) {
    const node = getMazeNode(maze, nodeId);

    if (!node) return [];

    return maze.adjacency[nodeId].map(
        (adjacentId) => getMazeNode(maze, adjacentId)
    );
}

export function areConnected(maze, firstId, secondId) {
    if (!getMazeNode(maze, firstId) || !getMazeNode(maze, secondId)) {
        return false;
    }

    return maze.adjacency[firstId].includes(secondId);
}

export function isJunction(maze, nodeId) {
    const node = getMazeNode(maze, nodeId);

    if (!node) return false;

    return maze.adjacency[nodeId].length >= 3;
}

export function isDeadEnd(maze, nodeId) {
    const node = getMazeNode(maze, nodeId);

    if (!node) return false;

    return maze.adjacency[nodeId].length === 1;
}

export function validatePath(maze, path) {
    if (!maze || !Array.isArray(path) || path.length === 0) {
        return {
            valid: false,
            reason: MAZE_BLOCK.INVALID_PATH,
            index: -1,
        };
    }

    for (let i = 0; i < path.length; i++) {
        if (!getMazeNode(maze, path[i])) {
            return {
                valid: false,
                reason: MAZE_BLOCK.UNKNOWN_NODE,
                index: i,
            };
        }
    }

    for (let i = 0; i < path.length - 1; i++) {
        if (!areConnected(maze, path[i], path[i + 1])) {
            return {
                valid: false,
                reason: MAZE_BLOCK.INVALID_PATH,
                index: i,
            };
        }
    }

    return {
        valid: true,
        reason: null,
        index: -1,
    };
}

export function getReachableNodes(
    maze,
    startId,
    maxSteps,
    { canEnter = () => true } = {}
) {
    if (!Number.isInteger(maxSteps) || maxSteps < 1) {
        throw new Error(MAZE_BLOCK.INVALID_DISTANCE);
    }

    if (!getMazeNode(maze, startId)) {
        throw new Error(MAZE_BLOCK.UNKNOWN_NODE);
    }

    if (typeof canEnter !== "function") {
        throw new Error("canEnter precisa ser uma função.");
    }

    const fila = [{
        nodeId: startId,
        steps: 0,
        path: [startId],
    }];

    const menoresDistancias = new Map([[startId, 0]]);
    const alcancaveis = [];

    while (fila.length > 0) {
        const atual = fila.shift();

        if (atual.steps >= maxSteps) continue;

        const vizinhos = maze.adjacency[atual.nodeId];

        for (const vizinhoId of vizinhos) {
            const proximo = getMazeNode(maze, vizinhoId);

            if (!canEnter(proximo)) continue;

            const novosPassos = atual.steps + 1;
            const menorDistancia = menoresDistancias.get(vizinhoId);

            if (
                menorDistancia !== undefined &&
                menorDistancia <= novosPassos
            ) {
                continue;
            }

            const novoCaminho = [...atual.path, vizinhoId];

            menoresDistancias.set(vizinhoId, novosPassos);

            const resultado = {
                node: proximo,
                steps: novosPassos,
                path: novoCaminho,
            };

            alcancaveis.push(resultado);

            fila.push({
                nodeId: vizinhoId,
                steps: novosPassos,
                path: novoCaminho,
            });
        }
    }

    return alcancaveis;
}
