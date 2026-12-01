
    import { PHASE, STATUS, getState, setPawnPosition } from "./gameState.js";
    import { rollD6 } from "./dice.js";
    import {
        getMazeNode,
        getMazeNodeAtPosition,
        getAdjacentNodes,
        isJunction,
        validatePath,
    } from "./maze.js";
    import { getZoneAccess } from "./zones.js";
    import { enterPhase } from "./rounds.js";
    import { MOVEMENT_REQUEST } from "./events.js";

    export const MOVEMENT_BLOCK = Object.freeze({
        GAME_OVER: "gameOver",
        COMBAT_ACTIVE: "combatActive",
        WRONG_PHASE: "wrongPhase",
        NO_POSITION: "noPosition",
        UNKNOWN_NODE: "unknownNode",
        INVALID_PATH: "invalidPath",
        BLOCKED_ZONE: "blockedZone",
        TOO_FAR: "tooFar",
        MUST_STOP_AT_JUNCTION: "mustStopAtJunction",
        NO_MOVEMENT: "noMovement",
        INVALID_REQUEST: "invalidRequest",
        DESTINATION_REQUIRED: "destinationRequired",
        INVALID_DESTINATION: "invalidDestination",
        GROUP_DECISION_REQUIRED: "groupDecisionRequired",
        DICE_REQUIRED: "diceRequired",
        DICE_NOT_REQUIRED: "diceNotRequired",
    });

    let pendingMovementRoll = null;

    function blocked(reason, message) {
        return { ok: false, reason, message };
    }

    function validateBaseState() {
        const state = getState();

        if (state.status !== STATUS.PLAYING) {
            return blocked(
                MOVEMENT_BLOCK.GAME_OVER,
                "A partida já foi encerrada."
            );
        }

        if (state.combat.enemyId !== null) {
            return blocked(
                MOVEMENT_BLOCK.COMBAT_ACTIVE,
                "Não é possível movimentar durante um combate."
            );
        }

        return null;
    }

    function validateMovementState() {
        const validation = validateBaseState();

        if (validation) return validation;

        if (getState().turn.phase !== PHASE.MOVEMENT) {
            return blocked(
                MOVEMENT_BLOCK.WRONG_PHASE,
                "A movimentação não está disponível nesta fase."
            );
        }

        return null;
    }

    function validateEventRequestState() {
        const validation = validateBaseState();

        if (validation) return validation;

        if (getState().turn.phase !== PHASE.CHALLENGE) {
            return blocked(
                MOVEMENT_BLOCK.WRONG_PHASE,
                "Solicitações de eventos só podem ser resolvidas durante o desafio."
            );
        }

        return null;
    }

    function canEnterNode(node) {
        if (!node) return false;

        if (node.zoneOrder === undefined || node.zoneOrder === null) {
            return true;
        }

        return getZoneAccess(node.zoneOrder).unlocked;
    }

    function canEnterNodeFrom(maze, originNode, node) {
        if (canEnterNode(node)) return true;

        if (!originNode || !node || originNode.id !== maze.spawnId) {
            return false;
        }

        return (maze.specialConnections ?? []).some((connection) =>
            connection.type === "spawn_access" &&
            (
                (connection.from === originNode.id && connection.to === node.id) ||
                (connection.to === originNode.id && connection.from === node.id)
            )
        );
    }

    function needsMovementDice(maze, node) {
        return isJunction(maze, node.id);
    }

    function getMovementContext() {
        const state = getState();

        return {
            round: state.round,
            playerIndex: state.currentPlayerIndex,
            phase: state.turn.phase,
        };
    }

    function isPendingRollValid(nodeId) {
        if (!pendingMovementRoll) return false;

        const context = getMovementContext();

        return (
            pendingMovementRoll.nodeId === nodeId &&
            pendingMovementRoll.round === context.round &&
            pendingMovementRoll.playerIndex === context.playerIndex &&
            pendingMovementRoll.phase === context.phase
        );
    }

    function createMovementRoll(nodeId) {
        const diceValue = rollD6();
        const context = getMovementContext();

        pendingMovementRoll = {
            nodeId,
            value: diceValue,
            round: context.round,
            playerIndex: context.playerIndex,
            phase: context.phase,
        };

        return diceValue;
    }

    export function beginMovement(maze) {
        const validation = validateBaseState();

        if (validation) return validation;

        if (!getCurrentNode(maze)) {
            return blocked(
                MOVEMENT_BLOCK.NO_POSITION,
                "O peão ainda não possui uma posição válida no labirinto."
            );
        }

        pendingMovementRoll = null;

        return enterPhase(PHASE.MOVEMENT);
    }

    export function setInitialPosition(maze, nodeId) {
        const validation = validateBaseState();

        if (validation) return validation;

        if (getState().turn.phase !== PHASE.PREPARATION) {
            return blocked(
                MOVEMENT_BLOCK.WRONG_PHASE,
                "A posição inicial só pode ser definida durante a preparação."
            );
        }

        const state = getState();

        if (state.pawn.position !== null) {
            return blocked(
                MOVEMENT_BLOCK.INVALID_PATH,
                "A posição inicial já foi definida."
            );
        }

        const node = getMazeNode(maze, nodeId);

        if (!node) {
            return blocked(
                MOVEMENT_BLOCK.UNKNOWN_NODE,
                "Casa inicial inexistente."
            );
        }

        if (!canEnterNode(node)) {
            return blocked(
                MOVEMENT_BLOCK.BLOCKED_ZONE,
                "A zona desta casa ainda está bloqueada."
            );
        }

        setPawnPosition(node.row, node.col);

        return {
            ok: true,
            node,
            position: { row: node.row, col: node.col },
        };
    }

    export function getCurrentNode(maze) {
        const position = getState().pawn.position;

        if (position === null) return null;

        return getMazeNodeAtPosition(
            maze,
            position.row,
            position.col
        );
    }

    export function getMovementOptions(maze) {
        const validation = validateMovementState();

        if (validation) return validation;

        const current = getCurrentNode(maze);

        if (!current) {
            return blocked(
                MOVEMENT_BLOCK.NO_POSITION,
                "O peão ainda não possui uma posição válida."
            );
        }

        const requiresDice = needsMovementDice(maze, current);
        const hasValidRoll = isPendingRollValid(current.id);

        return {
            ok: true,
            currentNode: current,
            options: getAdjacentNodes(maze, current.id).filter(
                (node) => canEnterNodeFrom(maze, current, node)
            ),
            requiresDice,
            diceValue: hasValidRoll
                ? pendingMovementRoll.value
                : null,
            canChoosePath: !requiresDice || hasValidRoll,
        };
    }

    /*
    * Rola o D6 antes da escolha do caminho.
    * Só é necessário em bifurcações ou escolhas estratégicas.
    */
    export function rollMovementDice(maze) {
        const validation = validateMovementState();

        if (validation) return validation;

        const current = getCurrentNode(maze);

        if (!current) {
            return blocked(
                MOVEMENT_BLOCK.NO_POSITION,
                "O peão ainda não possui uma posição válida."
            );
        }

        if (!needsMovementDice(maze, current)) {
            return blocked(
                MOVEMENT_BLOCK.DICE_NOT_REQUIRED,
                "Esta casa não exige uma rolagem para movimentar."
            );
        }

        if (isPendingRollValid(current.id)) {
            return {
                ok: true,
                diceValue: pendingMovementRoll.value,
                alreadyRolled: true,
                message: "O dado desta escolha já foi lançado.",
            };
        }

        pendingMovementRoll = null;

        const diceValue = createMovementRoll(current.id);

        return {
            ok: true,
            diceValue,
            alreadyRolled: false,
            message: `O resultado foi ${diceValue}. A equipe pode avançar até ${diceValue} casas.`,
        };
    }

    function validateMovementRoute(maze, path) {
        if (!Array.isArray(path)) {
            return blocked(
                MOVEMENT_BLOCK.INVALID_PATH,
                "O caminho precisa ser informado como uma lista de casas."
            );
        }

        if (path.length < 2) {
            return blocked(
                MOVEMENT_BLOCK.NO_MOVEMENT,
                "Escolha pelo menos uma casa para avançar."
            );
        }

        const validation = validatePath(maze, path);

        if (!validation.valid) {
            return blocked(
                MOVEMENT_BLOCK.INVALID_PATH,
                "O caminho informado não é válido."
            );
        }

        for (let i = 0; i < path.length; i++) {
            const node = getMazeNode(maze, path[i]);

            if (!node) {
                return blocked(
                    MOVEMENT_BLOCK.UNKNOWN_NODE,
                    "O caminho contém uma casa inexistente."
                );
            }

            const isFirstStep = i === 1;

            const canEnter =
                isFirstStep && path[0] === maze.spawnId
                    ? canEnterNodeFrom(
                        maze,
                        getMazeNode(maze, path[0]),
                        node
                    )
                    : canEnterNode(node);

            if (!canEnter) {
                return blocked(
                    MOVEMENT_BLOCK.BLOCKED_ZONE,
                    "O caminho atravessa uma zona bloqueada."
                );
            }

            if (
                i > 0 &&
                i < path.length - 1 &&
                isJunction(maze, node.id)
            ) {
                return blocked(
                    MOVEMENT_BLOCK.MUST_STOP_AT_JUNCTION,
                    "O peão precisa parar em uma bifurcação para decidir o próximo caminho."
                );
            }
        }

        return {
            ok: true,
            steps: path.length - 1,
        };
    }

    export function movePawn(maze, path) {
        const stateValidation = validateMovementState();

        if (stateValidation) return stateValidation;

        const current = getCurrentNode(maze);

        if (!current) {
            return blocked(
                MOVEMENT_BLOCK.NO_POSITION,
                "O peão ainda não possui uma posição válida."
            );
        }

        if (!Array.isArray(path) || path[0] !== current.id) {
            return blocked(
                MOVEMENT_BLOCK.INVALID_PATH,
                "O caminho precisa começar na posição atual do peão."
            );
        }

        const route = validateMovementRoute(maze, path);

        if (!route.ok) return route;

        const requiresDice = needsMovementDice(maze, current);
        let diceValue = null;

        if (requiresDice) {
            /*
            * Se a equipe ainda não lançou o dado,
            * a própria movimentação faz a rolagem.
            */
            if (!isPendingRollValid(current.id)) {
                pendingMovementRoll = null;
                createMovementRoll(current.id);
            }

            diceValue = pendingMovementRoll.value;

            if (route.steps > diceValue) {
                pendingMovementRoll = null;

                return blocked(
                    MOVEMENT_BLOCK.TOO_FAR,
                    `O caminho possui ${route.steps} casas, mas o resultado foi ${diceValue}. O dado foi consumido e o peão permaneceu no lugar.`
                );
            }
        }

        const destination = getMazeNode(
            maze,
            path[path.length - 1]
        );

        setPawnPosition(destination.row, destination.col);
        pendingMovementRoll = null;

        return {
            ok: true,
            origin: current.id,
            destination: destination.id,
            position: {
                row: destination.row,
                col: destination.col,
            },
            steps: route.steps,
            diceValue,
            rolledDice: diceValue !== null,
        };
    }

    export function skipMovement() {
        const validation = validateMovementState();

        if (validation) return validation;

        pendingMovementRoll = null;

        return {
            ok: true,
            skipped: true,
            message: "Movimentação pulada. O desafio continua obrigatório.",
        };
    }

    export function applyMovementRequest(maze, request, options = {}) {
        const validation = validateEventRequestState();

        if (validation) return validation;

        if (
            request === null ||
            typeof request !== "object" ||
            Array.isArray(request)
        ) {
            return blocked(
                MOVEMENT_BLOCK.INVALID_REQUEST,
                "Solicitação de movimentação inválida."
            );
        }

        const current = getCurrentNode(maze);

        if (!current) {
            return blocked(
                MOVEMENT_BLOCK.NO_POSITION,
                "O peão ainda não possui uma posição válida."
            );
        }

        if (request.type === MOVEMENT_REQUEST.LOOP) {
            return blocked(
                MOVEMENT_BLOCK.GROUP_DECISION_REQUIRED,
                "O Loop Infinito aguarda a decisão coletiva sobre o destino. Nenhum movimento foi executado."
            );
        }

        if (request.type === MOVEMENT_REQUEST.TELEPORT_TO_ZONE_ENTRY) {
            if (!Number.isInteger(request.zoneOrder)) {
                return blocked(
                    MOVEMENT_BLOCK.INVALID_REQUEST,
                    "A solicitação não informa uma zona de destino válida."
                );
            }

            if (
                options === null ||
                typeof options !== "object" ||
                Array.isArray(options)
            ) {
                return blocked(
                    MOVEMENT_BLOCK.INVALID_REQUEST,
                    "Opções de movimentação inválidas."
                );
            }

            const { destinationNodeId } = options;

            if (
                typeof destinationNodeId !== "string" ||
                destinationNodeId.length === 0
            ) {
                return blocked(
                    MOVEMENT_BLOCK.DESTINATION_REQUIRED,
                    "Informe a casa oficial de entrada da zona para executar o atalho."
                );
            }

            const destination = getMazeNode(maze, destinationNodeId);

            if (
                !destination ||
                destination.zoneOrder !== request.zoneOrder
            ) {
                return blocked(
                    MOVEMENT_BLOCK.INVALID_DESTINATION,
                    "A casa informada não pertence à zona de destino."
                );
            }

            if (!canEnterNode(destination)) {
                return blocked(
                    MOVEMENT_BLOCK.BLOCKED_ZONE,
                    "A zona de destino ainda está bloqueada."
                );
            }

            setPawnPosition(destination.row, destination.col);
            pendingMovementRoll = null;

            return {
                ok: true,
                type: request.type,
                origin: current.id,
                destination: destination.id,
                position: {
                    row: destination.row,
                    col: destination.col,
                },
                teleported: true,
            };
        }

        return blocked(
            MOVEMENT_BLOCK.INVALID_REQUEST,
            "Tipo de solicitação de movimentação desconhecido."
        );
    }
