
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { adaptLogicalMaze } from "./mazeAdapter.js";
import { getAdjacentNodes, areConnected } from "./maze.js";

const data = JSON.parse(
    await readFile(
        new URL("../assets/data/logical-maze.json", import.meta.url),
        "utf8"
    )
);

const maze = adaptLogicalMaze(data);

test("labirinto real: 288 casas carregadas", () => {
    assert.equal(maze.nodes.length, 288);
});

test("labirinto real: 276 conexões normais", () => {
    assert.equal(data.connections.length, 276);
});

test("labirinto real: 3 conexões especiais", () => {
    assert.equal(maze.specialConnections.length, 3);
});

test("labirinto real: 279 conexões no motor", () => {
    assert.equal(maze.connections.length, 279);
});

test("SPAWN: identificador correto", () => {
    assert.equal(maze.spawnId, "H00287");
    assert.ok(maze.nodes.some((node) => node.id === maze.spawnId));
});

test("SPAWN: três acessos disponíveis", () => {
    const adjacent = getAdjacentNodes(maze, maze.spawnId);

    assert.equal(adjacent.length, 3);

    const destinations = adjacent.map((node) => node.id);

    assert.deepEqual(
        [...destinations].sort(),
        ["H00019", "H00025", "H00027"]
    );
});

test("SPAWN: conexões especiais preservadas", () => {
    for (const connection of maze.specialConnections) {
        assert.equal(connection.from, maze.spawnId);
        assert.equal(connection.requires_validation, false);

        assert.ok(
            areConnected(maze, connection.from, connection.to),
            `Conexão especial ausente: ${connection.from} -> ${connection.to}`
        );
    }
});

test("coordenadas visuais preservadas", () => {
    for (const house of data.houses) {
        const node = maze.nodes.find((item) => item.id === house.id);

        assert.ok(node);
        assert.equal(node.x, house.x);
        assert.equal(node.y, house.y);
    }
});

test("posições lógicas são únicas", () => {
    const positions = maze.nodes.map(
        (node) => `${node.row}:${node.col}`
    );

    assert.equal(new Set(positions).size, maze.nodes.length);
});

test("todas as casas possuem posições lógicas válidas", () => {
    for (const node of maze.nodes) {
        assert.ok(Number.isInteger(node.row));
        assert.ok(Number.isInteger(node.col));
        assert.ok(node.row >= 0);
        assert.ok(node.col >= 0);
    }
});

test("todas as conexões apontam para casas existentes", () => {
    const ids = new Set(maze.nodes.map((node) => node.id));

    for (const connection of maze.connections) {
        assert.ok(ids.has(connection.from));
        assert.ok(ids.has(connection.to));
    }
});

test("12 entradas associadas a casas existentes", () => {
    assert.equal(maze.entrances.length, 12);

    for (const entrance of maze.entrances) {
        assert.ok(
            maze.nodes.some((node) => node.id === entrance.houseId)
        );
    }
});

test("estado geométrico não é declarado validado indevidamente", () => {
    assert.notEqual(maze.geometryStatus, "validated");
    assert.equal(maze.requiresGeometryValidation, true);
});
