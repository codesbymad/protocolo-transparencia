import { CONFIG, getState, getPlayer, changeTrust, getPendingRoll, setPendingRoll, updatePendingRoll, clearPendingRoll } from "./gameState.js";
import { rollD6 } from "./dice.js";
import { isAbilityAvailable, markAbilityUsed } from "./characters.js";
import { playPowerUp, rerollPendingRoll } from "./powerups.js";

export const CODE_INSPECTION_BONUS = 2
export const CRISIS_MANAGEMENT_RECOVERY = 1
export const DEFAULT_TRUST_LOSS = 1

export const ABILITY = Object.freeze({
    FLOW_REVIEW: "flowReview",
    CODE_INSPECTION: "codeInspection",
    CRISIS_MANAGEMENT: "crisisManagement",
    ACTIVE_LISTENING: "activeListening"
})

const ABILITY_BY_CHARACTER = Object.freeze({
    "designer-etico": ABILITY.FLOW_REVIEW,
    "desenvolvedora": ABILITY.CODE_INSPECTION,
    "mediador": ABILITY.CRISIS_MANAGEMENT,
    "pesquisadora-usuario": ABILITY.ACTIVE_LISTENING
})

const REACTIVE_ABILITIES = Object.freeze([ABILITY.FLOW_REVIEW, ABILITY.CODE_INSPECTION])

export const ABILITY_BLOCK = Object.freeze({
    UNKNOWN_PLAYER: "unknownPlayer",
    AUTOMATIC_ABILITY: "automaticAbility",
    NO_OPEN_ROLL: "noOpenRoll",
    ALREADY_USED: "alreadyUsed",
    NOT_AN_ALLY: "notAnAlly",
    ALREADY_INSPECTED: "alreadyInspected",
    NOT_APPLICABLE: "notApplicable"
})

const ABILITY_BLOCK_MESSAGES = Object.freeze({
    [ABILITY_BLOCK.UNKNOWN_PLAYER]: "Jogador desconhecido.",
    [ABILITY_BLOCK.AUTOMATIC_ABILITY]: "Esta habilidade é automática ou não pode ser usada como reação.",
    [ABILITY_BLOCK.NO_OPEN_ROLL]: "Não há nenhuma rolagem aberta para usar esta habilidade.",
    [ABILITY_BLOCK.ALREADY_USED]: "A habilidade já foi usada nesta rodada.",
    [ABILITY_BLOCK.NOT_AN_ALLY]: "A Inspeção de Código só vale para a rolagem de outro jogador.",
    [ABILITY_BLOCK.ALREADY_INSPECTED]: "Esta rolagem já recebeu uma Inspeção de Código.",
    [ABILITY_BLOCK.NOT_APPLICABLE]: "A habilidade não se aplica a esta rolagem."
})

function abilityBlocked(reason, message) {
    return { ok: false, reason, message: message || ABILITY_BLOCK_MESSAGES[reason] }
}

let activeHandler = null
let closing = false

function assertNotClosing(action) {
    if (closing) {
        throw new Error(`Não é possível executar ${action} durante o encerramento da rolagem.`)
    }
}

function dropOrphanHandler() {
    if (activeHandler !== null && getPendingRoll() === null) {
        activeHandler = null
    }
}

function assertManagedRoll() {
    if (getPendingRoll() !== null && activeHandler === null) {
        throw new Error("Há uma rolagem aberta fora do rolls.js. Somente rolls.js abre e fecha rolagens.")
    }
}

function cloneData(value, label) {
    try {
        return structuredClone(value)
    } catch (error) {
        throw new Error(`${label} deve conter apenas dados simples (sem funções).`)
    }
}

function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value)
}


function copyRoll(roll) {
    return {
        ...roll,
        modifiers: roll.modifiers.map((m) => ({ ...m })),
        context: structuredClone(roll.context),
    }
}

function validateHandler(handler) {
    if (!isPlainObject(handler) || typeof handler.evaluate !== "function") {
        throw new Error("O handler precisa ser um objeto com a função evaluate(roll).")
    }
    if (handler.canUseAbility !== undefined && typeof handler.canUseAbility !== "function") {
        throw new Error("handler.canUseAbility, se existir, deve ser uma função.")
    }
    if (handler.onResolve !== undefined && typeof handler.onResolve !== "function") {
        throw new Error("handler.onResolve, se existir, deve ser uma função.")
    }
}

