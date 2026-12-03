
import { getAllCharacters, getCharacter, ATTRIBUTE } from "./characters.js";
import { startNewGame } from "./game.js";
import { loadMaze } from "./mazeLoader.js";

import {
    setInitialPosition,
    getCurrentNode,
    getMovementOptions,
    movePawn,
    skipMovement,
    beginMovement
} from "./movement.js";

import {
    getAdjacentNodes,
    isJunction
} from "./maze.js";

import {
    getZoneAccess,
    getRollTest,
    isRollTestFailure,
    getZoneEnemyId
} from "./zones.js";

import {
    markZoneVisited,
    markZoneCompleted,
    setZoneResponsible,
    setStatus,
    endCombat
} from "./gameState.js";

import {
    startRoll,
    getOpenRoll,
    closeRoll
} from "./rolls.js";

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

import {
    setupPowerUpDeck,
    dealInitialPowerUps,
    getPowerUp
} from "./powerups.js";

import {
    beginCombat,
    startAttack,
    getAttackBreakdown,
    resolveAttack,
    playCombatPowerUp,
    cancelAttack
} from "./combat.js";

import {
    getEnemy,
    getEnemyState
} from "./enemies.js";

import {
    startEvent,
    resolveEvent,
    finishEvent,
    getEventByRoll,
    getEventById,
    EVENT_ID,
    EVENT_ROLL_TYPE
} from "./events.js";

const setupScreen = document.getElementById("setup-screen");
const gameScreen = document.getElementById("game-screen");

const CHARACTER_IMAGES = {
    "designer-etico": "assets/characters/cards/designer-etico.jpeg",
    "pesquisadora-usuario": "assets/characters/cards/pesquisadora.jpeg",
    "desenvolvedora": "assets/characters/cards/desenvolvedora.jpeg",
    "mediador": "assets/characters/cards/mediador.jpeg"
};

const CHARACTER_SPRITES = {
    "designer-etico": "assets/characters/sprites/designer-etico.png",
    "pesquisadora-usuario": "assets/characters/sprites/pesquisadora.png",
    "desenvolvedora": "assets/characters/sprites/desenvolvedora.png",
    "mediador": "assets/characters/sprites/mediador.png"
};

const EVENT_CARD_IMAGES = {
    "evt_01": "assets/events/atalho_escondido.jpe.jpeg",
    "evt_02": "assets/events/botao_fantasma.jpe.jpeg",
    "evt_03": "assets/events/suporte_humano.jpe.jpeg",
    "evt_04": "assets/events/termos_de_uso_48pag.jpe.jpeg",
    "evt_05": "assets/events/confirm_shaming.jpe.jpeg",
    "evt_06": "assets/events/loop_infinito.jpe.jpeg"
};

const POWERUP_CARD_IMAGES = {
    "lupa-transparencia": "assets/powerups/cards/lupa-transparencia.png",
    "modo-leitor": "assets/powerups/cards/modo-leitor.png",
    "checklist-etico": "assets/powerups/cards/checklist-etico.png",
    "print-evidencia": "assets/powerups/cards/print-evidencia.png",
    "botao-cancelar-facil": "assets/powerups/cards/botao-cancelar-facil.png",
    "central-ajuda-humana": "assets/powerups/cards/central-ajuda-humana.png"
};

