
import test from "node:test";
import assert from "node:assert/strict";

import {
    PHASE,
    STATUS,
    getState,
    resetState,
    setPhase,
    setStatus,
    setPawnPosition,
    startCombat,
    markZoneCompleted
} from "./gameState.js";

import {
    forceNextRolls,
    clearForcedRolls,
    pendingForcedRolls,
} from "./dice.js";

import {
    createMaze,
} from "./maze.js";

import {
    beginMovement,
    setInitialPosition,
    getCurrentNode,
    getMovementOptions,
    movePawn,
    skipMovement,
    applyMovementRequest,
    MOVEMENT_BLOCK,
} from "./movement.js";

import { MOVEMENT_REQUEST } from "./events.js";

function createTestMaze() {
    return createMaze({
        nodes: [
            { id: "J", row: 0, col: 0 },
            { id: "A", row: 0, col: 1 },
            { id: "B", row: 1, col: 0 },
            { id: "C", row: 1, col: 1 },
            { id: "D", row: 0, col: 2, zoneOrder: 1 },
            { id: "E", row: 0, col: 3, zoneOrder: 2 },
            { id: "P", row: 2, col: 0 },
            { id: "K", row: 3, col: 0 },
            { id: "L", row: 4, col: 0 },
            { id: "M", row: 3, col: 1 },
            { id: "N", row: 3, col: 2 },
        ],
        connections: [
            { from: "J", to: "A" },
            { from: "J", to: "B" },
            { from: "J", to: "C" },
            { from: "A", to: "D" },
            { from: "D", to: "E" },
            { from: "P", to: "K" },
            { from: "K", to: "L" },
            { from: "K", to: "M" },
            { from: "K", to: "N" },
        ],
    });
}

function createSpawnAccessTestMaze() {
    const baseMaze = createMaze({
        nodes: [
            { id: "SPAWN", row: 10, col: 10 },
            { id: "ENTRY_A", row: 9, col: 10, zoneOrder: 5 },
            { id: "ENTRY_B", row: 10, col: 11, zoneOrder: 5 },
            { id: "ENTRY_C", row: 11, col: 10, zoneOrder: 5 },
            { id: "LOCKED_A", row: 8, col: 10, zoneOrder: 5 },
        ],
        connections: [
            { from: "SPAWN", to: "ENTRY_A" },
            { from: "SPAWN", to: "ENTRY_B" },
            { from: "SPAWN", to: "ENTRY_C" },
            { from: "ENTRY_A", to: "LOCKED_A" },
        ],
    });

    return {
        ...baseMaze,
        spawnId: "SPAWN",
        specialConnections: [
            { from: "SPAWN", to: "ENTRY_A", type: "spawn_access" },
            { from: "SPAWN", to: "ENTRY_B", type: "spawn_access" },
            { from: "SPAWN", to: "ENTRY_C", type: "spawn_access" },
        ],
    };
}


const maze = createTestMaze();

function newGame() {
    clearForcedRolls();

    resetState({
        players: [
            {
                id: "p1",
                name: "Ana",
                characterId: "designer-etico",
            },
            {
                id: "p2",
                name: "Bia",
                characterId: "desenvolvedora",
            },
        ],
    });
}

function startMovementAt(nodeId) {
    const position = setInitialPosition(maze, nodeId);
    assert.equal(position.ok, true);

    const phase = beginMovement(maze);
    assert.equal(phase.ok, true);
}

test.beforeEach(() => {
    newGame();
});

test("define a posição inicial do peão", () => {
    const result = setInitialPosition(maze, "J");

    assert.equal(result.ok, true);
    assert.deepEqual(getState().pawn.position, {
        row: 0,
        col: 0,
    });
    assert.equal(getCurrentNode(maze).id, "J");
});

test("não permite definir posição inicial durante movimentação", () => {
    setPhase(PHASE.MOVEMENT);

    const result = setInitialPosition(maze, "J");

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.WRONG_PHASE);
    assert.equal(getState().pawn.position, null);
});

test("não permite definir posição inicial durante desafio", () => {
    setPhase(PHASE.CHALLENGE);

    const result = setInitialPosition(maze, "J");

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.WRONG_PHASE);
    assert.equal(getState().pawn.position, null);
});

test("não permite definir a posição inicial duas vezes", () => {
    setInitialPosition(maze, "J");

    const result = setInitialPosition(maze, "A");

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.INVALID_PATH);
});

test("não permite posição inicial em casa inexistente", () => {
    const result = setInitialPosition(maze, "INEXISTENTE");

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.UNKNOWN_NODE);
});

test("não permite iniciar em zona bloqueada", () => {
    const result = setInitialPosition(maze, "E");

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.BLOCKED_ZONE);
});

test("inicia a fase de movimentação", () => {
    setInitialPosition(maze, "J");

    const result = beginMovement(maze);

    assert.equal(result.ok, true);
    assert.equal(getState().turn.phase, PHASE.MOVEMENT);
});

