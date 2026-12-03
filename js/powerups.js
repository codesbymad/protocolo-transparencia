import { ATTRIBUTE } from "./characters.js"
import { rollD6 } from "./dice.js"
import { resetDeck, drawCard, discardCard } from "./deck.js"
import { isMiniBoss, isFinalBoss, getEnemyState } from "./enemies.js"
import { getState, getPlayer, addCardToHand, removeCardFromHand, addActiveEffect, addBossPowerUp, changeTrust, getPendingRoll, updatePendingRoll } from "./gameState.js"

export const POWERUP_ID = Object.freeze({
    LUPA: "lupa-transparencia",
    MODO_LEITOR: "modo-leitor",
    CHECKLIST: "checklist-etico",
    PRINT: "print-evidencia",
    BOTAO: "botao-cancelar-facil",
    CENTRAL: "central-ajuda-humana"
})

export const POWERUP_KIND = Object.freeze({
    ARMED: "armed",
    TRUST: "trust",
    REROLL: "reroll",
    CANCEL_FAILURE: "cancelFailure",
    MINI_BOSS_DAMAGE: "miniBossDamage"
})

export const POWERUP_RULES = Object.freeze({
    cancelFailureRollTypes: Object.freeze(["attack"])
})

function definePowerUp({ id, name, description, kind, countsAgainstBoss = true, data = {} }){
    if (!Object.values(POWERUP_KIND).includes(kind)){
        throw new Error(`Tipo inválido para ${id}: ${kind}`)
    }
    return Object.freeze({ id, name, description, kind, countsAgainstBoss, data: Object.freeze({...data})})
}

const POWERUPS = Object.freeze([
    definePowerUp({
        id: POWERUP_ID.LUPA,
        name: "Lupa da Transparência",
        description: "+2 em teste de Lógica.",
        kind: POWERUP_KIND.ARMED,
        data: { attribute: ATTRIBUTE.LOGIC, bonus: 2 },
    }),
    definePowerUp({
        id: POWERUP_ID.MODO_LEITOR,
        name: "Modo Leitor",
        description: "Cancela uma falha de combate, como se ela não tivesse acontecido.",
        kind: POWERUP_KIND.CANCEL_FAILURE,
    }),
    definePowerUp({
        id: POWERUP_ID.CHECKLIST,
        name: "Checklist Ético",
        description: "+1 de dano extra.",
        kind: POWERUP_KIND.ARMED,
        data: { damageBonus: 1 },
    }),
    definePowerUp({
        id: POWERUP_ID.PRINT,
        name: "Print Evidência",
        description: "Permite refazer uma rolagem.",
        kind: POWERUP_KIND.REROLL,
    }),
    definePowerUp({
        id: POWERUP_ID.BOTAO,
        name: "Botão de Cancelar Fácil",
        description: "Causa automaticamente 1 de dano a um mini-chefe.",
        kind: POWERUP_KIND.MINI_BOSS_DAMAGE,
        countsAgainstBoss: false,
        data: { amount: 1 },
    }),
    definePowerUp({
        id: POWERUP_ID.CENTRAL,
        name: "Central de Ajuda Humana",
        description: "Recupera 2 pontos de Confiança.",
        kind: POWERUP_KIND.TRUST,
        data: { amount: 2 },
    }),
])

export function getAllPowerUps(){
    return POWERUPS
}

export function getPowerUp(powerUpId){
    return POWERUPS.find((p) => p.id === powerUpId) || null
}

export function powerUpExists(powerUpId){
    return getPowerUp(powerUpId) !== null
}

export const DEFAULT_DECK_COMPOSITION = Object.freeze(
    Object.fromEntries(POWERUPS.map((p) => [p.id, 1]))
)

export function buildDeckCardList(composition = DEFAULT_DECK_COMPOSITION){
    const list = []
    for (const [id, count] of Object.entries(composition)){
        if(!powerUpExists(id)){
            throw new Error(`Power-up desconhecido na composição: ${id}`)
        }
        if (!Number.isInteger(count) || count < 0) {
            throw new Error(`Quantidade inválida para ${id}: ${count}`)
        }
        for (let i = 0; i < count; i++) list.push(id)
    }
    return list
}

export function setupPowerUpDeck(composition = DEFAULT_DECK_COMPOSITION, random = Math.random){
    return resetDeck(getState().powerUpDeck, buildDeckCardList(composition), random)
}

export function drawPowerUpFor(playerId, random = Math.random){
    if (!getPlayer(playerId)) return null
    const cardId = drawCard(getState().powerUpDeck, random)
    if (cardId === null) return null
    addCardToHand(playerId, cardId)
    return cardId
}

export function dealInitialPowerUps(random = Math.random){
    return getState().players.map((p) => ({
        playerId: p.id,
        cardId: drawPowerUpFor(p.id, random)
    }))
}

export function playerHasCard(playerId, cardId){
    const player = getPlayer(playerId)
    return player !== null && player.hand.includes(cardId)
}

export const PLAY_BLOCK = Object.freeze({
    UNKNOWN_CARD: "unknownCard",
    UNKNOWN_PLAYER: "unknownPlayer",
    NOT_IN_HAND: "notInHand",
    NO_PENDING_ROLL: "noPendingRoll",
    NO_FAILURE: "noFailure",
    WRONG_ROLL_TYPE: "wrongRollType",
    NOT_MINI_BOSS_COMBAT: "notMiniBossCombat"
})

