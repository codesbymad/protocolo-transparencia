
import { getAllCharacters, getCharacter, ATTRIBUTE } from "./characters.js";
import { startNewGame } from "./game.js";
import { loadMaze } from "./mazeLoader.js";

import {
    setInitialPosition,
    getCurrentNode,
    getMovementOptions,
    rollMovementDice,
    movePawn,
    skipMovement,
    beginMovement
} from "./movement.js";

import {
    getAdjacentNodes,
    isJunction
} from "./maze.js";

import { getZoneAccess } from "./zones.js";

import {
    PHASE,
    STATUS,
    getState,
    getCurrentPlayer
} from "./gameState.js";

import {
    startRound,
    enterPhase,
    endTurn,
    getRoundInfo
} from "./rounds.js";

const setupScreen = document.getElementById("setup-screen");
const gameScreen = document.getElementById("game-screen");
const collection = document.getElementById("game-collection");

const CHARACTER_IMAGES = {
    "designer-etico": "assets/characters/cards/designer-etico.jpeg",
    "pesquisadora-usuario": "assets/characters/cards/pesquisadora.jpeg",
    "desenvolvedora": "assets/characters/cards/desenvolvedora.jpeg",
    "mediador": "assets/characters/cards/mediador.jpeg"
};

const ATTRIBUTE_LABELS = {
    [ATTRIBUTE.LOGIC]: "Lógica",
    [ATTRIBUTE.EMPATHY]: "Empatia",
    [ATTRIBUTE.TECHNIQUE]: "Técnica"
};

const PHASE_LABELS = {
    [PHASE.PREPARATION]: "Preparação",
    [PHASE.MOVEMENT]: "Movimentação",
    [PHASE.CHALLENGE]: "Desafio",
    [PHASE.END]: "Encerramento"
};

let playerCount = 2;
let maze = null;

// Caminho que a equipe está montando antes de movimentar o peão.
let selectedMovementPath = [];

// Impede executar mais de um movimento na mesma fase.
let movementCompleted = false;

/* =========================================
   ELEMENTOS AUXILIARES
   ========================================= */

function createElement(tag, className, text = "") {
    const element = document.createElement(tag);

    if (className) element.className = className;
    if (text) element.textContent = text;

    return element;
}

function createButton(text, callback, className = "pixel-button") {
    const button = createElement("button", className, text);

    button.type = "button";
    button.addEventListener("click", callback);

    return button;
}

function isNodeAccessible(node) {
    if (!node) return false;

    if (node.zoneOrder === undefined || node.zoneOrder === null) {
        return true;
    }

    return getZoneAccess(node.zoneOrder).unlocked;
}

/* =========================================
   PREPARAÇÃO DA PARTIDA
   ========================================= */

function renderSetup() {
    setupScreen.replaceChildren();

    const panel = createElement("div", "setup-panel");

    const title = createElement("h1", "", "Preparação da partida");

    const description = createElement(
        "p",
        "setup-description",
        "Formem sua equipe e escolham seus personagens."
    );

    const countLabel = createElement("label", "", "Quantidade de jogadores");

    const countSelect = document.createElement("select");
    countSelect.id = "player-count";

    for (let count = 2; count <= 4; count++) {
        const option = document.createElement("option");
        option.value = String(count);
        option.textContent = `${count} jogadores`;
        option.selected = count === playerCount;
        countSelect.append(option);
    }

    const playersContainer = createElement("div", "setup-players");
    playersContainer.id = "setup-players";

    const feedback = createElement("p", "setup-feedback");
    feedback.id = "setup-feedback";
    feedback.setAttribute("role", "alert");

    const startButton = createElement(
        "button",
        "pixel-button",
        "Iniciar partida"
    );

    startButton.type = "button";
    startButton.id = "start-game";

    countLabel.append(countSelect);

    panel.append(
        title,
        description,
        countLabel,
        playersContainer,
        feedback,
        startButton
    );

    setupScreen.append(panel);

    countSelect.addEventListener("change", () => {
        playerCount = Number(countSelect.value);
        renderPlayers();
    });

    startButton.addEventListener("click", handleStartGame);

    renderPlayers();
}

