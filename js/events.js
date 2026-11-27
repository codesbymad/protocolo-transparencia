import { CONFIG, PHASE, STATUS, getState, getCurrentPlayer, getZone, markZoneCompleted, changeTrust, setSkipNextTurn } from "./gameState.js"
import { DICE_SIDES } from "./dice.js"
import { ATTRIBUTE, getPlayerAttribute } from "./characters.js"
import { drawPowerUpFor } from "./powerups.js"
import { CHALLENGE_TYPE, getAllZoneDefinitions, getZoneAccess, hasActiveChallenge } from "./zones.js"
import { grantsKey } from "./enemies.js"
import { startRoll, closeRoll, cancelRoll, hasOpenRoll, getOpenRoll, sumModifiers } from "./rolls.js"
import { getNextPlayerId } from "./rounds.js"

export const PHANTOM_BUTTON_TRUST_LOSS = 1
export const TERMS_SKIP_VALUES = Object.freeze([1, 2, 3])
export const CONFIRMSHAMING_THRESHOLD = 6
export const CONFIRMSHAMING_TRUST_LOSS = 1

export const CONFIRMSHAMING_ACTOR = Object.freeze({
    ZONE_RESPONSIBLE: "zoneResponsible",
    CURRENT_PLAYER: "currentPlayer",
})
export const DEFAULT_CONFIRMSHAMING_ACTOR = CONFIRMSHAMING_ACTOR.ZONE_RESPONSIBLE

export const EVENT_ROLL_TYPE = Object.freeze({
    SELECT: "eventSelect",
    TERMS_OF_USE: "termsOfUse",
    CONFIRMSHAMING: "confirmshaming",
})

export const MOVEMENT_REQUEST = Object.freeze({
    TELEPORT_TO_ZONE_ENTRY: "teleportToZoneEntry",
    LOOP: "loopInfinito",
})

export const EVENT_BLOCK = Object.freeze({
    GAME_OVER: "gameOver",
    COMBAT_ACTIVE: "combatActive",
    WRONG_PHASE: "wrongPhase",
    CHALLENGE_DONE: "challengeDone",
    ZONE_LOCKED: "zoneLocked",
    ROLL_ALREADY_OPEN: "rollAlreadyOpen",
    NO_RESPONSIBLE: "noResponsible",
    INVALID_OPTION: "invalidOption",
    NO_OPEN_EVENT_ROLL: "noOpenEventRoll",
    NO_PENDING_TEST: "noPendingTest",
})

const EVENT_BLOCK_MESSAGES = Object.freeze({
    [EVENT_BLOCK.GAME_OVER]: "A partida já foi encerrada.",
    [EVENT_BLOCK.COMBAT_ACTIVE]: "A equipe está em combate: resolva o combate antes do evento.",
    [EVENT_BLOCK.WRONG_PHASE]: "O evento só pode ser resolvido na fase de desafio do turno.",
    [EVENT_BLOCK.CHALLENGE_DONE]: "O evento desta zona já foi resolvido: ela agora é um corredor comum.",
    [EVENT_BLOCK.ZONE_LOCKED]: "Acesso bloqueado: conclua a zona anterior para liberar esta área.",
    [EVENT_BLOCK.ROLL_ALREADY_OPEN]: "Já existe uma rolagem aberta.",
    [EVENT_BLOCK.NO_RESPONSIBLE]: "A zona ainda não tem um responsável escolhido.",
    [EVENT_BLOCK.INVALID_OPTION]: "Opção inválida para o evento.",
    [EVENT_BLOCK.NO_OPEN_EVENT_ROLL]: "Não há rolagem de evento aberta para revelar a carta.",
    [EVENT_BLOCK.NO_PENDING_TEST]: "Não há rolagem de Termos de Uso ou Confirmshaming para concluir.",
})

function blocked(reason, message) {
    return { ok: false, reason, message: message || EVENT_BLOCK_MESSAGES[reason] }
}

export const EVENT_ID = Object.freeze({
    HIDDEN_SHORTCUT: "evt_01",
    PHANTOM_BUTTON: "evt_02",
    HUMAN_SUPPORT: "evt_03",
    TERMS_OF_USE: "evt_04",
    CONFIRMSHAMING: "evt_05",
    INFINITE_LOOP: "evt_06",
})

function defineEvent({ id, title, description, effectText, needsRoll = false }) {
    return Object.freeze({ id, title, description, effectText, needsRoll })
}