const PLAY_BLOCK_MESSAGES = Object.freeze({
    [PLAY_BLOCK.UNKNOWN_CARD]: "Carta desconhecida.",
    [PLAY_BLOCK.UNKNOWN_PLAYER]: "Jogador desconhecido.",
    [PLAY_BLOCK.NOT_IN_HAND]: "O jogador não tem esta carta na mão.",
    [PLAY_BLOCK.NO_PENDING_ROLL]: "Não há nenhuma rolagem para usar esta carta.",
    [PLAY_BLOCK.NO_FAILURE]: "Não há uma falha para cancelar.",
    [PLAY_BLOCK.WRONG_ROLL_TYPE]: "Esta carta não vale para este tipo de rolagem.",
    [PLAY_BLOCK.NOT_MINI_BOSS_COMBAT]: "Esta carta só pode ser usada em combate contra um mini-chefe.",
})

function blocked(reason){
    return { ok: false, reason, message: PLAY_BLOCK_MESSAGES[reason] }
}

export function canPlayPowerUp(playerId, cardId){
    const powerUp = getPowerUp(cardId)
    if (!powerUp) return blocked(PLAY_BLOCK.UNKNOWN_CARD)
    if (!getPlayer(playerId)) return blocked(PLAY_BLOCK.UNKNOWN_PLAYER)
    if (!playerHasCard(playerId, cardId)) return blocked(PLAY_BLOCK.NOT_IN_HAND)

    switch (powerUp.kind){
        case POWERUP_KIND.REROLL: {
            if (getPendingRoll() === null) return blocked(PLAY_BLOCK.NO_PENDING_ROLL)
            break
        }
        case POWERUP_KIND.CANCEL_FAILURE: {
            const roll = getPendingRoll()
            if (roll === null) return blocked(PLAY_BLOCK.NO_PENDING_ROLL)
            if (!POWERUP_RULES.cancelFailureRollTypes.includes(roll.type)){
                return blocked(PLAY_BLOCK.WRONG_ROLL_TYPE)
            }
            if (roll.failure !== true || roll.failureCancelled === true){
                return blocked(PLAY_BLOCK.NO_FAILURE)
            }
            break
        }
        case POWERUP_KIND.MINI_BOSS_DAMAGE: {
            const enemyId = getState().combat.enemyId
            if (enemyId === null || !isMiniBoss(enemyId)) {
                return blocked(PLAY_BLOCK.NOT_MINI_BOSS_COMBAT)
            }
            const enemyState = getEnemyState(enemyId)
            if (enemyState === null || enemyState.defeated) {
                return blocked(PLAY_BLOCK.NOT_MINI_BOSS_COMBAT)
            }
            break
        }
        default:
            break
    }
    return { ok: true }
}

export function rerollPendingRoll() {
    const roll = getPendingRoll()
    if (roll === null) return null
    const oldValue = roll.value
    const newValue = rollD6()
    updatePendingRoll({ value: newValue, failure: null, failureCancelled: false })
    return { oldValue, newValue }
}

function applyEffect(playerId, powerUp) {
    switch (powerUp.kind) {
        case POWERUP_KIND.ARMED: {
            const armed = addActiveEffect({ effectId: powerUp.id, playerId, data: powerUp.data })
            return {
                type: powerUp.kind,
                effectInstanceId: armed.instanceId,
                effectId: powerUp.id,
                data: armed.data
            }
        }
        case POWERUP_KIND.TRUST: {
            const trustBefore = getState().trust
            const trustAfter = changeTrust(powerUp.data.amount)
            return { type: powerUp.kind, requested: powerUp.data.amount, trustBefore, trustAfter }
        }
        case POWERUP_KIND.REROLL: {
            const result = rerollPendingRoll()
            return { type: powerUp.kind, oldValue: result.oldValue, newValue: result.newValue }
        }
        case POWERUP_KIND.CANCEL_FAILURE: {
            updatePendingRoll({ failureCancelled: true })
            return { type: powerUp.kind }
        }
        case POWERUP_KIND.MINI_BOSS_DAMAGE: {
            return {
                type: powerUp.kind,
                enemyId: getState().combat.enemyId,
                amount: powerUp.data.amount,
                automatic: true
            }
        }
        default:
            throw new Error(`Tipo de Power-up sem tratamento: ${powerUp.kind}`)
    }
}

export function playPowerUp(playerId, cardId) {
    const verdict = canPlayPowerUp(playerId, cardId)
    if (!verdict.ok) return verdict

    const powerUp = getPowerUp(cardId)
    const state = getState()
    const inFinalBossCombat = state.combat.enemyId !== null && isFinalBoss(state.combat.enemyId)

    removeCardFromHand(playerId, cardId)
    discardCard(state.powerUpDeck, cardId)

    let bossPowerUpCount = null
    if (inFinalBossCombat && powerUp.countsAgainstBoss) {
        bossPowerUpCount = addBossPowerUp(cardId)
    }

    const effect = applyEffect(playerId, powerUp)
    return { ok: true, powerUpId: cardId, playerId, effect, bossPowerUpCount }
}