function renderPlayers() {
    const container = document.getElementById("setup-players");
    if (!container) return;

    container.replaceChildren();

    for (let index = 0; index < playerCount; index++) {
        const card = createElement("article", "setup-player");

        const heading = createElement(
            "h2",
            "",
            `Jogador ${index + 1}`
        );

        const nameLabel = createElement("label", "", "Nome");

        const nameInput = document.createElement("input");
        nameInput.type = "text";
        nameInput.name = `player-name-${index + 1}`;
        nameInput.placeholder = `Nome do jogador ${index + 1}`;
        nameInput.maxLength = 30;
        nameInput.required = true;
        nameInput.autocomplete = "off";

        nameLabel.append(nameInput);

        const characterLabel = createElement(
            "label",
            "",
            "Personagem"
        );

        const characterSelect = document.createElement("select");
        characterSelect.name = `player-character-${index + 1}`;

        for (const character of getAllCharacters()) {
            const option = document.createElement("option");
            option.value = character.id;
            option.textContent = character.name;
            characterSelect.append(option);
        }

        characterLabel.append(characterSelect);

        const details = createElement("div", "character-details");

        characterSelect.addEventListener("change", () => {
            renderCharacterDetails(details, characterSelect.value);
        });

        card.append(
            heading,
            nameLabel,
            characterLabel,
            details
        );

        container.append(card);

        renderCharacterDetails(details, characterSelect.value);
    }
}

function renderCharacterDetails(container, characterId) {
    const character = getCharacter(characterId);

    container.replaceChildren();

    if (!character) return;

    const image = document.createElement("img");
    image.src = CHARACTER_IMAGES[character.id];
    image.alt = `Carta ${character.name}`;
    image.className = "setup-character-image";

    const attributes = createElement("ul", "character-attributes");

    for (const [attribute, value] of Object.entries(character.attributes)) {
        const item = createElement(
            "li",
            "",
            `${ATTRIBUTE_LABELS[attribute]}: ${value}`
        );

        attributes.append(item);
    }

    const abilityTitle = createElement(
        "h3",
        "",
        character.ability.name
    );

    const abilityDescription = createElement(
        "p",
        "character-ability",
        character.ability.description
    );

    container.append(
        image,
        attributes,
        abilityTitle,
        abilityDescription
    );
}

async function handleStartGame() {
    const playerCards = [
        ...document.querySelectorAll(".setup-player")
    ];

    const players = playerCards.map((card) => ({
        name: card.querySelector('input[type="text"]').value,
        characterId: card.querySelector("select").value
    }));

    const feedback = document.getElementById("setup-feedback");
    const startButton = document.getElementById("start-game");

    startButton.disabled = true;
    startButton.textContent = "Carregando labirinto...";
    feedback.textContent = "";

    try {
        maze = await loadMaze();

        if (!maze.spawnId) {
            throw new Error("O labirinto não possui um SPAWN definido.");
        }

        startNewGame(players);

        const roundResult = startRound();

        if (!roundResult.ok) {
            throw new Error(roundResult.message);
        }

        const positionResult = setInitialPosition(maze, maze.spawnId);

        if (!positionResult.ok) {
            throw new Error(positionResult.message);
        }

        selectedMovementPath = [];
        movementCompleted = false;

        setupScreen.hidden = true;
        gameScreen.hidden = false;
        collection.hidden = false;

        renderGame();

    } catch (error) {
        feedback.textContent = error.message;
        startButton.disabled = false;
        startButton.textContent = "Iniciar partida";
    }
}

/* =========================================
   INTERFACE PRINCIPAL
   ========================================= */