const EVENT_CARDS = Object.freeze([
    defineEvent({
        id: EVENT_ID.HIDDEN_SHORTCUT,
        title: "Atalho Escondido",
        description: "Você encontrou um link direto no rodapé da página!",
        effectText: "Com as 2 Chaves, o peão avança para a entrada da Zona 5. Caso contrário, avança para a zona mais próxima onde falta uma chave.",
    }),
    defineEvent({
        id: EVENT_ID.PHANTOM_BUTTON,
        title: "Botão Fantasma",
        description: "Você clicou em 'Continuar' e acabou assinando um plano anual sem querer.",
        effectText: "A equipe perde 1 ponto de Confiança.",
    }),
    defineEvent({
        id: EVENT_ID.HUMAN_SUPPORT,
        title: "Suporte Humano",
        description: "Um moderador aliado abriu uma porta nos bastidores do sistema.",
        effectText: "O jogador da vez compra 1 carta aleatória do baralho de Power-ups.",
    }),
    defineEvent({
        id: EVENT_ID.TERMS_OF_USE,
        title: "Termos de Uso (48 Páginas)",
        description: "Você foi obrigado a rolar até o final da página para habilitar o botão 'Aceitar'.",
        effectText: "Role 1d6. De 1 a 3, o próximo jogador perde o turno. De 4 a 6, nada acontece.",
        needsRoll: true,
    }),
    defineEvent({
        id: EVENT_ID.CONFIRMSHAMING,
        title: "Confirmshaming (Culpa)",
        description: "O modal pergunta: 'Tem certeza que deseja abrir mão de economizar dinheiro?'",
        effectText: "Role 1d6 + Empatia. Se o total for menor que 6, a equipe perde 1 ponto de Confiança.",
        needsRoll: true,
    }),
    defineEvent({
        id: EVENT_ID.INFINITE_LOOP,
        title: "Loop Infinito",
        description: "O botão 'Cancelar Assinatura' redireciona para a página inicial.",
        effectText: "O peão recua 2 casas ou volta para o corredor externo da Zona 4 (destino ainda a definir).",
    })
])

if (EVENT_CARDS.length !== DICE_SIDES) {
    throw new Error(`events.js define ${EVENT_CARDS.length} eventos, mas o dado tem ${DICE_SIDES} lados.`)
}

export function getAllEvents() {
    return EVENT_CARDS
}

export function getEventById(eventId) {
    return EVENT_CARDS.find((event) => event.id === eventId) || null
}

export function getEventByRoll(value) {
    if (!Number.isInteger(value) || value < 1 || value > DICE_SIDES) return null
    return EVENT_CARDS[value - 1]
}

const ZONE_DEFINITIONS = getAllZoneDefinitions()
const EVENT_ZONE = ZONE_DEFINITIONS.find((zone) => zone.challenge.type === CHALLENGE_TYPE.EVENT)
const FINAL_ZONE = ZONE_DEFINITIONS.find((zone) => zone.requiresAllKeys)
const KEY_ZONE_ORDERS = ZONE_DEFINITIONS
    .filter((zone) => zone.challenge.type === CHALLENGE_TYPE.COMBAT && grantsKey(zone.challenge.enemyId))
    .map((zone) => zone.order)
    .sort((a, b) => a - b)

if (!EVENT_ZONE || !FINAL_ZONE) {
    throw new Error("events.js precisa de uma zona de evento e de uma zona final em zones.js.")
}

export const SHORTCUT_BLOCK = Object.freeze({
    ZONE_LOCKED: "zoneLocked",
    NO_KEY_ZONE: "noKeyZone",
})

export function getShortcutDestination() {
    if (getState().keys >= CONFIG.KEYS_REQUIRED) {
        const access = getZoneAccess(FINAL_ZONE.order)
        if (!access.unlocked) {
            return { ok: false, reason: SHORTCUT_BLOCK.ZONE_LOCKED, message: access.message }
        }
        return { ok: true, zoneOrder: FINAL_ZONE.order }
    }

    const pending = KEY_ZONE_ORDERS.find((order) => hasActiveChallenge(order))
    if (pending === undefined) {
        return {
            ok: false,
            reason: SHORTCUT_BLOCK.NO_KEY_ZONE,
            message: "Atalho Escondido: não há zona pendente com chave a obter; o peão não se move.",
        }
    }
    const access = getZoneAccess(pending)
    if (!access.unlocked) {
        return { ok: false, reason: SHORTCUT_BLOCK.ZONE_LOCKED, message: access.message }
    }
    return { ok: true, zoneOrder: pending }
}