function validateEvaluation(evaluation) {
    if (!isPlainObject(evaluation)) {
        throw new Error("evaluate deve devolver um objeto { failure, trustLoss? }.")
    }
    const { failure, trustLoss } = evaluation
    if (failure !== true && failure !== false && failure !== null) {
        throw new Error("evaluate deve devolver failure como true, false ou null.")
    }
    if (trustLoss !== undefined && (!Number.isInteger(trustLoss) || trustLoss < 1)) {
        throw new Error("evaluate deve devolver trustLoss como inteiro maior ou igual a 1.")
    }
    return evaluation
}

function runEvaluate(handler, roll) {
    return validateEvaluation(handler.evaluate(copyRoll(roll)))
}

function reevaluate() {
    const evaluation = runEvaluate(activeHandler, getPendingRoll())
    updatePendingRoll({ failure: evaluation.failure })
    return evaluation
}

export function sumModifiers(roll) {
    if (!roll || !Array.isArray(roll.modifiers)) return 0
    return roll.modifiers.reduce((total, m) => total + m.amount, 0)
}

export function getOpenRoll() {
    dropOrphanHandler()
    const roll = getPendingRoll()
    return roll === null ? null : copyRoll(roll)
}

export function hasOpenRoll() {
    dropOrphanHandler()
    return getPendingRoll() !== null
}

export function startRoll(playerId, type, options = {}) {
    assertNotClosing("iniciar uma nova rolagem")
    dropOrphanHandler()
    if (!isPlainObject(options)) {
        throw new Error("startRoll espera um objeto de opções { handler, context }.")
    }
    const { handler, context = {} } = options
    if (!getPlayer(playerId)) {
        throw new Error(`Jogador inexistente: ${playerId}`)
    }
    if (typeof type !== "string" || type.trim() === "") {
        throw new Error("O tipo da rolagem deve ser um texto não vazio.")
    }
    validateHandler(handler)
    if (!isPlainObject(context)) {
        throw new Error("context deve ser um objeto.")
    }
    const contextCopy = cloneData(context, "context")
    if (getPendingRoll() !== null) {
        throw new Error("Já existe uma rolagem aberta. Feche ou cancele antes de abrir outra.")
    }
    setPendingRoll({
        type,
        playerId,
        value: rollD6(),
        failure: null,
        failureCancelled: false,
        modifiers: [],
        context: contextCopy,
    })
    activeHandler = handler
    try {
        reevaluate()
    } catch (error) {
        clearPendingRoll()
        activeHandler = null
        throw error
    }
    return copyRoll(getPendingRoll())
}

export function playReactionPowerUp(playerId, cardId) {
    assertNotClosing("usar um Power-up")
    dropOrphanHandler()
    assertManagedRoll()
    const result = playPowerUp(playerId, cardId)
    if (!result.ok) return result
    if (getPendingRoll() === null) return { ...result, roll: null }
    reevaluate()
    return { ...result, roll: copyRoll(getPendingRoll()) }
}

function askHandler(abilityId, roll, userId) {
    if (typeof activeHandler.canUseAbility !== "function") return null
    const verdict = activeHandler.canUseAbility(abilityId, copyRoll(roll), userId)
    if (!isPlainObject(verdict) || typeof verdict.ok !== "boolean") {
        throw new Error("canUseAbility deve devolver { ok: boolean, message?: string }.")
    }
    return verdict
}

export function checkAbilityUse(playerId) {
    assertNotClosing("verificar uma habilidade")
    dropOrphanHandler()
    const player = getPlayer(playerId)
    if (!player) return abilityBlocked(ABILITY_BLOCK.UNKNOWN_PLAYER)
    const abilityId = ABILITY_BY_CHARACTER[player.characterId]
    if (!REACTIVE_ABILITIES.includes(abilityId)) {
        return abilityBlocked(ABILITY_BLOCK.AUTOMATIC_ABILITY)
    }
    const roll = getPendingRoll()
    if (roll === null) return abilityBlocked(ABILITY_BLOCK.NO_OPEN_ROLL)
    assertManagedRoll()
    if (!isAbilityAvailable(playerId)) return abilityBlocked(ABILITY_BLOCK.ALREADY_USED)
    if (abilityId === ABILITY.CODE_INSPECTION) {
        if (roll.playerId === playerId) return abilityBlocked(ABILITY_BLOCK.NOT_AN_ALLY)
        if (roll.modifiers.some((m) => m.source === ABILITY.CODE_INSPECTION)) {
            return abilityBlocked(ABILITY_BLOCK.ALREADY_INSPECTED)
        }
    }
    const verdict = askHandler(abilityId, roll, playerId)
    if (abilityId === ABILITY.CODE_INSPECTION) {
        if (verdict === null || verdict.ok !== true) {
            return abilityBlocked(ABILITY_BLOCK.NOT_APPLICABLE, verdict && verdict.message)
        }
    } else if (verdict !== null && verdict.ok === false) {
        return abilityBlocked(ABILITY_BLOCK.NOT_APPLICABLE, verdict.message)
    }
    return { ok: true, abilityId }
}

