import { CONFIG, PHASE, getState, getZone, setPhase, startCombat, endCombat, setEnemyLife, markZoneVisited, markZoneCompleted, addKey, setBossShieldBroken, setActiveListeningUsed, getBossPowerUpCount, getActiveEffects, removeActiveEffect } from "./gameState.js";
import { DICE_SIDES } from "./dice.js";
import { ATTRIBUTE, getPlayerAttribute, isAbilityAvailable, markAbilityUsed } from "./characters.js";
import { getEnemy, getEnemyState, isWeakTo, getDefense, grantsKey, isFinalBoss, requiresAllKeys, hasShield } from "./enemies.js";
import { getZoneAccess, getZoneForEnemy, ACCESS_BLOCK } from "./zones.js";
import { POWERUP_ID, POWERUP_KIND } from "./powerups.js";
import { ABILITY, startRoll, closeRoll, cancelRoll, hasOpenRoll, getOpenRoll, playReactionPowerUp, sumModifiers } from "./rolls.js";

export const ATTACK_ROLL_TYPE = "attack"
export const BASE_DAMAGE = 1
export const NATURAL_SIX_DAMAGE = 2
export const WEAKNESS_BONUS = 1
export const ACTIVE_LISTENING_BONUS = 1

const RESEARCHER_CHARACTER_ID = "pesquisadora-usuario"

export const COMBAT_BLOCK = Object.freeze({
    UNKNOWN_ENEMY: "unknownEnemy",
    ENEMY_DEFEATED: "enemyDefeated",
    NO_ZONE: "noZone",
    ZONE_LOCKED: "zoneLocked",
    MISSING_KEYS: "missingKeys",
    COMBAT_ACTIVE: "combatActive",
    NO_COMBAT: "noCombat",
    WRONG_PHASE: "wrongPhase",
    ROLL_ALREADY_OPEN: "rollAlreadyOpen",
    INVALID_ATTRIBUTE: "invalidAttribute",
    NO_RESPONSIBLE: "noResponsible",
    NO_OPEN_ATTACK: "noOpenAttack"
})

const COMBAT_BLOCK_MESSAGES = Object.freeze({
    [COMBAT_BLOCK.UNKNOWN_ENEMY]: "Inimigo desconhecido.",
    [COMBAT_BLOCK.ENEMY_DEFEATED]: "Este inimigo já foi derrotado.",
    [COMBAT_BLOCK.NO_ZONE]: "Este inimigo não pertence a nenhuma zona.",
    [COMBAT_BLOCK.ZONE_LOCKED]: "Acesso bloqueado: conclua a zona anterior para liberar esta área.",
    [COMBAT_BLOCK.MISSING_KEYS]: `Acesso ao Leviata bloqueado: obtenha as ${CONFIG.KEYS_REQUIRED} Chaves de Transparência.`,
    [COMBAT_BLOCK.COMBAT_ACTIVE]: "Já existe um combate em andamento contra outro inimigo.",
    [COMBAT_BLOCK.NO_COMBAT]: "Não há combate em andamento.",
    [COMBAT_BLOCK.WRONG_PHASE]: "O ataque só pode ser feito na fase de desafio do turno.",
    [COMBAT_BLOCK.ROLL_ALREADY_OPEN]: "Já existe uma rolagem aberta.",
    [COMBAT_BLOCK.INVALID_ATTRIBUTE]: "Atributo inválido. Escolha Lógica, Empatia ou Técnica.",
    [COMBAT_BLOCK.NO_RESPONSIBLE]: "A zona ainda não tem um responsável escolhido.",
    [COMBAT_BLOCK.NO_OPEN_ATTACK]: "Não há nenhum ataque aberto para resolver."
})

function blocked(reason, message) {
    return { ok: false, reason, message: message || COMBAT_BLOCK_MESSAGES[reason] }
}

function accessBlocked(access) {
    const reason = access.reason === ACCESS_BLOCK.MISSING_KEYS ? COMBAT_BLOCK.MISSING_KEYS : COMBAT_BLOCK.ZONE_LOCKED
    return blocked(reason, access.message)
}