function makeSelectHandler() {
    return { evaluate: () => ({ failure: null }) }
}

function makeTermsHandler() {
    return {
        evaluate: () => ({ failure: null }),
        onResolve(roll) {
            const skipNextTurn = TERMS_SKIP_VALUES.includes(roll.value)
            if (skipNextTurn) setSkipNextTurn(true)
            return { skipNextTurn, nextPlayerId: skipNextTurn ? getNextPlayerId() : null }
        },
    }
}

function makeConfirmshamingHandler() {
    return {
        evaluate(roll) {
            const empathy = getPlayerAttribute(roll.playerId, ATTRIBUTE.EMPATHY)
            const total = roll.value + empathy + sumModifiers(roll)
            return {
                failure: total < CONFIRMSHAMING_THRESHOLD,
                trustLoss: CONFIRMSHAMING_TRUST_LOSS,
                total,
                empathy,
            }
        },
    }
}

function eventSummary(event) {
    return { id: event.id, title: event.title }
}

function completeEventZone() {
    markZoneCompleted(EVENT_ZONE.id)
}

function validateEventState() {
    if (getState().status !== STATUS.PLAYING) {
        return blocked(EVENT_BLOCK.GAME_OVER)
    }

    if (getState().combat.enemyId !== null) {
        return blocked(EVENT_BLOCK.COMBAT_ACTIVE)
    }

    if (getState().turn.phase !== PHASE.CHALLENGE) {
        return blocked(EVENT_BLOCK.WRONG_PHASE)
    }

    if (!hasActiveChallenge(EVENT_ZONE.order)) {
        return blocked(EVENT_BLOCK.CHALLENGE_DONE)
    }

    const access = getZoneAccess(EVENT_ZONE.order)
    if (!access.unlocked) {
        return blocked(EVENT_BLOCK.ZONE_LOCKED, access.message)
    }

    return null
}

function eventResult(event, extra) {
    return {
        ok: true,
        event: eventSummary(event),
        eventRollValue: null,
        awaitingRoll: false,
        roll: null,
        effect: null,
        zoneCompleted: false,
        movementRequest: null,
        warnings: [],
        defeat: false,
        ...extra
    }
}

export function startEvent(options = {}) {
    if (getState().status !== STATUS.PLAYING) return blocked(EVENT_BLOCK.GAME_OVER)

    const actor = options.confirmshamingActor === undefined
        ? DEFAULT_CONFIRMSHAMING_ACTOR
        : options.confirmshamingActor
    if (!Object.values(CONFIRMSHAMING_ACTOR).includes(actor)) return blocked(EVENT_BLOCK.INVALID_OPTION)

    if (getState().combat.enemyId !== null) return blocked(EVENT_BLOCK.COMBAT_ACTIVE)
    if (getState().turn.phase !== PHASE.CHALLENGE) return blocked(EVENT_BLOCK.WRONG_PHASE)
    if (!hasActiveChallenge(EVENT_ZONE.order)) return blocked(EVENT_BLOCK.CHALLENGE_DONE)

    const access = getZoneAccess(EVENT_ZONE.order)
    if (!access.unlocked) return blocked(EVENT_BLOCK.ZONE_LOCKED, access.message)
    if (hasOpenRoll()) return blocked(EVENT_BLOCK.ROLL_ALREADY_OPEN)

    const responsibleId = getZone(EVENT_ZONE.id).responsiblePlayerId
    if (responsibleId === null) return blocked(EVENT_BLOCK.NO_RESPONSIBLE)

    const roll = startRoll(responsibleId, EVENT_ROLL_TYPE.SELECT, {
        handler: makeSelectHandler(),
        context: { zoneOrder: EVENT_ZONE.order, confirmshamingActor: actor },
    })
    return { ok: true, roll, responsibleId, zoneOrder: EVENT_ZONE.order, confirmshamingActor: actor }
}

export function cancelEvent() {
    const open = getOpenRoll()
    if (open === null || open.type !== EVENT_ROLL_TYPE.SELECT) return false
    return cancelRoll()
}