test("não inicia movimentação depois do fim da partida", () => {
    setStatus(STATUS.DEFEATED);

    const result = beginMovement(maze);

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.GAME_OVER);
});

test("não inicia movimentação durante combate", () => {
    startCombat("ogro-popup-agarrado");

    const result = beginMovement(maze);

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.COMBAT_ACTIVE);
});

test("lista as casas acessíveis a partir da posição atual", () => {
    startMovementAt("J");

    const result = getMovementOptions(maze);

    assert.equal(result.ok, true);
    assert.equal(result.currentNode.id, "J");
    assert.deepEqual(
        result.options.map((node) => node.id).sort(),
        ["A", "B", "C"]
    );
});

test("não lista casas de zonas bloqueadas", () => {
    startMovementAt("D");

    const result = getMovementOptions(maze);

    assert.equal(result.ok, true);
    assert.deepEqual(
        result.options.map((node) => node.id),
        ["A"]
    );
});

test("não permite consultar opções fora da fase de movimentação", () => {
    const result = getMovementOptions(maze);

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.WRONG_PHASE);
});

test("não inicia movimentação sem posição definida", () => {
    const result = beginMovement(maze);

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.NO_POSITION);
    assert.equal(getState().turn.phase, PHASE.PREPARATION);
});

test("não inicia movimentação com posição que não corresponde a uma casa", () => {
    setPawnPosition(99, 99);

    const result = beginMovement(maze);

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.NO_POSITION);
    assert.equal(getState().turn.phase, PHASE.PREPARATION);
});

test("movimenta a partir de corredor sem consumir D6", () => {
    startMovementAt("A");

    forceNextRolls([4]);

    const result = movePawn(maze, ["A", "J"]);

    assert.equal(result.ok, true);
    assert.equal(result.rolledDice, false);
    assert.equal(result.diceValue, null);
    assert.equal(result.destination, "J");
    assert.equal(pendingForcedRolls(), 1);
});

test("permite escolher um caminho na bifurcação sem rolar D6", () => {
    startMovementAt("J");

    forceNextRolls([2]);

    const result = movePawn(maze, ["J", "A", "D"]);

    assert.equal(result.ok, true);
    assert.equal(result.rolledDice, false);
    assert.equal(result.diceValue, null);
    assert.equal(result.steps, 2);
    assert.equal(result.destination, "D");
    assert.equal(pendingForcedRolls(), 1);
});

test("permite continuar o movimento casa por casa sem D6", () => {
    startMovementAt("J");

    forceNextRolls([2]);

    const firstStep = movePawn(maze, ["J", "A"]);

    assert.equal(firstStep.ok, true);
    assert.equal(firstStep.destination, "A");
    assert.equal(firstStep.rolledDice, false);
    assert.equal(firstStep.diceValue, null);

    const secondStep = movePawn(maze, ["A", "D"]);

    assert.equal(secondStep.ok, true);
    assert.equal(secondStep.destination, "D");
    assert.equal(secondStep.rolledDice, false);
    assert.equal(secondStep.diceValue, null);
    assert.equal(secondStep.steps, 1);

    assert.equal(pendingForcedRolls(), 1);
});

test("permite acessar as três saídas especiais do SPAWN", () => {
    const spawnMaze = createSpawnAccessTestMaze();

    setInitialPosition(spawnMaze, "SPAWN");
    beginMovement(spawnMaze);

    const result = getMovementOptions(spawnMaze);

    assert.equal(result.ok, true);

    assert.deepEqual(
        result.options.map((node) => node.id).sort(),
        ["ENTRY_A", "ENTRY_B", "ENTRY_C"]
    );
});

test("não permite avançar de uma saída especial para outra casa bloqueada", () => {
    const spawnMaze = createSpawnAccessTestMaze();

    setInitialPosition(spawnMaze, "SPAWN");
    beginMovement(spawnMaze);

    forceNextRolls([2]);

    const result = movePawn(
        spawnMaze,
        ["SPAWN", "ENTRY_A", "LOCKED_A"]
    );

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.BLOCKED_ZONE);

    assert.deepEqual(getState().pawn.position, {
        row: 10,
        col: 10,
    });
});

test("não consome D6 quando o caminho é inválido", () => {
    startMovementAt("J");

    forceNextRolls([3]);

    const result = movePawn(maze, ["J", "INEXISTENTE"]);

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.INVALID_PATH);
    assert.equal(pendingForcedRolls(), 1);
});

test("não consome D6 quando o caminho atravessa zona bloqueada", () => {
    startMovementAt("J");

    forceNextRolls([3]);

    const result = movePawn(maze, ["J", "A", "D", "E"]);

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.BLOCKED_ZONE);
    assert.equal(pendingForcedRolls(), 1);
});