const ENEMY_SPRITES = {
    "ogro-popup-agarrado": "assets/enemies/sprites/ogro-popup.png",
    "espectro-taxa-surpresa": "assets/enemies/sprites/espectro-taxa.png",
    "leviata-aversao-perda": "assets/enemies/sprites/leviata-aversao-perda.png"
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

// TEMPORÁRIO: permite testar caminhos completos sem iniciar desafios.
const TESTE_CAMINHOS = false;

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

function createEventCardImage(event) {
    const image = createElement("img", "event-card-image");

    image.src = EVENT_CARD_IMAGES[event.id];
    image.alt = `Carta do evento: ${event.title}`;
    image.loading = "eager";

    return image;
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

        setupPowerUpDeck();
        dealInitialPowerUps();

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


function getNodeVisualPosition(node) {
    const manualPositions = {
        H00019: { x: 462, y: 542 },
        H00025: { x: 512, y: 456 },

        H00172: { x: 481, y: 460 },
        H00173: { x: 507, y: 420 },
        H00175: { x: 544, y: 440 },

        H00027: { x: 543, y: 562 }
    };

    const manualPosition = manualPositions[node.id];

    return {
        x: manualPosition?.x ?? (node.id === maze.spawnId ? 512 : node.x),
        y: manualPosition?.y ?? (node.id === maze.spawnId ? 517 : node.y)
    };
}

function renderPawn() {
    const marker = document.getElementById("pawn-marker");

    if (!marker || !maze) return;

    const selectedNodeId = selectedMovementPath.length > 0
        ? selectedMovementPath[selectedMovementPath.length - 1]
        : null;

    const node = selectedNodeId
        ? maze.nodes.find((item) => item.id === selectedNodeId)
        : getCurrentNode(maze);

    if (!node) {
        marker.hidden = true;
        return;
    }

    const { x, y } = getNodeVisualPosition(node);

    marker.style.left = `${(x / 1024) * 100}%`;
    marker.style.top = `${(y / 1024) * 100}%`;

    const currentPlayer = getCurrentPlayer();
    const character = currentPlayer
        ? getCharacter(currentPlayer.characterId)
        : null;

    const spritePath = currentPlayer
        ? CHARACTER_SPRITES[currentPlayer.characterId]
        : null;

    if (spritePath) {
        const sprite = document.createElement("img");

        sprite.src = spritePath;
        sprite.alt = character?.name ?? "Personagem atual";
        sprite.className = "pawn-character-sprite";

        marker.replaceChildren(sprite);
    }

    marker.hidden = false;
}

function handleSelectMovementNode(nodeId) {
    const optionsResult = getMovementOptions(maze);

    if (!optionsResult.ok) {
        renderTurnPanel(optionsResult.message);
        return;
    }

    const currentNode = optionsResult.currentNode;

    // Só aceita uma casa que esteja disponível a partir da posição atual.
    const isAvailable = optionsResult.options.some(
        (node) => node.id === nodeId
    );

    if (!isAvailable) return;

    const result = movePawn(maze, [currentNode.id, nodeId]);

    if (!result.ok) {
        renderTurnPanel(result.message);
        return;
    }

    selectedMovementPath = [];

    const destination = maze.nodes.find(
        (node) => node.id === result.destination
    );

    if (!destination) {
        renderTurnPanel("Não foi possível identificar a casa de destino.");
        return;
    }

    const reachedZone = destination.challengePoint === true;

    if (reachedZone && !TESTE_CAMINHOS) {
        movementCompleted = true;
        handlePhaseChange(PHASE.CHALLENGE);
        return;
    }

    movementCompleted = false;
    renderGame();
}

function renderMovementMarkers() {
    const container = document.getElementById("movement-markers");

    if (!container || !maze) return;

    container.replaceChildren();

    const info = getRoundInfo();

    if (info.phase !== PHASE.MOVEMENT || movementCompleted) {
        return;
    }

    const optionsResult = getMovementOptions(maze);

    if (!optionsResult.ok) {
        return;
    }

    const currentNode = optionsResult.currentNode;

    for (const node of optionsResult.options) {
        const isSpawnAccess =
            currentNode.id === maze.spawnId &&
            maze.specialConnections.some((connection) =>
                connection.type === "spawn_access" &&
                (
                    (connection.from === currentNode.id && connection.to === node.id) ||
                    (connection.to === currentNode.id && connection.from === node.id)
                )
            );

        const zoneAccess = node.zoneOrder == null
            ? { unlocked: true }
            : getZoneAccess(node.zoneOrder);

        const canEnter =
            zoneAccess.unlocked ||
            isSpawnAccess ||
            (TESTE_CAMINHOS && [2, 3, 4, 5].includes(node.zoneOrder));

        if (!canEnter) continue;

        const button = createButton(
            "•",
            () => handleSelectMovementNode(node.id),
            "movement-marker"
        );

        const { x, y } = getNodeVisualPosition(node);

        button.style.left = `${(x / 1024) * 100}%`;
        button.style.top = `${(y / 1024) * 100}%`;
        button.title = `Avançar para ${node.id}`;
        button.setAttribute("aria-label", `Avançar para ${node.id}`);

        container.append(button);
    }
}

let battleFeedback = "";
let eventFeedback = "";

function handleStartCombatAttack(attribute) {
    const result = startAttack(attribute);

    if (!result.ok) {
        battleFeedback = result.message;
        renderGame();
        return;
    }

    const attack = getAttackBreakdown();

    battleFeedback = attack
        ? `D6: ${attack.value} | Atributo: +${attack.attributeValue} | Total: ${attack.total} | Defesa: ${attack.defense}`
        : "Ataque iniciado.";

    renderGame();
}

function handleResolveCombatAttack() {
    const result = resolveAttack();

    if (!result.ok) {
        battleFeedback = result.message;
        renderGame();
        return;
    }

    if (result.defeat) {
        setStatus(STATUS.DEFEATED);
        endCombat();
        battleFeedback = "A equipe foi derrotada! A Confiança chegou a zero.";
    } else if (result.enemyDefeated) {
        battleFeedback = result.keyGranted
            ? "Inimigo derrotado! A equipe conquistou uma Chave."
            : "Inimigo derrotado!";
    } else if (result.shieldBlocked) {
        battleFeedback = "O escudo impediu o golpe final! O inimigo resistiu com 1 ponto de vida.";
    } else if (result.hit) {
        battleFeedback = `Ataque certeiro! Dano: ${result.damageDealt}. Vida restante: ${result.enemyLife}.`;
    } else {
        battleFeedback = `O ataque falhou! D6: ${result.value}. Total: ${result.total}. Defesa: ${result.defense}.`;
    }

    renderGame();
}

function renderBattle(state) {
    const board = document.querySelector(".tabuleiro");
    const battleScreen = document.getElementById("battle-screen");

    if (!board || !battleScreen) return;

    const enemyId = state.combat.enemyId;
    const combatActive =
    enemyId !== null && state.status === STATUS.PLAYING;

    board.style.display = combatActive ? "none" : "flex";
    battleScreen.hidden = !combatActive;

    if (!combatActive) return;

    const enemy = getEnemy(enemyId);
    const enemyState = getEnemyState(enemyId);

    if (!enemy || !enemyState) return;

    const name = document.getElementById("battle-enemy-name");
    const life = document.getElementById("battle-enemy-life");
    const sprite = document.getElementById("battle-enemy-sprite");
    const message = document.getElementById("battle-message");
    const actions = document.getElementById("battle-actions");

    if (name) name.textContent = enemy.name;
    if (life) life.textContent = `${enemyState.life} / ${enemy.life}`;

    if (sprite) {
        sprite.src = ENEMY_SPRITES[enemyId] ?? "";
        sprite.alt = enemy.name;
    }

    if (!message || !actions) return;

    message.textContent = battleFeedback || "Escolha um atributo para atacar.";
    actions.replaceChildren();

    const roll = getOpenRoll();

    if (roll) {
        const attack = getAttackBreakdown();

        if (attack) {
            message.textContent =
                `D6: ${attack.value} | Atributo: +${attack.attributeValue} | ` +
                `Fraqueza: +${attack.weaknessBonus} | Lupa: +${attack.lupaBonus} | ` +
                `Escuta: +${attack.activeListeningBonus} | Habilidade: +${attack.abilityBonus} | ` +
                `Total: ${attack.total} | Defesa: ${attack.defense}`;
        }

        actions.append(
            createButton("Confirmar ataque", handleResolveCombatAttack)
        );

        return;
    }

    if (enemyState.defeated) {
        message.textContent = "Inimigo derrotado! A equipe pode avançar para a próxima etapa.";

        actions.append(
            createButton("Concluir desafio e avançar", () => {
                endCombat();
                handlePhaseChange(PHASE.END);
            })
        );

        return;
    }

    if (state.turn.phase === PHASE.END) {
        message.textContent = battleFeedback ||
            "Ataque resolvido. Encerre o turno para continuar o combate na próxima vez.";

        actions.append(
            createButton("Encerrar turno", handleEndTurn)
        );

        return;
    }

    if (state.turn.phase === PHASE.PREPARATION) {
        message.textContent = "A equipe pode continuar o combate nesta rodada.";

        actions.append(
            createButton("Voltar ao combate", () => {
                handlePhaseChange(PHASE.CHALLENGE);
            })
        );

        return;
    }

    if (state.turn.phase !== PHASE.CHALLENGE) return;

    const attributes = [
        { id: ATTRIBUTE.LOGIC, label: "Lógica" },
        { id: ATTRIBUTE.EMPATHY, label: "Empatia" },
        { id: ATTRIBUTE.TECHNIQUE, label: "Técnica" }
    ];

    for (const attribute of attributes) {
        actions.append(
            createButton(
                attribute.label,
                () => handleStartCombatAttack(attribute.id)
            )
        );
    }
}

function renderGame() {
    const state = getState();

    renderTrust(state.trust);
    renderKeys(state.keys);
    renderRounds(state.round, state.maxRounds);
    renderPlayersPanel(state.players);
    renderTurnPanel();
    renderPawn();
    renderMovementMarkers();
    renderMovementDie();
    renderBattle(state);
}

function renderTrust(trust) {
    const container = document.querySelector(".coracoes");
    if (!container) return;

    container.replaceChildren();

    const maxTrust = 8;

    for (let index = 0; index < maxTrust; index++) {
        const heart = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "svg"
        );

        heart.classList.add("coracao");

        const use = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "use"
        );

        use.setAttribute(
            "href",
            index < trust ? "#coracao" : "#coracao-vazio"
        );

        heart.append(use);
        container.append(heart);
    }

    container.append(
        createElement("span", "vezes", `×${trust}`)
    );

    container.setAttribute(
        "aria-label",
        `${trust} de ${maxTrust} pontos de confiança`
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

    document.getElementById("active-players")?.remove();
    document.getElementById("player-powerup-hands")?.remove();
    document.getElementById("team-companion-panel")?.remove();

    const currentPlayer = getCurrentPlayer();
    const state = getState();

    if (!currentPlayer) return;

    const section = createElement("section", "indicador team-companion-panel");
    section.id = "team-companion-panel";

    section.append(createElement("h2", "", "Central da Equipe"));

    const teamList = createElement("ul", "active-player-list");

    for (const player of players) {
        const character = getCharacter(player.characterId);
        if (!character) continue;

        const item = createElement(
            "li",
            player.id === currentPlayer.id ? "jogador-atual" : "",
            `${player.name} — ${character.name}`
        );

        if (player.id === currentPlayer.id) {
            item.textContent += " (vez atual)";
        }

        teamList.append(item);
    }

    const teamSection = createElement("div", "team-members");
    teamSection.append(teamList);
    section.append(teamSection);

    const handSection = createElement("div", "team-hand");
    handSection.append(
        createElement("h3", "", `Minha mão — ${currentPlayer.name}`)
    );

    const handGrid = createElement("div", "powerup-hand-grid");

    if (!currentPlayer.hand || currentPlayer.hand.length === 0) {
        handGrid.append(
            createElement("p", "empty-hand", "Nenhuma carta na mão.")
        );
    } else {
        for (const cardId of currentPlayer.hand) {
            const card = getPowerUp(cardId);
            const imagePath = POWERUP_CARD_IMAGES[cardId];

            if (!card || !imagePath) continue;

            const cardElement = createElement("article", "powerup-card-visual");
            const image = createElement("img", "powerup-card-image");

            image.src = imagePath;
            image.alt = `${card.name}: ${card.description}`;
            image.title = card.name;
            image.loading = "lazy";

            cardElement.append(image);
            handGrid.append(cardElement);
        }
    }

    handSection.append(handGrid);
    section.append(handSection);

    const suggestionSection = createElement("div", "team-suggestion");
    suggestionSection.append(
        createElement("h3", "", "Sugestão do companheiro")
    );

    const enemyId = state.combat?.enemyId;
    const enemy = enemyId ? getEnemy(enemyId) : null;

    let targetAttribute = enemy?.weakness ?? null;
    let suggestion = "";

    if (enemy && targetAttribute) {
        const attributeNames = {
            logica: "Lógica",
            empatia: "Empatia",
            tecnica: "Técnica"
        };

        const companions = players
            .filter((player) => player.id !== currentPlayer.id)
            .map((player) => ({
                player,
                character: getCharacter(player.characterId)
            }))
            .filter((entry) => entry.character);

        companions.sort((a, b) =>
            b.character.attributes[targetAttribute] -
            a.character.attributes[targetAttribute]
        );

        const best = companions[0];

        if (best) {
            suggestion =
                `${best.player.name} (${best.character.name}) tem ` +
                `o maior atributo de ${attributeNames[targetAttribute]} ` +
                `da equipe (${best.character.attributes[targetAttribute]}). ` +
                `É uma boa opção contra ${enemy.name}.`;
        } else {
            suggestion =
                `Use ${attributeNames[targetAttribute]} para explorar ` +
                `a fraqueza de ${enemy.name}.`;
        }
    } else if (enemy) {
        const companions = players
            .filter((player) => player.id !== currentPlayer.id)
            .map((player) => ({
                player,
                character: getCharacter(player.characterId)
            }))
            .filter((entry) => entry.character);

        companions.sort((a, b) =>
            Math.max(...Object.values(b.character.attributes)) -
            Math.max(...Object.values(a.character.attributes))
        );

        const best = companions[0];

        suggestion = best
            ? `${best.player.name} (${best.character.name}) tem o maior atributo individual entre os companheiros. Considere sua participação neste combate.`
            : "Escolha o atributo mais alto disponível na equipe para enfrentar o Leviatã.";
    } else {
        suggestion =
            "Trabalhem juntos e preservem a Confiança para os próximos desafios.";
    }

    suggestionSection.append(
        createElement("p", "team-suggestion-text", suggestion)
    );

    section.append(suggestionSection);
    panel.append(section);
}

/* =========================================
   MOVIMENTAÇÃO DO PEÃO
   ========================================= */

function renderMovementControls(section) {
    // A movimentação acontece diretamente pelos marcadores do tabuleiro.
    // O D6 será controlado separadamente, fora da janela de turno.
}

function renderMovementDie() {
    const button = document.getElementById("movement-die");

    if (!button) return;

    button.hidden = true;
    button.onclick = null;
}

function handleConfirmMovement() {
    const result = movePawn(maze, selectedMovementPath);

    if (!result.ok) {
        renderTurnPanel(result.message);
        return;
    }

    selectedMovementPath = [];

    const destination = maze.nodes.find(
        (node) => node.id === result.destination
    );

    if (!destination) {
        renderTurnPanel("Não foi possível identificar a casa de destino.");
        return;
    }

    const reachedZone = destination.challengePoint === true;

    if (reachedZone && !TESTE_CAMINHOS) {
    movementCompleted = true;

        renderGame();

        renderTurnPanel(
            `O peão chegou à Zona ${destination.zoneOrder}. A equipe pode iniciar o desafio correspondente.`
        );

        return;
    }

    movementCompleted = false;

    renderGame();

    renderTurnPanel(
        `O peão avançou ${result.steps} casa(s) e chegou ao corredor ${result.destination}. Continue pelo labirinto até alcançar uma zona.`
    );
}

function handleSkipMovement() {
    const result = skipMovement();

    if (!result.ok) {
        renderTurnPanel(result.message);
        return;
    }

    const currentNode = getCurrentNode(maze);

    selectedMovementPath = [];
    movementCompleted = true;

    renderGame();

    const reachedZone = currentNode?.challengePoint === true;

    renderTurnPanel(
        reachedZone
            ? `Movimentação pulada. O peão permanece na Zona ${currentNode.zoneOrder}.`
            : "Movimentação pulada. O peão permanece no corredor. Nenhuma zona foi alcançada."
    );
}


/* =========================================
   CONTROLE DE TURNOS E FASES
   ========================================= */

    function handleStartZone1Test() {
    const player = getCurrentPlayer();

    if (!player) {
        renderTurnPanel("Nenhum jogador está ativo.");
        return;
    }

    if (getOpenRoll()) {
        renderTurnPanel("Já existe uma rolagem em andamento.");
        return;
    }

    const test = getRollTest(1);

    if (!test) {
        renderTurnPanel("Não foi possível carregar o teste da Zona 1.");
        return;
    }

    markZoneVisited("zona-1");
    setZoneResponsible("zona-1", player.id);

    try {
        const roll = startRoll(player.id, "zone1", {
            context: { zoneId: "zona-1" },
            handler: {
                evaluate(currentRoll) {
                    return {
                        failure: isRollTestFailure(1, currentRoll.value),
                        trustLoss: test.trustLoss
                    };
                },

                onResolve() {
                    markZoneCompleted("zona-1");
                    return { zoneCompleted: true };
                }
            }
        });

        renderTurnPanel(
            `D6: ${roll.value}. ` +
            (roll.failure
                ? "Resultado de falha. A equipe pode usar suas reações antes de confirmar."
                : "Resultado favorável. Confirme para concluir o desafio.")
        );
    } catch (error) {
        renderTurnPanel(`Erro ao iniciar o teste: ${error.message}`);
    }
}

function handleResolveZone1Test() {
    if (!getOpenRoll()) {
        renderTurnPanel("Não existe teste aberto para confirmar.");
        return;
    }

    try {
        const result = closeRoll();

        if (result.defeat) {
            setStatus(STATUS.DEFEATED);
        }

        if (!result.defeat) {
            const phaseResult = enterPhase(PHASE.END);

            if (!phaseResult.ok) {
                renderTurnPanel(phaseResult.message);
                return;
            }
        }

        renderGame();

        renderTurnPanel(
            result.defeat
                ? "A Confiança chegou a zero. A equipe foi derrotada."
                : result.failure
                    ? `Teste concluído. Falha no D6: ${result.value}. Confiança perdida: ${result.trustLoss}.`
                    : `Teste concluído com sucesso! Resultado do D6: ${result.value}.`
        );
    } catch (error) {
        renderTurnPanel(`Erro ao concluir o teste: ${error.message}`);
    }
}

function handleBeginZoneCombat(zoneOrder) {
    const player = getCurrentPlayer();
    const enemyId = getZoneEnemyId(zoneOrder);

    const currentNode = getCurrentNode(maze);

    if (
        !currentNode ||
        currentNode.challengePoint !== true ||
        currentNode.zoneOrder !== zoneOrder
    ) {
        renderTurnPanel("O combate só pode começar no centro da zona.");
        return;
    }

    console.log("DIAGNÓSTICO DO COMBATE:", {
    zoneOrder,
    enemyId,
    enemies: getState().enemies.map(enemy => ({
        id: enemy.id,
        life: enemy.life,
        defeated: enemy.defeated
    }))
});

    if (!player || !enemyId) {
        renderTurnPanel("Não foi possível identificar o jogador ou inimigo da zona.");
        return;
    }

    const zoneId = `zona-${zoneOrder}`;

    setZoneResponsible(zoneId, player.id);

    const result = beginCombat(enemyId);

    if (!result.ok) {
        renderTurnPanel(result.message);
        return;
    }

    battleFeedback = "";

    renderGame();
}

function handleStartZone4Event() {
    const player = getCurrentPlayer();
    const currentNode = getCurrentNode(maze);

    if (!player) {
        renderTurnPanel("Nenhum jogador está ativo.");
        return;
    }

    if (
        !currentNode ||
        currentNode.challengePoint !== true ||
        currentNode.zoneOrder !== 4
    ) {
        renderTurnPanel("O evento só pode começar no centro da Zona 4.");
        return;
    }

    if (getOpenRoll()) {
        renderTurnPanel("Já existe uma rolagem em andamento.");
        return;
    }

    markZoneVisited("zona-4");
    setZoneResponsible("zona-4", player.id);

    const result = startEvent();

    if (!result.ok) {
        renderTurnPanel(result.message);
        return;
    }

    eventFeedback = "D6 rolado! A carta do evento foi selecionada.";
    renderGame();
}

function handleResolveZone4Event() {
    const result = resolveEvent();

    if (!result.ok) {
        renderTurnPanel(result.message);
        return;
    }

    if (result.awaitingRoll) {
        eventFeedback =
            `${result.event.title}: uma segunda rolagem é necessária.`;
        renderGame();
        return;
    }

    handleFinishZone4Event(result);
}

function handleFinishZone4Event(result = null) {
    const finalResult = result ?? finishEvent();

    if (!finalResult.ok) {
        renderTurnPanel(finalResult.message);
        return;
    }

    if (finalResult.defeat) {
        setStatus(STATUS.DEFEATED);
    } else {
        const phaseResult = enterPhase(PHASE.END);

        if (!phaseResult.ok) {
            renderTurnPanel(phaseResult.message);
            return;
        }
    }

    const effect = finalResult.effect;
    let message = `${finalResult.event.title}: `;

    if (effect?.type === "trustLoss") {
        message += `a equipe perdeu ${effect.trustLoss} ponto(s) de Confiança.`;
    } else if (effect?.type === "drawPowerUp") {
        message += effect.cardId
            ? "o jogador recebeu uma carta de Power-up."
            : "o baralho de Power-ups estava vazio.";
    } else if (effect?.type === "termsOfUse") {
        message += effect.skipNextTurn
            ? "resultado de 1 a 3: o próximo jogador perderá o turno."
            : "resultado de 4 a 6: ninguém perderá o turno.";
    } else if (effect?.type === "confirmshaming") {
        message += effect.failed
            ? `falha! Total ${effect.total}. A equipe perdeu ${effect.trustLoss} ponto de Confiança.`
            : `sucesso! Total ${effect.total}. A equipe não perdeu Confiança.`;
    } else if (effect?.type === "shortcut") {
        message += "o evento foi concluído. O deslocamento especial ainda precisa ser aplicado.";
    } else if (effect?.type === "loop") {
        message += "a equipe entrou no Loop Infinito. O deslocamento ainda precisa ser definido.";
    }

    if (finalResult.warnings?.length) {
        message += ` ${finalResult.warnings.join(" ")}`;
    }

    if (finalResult.defeat) {
        message += " A equipe foi derrotada!";
    }

    eventFeedback = message;
    renderGame();
    renderTurnPanel(message);
}

function renderTurnPanel(message = "") {
    const panel = document.querySelector(".area-principal");
    if (!panel) return;

    const previous = document.getElementById("turn-controls");
    if (previous) previous.remove();

    const info = getRoundInfo();
const state = getState();
const currentPlayer = getCurrentPlayer();

// Não exibir painel sobre o tabuleiro durante a movimentação ou combate.
if (
    !info.gameOver &&
    (
        info.phase === PHASE.MOVEMENT ||
        state.combat.enemyId !== null
    )
) {
    return;
}

const currentNode = getCurrentNode(maze);

console.log("DIAGNÓSTICO — POSIÇÃO ATUAL DO PEÃO:", {
    currentNode,
    zoneOrder: currentNode?.zoneOrder,
    challengePoint: currentNode?.challengePoint,
    type: currentNode?.type
});
const isZoneOne =
    info.phase === PHASE.CHALLENGE &&
    currentNode?.zoneOrder === 1;

const section = createElement("section", "indicador turn-controls");
    section.id = "turn-controls";

    if (isZoneOne) {
    section.classList.add("zone1-challenge-modal");

    section.append(
        createElement("h2", "", "Zona 1 — Anúncio Chamativo")
    );
} else {
    section.append(
        createElement("h2", "", "Turno atual"),
        createElement(
            "p",
            "turn-player",
            currentPlayer
                ? `Vez de ${currentPlayer.name}`
                : "Nenhum jogador ativo"
        ),
        createElement(
            "p",
            "turn-round",
            `Rodada ${info.round} de ${info.maxRounds}`
        ),
        createElement(
            "p",
            "turn-phase",
            `Fase: ${PHASE_LABELS[info.phase] ?? "Desconhecida"}`
        )
    );
}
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

        } else if (info.phase === PHASE.CHALLENGE) {
        const currentNode = getCurrentNode(maze);
        const roll = getOpenRoll();

        const zoneOrder = currentNode?.zoneOrder;

        const zoneEnemyId = getZoneEnemyId(zoneOrder);

const isZoneCenter = currentNode?.challengePoint === true;

const defeatedEnemy =
    isZoneCenter &&
    zoneEnemyId !== null &&
    getEnemyState(zoneEnemyId)?.defeated;

        if (defeatedEnemy) {
            section.append(
                createElement(
                    "p",
                    "turn-pending",
                    "Inimigo derrotado! O desafio foi concluído."
                ),
                createButton(
                    "Concluir desafio e avançar",
                    () => handlePhaseChange(PHASE.END)
                )
            );

            panel.append(section);
            return;
        }

                if (zoneOrder === 4 && isZoneCenter) {
            if (roll?.type === EVENT_ROLL_TYPE.SELECT) {
                const event = getEventByRoll(roll.value);

                if (event) {
                    section.append(
                    createElement(
                        "div",
                        "zone4-event-card",
                        `🎲 Resultado do D6: ${roll.value}`
                    ),
                    createEventCardImage(event),
                    createButton(
                        "Revelar e resolver evento",
                        handleResolveZone4Event
                    )
                );
                }
            } else if (
                roll?.type === EVENT_ROLL_TYPE.TERMS_OF_USE ||
                roll?.type === EVENT_ROLL_TYPE.CONFIRMSHAMING
            ) {
                const isTerms = roll.type === EVENT_ROLL_TYPE.TERMS_OF_USE;

                const event = getEventById(
    isTerms ? EVENT_ID.TERMS_OF_USE : EVENT_ID.CONFIRMSHAMING
);

section.append(
    createEventCardImage(event),
    createElement(
        "div",
        "zone4-dice-result",
        `🎲 Resultado do D6: ${roll.value}`
    ),
    createElement(
        "p",
        "turn-pending",
        isTerms
            ? "Confirme para verificar se o próximo jogador perderá o turno."
            : "Confirme para calcular o resultado com o atributo Empatia."
    ),
    createButton(
        "Confirmar resultado",
        () => handleFinishZone4Event()
    )
);
            } else {
                section.append(
                    createElement(
                        "p",
                        "turn-pending",
                        "A equipe encontrou um evento no Labirinto do Cancelamento."
                    ),
                    createButton(
                        "Iniciar evento",
                        handleStartZone4Event
                    )
                );
            }
        } else if (zoneOrder === 1) {
    if (roll) {
        section.append(
            createElement(
                "div",
                "zone1-dice-result",
                `🎲 ${roll.value}`
            ),
            createElement(
                "p",
                "turn-pending",
                roll.failure
                    ? "Falha: a equipe perderá 1 ponto de Confiança ao confirmar."
                    : "Sucesso: não haverá perda de Confiança."
            ),
            createButton(
                "Confirmar resultado",
                handleResolveZone1Test
            )
        );
    } else {
        section.append(
            createElement(
                "p",
                "turn-pending",
                "Role o dado para resolver o desafio."
            ),
            createButton(
                "🎲 Rolar D6",
                handleStartZone1Test
            )
        );
    }}else if (
    currentNode?.challengePoint === true &&
    [2, 3, 5].includes(zoneOrder)
) {
            const enemyId = getZoneEnemyId(zoneOrder);

            if (state.combat.enemyId === null) {
                section.append(
                    createElement(
                        "p",
                        "turn-pending",
                        `Zona ${zoneOrder}. Inicie o combate contra o inimigo desta área.`
                    )
                );

                section.append(
                    createButton(
                        "Iniciar combate",
                        () => handleBeginZoneCombat(zoneOrder)
                    )
                );
            } else {
                section.append(
                    createElement(
                        "p",
                        "turn-pending",
                        "Combate iniciado. Os controles de ataque serão apresentados nesta etapa."
                    )
                );
            }
        } else if (!currentNode?.challengePoint && state.combat.enemyId === null) {
            section.append(
                createElement(
                    "p",
                    "turn-pending",
                    "Nenhuma zona foi alcançada. Não há desafio disponível neste turno."
                )
            );

            section.append(
                createButton(
                    "Seguir para encerramento",
                    () => handlePhaseChange(PHASE.END)
                )
            );
        } else {
            section.append(
                createElement(
                    "p",
                    "turn-pending",
                    "A equipe alcançou uma zona. O desafio correspondente ainda precisa ser resolvido."
                )
            );
        }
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