export function resolveEvent(options = {}) {
    const open = getOpenRoll()
    if (open === null || open.type !== EVENT_ROLL_TYPE.SELECT) {
        return blocked(EVENT_BLOCK.NO_OPEN_EVENT_ROLL)
    }

    const validation = validateEventState()
    if (validation !== null) return validation

    const responsibleId = open.playerId
    const actorMode = open.context.confirmshamingActor
    const summary = closeRoll()
    const event = getEventByRoll(summary.value)
    const base = { eventRollValue: summary.value }

    switch (event.id) {
        case EVENT_ID.HIDDEN_SHORTCUT: {
            completeEventZone()
            const destination = getShortcutDestination()
            return eventResult(event, {
                ...base,
                effect: { type: "shortcut", destinationZoneOrder: destination.ok ? destination.zoneOrder : null },
                zoneCompleted: true,
                movementRequest: destination.ok
                    ? { type: MOVEMENT_REQUEST.TELEPORT_TO_ZONE_ENTRY, zoneOrder: destination.zoneOrder, source: event.id }
                    : null,
                warnings: destination.ok ? [] : [destination.message],
            })
        }

        case EVENT_ID.PHANTOM_BUTTON: {
            const trustBefore = getState().trust
            const trustAfter = changeTrust(-PHANTOM_BUTTON_TRUST_LOSS)
            completeEventZone()
            return eventResult(event, {
                ...base,
                effect: {
                    type: "trustLoss", requested: PHANTOM_BUTTON_TRUST_LOSS, trustLoss: trustBefore - trustAfter,
                    trustBefore, trustAfter,
                },
                zoneCompleted: true,
                defeat: trustAfter === 0,
            })
        }

        case EVENT_ID.HUMAN_SUPPORT: {
            const player = getCurrentPlayer()
            const cardId = drawPowerUpFor(player.id, options.random)
            completeEventZone()
            return eventResult(event, {
                ...base,
                effect: { type: "drawPowerUp", playerId: player.id, cardId, deckEmpty: cardId === null },
                zoneCompleted: true,
            })
        }

        case EVENT_ID.TERMS_OF_USE: {
            const roll = startRoll(responsibleId, EVENT_ROLL_TYPE.TERMS_OF_USE, {
                handler: makeTermsHandler(),
                context: { eventId: event.id },
            })
            return eventResult(event, { ...base, awaitingRoll: true, roll })
        }

        case EVENT_ID.CONFIRMSHAMING: {
            const actorId = actorMode === CONFIRMSHAMING_ACTOR.CURRENT_PLAYER
                ? getCurrentPlayer().id
                : responsibleId
            const roll = startRoll(actorId, EVENT_ROLL_TYPE.CONFIRMSHAMING, {
                handler: makeConfirmshamingHandler(),
                context: { eventId: event.id, actorMode },
            })
            return eventResult(event, { ...base, awaitingRoll: true, roll })
        }

        case EVENT_ID.INFINITE_LOOP: {
            completeEventZone()
            return eventResult(event, {
                ...base,
                effect: { type: "loop", status: "pendingGroupDecision" },
                zoneCompleted: true,
                movementRequest: { type: MOVEMENT_REQUEST.LOOP, status: "pendingGroupDecision", source: event.id },
            })
        }

        default:
            throw new Error(`Evento sem tratamento: ${event.id}`)
    }
}

export function finishEvent() {
    const open = getOpenRoll()
    const isTest = open !== null &&
        (open.type === EVENT_ROLL_TYPE.TERMS_OF_USE || open.type === EVENT_ROLL_TYPE.CONFIRMSHAMING)

    if (!isTest) return blocked(EVENT_BLOCK.NO_PENDING_TEST)

    const validation = validateEventState()
    if (validation !== null) return validation

    const summary = closeRoll()
    completeEventZone()

    if (open.type === EVENT_ROLL_TYPE.TERMS_OF_USE) {
        return eventResult(getEventById(EVENT_ID.TERMS_OF_USE), {
            eventRollValue: summary.value,
            effect: {
                type: "termsOfUse", value: summary.value,
                skipNextTurn: summary.resolution.skipNextTurn, nextPlayerId: summary.resolution.nextPlayerId,
            },
            zoneCompleted: true,
        })
    }

    return eventResult(getEventById(EVENT_ID.CONFIRMSHAMING), {
        eventRollValue: summary.value,
        effect: {
            type: "confirmshaming", actorId: summary.playerId, value: summary.value,
            empathy: summary.evaluation.empathy, total: summary.evaluation.total,
            threshold: CONFIRMSHAMING_THRESHOLD, failed: summary.failure,
            trustLoss: summary.trustLoss, trustBefore: summary.trustBefore, trustAfter: summary.trustAfter,
            crisis: summary.crisis,
        },
        zoneCompleted: true,
        defeat: summary.defeat,
    })
}