test("não permite atravessar uma bifurcação sem parar", () => {
    startMovementAt("P");

    const result = movePawn(maze, ["P", "K", "L"]);

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.MUST_STOP_AT_JUNCTION);
});

test("permite parar em uma bifurcação", () => {
    startMovementAt("P");

    const result = movePawn(maze, ["P", "K"]);

    assert.equal(result.ok, true);
    assert.equal(result.destination, "K");
    assert.equal(result.rolledDice, false);
});

test("permite percorrer o caminho sem limite de D6", () => {
    startMovementAt("J");

    forceNextRolls([1]);

    const result = movePawn(maze, ["J", "A", "D"]);

    assert.equal(result.ok, true);
    assert.equal(result.destination, "D");
    assert.equal(result.steps, 2);
    assert.equal(result.rolledDice, false);
    assert.equal(result.diceValue, null);

    assert.equal(pendingForcedRolls(), 1);
});

test("não permite caminho que começa em outra casa", () => {
    startMovementAt("J");

    const result = movePawn(maze, ["A", "D"]);

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.INVALID_PATH);
});

test("não permite movimento durante combate", () => {
    startMovementAt("J");
    startCombat("ogro-popup-agarrado");

    const result = movePawn(maze, ["J", "A"]);

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.COMBAT_ACTIVE);
});

test("pular movimento não pula o desafio", () => {
    startMovementAt("J");

    const result = skipMovement();

    assert.equal(result.ok, true);
    assert.equal(result.skipped, true);
    assert.equal(getState().turn.phase, PHASE.MOVEMENT);
});

test("não permite pular movimento fora da fase correta", () => {
    const result = skipMovement();

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.WRONG_PHASE);
});

test("Loop Infinito aguarda decisão coletiva sem mover o peão", () => {
    setInitialPosition(maze, "D");
    setPhase(PHASE.CHALLENGE);

    const before = { ...getState().pawn.position };

    const result = applyMovementRequest(maze, {
        type: MOVEMENT_REQUEST.LOOP,
        status: "pendingGroupDecision",
    });

    assert.equal(result.ok, false);
    assert.equal(
        result.reason,
        MOVEMENT_BLOCK.GROUP_DECISION_REQUIRED
    );
    assert.deepEqual(getState().pawn.position, before);
});

test("Atalho Escondido exige o ID da casa de destino", () => {
    setInitialPosition(maze, "D");
    markZoneCompleted("zona-1");
    setPhase(PHASE.CHALLENGE);

    const result = applyMovementRequest(maze, {
        type: MOVEMENT_REQUEST.TELEPORT_TO_ZONE_ENTRY,
        zoneOrder: 2,
    });

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.DESTINATION_REQUIRED);
});

test("Atalho Escondido teletransporta para casa da zona correta", () => {
    setInitialPosition(maze, "D");
    markZoneCompleted("zona-1");
    setPhase(PHASE.CHALLENGE);

    const result = applyMovementRequest(
        maze,
        {
            type: MOVEMENT_REQUEST.TELEPORT_TO_ZONE_ENTRY,
            zoneOrder: 2,
        },
        {
            destinationNodeId: "E",
        }
    );

    assert.equal(result.ok, true);
    assert.equal(result.teleported, true);
    assert.equal(result.origin, "D");
    assert.equal(result.destination, "E");
    assert.deepEqual(getState().pawn.position, {
        row: 0,
        col: 3,
    });
});

test("Atalho Escondido não aceita casa de outra zona", () => {
    setInitialPosition(maze, "D");
    markZoneCompleted("zona-1");
    setPhase(PHASE.CHALLENGE);

    const result = applyMovementRequest(
        maze,
        {
            type: MOVEMENT_REQUEST.TELEPORT_TO_ZONE_ENTRY,
            zoneOrder: 2,
        },
        {
            destinationNodeId: "D",
        }
    );

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.INVALID_DESTINATION);
});

test("solicitação de evento exige fase CHALLENGE", () => {
    setInitialPosition(maze, "D");
    beginMovement(maze);

    const result = applyMovementRequest(maze, {
        type: MOVEMENT_REQUEST.LOOP,
    });

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.WRONG_PHASE);
});

test("solicitação inválida é rejeitada", () => {
    setInitialPosition(maze, "D");
    setPhase(PHASE.CHALLENGE);

    const result = applyMovementRequest(maze, null);

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.INVALID_REQUEST);
});

test("rejeita opções de movimentação nulas", () => {
    setInitialPosition(maze, "D");
    setPhase(PHASE.CHALLENGE);

    const before = { ...getState().pawn.position };

    const result = applyMovementRequest(
        maze,
        {
            type: MOVEMENT_REQUEST.TELEPORT_TO_ZONE_ENTRY,
            zoneOrder: 2,
        },
        null
    );

    assert.equal(result.ok, false);
    assert.equal(result.reason, MOVEMENT_BLOCK.INVALID_REQUEST);
    assert.deepEqual(getState().pawn.position, before);
});