function syncBossShield() {
    if (!getState().bossShieldBroken && getBossPowerUpCount() >= CONFIG.BOSS_SHIELD_POWERUPS_REQUIRED) {
        setBossShieldBroken(true)
    }
    return getState().bossShieldBroken
}

export function isShieldActive(enemyId) {
    return (
        hasShield(enemyId) &&
        !getState().bossShieldBroken &&
        getBossPowerUpCount() < CONFIG.BOSS_SHIELD_POWERUPS_REQUIRED
    )
}

function sumArmed(effectId, pick) {
    return getActiveEffects()
        .filter((effect) => effect.effectId === effectId)
        .reduce((total, effect) => total + pick(effect.data), 0)
}

function computeAttack(roll) {
    const { enemyId, attribute, attackerId, activeListeningPlayerId } = roll.context
    const naturalSix = roll.value === DICE_SIDES
    const attributeValue = getPlayerAttribute(attackerId, attribute)
    const weaknessBonus = isWeakTo(enemyId, attribute) ? WEAKNESS_BONUS : 0
    const lupaBonus = sumArmed(POWERUP_ID.LUPA, (data) => (data.attribute === attribute ? data.bonus : 0))
    const activeListeningBonus = activeListeningPlayerId === null ? 0 : ACTIVE_LISTENING_BONUS
    const abilityBonus = sumModifiers(roll)
    const total = roll.value + attributeValue + weaknessBonus + lupaBonus + activeListeningBonus + abilityBonus
    const defense = getDefense(enemyId)
    const hit = naturalSix || total >= defense
    const baseDamage = naturalSix ? NATURAL_SIX_DAMAGE : BASE_DAMAGE
    const checklistBonus = sumArmed(POWERUP_ID.CHECKLIST, (data) => data.damageBonus)
    const rawDamage = hit ? baseDamage + checklistBonus : 0
    const enemyLife = getEnemyState(enemyId).life
    const shieldActive = isShieldActive(enemyId)
    const lethal = rawDamage > 0 && rawDamage >= enemyLife
    const shieldBlocked = hit && shieldActive && lethal

    let damageDealt = 0

    if (hit) {
        damageDealt = shieldBlocked ? enemyLife - 1 : Math.min(rawDamage, enemyLife)
    }

    return {
        attackerId, enemyId, attribute, value: roll.value, naturalSix, attributeValue,
        weaknessBonus, lupaBonus, activeListeningBonus, abilityBonus, total, defense, hit,
        baseDamage, checklistBonus, rawDamage, enemyLife, shieldActive, shieldBlocked, damageDealt,
    }
}

function defeatEnemy(enemyId) {
    const zone = getZoneForEnemy(enemyId)
    setEnemyLife(enemyId, 0)

    let zoneCompleted = false
    if (zone !== null) {
        markZoneCompleted(zone.id)
        zoneCompleted = true
    }

    const keyGranted = grantsKey(enemyId)
    if (keyGranted) addKey()

    const finalBossDefeated = isFinalBoss(enemyId)

    endCombat()

    return { keyGranted, zoneCompleted, finalBossDefeated }
}

function makeAttackHandler() {
    return{
        evaluate(roll) {
            const enemyState = getEnemyState(roll.context.enemyId)
            if (enemyState === null || enemyState.defeated) return { failure: null }
            return { failure: !computeAttack(roll).hit }
        },

        canUseAbility(abilityId, roll) {
            if (abilityId !== ABILITY.CODE_INSPECTION) return { ok: true }
            if (roll.context.attribute === ATTRIBUTE.TECHNIQUE) return { ok: true }
            return { ok: false, message: "A Inspeção de Código só vale em ataques de Técnica." }
        },

        onResolve(finalRoll, summary) {
            return resolveOutcome(finalRoll, summary)
        },
    }
}