function renderPawn() {
    const marker = document.getElementById("pawn-marker");

    if (!marker || !maze) return;

    const node = getCurrentNode(maze);

    if (!node) {
        marker.hidden = true;
        return;
    }

    const manualPositions = {
        H00019: { x: 462, y: 542 },
        H00025: { x: 512, y: 456 },
        H00027: { x: 543, y: 562 },
    };

    const manualPosition = manualPositions[node.id];

    const x = manualPosition?.x ?? (node.id === maze.spawnId ? 512 : node.x);
    const y = manualPosition?.y ?? (node.id === maze.spawnId ? 517 : node.y);

    marker.style.left = `${(x / 1024) * 100}%`;
    marker.style.top = `${(y / 1024) * 100}%`;

    marker.hidden = false;
}


function renderGame() {
    const state = getState();

    renderTrust(state.trust);
    renderKeys(state.keys);
    renderRounds(state.round, state.maxRounds);
    renderPlayersPanel(state.players);
    renderTurnPanel();
    renderPawn();
}

function renderTrust(trust) {
    const container = document.querySelector(".coracoes");
    if (!container) return;

    container.replaceChildren();

    for (let index = 0; index < trust; index++) {
        const heart = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "svg"
        );

        heart.classList.add("coracao");

        const use = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "use"
        );

        use.setAttribute("href", "#coracao");
        heart.append(use);
        container.append(heart);
    }

    container.append(
        createElement("span", "vezes", `×${trust}`)
    );
}

function renderKeys(keys) {
    const container = document.querySelector(".par-chaves");
    if (!container) return;

    const icons = container.querySelectorAll(".chave");

    icons.forEach((icon, index) => {
        icon.style.opacity = index < keys ? "1" : "0.2";
    });
}

function renderRounds(currentRound, maxRounds) {
    const items = document.querySelectorAll(".lista-rodadas li");

    items.forEach((item, index) => {
        const round = index + 1;

        item.classList.toggle("rodada-atual", round === currentRound);
        item.classList.toggle("rodada-concluida", round < currentRound);

        item.setAttribute(
            "aria-current",
            round === currentRound ? "step" : "false"
        );
    });

    const heading = document.querySelector(".lista-rodadas")
        ?.previousElementSibling;

    if (heading) {
        heading.textContent = `Rodada ${currentRound} de ${maxRounds}`;
    }
}

function renderPlayersPanel(players) {
    const panel = document.querySelector(".painel");
    if (!panel) return;

    const previous = document.getElementById("active-players");
    if (previous) previous.remove();

    const section = createElement("section", "indicador");
    section.id = "active-players";

    section.append(createElement("h2", "", "Equipe"));

    const list = createElement("ul", "active-player-list");

    const currentPlayer = getCurrentPlayer();

    for (const player of players) {
        const character = getCharacter(player.characterId);

        const item = createElement(
            "li",
            player.id === currentPlayer?.id ? "jogador-atual" : "",
            `${player.name} — ${character.name}`
        );

        if (player.id === currentPlayer?.id) {
            item.textContent += " (vez atual)";
        }

        list.append(item);
    }

    section.append(list);
    panel.append(section);
}

/* =========================================
   MOVIMENTAÇÃO DO PEÃO
   ========================================= */

