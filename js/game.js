
import { CONFIG, resetState, getState } from "./gameState.js";
import { getEnemySetup } from "./enemies.js";
import { characterExists } from "./characters.js";

export function startNewGame(players) {
    if (!Array.isArray(players)) {
        throw new Error("A lista de jogadores é inválida.");
    }

    if (
        players.length < CONFIG.MIN_PLAYERS ||
        players.length > CONFIG.MAX_PLAYERS
    ) {
        throw new Error(
            `A partida precisa de ${CONFIG.MIN_PLAYERS} a ${CONFIG.MAX_PLAYERS} jogadores.`
        );
    }

    const normalizedPlayers = players.map((player, index) => {
        const name = player.name?.trim();
        const characterId = player.characterId;

        if (!name) {
            throw new Error(`Informe o nome do Jogador ${index + 1}.`);
        }

        if (!characterExists(characterId)) {
            throw new Error(`Personagem inválido para ${name}.`);
        }

        return {
            id: `player-${index + 1}`,
            name,
            characterId
        };
    });

    resetState({
        players: normalizedPlayers,
        enemies: getEnemySetup()
    });

    return getState();
}