function resolveOutcome(finalRoll, summary) {
    const { enemyId, attribute, attackerId, activeListeningPlayerId } = finalRoll.context
    const enemyState = getEnemyState(enemyId)
    const outcome = {
        attackerId, enemyId, attribute, naturalSix: finalRoll.value === DICE_SIDES, total: null, defense: getDefense(enemyId), hit: false, rawDamage: 0, damageDealt: 0, shieldBlocked: false, shieldActive: isShieldActive(enemyId), enemyLife: enemyState.life, enemyDefeated: enemyState.defeated, keyGranted: false, zoneCompleted: false, finalBossDefeated: false, activeListeningUsed: false, consumedEffects: []
    }

    if (summary.failure === null) return outcome

    syncBossShield()
    const attack = computeAttack(finalRoll)
    outcome.total = attack.total
    outcome.hit = attack.hit
    outcome.rawDamage = attack.rawDamage
    outcome.shieldActive = attack.shieldActive
    outcome.shieldBlocked = attack.shieldBlocked
    outcome.damageDealt = attack.damageDealt

    if (activeListeningPlayerId !== null) {
        const researchers = getState().players.filter(
            (player) => player.characterId === RESEARCHER_CHARACTER_ID
        )

        for (const researcher of researchers) {
            markAbilityUsed(researcher.id)
        }

        setActiveListeningUsed(true)
        outcome.activeListeningUsed = true
    }

    for (const effect of [...getActiveEffects()]) {
        const isLupa = effect.effectId === POWERUP_ID.LUPA && effect.data.attribute === attribute
        const isChecklist = effect.effectId === POWERUP_ID.CHECKLIST && attack.hit
        if ((isLupa || isChecklist) && removeActiveEffect(effect.instanceId)) {
            outcome.consumedEffects.push(effect.instanceId)
        }
    }

    if (attack.hit) {
        const newLife = enemyState.life - attack.damageDealt
        setEnemyLife(enemyId, newLife)
        outcome.enemyLife = newLife
        if (newLife === 0) {
            outcome.enemyDefeated = true
            Object.assign(outcome, defeatEnemy(enemyId))
        }
    }
    return outcome
}

function findActiveListener() {
    if (getState().combat.activeListeningUsed) return null

    const listener = getState().players.find(
        (player) => player.characterId === RESEARCHER_CHARACTER_ID && isAbilityAvailable(player.id)
    )

    return listener ? listener.id : null
}

export function beginCombat(enemyId) {
    if (getEnemy(enemyId) === null) return blocked(COMBAT_BLOCK.UNKNOWN_ENEMY)
    const enemyState = getEnemyState(enemyId)
    if (enemyState === null) return blocked(COMBAT_BLOCK.UNKNOWN_ENEMY)
    if (enemyState.defeated) return blocked(COMBAT_BLOCK.ENEMY_DEFEATED)

    const zone = getZoneForEnemy(enemyId)
    if (zone === null) return blocked(COMBAT_BLOCK.NO_ZONE)

    const activeEnemyId = getState().combat.enemyId
    if (activeEnemyId === enemyId) {
        return { ok: true, enemyId, zoneId: zone.id, alreadyActive: true }
    }
    if (activeEnemyId !== null) return blocked(COMBAT_BLOCK.COMBAT_ACTIVE)

    const access = getZoneAccess(zone.order)
    if (!access.unlocked) return accessBlocked(access)
    if (requiresAllKeys(enemyId) && getState().keys < CONFIG.KEYS_REQUIRED) {
        return blocked(COMBAT_BLOCK.MISSING_KEYS)
    }

    startCombat(enemyId)
    markZoneVisited(zone.id)
    return { ok: true, enemyId, zoneId: zone.id, alreadyActive: false }
}

export function startAttack(attribute) {
    const state = getState()
    const enemyId = state.combat.enemyId
    if (enemyId === null) return blocked(COMBAT_BLOCK.NO_COMBAT)

    const enemyState = getEnemyState(enemyId)
    if (enemyState === null || enemyState.defeated) return blocked(COMBAT_BLOCK.ENEMY_DEFEATED)
    if (state.turn.phase !== PHASE.CHALLENGE) return blocked(COMBAT_BLOCK.WRONG_PHASE)
    if (hasOpenRoll()) return blocked(COMBAT_BLOCK.ROLL_ALREADY_OPEN)
    if (!Object.values(ATTRIBUTE).includes(attribute)) return blocked(COMBAT_BLOCK.INVALID_ATTRIBUTE)

    const zone = getZoneForEnemy(enemyId)
    if (zone === null) return blocked(COMBAT_BLOCK.NO_ZONE)
    const access = getZoneAccess(zone.order)
    if (!access.unlocked) return accessBlocked(access)
    if (requiresAllKeys(enemyId) && state.keys < CONFIG.KEYS_REQUIRED) {
        return blocked(COMBAT_BLOCK.MISSING_KEYS)
    }

    const attackerId = getZone(zone.id).responsiblePlayerId
    if (attackerId === null) return blocked(COMBAT_BLOCK.NO_RESPONSIBLE)

    const activeListeningPlayerId = findActiveListener()
    const roll = startRoll(attackerId, ATTACK_ROLL_TYPE, {
        handler: makeAttackHandler(),
        context: { enemyId, attribute, attackerId, zoneId: zone.id, activeListeningPlayerId },
    })
    return {
        ok: true, roll, attackerId, enemyId, attribute, activeListening: activeListeningPlayerId !== null
    }
}