export function useAbility(playerId) {
    assertNotClosing("usar uma habilidade")
    const check = checkAbilityUse(playerId)
    if (!check.ok) return check
    const { abilityId } = check
    const current = getPendingRoll()
    const snapshot = {
        value: current.value,
        failure: current.failure,
        failureCancelled: current.failureCancelled,
        modifiers: current.modifiers.map((m) => ({ ...m })),
    }
    let effect
    try{
        if (abilityId === ABILITY.FLOW_REVIEW) {
            const result = rerollPendingRoll()
            if (result === null) throw new Error("Não foi possível refazer a rolagem.")
            effect = { type: "reroll", oldValue: result.oldValue, newValue: result.newValue }
        } else {
            updatePendingRoll({
                modifiers: [
                    ...snapshot.modifiers,
                    { source: ABILITY.CODE_INSPECTION, amount: CODE_INSPECTION_BONUS },
                ],
            })
            effect = { type: "modifier", source: ABILITY.CODE_INSPECTION, amount: CODE_INSPECTION_BONUS }
        }
        reevaluate()
        if (!markAbilityUsed(playerId)) {
            throw new Error("Inconsistência: a habilidade estava disponível, mas não pôde ser marcada como usada.")
        }
    } catch (error) {
        updatePendingRoll(snapshot)
        throw error
    }
    return { ok: true, abilityId, effect, roll: copyRoll(getPendingRoll()) }
}

function applyCrisisManagement() {
    const results = []
    for (const player of getState().players) {
        if (ABILITY_BY_CHARACTER[player.characterId] !== ABILITY.CRISIS_MANAGEMENT) continue
        if (!isAbilityAvailable(player.id)) continue
        const trustBefore = getState().trust
        if (trustBefore >= CONFIG.MAX_TRUST) continue
        if (!markAbilityUsed(player.id)) continue
        const trustAfter = changeTrust(CRISIS_MANAGEMENT_RECOVERY)
        results.push({ playerId: player.id, recovered: trustAfter - trustBefore })
    }
    return results
}

export function closeRoll() {
    dropOrphanHandler()
    if (getPendingRoll() === null) {
        throw new Error("Não há rolagem aberta para fechar.")
    }
    assertManagedRoll()
    if (closing) {
        throw new Error("closeRoll já está em andamento.")
    }

    const handler = activeHandler
    closing = true
    let summary
    try {
        const evaluation = runEvaluate(handler, getPendingRoll())
        updatePendingRoll({ failure: evaluation.failure })
        const finalRoll = copyRoll(getPendingRoll())

        const trustBefore = getState().trust
        const cancelled = finalRoll.failure === true && finalRoll.failureCancelled === true
        let trustLoss = 0
        let crisis = []
        let defeat = false

        if (finalRoll.failure === true && !cancelled) {
            const wantedLoss = evaluation.trustLoss === undefined ? DEFAULT_TRUST_LOSS : evaluation.trustLoss
            const trustAfterLoss = changeTrust(-wantedLoss)
            trustLoss = trustBefore - trustAfterLoss
            if (trustAfterLoss <= 0) {
                defeat = true
            } else {
                crisis = applyCrisisManagement()
            }
        }
        summary = {
            type: finalRoll.type,
            playerId: finalRoll.playerId,
            value: finalRoll.value,
            failure: finalRoll.failure,
            cancelled,
            trustLoss,
            trustBefore,
            trustAfter: getState().trust,
            crisis,
            defeat,
            evaluation,
            resolution: undefined,
        }

        if (typeof handler.onResolve === "function") {
            const copy = { ...summary, crisis: summary.crisis.map((c) => ({ ...c })) }
            summary.resolution = handler.onResolve(finalRoll, copy)
        }
    } finally {
        closing = false
        clearPendingRoll()
        activeHandler = null
    }
    return summary
}

export function cancelRoll() {
    assertNotClosing("cancelar uma rolagem")
    const hadRoll = getPendingRoll() !== null
    clearPendingRoll()
    activeHandler = null
    return hadRoll
}