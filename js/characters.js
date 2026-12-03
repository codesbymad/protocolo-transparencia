import { getPlayer, getState, setAbilityUsed, setActiveListeningUsed } from "./gameState.js";

export const ATTRIBUTE = Object.freeze({
    LOGIC: "logica",
    EMPATHY: "empatia",
    TECHNIQUE: "tecnica"
})

export const ABILITY_USAGE = Object.freeze({
    ONCE_PER_ROUND: "oncePerRound",
    ONCE_PER_COMBAT_TEAM: "oncePerCombatTeam"
})

function defineCharacter({id, name, attributes, ability}){
    return Object.freeze({
        id,
        name,
        attributes: Object.freeze({
            ...attributes
        }),
        ability: Object.freeze({
            ...ability
        })
    })
}


const CHARACTERS = Object.freeze([
    defineCharacter({
        id: "designer-etico",
        name: "Designer Ético",
        attributes: {
            [ATTRIBUTE.LOGIC]: 2,
            [ATTRIBUTE.EMPATHY]: 2,
            [ATTRIBUTE.TECHNIQUE]: 1
        },
        ability: {
            name: "Revisão de Fluxo",
            description: "Uma vez por rodada, permite que um aliado refaça uma rolagem.",
            usage: ABILITY_USAGE.ONCE_PER_ROUND
        },
    }),

    defineCharacter({
        id: "pesquisadora-usuario",
        name: "Pesquisadora de Usuários",
        attributes: {
            [ATTRIBUTE.LOGIC]: 1,
            [ATTRIBUTE.EMPATHY]: 3,
            [ATTRIBUTE.TECHNIQUE]: 1
        },
        ability: {
            name: "Escuta Ativa",
            description: "Concede +1 ao primeiro ataque da equipe em cada combate. Uma vez por combate, mesmo com mais de uma Pesquisadora.",
            usage: ABILITY_USAGE.ONCE_PER_COMBAT_TEAM
        },
    }),

    defineCharacter({
        id: "desenvolvedora",
        name: "Desenvolvedora",
        attributes: {
            [ATTRIBUTE.LOGIC]: 2,
            [ATTRIBUTE.EMPATHY]: 1,
            [ATTRIBUTE.TECHNIQUE]: 3
        },
        ability: {
            name: "Inspeção de Código",
            description: "Uma vez por rodada, concede +2 em um teste de Técnica de um aliado.",
            usage: ABILITY_USAGE.ONCE_PER_ROUND
        },
    }),

    defineCharacter({
        id: "mediador",
        name: "Mediador",
        attributes: {
            [ATTRIBUTE.LOGIC]: 1,
            [ATTRIBUTE.EMPATHY]: 2,
            [ATTRIBUTE.TECHNIQUE]: 2
        },
        ability: {
            name: "Gestão de Crise",
            description: "Uma vez por rodada, na primeira falha de teste, recupera 1 ponto de Confiança.",
            usage: ABILITY_USAGE.ONCE_PER_ROUND
        },
    }),
])


export function getAllCharacters(){
    return CHARACTERS
}

export function getCharacter(characterId){
    return CHARACTERS.find((c) => c.id === characterId) || null
}

export function characterExists(characterId){
    return getCharacter(characterId) !== null
}

export function getAttribute(characterId, attribute){
    const character = getCharacter(characterId)
    if (!character) return null
    const value = character.attributes[attribute]
    return value === undefined ? null : value
}

export function getPlayerCharacter(playerId){
    const player = getPlayer(playerId)
    if (!player) return null
    return getCharacter(player.characterId)
}

export function getPlayerAttribute(playerId, attribute){
    const player = getPlayer(playerId)
    if (!player) return null
    return getAttribute(player.characterId, attribute)
}

export function isAbilityAvailable(playerId){
    const player = getPlayer(playerId)
    const character = getPlayerCharacter(playerId)
    if (!player || !character) return false

    switch (character.ability.usage){
        case ABILITY_USAGE.ONCE_PER_ROUND: return !player.abilityUsedThisRound
        case ABILITY_USAGE.ONCE_PER_COMBAT_TEAM: {
            const combat = getState().combat
            return combat.enemyId !== null && !combat.activeListeningUsed   
        }
        default: return false
    }
}

export function markAbilityUsed(playerId){
    if (!isAbilityAvailable(playerId)) return false

    const usage = getPlayerCharacter(playerId).ability.usage
    if (usage === ABILITY_USAGE.ONCE_PER_ROUND){
        return setAbilityUsed(playerId, true)
    }

    setActiveListeningUsed(true)
    return true
}