function applyAutomaticDamage(enemyId, amount) {
    const enemyState = getEnemyState(enemyId)

    if (enemyState === null || enemyState.defeated) {
        return {
            enemyId,
            damageDealt: 0,
            enemyLife: enemyState?.life ?? 0,
            enemyDefeated: enemyState?.defeated ?? false,
            keyGranted: false,
            zoneCompleted: false,
            finalBossDefeated: false
        }
    }

    const lifeBefore = enemyState.life
    const newLife = Math.max(0, lifeBefore - amount)
    setEnemyLife(enemyId, newLife)
    const result = {
        enemyId, damageDealt: lifeBefore - newLife, enemyLife: newLife, enemyDefeated: newLife === 0, keyGranted: false, zoneCompleted: false, finalBossDefeated: false
    }
    if (newLife === 0) Object.assign(result, defeatEnemy(enemyId))
    return result
}

export function playCombatPowerUp(playerId, cardId) {
    const result = playReactionPowerUp(playerId, cardId)
    if (!result.ok) return result

    const shieldWasBroken = getState().bossShieldBroken
    const shieldBroken = syncBossShield()

    let automaticDamage = null
    if (result.effect.type === POWERUP_KIND.MINI_BOSS_DAMAGE) {
        automaticDamage = applyAutomaticDamage(result.effect.enemyId, result.effect.amount)
    }
    return { ...result, shieldBroken, shieldJustBroken: shieldBroken && !shieldWasBroken, automaticDamage }
}

export function getAttackBreakdown() {
    const roll = getOpenRoll()
    if (roll === null || roll.type !== ATTACK_ROLL_TYPE) return null
    const enemyState = getEnemyState(roll.context.enemyId)
    if (enemyState === null || enemyState.defeated) return null
    return computeAttack(roll)
}

export function resolveAttack() {
    const open = getOpenRoll()
    if (open === null || open.type !== ATTACK_ROLL_TYPE) return blocked(COMBAT_BLOCK.NO_OPEN_ATTACK)

    const summary = closeRoll()
    setPhase(PHASE.END)

    const outcome = summary.resolution
    return {
        ok: true,
        attackerId: summary.playerId,
        enemyId: outcome.enemyId,
        attribute: outcome.attribute,
        value: summary.value,
        naturalSix: outcome.naturalSix,
        total: outcome.total,
        defense: outcome.defense,
        hit: outcome.hit,
        failure: summary.failure,
        cancelled: summary.cancelled,
        rawDamage: outcome.rawDamage,
        damageDealt: outcome.damageDealt,
        shieldActive: outcome.shieldActive,
        shieldBlocked: outcome.shieldBlocked,
        enemyLife: outcome.enemyLife,
        enemyDefeated: outcome.enemyDefeated,
        keyGranted: outcome.keyGranted,
        zoneCompleted: outcome.zoneCompleted,
        finalBossDefeated: outcome.finalBossDefeated,
        activeListeningUsed: outcome.activeListeningUsed,
        consumedEffects: outcome.consumedEffects,
        trustLoss: summary.trustLoss,
        trustBefore: summary.trustBefore,
        trustAfter: summary.trustAfter,
        crisis: summary.crisis,
        defeat: summary.defeat,
        turnOver: true
    }
}

export function cancelAttack() {
    const open = getOpenRoll()
    if (open === null || open.type !== ATTACK_ROLL_TYPE) return false
    return cancelRoll()
}