function renderMovementControls(section) {
    const optionsResult = getMovementOptions(maze);

    if (!optionsResult.ok) {
        section.append(
            createElement("p", "turn-feedback", optionsResult.message)
        );
        return;
    }

    const currentNode = optionsResult.currentNode;

    if (selectedMovementPath.length === 0) {
        selectedMovementPath = [currentNode.id];
    }

    if (movementCompleted) {
        section.append(
            createElement(
                "p",
                "turn-pending",
                "Movimentação concluída. A equipe pode seguir para o desafio."
            )
        );

        section.append(
            createButton("Ir para o desafio", () => {
                handlePhaseChange(PHASE.CHALLENGE);
            })
        );

        return;
    }

    const startingAtJunction = optionsResult.requiresDice;
    const diceValue = optionsResult.diceValue;

    section.append(
        createElement(
            "p",
            "movement-position",
            `Posição atual: ${currentNode.id}`
        )
    );

    if (startingAtJunction && diceValue === null) {
        section.append(
            createElement(
                "p",
                "movement-instruction",
                "Esta casa possui uma bifurcação. Role o D6 antes de escolher o caminho."
            )
        );

        section.append(
            createButton("Rolar D6", () => {
                const result = rollMovementDice(maze);

                if (!result.ok) {
                    renderTurnPanel(result.message);
                    return;
                }

                selectedMovementPath = [currentNode.id];
                renderGame();
                renderTurnPanel(`Resultado do D6: ${result.diceValue}. Escolha o caminho.`);
            })
        );

        section.append(
            createButton("Pular movimentação", handleSkipMovement)
        );

        return;
    }

    if (startingAtJunction && diceValue !== null) {
        section.append(
            createElement(
                "p",
                "movement-dice",
                `Resultado do D6: ${diceValue}`
            )
        );
    }

    const stepsSelected = selectedMovementPath.length - 1;
    const remainingSteps = startingAtJunction
        ? diceValue - stepsSelected
        : null;

    if (startingAtJunction) {
        section.append(
            createElement(
                "p",
                "movement-remaining",
                `Casas escolhidas: ${stepsSelected} de ${diceValue}`
            )
        );
    }

    const endpointId = selectedMovementPath[selectedMovementPath.length - 1];

    const endpoint = maze.nodes.find((node) => node.id === endpointId);

    const endpointIsJunction = isJunction(maze, endpointId);

    const reachedLimit = startingAtJunction && remainingSteps <= 0;

    const canContinue =
    (!endpointIsJunction || stepsSelected === 0) &&
    !reachedLimit;

    if (canContinue) {
        const adjacentNodes = getAdjacentNodes(maze, endpointId);

        console.log("SPAWN:", maze.spawnId);
        console.log("POSIÇÃO:", endpointId);
        console.log("ADJACENTES:", adjacentNodes.map((node) => node.id));
        console.log(
            "CONEXÕES ESPECIAIS:",
            maze.connections.filter((connection) => connection.type === "spawn_access")
        );

        const availableNodes = adjacentNodes.filter((node) => {
            const isSpawnAccess =
                endpointId === maze.spawnId &&
                maze.specialConnections.some((connection) =>
                    connection.type === "spawn_access" &&
                    (
                        (connection.from === endpointId && connection.to === node.id) ||
                        (connection.to === endpointId && connection.from === node.id)
                    )
                );

            if (!isNodeAccessible(node) && !isSpawnAccess) return false;
            if (selectedMovementPath.includes(node.id)) return false;

            return true;
        });

        if (availableNodes.length > 0) {
            section.append(
                createElement(
                    "p",
                    "movement-instruction",
                    "Escolha a próxima casa do caminho:"
                )
            );

            for (const node of availableNodes) {
                const button = createButton(
                    `Avançar para ${node.id}`,
                    () => {
                        selectedMovementPath.push(node.id);
                        renderGame();
                    },
                    "pixel-button movement-option"
                );

                section.append(button);
            }
        } else {
            section.append(
                createElement(
                    "p",
                    "movement-instruction",
                    "Não há outras casas acessíveis neste caminho."
                )
            );
        }
    } else if (endpointIsJunction && stepsSelected > 0) {
        section.append(
            createElement(
                "p",
                "movement-instruction",
                "Você chegou a uma bifurcação. O peão deve parar aqui."
            )
        );
    } else {
        section.append(
            createElement(
                "p",
                "movement-instruction",
                "O limite de casas do dado foi alcançado."
            )
        );
    }

    if (stepsSelected > 0) {
        section.append(
            createButton("Confirmar movimentação", handleConfirmMovement)
        );

        section.append(
            createButton("Desfazer última casa", () => {
                selectedMovementPath.pop();
                renderGame();
            })
        );
    }

    section.append(
        createButton("Pular movimentação", handleSkipMovement)
    );
}

