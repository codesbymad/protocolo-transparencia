import { CONFIG, getState, getZoneByOrder } from "./gameState.js";
import { enemyExists } from "./enemies.js";
import { DICE_SIDES } from "./dice.js";

export const CHALLENGE_TYPE = Object.freeze({
    ROLL_TEST: "rollTest",
    COMBAT: "combat",
    EVENT: "event"
})

export const COMPLETION = Object.freeze({
    TEST_RESOLVED: "testResolved",
    ENEMY_DEFEATED: "enemyDefeated",
    EVENT_RESOLVED: "eventResolved"
})

export const ACCESS_BLOCK = Object.freeze({
    UNKNOWN_ZONE: "unknownZone",
    PREVIOUS_ZONE_INCOMPLETE: "previousZoneIncomplete",
    MISSING_KEYS: "missingKeys"
})

const MESSAGE_PREVIOUS_ZONE = "Acesso bloqueado: conclua a zona anterior para liberar esta área."
const MESSAGE_FINAL_ZONE = `Acesso ao Leviatã bloqueado: conclua a Zona 4 e obtenha as ${CONFIG.KEYS_REQUIRED} Chaves de Transparência.`

function defineZone({ order, name, challenge, completesOn, requiresAllKeys = false, lockedMessage = null}){
    if (!Number.isInteger(order) || order < 1){
        throw new Error(`Ordem de zona inválida: ${order}`)
    }
    if (!Object.values(CHALLENGE_TYPE).includes(challenge.type)){
        throw new Error(`Tipo de desafio inválido na zona ${order}: ${challenge.type}`)
    }
    if (!Object.values(COMPLETION).includes(completesOn)){
        throw new Error(`Regra de conclusão inválida na zona ${order}: ${completesOn}`)
    }
    if (challenge.type === CHALLENGE_TYPE.COMBAT && !enemyExists(challenge.enemyId)){
        throw new Error(`Inimigo inexistente na zona ${order}: ${challenge.enemyId}`)
    }
    if (challenge.type === CHALLENGE_TYPE.ROLL_TEST){
        const validFails = Array.isArray(challenge.failValues) && challenge.failValues.every((v) => Number.isInteger(v) && v >= 1 && v <= DICE_SIDES)
        if (!validFails || !Number.isInteger(challenge.trustLoss) || challenge.trustLoss < 1){
            throw new Error(`Teste de dado inválido na zona ${order}.`)
        }
    }

    const frozenChallenge = {...challenge}
    if (challenge.failValues){
        frozenChallenge.failValues = Object.freeze([...challenge.failValues])
    }

    return Object.freeze({ id: `zona-${order}`, order, name, challenge: Object.freeze(frozenChallenge), completesOn, requiresAllKeys, lockedMessage})
}

const ZONES = Object.freeze([
    defineZone({
        order: 1,
        name: "Anúncio Chamativo",
        challenge: { type: CHALLENGE_TYPE.ROLL_TEST, failValues: [1, 2, 3], trustLoss: 1 },
        completesOn: COMPLETION.TEST_RESOLVED
    }),
    defineZone({
        order: 2,
        name: "Cadastro Sem Fim",
        challenge: { type: CHALLENGE_TYPE.COMBAT, enemyId: "ogro-popup-agarrado" },
        completesOn: COMPLETION.ENEMY_DEFEATED,
        lockedMessage: MESSAGE_PREVIOUS_ZONE
    }),
    defineZone({
        order: 3,
        name: "Carrinho com Taxas",
        challenge: { type: CHALLENGE_TYPE.COMBAT, enemyId: "espectro-taxa-surpresa" },
        completesOn: COMPLETION.ENEMY_DEFEATED,
        lockedMessage: MESSAGE_PREVIOUS_ZONE
    }),
    defineZone({
        order: 4,
        name: "Labirinto do Cancelamento",
        challenge: { type: CHALLENGE_TYPE.EVENT },
        completesOn: COMPLETION.EVENT_RESOLVED,
        lockedMessage: MESSAGE_PREVIOUS_ZONE
    }),
    defineZone({
        order: 5,
        name: "Núcleo de Conversão",
        challenge: { type: CHALLENGE_TYPE.COMBAT, enemyId: "leviata-aversao-perda" },
        completesOn: COMPLETION.ENEMY_DEFEATED,
        requiresAllKeys: true,
        lockedMessage: MESSAGE_FINAL_ZONE
    }),
])

if (ZONES.length !== CONFIG.ZONE_COUNT){
    throw new Error(`zones.js define ${ZONES.length} zonas, mas CONFIG.ZONE_COUNT é ${CONFIG.ZONE_COUNT}.`)
}

ZONES.forEach((zone, index) => {
    if (zone.order !== index + 1){
        throw new Error(`As zonas precisam estar em ordem de 1 a ${ZONES.length}.`)
    }
})

export function getAllZoneDefinitions(){
    return ZONES
}

export function getZoneDefinition(order){
    return ZONES.find((z) => z.order === order) || null
}

export function getZoneDefinitionById(zoneId){
    return ZONES.find((z) => z.id === zoneId) || null
}

export function getChallengeType(order) {
    const zone = getZoneDefinition(order)
    return zone ? zone.challenge.type : null
}

export function getZoneEnemyId(order) {
  const zone = getZoneDefinition(order)
  return zone && zone.challenge.type === CHALLENGE_TYPE.COMBAT ? zone.challenge.enemyId : null
}

export function getZoneForEnemy(enemyId) {
  return (ZONES.find((z) => z.challenge.type === CHALLENGE_TYPE.COMBAT && z.challenge.enemyId === enemyId) || null);
}

export function getZoneAccess(order) {
    const definition = getZoneDefinition(order)
    if (definition === null) {
        return { unlocked: false, reason: ACCESS_BLOCK.UNKNOWN_ZONE, message: "Zona desconhecida." }
    }
    if (definition.order > 1) {
        const previous = getZoneByOrder(definition.order - 1)
        if (!previous || !previous.completed) {
        return {
            unlocked: false,
            reason: ACCESS_BLOCK.PREVIOUS_ZONE_INCOMPLETE,
            message: definition.lockedMessage
        };
        }
    }
    if (definition.requiresAllKeys && getState().keys < CONFIG.KEYS_REQUIRED) {
        return {
        unlocked: false,
        reason: ACCESS_BLOCK.MISSING_KEYS,
        message: definition.lockedMessage
        };
    }
    return { unlocked: true };
}

export function isZoneUnlocked(order) {
    return getZoneAccess(order).unlocked
}

export function hasActiveChallenge(order) {
    const zoneState = getZoneByOrder(order)
    return zoneState !== null && !zoneState.completed
}

export function getRollTest(order) {
    const zone = getZoneDefinition(order)
    return zone && zone.challenge.type === CHALLENGE_TYPE.ROLL_TEST
        ? zone.challenge
        : null
}

export function isRollTestFailure(order, value) {
    const test = getRollTest(order);
    if (test === null) {
        throw new Error(`A zona ${order} não tem teste de dado.`)
    }
    if (!Number.isInteger(value) || value < 1 || value > DICE_SIDES) {
        throw new Error(`Resultado de dado inválido: ${value}`)
    }
    return test.failValues.includes(value)
}