function handleConfirmMovement() {
    const result = movePawn(maze, selectedMovementPath);

    if (!result.ok) {
        renderTurnPanel(result.message);
        return;
    }

    movementCompleted = true;
    selectedMovementPath = [];

    renderGame();

    renderTurnPanel(
        `O peão avançou ${result.steps} casa(s) e chegou à posição ${result.destination}.`
    );
}

function handleSkipMovement() {
    const result = skipMovement();

    if (!result.ok) {
        renderTurnPanel(result.message);
        return;
    }

    movementCompleted = true;
    selectedMovementPath = [];

    renderGame();

    renderTurnPanel(
        "Movimentação pulada. O desafio continua obrigatório."
    );
}

/* =========================================
   CONTROLE DE TURNOS E FASES
   ========================================= */

function renderTurnPanel(message = "") {
    const panel = document.querySelector(".painel");
    if (!panel) return;

    const previous = document.getElementById("turn-controls");
    if (previous) previous.remove();

    const info = getRoundInfo();
    const state = getState();
    const currentPlayer = getCurrentPlayer();

    const section = createElement("section", "indicador turn-controls");
    section.id = "turn-controls";

    section.append(
        createElement("h2", "", "Turno atual")
    );

    section.append(
        createElement(
            "p",
            "turn-player",
            currentPlayer
                ? `Vez de ${currentPlayer.name}`
                : "Nenhum jogador ativo"
        )
    );

    section.append(
        createElement(
            "p",
            "turn-round",
            `Rodada ${info.round} de ${info.maxRounds}`
        )
    );

    section.append(
        createElement(
            "p",
            "turn-phase",
            `Fase: ${PHASE_LABELS[info.phase] ?? "Desconhecida"}`
        )
    );

    const feedback = createElement(
        "p",
        "turn-feedback",
        message
    );

    feedback.id = "turn-feedback";
    feedback.setAttribute("role", "status");

    section.append(feedback);

    if (info.gameOver) {
        section.append(
            createElement(
                "p",
                "turn-result",
                state.status === STATUS.VICTORY
                    ? "A equipe venceu!"
                    : "A partida foi encerrada."
            )
        );

        panel.append(section);
        return;
    }

    if (info.phase === PHASE.PREPARATION) {
        const button = createButton(
            state.combat.enemyId !== null
                ? "Ir para o desafio"
                : "Iniciar movimentação",
            () => {
                if (state.combat.enemyId !== null) {
                    handlePhaseChange(PHASE.CHALLENGE);
                } else {
                    handleBeginMovement();
                }
            }
        );

        section.append(button);

    } else if (info.phase === PHASE.MOVEMENT) {
        renderMovementControls(section);

    } else if (info.phase === PHASE.CHALLENGE) {
        section.append(
            createElement(
                "p",
                "turn-pending",
                "Resolva o desafio desta fase antes de encerrar o turno."
            )
        );

    } else if (info.phase === PHASE.END) {
        section.append(
            createButton("Encerrar turno", handleEndTurn)
        );
    }

    panel.append(section);
}

function handleBeginMovement() {
    const result = beginMovement(maze);

    if (!result.ok) {
        renderTurnPanel(result.message);
        return;
    }

    selectedMovementPath = [];
    movementCompleted = false;

    renderGame();
}

function handlePhaseChange(nextPhase) {
    const result = enterPhase(nextPhase);

    if (!result.ok) {
        renderTurnPanel(result.message);
        return;
    }

    renderGame();
}

function handleEndTurn() {
    const result = endTurn();

    if (!result.ok) {
        renderTurnPanel(result.message);
        return;
    }

    selectedMovementPath = [];
    movementCompleted = false;

    let message = `${result.endedPlayerId} encerrou o turno.`;

    if (result.skippedPlayerIds?.length) {
        message += ` Turnos pulados: ${result.skippedPlayerIds.join(", ")}.`;
    }

    if (result.gameEnded) {
        message = "A equipe não concluiu o objetivo dentro do limite de rodadas.";
    } else if (result.roundEnded) {
        message = `A rodada ${result.round - 1} foi concluída.`;
    }

    renderGame();
    renderTurnPanel(message);
}

renderSetup();
