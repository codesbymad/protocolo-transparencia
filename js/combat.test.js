import {
    ATTACK_ROLL_TYPE, BASE_DAMAGE, NATURAL_SIX_DAMAGE, WEAKNESS_BONUS, ACTIVE_LISTENING_BONUS,
    COMBAT_BLOCK, beginCombat, startAttack, playCombatPowerUp, getAttackBreakdown,
    resolveAttack, cancelAttack, isShieldActive,
} from "./combat.js"
import { useAbility, startRoll, cancelRoll, hasOpenRoll, ABILITY_BLOCK } from "./rolls.js"
import { POWERUP_ID, PLAY_BLOCK, playPowerUp } from "./powerups.js"
import { ATTRIBUTE, getCharacter, isAbilityAvailable } from "./characters.js"
import { forceNextRolls, clearForcedRolls, pendingForcedRolls } from "./dice.js"
import { getEnemy, getEnemySetup, getEnemyState } from "./enemies.js"
import { getZoneForEnemy } from "./zones.js"
import {
    PHASE, STATUS, resetState, getState, getZone, getPlayer, setPhase, addCardToHand,
    changeTrust, addKey, markZoneCompleted, setZoneResponsible, setAbilityUsed,
    setEnemyLife, setBossShieldBroken, resetBossPowerUpIds, getBossPowerUpCount,
    getActiveEffects, startCombat, endCombat, setActiveListeningUsed,
} from "./gameState.js"

let failures = 0

function check(label, actual, expected) {
    const ok = JSON.stringify(actual) === JSON.stringify(expected)
    if (!ok) failures++
    console.log(
        `${ok ? "OK    " : "FALHOU"} ${label}`,
        ok ? "" : `-> recebido ${JSON.stringify(actual)}, esperado ${JSON.stringify(expected)}`
    )
}

function pick(object, keys) {
    return Object.fromEntries(keys.map((key) => [key, object[key]]))
}

const { LUPA, MODO_LEITOR, CHECKLIST, PRINT, BOTAO, CENTRAL } = POWERUP_ID
const { LOGIC, EMPATHY, TECHNIQUE } = ATTRIBUTE
const OGRO = "ogro-popup-agarrado"
const ESPECTRO = "espectro-taxa-surpresa"
const LEVIATA = "leviata-aversao-perda"

const BASE = ["designer-etico", "desenvolvedora", "mediador", "mediador"]
const WITH_RESEARCHER = ["designer-etico", "desenvolvedora", "mediador", "pesquisadora-usuario"]
const TWO_DEVS = ["designer-etico", "desenvolvedora", "desenvolvedora", "mediador"]
const TWO_RESEARCHERS = ["pesquisadora-usuario", "desenvolvedora", "pesquisadora-usuario", "mediador"]

function newGame(chars = BASE) {
    clearForcedRolls()
    resetState({
        players: chars.map((characterId, i) => ({ id: `p${i + 1}`, name: `Jogador ${i + 1}`, characterId })),
        enemies: getEnemySetup(),
    })
}

function completeZones(upTo) { for (let i = 1; i <= upTo; i++) markZoneCompleted(`zona-${i}`) }
function give(playerId, ...cards) { cards.forEach((card) => addCardToHand(playerId, card)) }
function nextTurn() { setPhase(PHASE.CHALLENGE) }
function noMediators() {
    getState().players.filter((p) => p.characterId === "mediador").forEach((p) => setAbilityUsed(p.id, true))
}
const trust = () => getState().trust
const phase = () => getState().turn.phase

function readyOgro(responsible = "p2") {
    completeZones(1)
    setZoneResponsible("zona-2", responsible)
    const result = beginCombat(OGRO)
    nextTurn()
    return result
}
function readyEspectro(responsible = "p1") {
    completeZones(2); addKey()
    setZoneResponsible("zona-3", responsible)
    const result = beginCombat(ESPECTRO)
    nextTurn()
    return result
}
function readyLeviata(responsible = "p2") {
    completeZones(4); addKey(); addKey()
    setZoneResponsible("zona-5", responsible)
    const result = beginCombat(LEVIATA)
    nextTurn()
    return result
}

function attack(attribute, dice) {
    forceNextRolls([dice])
    const result = startAttack(attribute)
    if (!result.ok) throw new Error(`startAttack bloqueado: ${result.reason}`)
    return result
}

check("constantes", [ATTACK_ROLL_TYPE, BASE_DAMAGE, NATURAL_SIX_DAMAGE, WEAKNESS_BONUS, ACTIVE_LISTENING_BONUS], ["attack", 1, 2, 1, 1])
check("Pesquisadora existe com a Escuta Ativa", getCharacter("pesquisadora-usuario") && getCharacter("pesquisadora-usuario").ability.name, "Escuta Ativa")
check("inimigos existem", [OGRO, ESPECTRO, LEVIATA].map((id) => getEnemy(id) !== null), [true, true, true])
check("zonas dos inimigos", [OGRO, ESPECTRO, LEVIATA].map((id) => getZoneForEnemy(id).order), [2, 3, 5])
check("tipo de rolagem bate com o Modo Leitor", ATTACK_ROLL_TYPE, "attack")
check("todos os bloqueios têm código único", new Set(Object.values(COMBAT_BLOCK)).size, Object.values(COMBAT_BLOCK).length)

newGame()
check("inimigo desconhecido", beginCombat("dragao").reason, COMBAT_BLOCK.UNKNOWN_ENEMY)
let begin = beginCombat(OGRO)
check("zona bloqueada: motivo", [begin.ok, begin.reason], [false, COMBAT_BLOCK.ZONE_LOCKED])
check("zona bloqueada: mensagem", begin.message, "Acesso bloqueado: conclua a zona anterior para liberar esta área.")
check("bloqueio não inicia combate", getState().combat.enemyId, null)

completeZones(1)
begin = beginCombat(OGRO)
check("combate iniciado", begin, { ok: true, enemyId: OGRO, zoneId: "zona-2", alreadyActive: false })
check("estado do combate", getState().combat, { enemyId: OGRO, activeListeningUsed: false })
check("zona visitada", getZone("zona-2").visited, true)
setActiveListeningUsed(true)
begin = beginCombat(OGRO)
check("combate já ativo continua", [begin.ok, begin.alreadyActive], [true, true])
check("combate já ativo não reinicia a Escuta Ativa", getState().combat.activeListeningUsed, true)
check("outro inimigo com combate ativo", beginCombat(ESPECTRO).reason, COMBAT_BLOCK.COMBAT_ACTIVE)

newGame(); completeZones(1)
setEnemyLife(OGRO, 0)
check("inimigo já derrotado", beginCombat(OGRO).reason, COMBAT_BLOCK.ENEMY_DEFEATED)

newGame(); completeZones(4)
begin = beginCombat(LEVIATA)
check("Leviatã sem as chaves", [begin.ok, begin.reason], [false, COMBAT_BLOCK.MISSING_KEYS])
check("Leviatã sem as chaves: mensagem", typeof begin.message, "string")
newGame(); completeZones(3); addKey(); addKey()
check("Leviatã com as chaves mas sem a Zona 4", beginCombat(LEVIATA).reason, COMBAT_BLOCK.ZONE_LOCKED)
newGame(); completeZones(4); addKey(); addKey()
check("Leviatã com Zona 4 e as duas chaves", beginCombat(LEVIATA).ok, true)

newGame()
check("sem combate", startAttack(TECHNIQUE).reason, COMBAT_BLOCK.NO_COMBAT)

newGame(); readyOgro()
for (const p of [PHASE.PREPARATION, PHASE.MOVEMENT, PHASE.END]) {
    setPhase(p)
    check(`fase ${p}`, startAttack(TECHNIQUE).reason, COMBAT_BLOCK.WRONG_PHASE)
}
nextTurn()
forceNextRolls([4])
check("atributo inválido", startAttack("forca").reason, COMBAT_BLOCK.INVALID_ATTRIBUTE)
check("atributo ausente", startAttack().reason, COMBAT_BLOCK.INVALID_ATTRIBUTE)
check("bloqueios não consomem dado nem abrem rolagem", [pendingForcedRolls(), hasOpenRoll()], [1, false])

newGame(); completeZones(1); beginCombat(OGRO); nextTurn()
let blockedAttack = startAttack(TECHNIQUE)
check("sem responsável", [blockedAttack.ok, blockedAttack.reason], [false, COMBAT_BLOCK.NO_RESPONSIBLE])
check("sem responsável: mensagem", typeof blockedAttack.message, "string")
check("sem responsável: ninguém é escolhido sozinho", getZone("zona-2").responsiblePlayerId, null)

newGame(); readyOgro()
const opened = attack(TECHNIQUE, 4)
check("ataque aberto", [opened.ok, opened.attackerId, opened.enemyId, opened.attribute, opened.activeListening], [true, "p2", OGRO, TECHNIQUE, false])
check("rolagem do ataque", [opened.roll.type, opened.roll.playerId, opened.roll.value], ["attack", "p2", 4])
check("contexto da rolagem", pick(opened.roll.context, ["enemyId", "attribute", "attackerId", "zoneId"]),
    { enemyId: OGRO, attribute: TECHNIQUE, attackerId: "p2", zoneId: "zona-2" })
check("segundo ataque com rolagem aberta", startAttack(TECHNIQUE).reason, COMBAT_BLOCK.ROLL_ALREADY_OPEN)
cancelAttack()

newGame(); completeZones(4); setZoneResponsible("zona-5", "p2"); startCombat(LEVIATA); nextTurn()
check("Leviatã em combate sem as chaves (segurança)", startAttack(TECHNIQUE).reason, COMBAT_BLOCK.MISSING_KEYS)
newGame(); completeZones(1); setZoneResponsible("zona-3", "p1"); startCombat(ESPECTRO); nextTurn()
check("zona bloqueada em combate (segurança)", startAttack(LOGIC).reason, COMBAT_BLOCK.ZONE_LOCKED)
newGame(); readyOgro(); setEnemyLife(OGRO, 0)
check("inimigo derrotado durante o combate", startAttack(TECHNIQUE).reason, COMBAT_BLOCK.ENEMY_DEFEATED)

newGame(); readyOgro()
attack(TECHNIQUE, 3)
check("detalhamento antes de resolver", pick(getAttackBreakdown(), [
    "attackerId", "value", "attributeValue", "weaknessBonus", "lupaBonus", "activeListeningBonus",
    "abilityBonus", "total", "defense", "hit", "rawDamage", "damageDealt", "shieldActive", "shieldBlocked",
]), {
    attackerId: "p2", value: 3, attributeValue: 3, weaknessBonus: 1, lupaBonus: 0, activeListeningBonus: 0,
    abilityBonus: 0, total: 7, defense: 7, hit: true, rawDamage: 1, damageDealt: 1, shieldActive: false, shieldBlocked: false,
})
let result = resolveAttack()
check("empate com a Defesa é acerto", pick(result, ["ok", "hit", "failure", "total", "defense", "damageDealt", "enemyLife", "enemyDefeated", "turnOver", "trustLoss"]),
    { ok: true, hit: true, failure: false, total: 7, defense: 7, damageDealt: 1, enemyLife: 1, enemyDefeated: false, turnOver: true, trustLoss: 0 })
check("vida do inimigo no estado", getEnemyState(OGRO).life, 1)
check("fase muda para END", phase(), PHASE.END)
check("combate continua ativo", getState().combat.enemyId, OGRO)
check("rolagem fechada", [hasOpenRoll(), getAttackBreakdown()], [false, null])
check("segundo ataque no mesmo turno", startAttack(TECHNIQUE).reason, COMBAT_BLOCK.WRONG_PHASE)
nextTurn()
check("no turno seguinte pode atacar de novo", attack(TECHNIQUE, 3).ok, true)
cancelAttack()

newGame(); readyOgro(); noMediators()
attack(TECHNIQUE, 2)
result = resolveAttack()
check("um ponto abaixo da Defesa é falha", pick(result, ["hit", "failure", "total", "damageDealt", "enemyLife", "trustLoss", "trustAfter", "crisis", "defeat", "turnOver"]),
    { hit: false, failure: true, total: 6, damageDealt: 0, enemyLife: 2, trustLoss: 1, trustAfter: 7, crisis: [], defeat: false, turnOver: true })
check("falha: Confiança e fase", [trust(), phase()], [7, PHASE.END])
check("falha: vida intacta", getEnemyState(OGRO).life, 2)

newGame(); readyOgro()
attack(TECHNIQUE, 2)
result = resolveAttack()
check("falha com Mediador: Gestão de Crise recupera", [result.trustLoss, result.crisis, result.trustAfter, trust()], [1, [{ playerId: "p3", recovered: 1 }], 8, 8])

newGame(); readyOgro()
attack(LOGIC, 5)
check("Lógica sem bônus de fraqueza (5+2=7)", pick(getAttackBreakdown(), ["weaknessBonus", "total", "hit"]), { weaknessBonus: 0, total: 7, hit: true })
cancelAttack()
attack(LOGIC, 4)
check("Lógica 4+2=6 é falha", getAttackBreakdown().hit, false)
cancelAttack()

newGame(); readyEspectro("p1")
attack(LOGIC, 4)
check("fraqueza do Espectro: 4+2+1=7 acerta", pick(getAttackBreakdown(), ["weaknessBonus", "total", "hit"]), { weaknessBonus: 1, total: 7, hit: true })
cancelAttack()
attack(LOGIC, 3)
check("fraqueza do Espectro: 3+2+1=6 falha", getAttackBreakdown().hit, false)
cancelAttack()
attack(TECHNIQUE, 6)
check("Técnica não é fraqueza do Espectro", getAttackBreakdown().weaknessBonus, 0)
cancelAttack()

newGame(); readyOgro()
attack(TECHNIQUE, 6)
result = resolveAttack()
check("natural 6 causa 2 de dano e derrota o Ogro", pick(result, ["hit", "naturalSix", "rawDamage", "damageDealt", "enemyLife", "enemyDefeated"]),
    { hit: true, naturalSix: true, rawDamage: 2, damageDealt: 2, enemyLife: 0, enemyDefeated: true })

newGame(); readyLeviata("p3")
attack(LOGIC, 6)
check("natural 6 abaixo da Defesa: ainda acerta", pick(getAttackBreakdown(), ["total", "defense", "naturalSix", "hit", "rawDamage"]),
    { total: 7, defense: 8, naturalSix: true, hit: true, rawDamage: 2 })
result = resolveAttack()
check("natural 6 abaixo da Defesa: causa 2 e não é falha", pick(result, ["hit", "failure", "damageDealt", "enemyLife", "trustLoss", "shieldBlocked"]),
    { hit: true, failure: false, damageDealt: 2, enemyLife: 1, trustLoss: 0, shieldBlocked: false })

newGame(); readyOgro(); noMediators()
attack(TECHNIQUE, 5)
check("5 nunca é natural 6 mesmo com bônus", pick(getAttackBreakdown(), ["naturalSix", "rawDamage"]), { naturalSix: false, rawDamage: 1 })
cancelAttack()

newGame(); readyLeviata("p2")
attack(TECHNIQUE, 5)
check("Leviata: 5+3=8 acerta, sem bônus de fraqueza", pick(getAttackBreakdown(), ["weaknessBonus", "total", "defense", "hit"]), { weaknessBonus: 0, total: 8, defense: 8, hit: true })
cancelAttack()
attack(TECHNIQUE, 4)
check("Leviata: 4+3=7 falha (nada de +1 de fraqueza)", pick(getAttackBreakdown(), ["weaknessBonus", "total", "hit"]), { weaknessBonus: 0, total: 7, hit: false })
cancelAttack()

newGame(); readyOgro(); changeTrust(-7)
attack(TECHNIQUE, 2)
result = resolveAttack()
check("Confiança 0: derrota imediata", pick(result, ["failure", "trustLoss", "trustAfter", "crisis", "defeat", "turnOver"]),
    { failure: true, trustLoss: 1, trustAfter: 0, crisis: [], defeat: true, turnOver: true })
check("combat.js não chama setStatus", getState().status, STATUS.PLAYING)
check("derrota: Mediadores intactos", [isAbilityAvailable("p3"), isAbilityAvailable("p4")], [true, true])
check("derrota: fase termina e combate continua", [phase(), getState().combat.enemyId], [PHASE.END, OGRO])

newGame(); give("p1", LUPA); readyOgro()
let played = playCombatPowerUp("p1", LUPA)
check("Lupa armada na preparação", [played.ok, played.effect.type, played.automaticDamage, played.shieldJustBroken], [true, "armed", null, false])
attack(LOGIC, 3)
check("Lupa em Lógica: 3+2+2=7", pick(getAttackBreakdown(), ["lupaBonus", "total", "hit"]), { lupaBonus: 2, total: 7, hit: true })
result = resolveAttack()
check("Lupa consumida ao acertar", [result.consumedEffects.length, getActiveEffects()], [1, []])

newGame(); give("p1", LUPA); readyOgro(); noMediators()
playCombatPowerUp("p1", LUPA)
attack(TECHNIQUE, 2)
check("Lupa não vale em Técnica", pick(getAttackBreakdown(), ["lupaBonus", "total"]), { lupaBonus: 0, total: 6 })
result = resolveAttack()
check("Lupa não consumida fora de Lógica", [result.consumedEffects, getActiveEffects().map((e) => e.effectId)], [[], [LUPA]])

newGame(); give("p1", LUPA); readyOgro(); noMediators()
playCombatPowerUp("p1", LUPA)
attack(LOGIC, 1)
result = resolveAttack()
check("Lupa consumida mesmo na falha (Lógica)", [result.hit, result.consumedEffects.length, getActiveEffects()], [false, 1, []])

newGame(); give("p1", LUPA, LUPA); readyOgro()
playCombatPowerUp("p1", LUPA); playCombatPowerUp("p1", LUPA)
attack(LOGIC, 1)
check("duas Lupas acumulam: 1+2+4=7", pick(getAttackBreakdown(), ["lupaBonus", "total", "hit"]), { lupaBonus: 4, total: 7, hit: true })
cancelAttack()

newGame(); give("p3", LUPA); readyOgro("p2")
playCombatPowerUp("p3", LUPA)
attack(LOGIC, 3)
check("bônus armado pertence à equipe (jogado por p3, ataca p2)", getAttackBreakdown().lupaBonus, 2)
cancelAttack()

newGame(); give("p1", CHECKLIST); readyOgro()
playCombatPowerUp("p1", CHECKLIST)
attack(TECHNIQUE, 3)
check("Checklist: dano 2", pick(getAttackBreakdown(), ["checklistBonus", "rawDamage", "damageDealt"]), { checklistBonus: 1, rawDamage: 2, damageDealt: 2 })
result = resolveAttack()
check("Checklist derrota o Ogro e é consumido", [result.enemyDefeated, result.consumedEffects.length, getActiveEffects()], [true, 1, []])

newGame(); give("p1", CHECKLIST); readyOgro(); noMediators()
playCombatPowerUp("p1", CHECKLIST)
attack(TECHNIQUE, 2)
result = resolveAttack()
check("Checklist não consumido na falha", [result.hit, result.consumedEffects, getActiveEffects().map((e) => e.effectId)], [false, [], [CHECKLIST]])

newGame(); give("p1", CHECKLIST); readyOgro()
playCombatPowerUp("p1", CHECKLIST)
attack(TECHNIQUE, 6)
result = resolveAttack()
check("natural 6 + Checklist = 3 de dano (limitado à vida 2)", pick(result, ["rawDamage", "damageDealt", "enemyLife", "enemyDefeated"]), { rawDamage: 3, damageDealt: 2, enemyLife: 0, enemyDefeated: true })

newGame(); give("p1", CHECKLIST, CHECKLIST); readyLeviata("p2"); setBossShieldBroken(true)
playCombatPowerUp("p1", CHECKLIST); playCombatPowerUp("p1", CHECKLIST)
attack(TECHNIQUE, 5)
result = resolveAttack()
check("dois Checklists somam: 1+2 = 3 contra o Leviatã sem escudo", pick(result, ["rawDamage", "damageDealt", "enemyDefeated"]), { rawDamage: 3, damageDealt: 3, enemyDefeated: true })

newGame(TWO_DEVS); readyOgro("p2")
attack(TECHNIQUE, 2)
check("antes da Inspeção: 2+3+1=6 falha", pick(getAttackBreakdown(), ["total", "hit"]), { total: 6, hit: false })
let ability = useAbility("p3")
check("Inspeção em Técnica: ok", [ability.ok, ability.effect.amount], [true, 2])
check("Inspeção: 6+2=8 acerta", pick(getAttackBreakdown(), ["abilityBonus", "total", "hit"]), { abilityBonus: 2, total: 8, hit: true })
result = resolveAttack()
check("ataque com Inspeção acerta", [result.hit, result.total, result.trustLoss], [true, 8, 0])

newGame(TWO_DEVS); readyOgro("p2")
attack(LOGIC, 1)
ability = useAbility("p3")
check("Inspeção em Lógica: recusada pelo combate", [ability.ok, ability.reason, ability.message], [false, ABILITY_BLOCK.NOT_APPLICABLE, "A Inspeção de Código só vale em ataques de Técnica."])
check("recusada: não consome nem soma", [isAbilityAvailable("p3"), getAttackBreakdown().abilityBonus], [true, 0])
forceNextRolls([5])
ability = useAbility("p1")
check("Revisão de Fluxo vale em qualquer atributo", [ability.ok, ability.roll.value], [true, 5])
check("Revisão: 5+2=7 acerta", pick(getAttackBreakdown(), ["value", "total", "hit"]), { value: 5, total: 7, hit: true })
cancelAttack()

newGame(TWO_DEVS); readyOgro("p2")
attack(TECHNIQUE, 1)
ability = useAbility("p2")
check("Inspeção na própria rolagem (responsável): bloqueada", ability.reason, ABILITY_BLOCK.NOT_AN_ALLY)
cancelAttack()

newGame(); give("p1", PRINT); readyOgro()
attack(TECHNIQUE, 2)
forceNextRolls([5])
played = playCombatPowerUp("p1", PRINT)
check("Print: ok", [played.ok, played.effect.newValue], [true, 5])
check("Print: 5+3+1=9 acerta", pick(getAttackBreakdown(), ["value", "total", "hit"]), { value: 5, total: 9, hit: true })
cancelAttack()

newGame(); give("p1", MODO_LEITOR); readyOgro()
attack(TECHNIQUE, 1)
played = playCombatPowerUp("p1", MODO_LEITOR)
check("Modo Leitor em falha de ataque", [played.ok, played.effect.type], [true, "cancelFailure"])
result = resolveAttack()
check("falha cancelada: sem perda, sem Gestão de Crise", pick(result, ["hit", "failure", "cancelled", "trustLoss", "crisis", "trustAfter", "damageDealt", "defeat"]),
    { hit: false, failure: true, cancelled: true, trustLoss: 0, crisis: [], trustAfter: 8, damageDealt: 0, defeat: false })
check("falha cancelada ainda encerra o ataque do turno", [result.turnOver, phase(), startAttack(TECHNIQUE).reason], [true, PHASE.END, COMBAT_BLOCK.WRONG_PHASE])
check("falha cancelada: Mediadores intactos", [isAbilityAvailable("p3"), isAbilityAvailable("p4")], [true, true])
check("falha cancelada: vida do Ogro intacta", getEnemyState(OGRO).life, 2)

newGame(); give("p1", MODO_LEITOR); readyOgro()
attack(TECHNIQUE, 5)
check("Modo Leitor sem falha: bloqueado", playCombatPowerUp("p1", MODO_LEITOR).reason, PLAY_BLOCK.NO_FAILURE)
cancelAttack()

newGame(); readyLeviata()
check("escudo ativo no Leviatã", isShieldActive(LEVIATA), true)
check("mini-chefe não tem escudo", isShieldActive(OGRO), false)
check("inimigo inexistente", isShieldActive("x"), false)
attack(TECHNIQUE, 5)
result = resolveAttack()
check("ataque comum reduz a vida: 3 -> 2", pick(result, ["hit", "damageDealt", "enemyLife", "shieldBlocked", "enemyDefeated"]), { hit: true, damageDealt: 1, enemyLife: 2, shieldBlocked: false, enemyDefeated: false })
nextTurn(); attack(TECHNIQUE, 5)
result = resolveAttack()
check("ataque comum reduz a vida: 2 -> 1", pick(result, ["damageDealt", "enemyLife", "shieldBlocked"]), { damageDealt: 1, enemyLife: 1, shieldBlocked: false })
nextTurn(); attack(TECHNIQUE, 5)
check("golpe final: projeção mostra o bloqueio", pick(getAttackBreakdown(), ["hit", "shieldActive", "shieldBlocked", "damageDealt"]), { hit: true, shieldActive: true, shieldBlocked: true, damageDealt: 0 })
result = resolveAttack()
check("golpe final bloqueado: acerta, não derrota", pick(result, ["hit", "failure", "damageDealt", "enemyLife", "shieldBlocked", "enemyDefeated", "finalBossDefeated", "keyGranted", "zoneCompleted"]),
    { hit: true, failure: false, damageDealt: 0, enemyLife: 1, shieldBlocked: true, enemyDefeated: false, finalBossDefeated: false, keyGranted: false, zoneCompleted: false })
check("golpe final bloqueado: não é falha (sem perda de Confiança nem Gestão de Crise)", [result.trustLoss, result.crisis, trust(), isAbilityAvailable("p3")], [0, [], 8, true])
check("golpe final bloqueado: conta como o ataque do turno", [result.turnOver, phase()], [true, PHASE.END])
check("golpe final bloqueado: vida no estado e combate ativo", [getEnemyState(LEVIATA).life, getEnemyState(LEVIATA).defeated, getState().combat.enemyId], [1, false, LEVIATA])
check("Zona 5 não concluída", getZone("zona-5").completed, false)

newGame(); readyLeviata(); setEnemyLife(LEVIATA, 2)
attack(TECHNIQUE, 6)
result = resolveAttack()
check("natural 6 com vida 2: dano limitado a 1", pick(result, ["rawDamage", "damageDealt", "enemyLife", "shieldBlocked"]), { rawDamage: 2, damageDealt: 1, enemyLife: 1, shieldBlocked: true })

newGame(); readyLeviata()
attack(TECHNIQUE, 6)
result = resolveAttack()
check("natural 6 com vida 3: 2 de dano, sem bloqueio", pick(result, ["rawDamage", "damageDealt", "enemyLife", "shieldBlocked"]), { rawDamage: 2, damageDealt: 2, enemyLife: 1, shieldBlocked: false })

newGame(); give("p1", CHECKLIST); readyLeviata()
playCombatPowerUp("p1", CHECKLIST)
attack(TECHNIQUE, 6)
result = resolveAttack()
check("natural 6 + Checklist com vida 3: raw 3, bloqueado em 2", pick(result, ["rawDamage", "damageDealt", "enemyLife", "shieldBlocked"]), { rawDamage: 3, damageDealt: 2, enemyLife: 1, shieldBlocked: true })
check("ataque bloqueado consome o Checklist", [result.consumedEffects.length, getActiveEffects()], [1, []])

newGame(); give("p1", LUPA, CHECKLIST); readyLeviata()
let first = playCombatPowerUp("p1", LUPA)
check("1º Power-up contra o Leviatã", [first.bossPowerUpCount, first.shieldBroken, first.shieldJustBroken], [1, false, false])
check("escudo ainda ativo", isShieldActive(LEVIATA), true)
let second = playCombatPowerUp("p1", CHECKLIST)
check("2º Power-up diferente quebra o escudo", [second.bossPowerUpCount, second.shieldBroken, second.shieldJustBroken], [2, true, true])
check("escudo quebrado no estado", [getState().bossShieldBroken, isShieldActive(LEVIATA)], [true, false])
setEnemyLife(LEVIATA, 1)
attack(TECHNIQUE, 5)
result = resolveAttack()
check("com o escudo quebrado, o golpe final derrota", pick(result, ["hit", "damageDealt", "shieldBlocked", "enemyDefeated", "finalBossDefeated", "zoneCompleted", "keyGranted"]),
    { hit: true, damageDealt: 1, shieldBlocked: false, enemyDefeated: true, finalBossDefeated: true, zoneCompleted: true, keyGranted: false })
check("Leviatã derrotado: estado", [getZone("zona-5").completed, getState().combat.enemyId, getState().keys, getEnemyState(LEVIATA).defeated], [true, null, 2, true])
check("combat.js não decide a vitória", getState().status, STATUS.PLAYING)

newGame(); give("p1", LUPA, LUPA); readyLeviata()
playCombatPowerUp("p1", LUPA)
second = playCombatPowerUp("p1", LUPA)
check("a mesma carta duas vezes não quebra o escudo", [second.bossPowerUpCount, second.shieldBroken, getBossPowerUpCount()], [1, false, 1])

newGame(); give("p1", BOTAO); readyLeviata()
played = playCombatPowerUp("p1", BOTAO)
check("Botão não funciona contra o Leviata e não conta", [played.ok, played.reason, getBossPowerUpCount()], [false, PLAY_BLOCK.NOT_MINI_BOSS_COMBAT, 0])

newGame(); give("p1", LUPA, CENTRAL); readyLeviata()
playCombatPowerUp("p1", LUPA); playCombatPowerUp("p1", CENTRAL)
resetBossPowerUpIds()
check("a quebra é permanente depois do reinício da rodada", [getBossPowerUpCount(), getState().bossShieldBroken, isShieldActive(LEVIATA)], [0, true, false])
setEnemyLife(LEVIATA, 1)
attack(TECHNIQUE, 5)
check("escudo não volta: golpe final derrota na rodada seguinte", resolveAttack().enemyDefeated, true)

newGame(); give("p1", LUPA, CENTRAL); readyLeviata(); setEnemyLife(LEVIATA, 1)
attack(TECHNIQUE, 5)
check("antes das cartas: golpe final bloqueado", pick(getAttackBreakdown(), ["shieldBlocked", "damageDealt"]), { shieldBlocked: true, damageDealt: 0 })
playCombatPowerUp("p1", LUPA); playCombatPowerUp("p1", CENTRAL)
check("cartas na janela de reação quebram o escudo antes de resolver", pick(getAttackBreakdown(), ["shieldActive", "shieldBlocked", "damageDealt"]), { shieldActive: false, shieldBlocked: false, damageDealt: 1 })
check("resolve derrotando o Leviatã", resolveAttack().finalBossDefeated, true)

newGame(); give("p1", LUPA, CENTRAL); readyLeviata(); setEnemyLife(LEVIATA, 1)
attack(TECHNIQUE, 5)
playPowerUp("p1", LUPA); playPowerUp("p1", CENTRAL)
check("sem sincronizar, o marcador ainda está falso", getState().bossShieldBroken, false)
result = resolveAttack()
check("resolução reconfere a contagem e derrota o Leviatã", [result.enemyDefeated, result.shieldBlocked, getState().bossShieldBroken], [true, false, true])

newGame(); readyOgro()
attack(TECHNIQUE, 6)
result = resolveAttack()
check("Ogro derrotado: chave, zona e fim do combate", pick(result, ["enemyDefeated", "keyGranted", "zoneCompleted", "finalBossDefeated"]),
    { enemyDefeated: true, keyGranted: true, zoneCompleted: true, finalBossDefeated: false })
check("Ogro derrotado: estado", [getState().keys, getZone("zona-2").completed, getState().combat.enemyId, getEnemyState(OGRO).defeated], [1, true, null, true])
setZoneResponsible("zona-3", "p1")
check("Espectro liberado após a Zona 2", beginCombat(ESPECTRO).ok, true)
nextTurn()
attack(LOGIC, 6)
result = resolveAttack()
check("Espectro derrotado: segunda chave", [result.keyGranted, result.zoneCompleted, getState().keys, getZone("zona-3").completed], [true, true, 2, true])
check("Mini-chefes não sinalizam o chefe final", result.finalBossDefeated, false)

newGame(); readyLeviata(); setBossShieldBroken(true); setEnemyLife(LEVIATA, 1)
attack(TECHNIQUE, 5)
result = resolveAttack()
check("Leviatã derrotado: sem chave, Zona 5 concluída, sinaliza para o game.js", pick(result, ["keyGranted", "zoneCompleted", "finalBossDefeated"]), { keyGranted: false, zoneCompleted: true, finalBossDefeated: true })
check("Leviatã derrotado: chaves continuam 2", getState().keys, 2)

newGame(); give("p1", BOTAO, BOTAO, CHECKLIST); readyOgro()
playCombatPowerUp("p1", CHECKLIST)
played = playCombatPowerUp("p1", BOTAO)
check("Botão: dano automático de 1", [played.ok, played.automaticDamage], [true, {
    enemyId: OGRO, damageDealt: 1, enemyLife: 1, enemyDefeated: false, keyGranted: false, zoneCompleted: false, finalBossDefeated: false,
}])
check("Botão: sem Checklist e sem natural 6", [getEnemyState(OGRO).life, getActiveEffects().map((e) => e.effectId)], [1, [CHECKLIST]])
check("Botão não conta como o ataque do turno", phase(), PHASE.CHALLENGE)
check("Botão: ainda dá para atacar no turno", attack(TECHNIQUE, 2).ok, true)
cancelAttack()
played = playCombatPowerUp("p1", BOTAO)
check("Botão derrota o mini-chefe: chave e zona", pick(played.automaticDamage, ["enemyDefeated", "keyGranted", "zoneCompleted", "damageDealt"]),
    { enemyDefeated: true, keyGranted: true, zoneCompleted: true, damageDealt: 1 })
check("Botão derrota: combate encerrado", [getState().combat.enemyId, getState().keys, getZone("zona-2").completed], [null, 1, true])
check("Botão derrota: sem ataque possível", startAttack(TECHNIQUE).reason, COMBAT_BLOCK.NO_COMBAT)
check("Botão derrota: fase intacta", phase(), PHASE.CHALLENGE)

newGame(); give("p1", BOTAO)
played = playCombatPowerUp("p1", BOTAO)
check("Botão fora de combate com mini-chefe", [played.ok, played.reason], [false, PLAY_BLOCK.NOT_MINI_BOSS_COMBAT])
check("Botão bloqueado continua na mão", getPlayer("p1").hand, [BOTAO])

newGame(); give("p1", BOTAO, BOTAO); readyOgro()
attack(TECHNIQUE, 1)
playCombatPowerUp("p1", BOTAO)
playCombatPowerUp("p1", BOTAO)
check("Botão derrotou com ataque aberto", [getEnemyState(OGRO).defeated, getState().combat.enemyId], [true, null])
check("sem inimigo, o detalhamento some", getAttackBreakdown(), null)
result = resolveAttack()
check("ataque contra inimigo já derrotado: sem efeito e sem falha", pick(result, ["hit", "failure", "trustLoss", "damageDealt", "enemyDefeated", "keyGranted", "defeat", "turnOver"]),
    { hit: false, failure: null, trustLoss: 0, damageDealt: 0, enemyDefeated: true, keyGranted: false, defeat: false, turnOver: true })
check("a chave foi concedida uma única vez", getState().keys, 1)
check("fase termina", phase(), PHASE.END)

newGame(WITH_RESEARCHER); readyOgro("p2")
let first1 = attack(TECHNIQUE, 2)
check("Escuta Ativa: aviso na abertura", first1.activeListening, true)
check("Escuta Ativa: 2+3+1+1=7 acerta", pick(getAttackBreakdown(), ["activeListeningBonus", "total", "hit"]), { activeListeningBonus: 1, total: 7, hit: true })
result = resolveAttack()
check("Escuta Ativa consumida no 1º ataque", [result.hit, result.activeListeningUsed, getState().combat.activeListeningUsed], [true, true, true])
nextTurn()
check("2º ataque do combate: sem Escuta", attack(TECHNIQUE, 2).activeListening, false)
check("2º ataque: 2+3+1=6", pick(getAttackBreakdown(), ["activeListeningBonus", "total", "hit"]), { activeListeningBonus: 0, total: 6, hit: false })
cancelAttack()

newGame(WITH_RESEARCHER); readyOgro("p2"); noMediators()
attack(TECHNIQUE, 1)
result = resolveAttack()
check("Escuta Ativa consumida mesmo na falha (1+3+1+1=6)", [result.hit, result.total, result.activeListeningUsed], [false, 6, true])
nextTurn()
attack(TECHNIQUE, 2)
check("depois da falha, o 2º ataque não tem Escuta", getAttackBreakdown().total, 6)
cancelAttack()

newGame(WITH_RESEARCHER); readyOgro("p2")
attack(TECHNIQUE, 1)
check("cancelAttack devolve true", cancelAttack(), true)
check("cancelar não consome a Escuta Ativa", [getState().combat.activeListeningUsed, isAbilityAvailable("p4")], [false, true])
check("cancelar não encerra o ataque do turno", phase(), PHASE.CHALLENGE)
check("depois de cancelar, a Escuta ainda vale", attack(TECHNIQUE, 2).activeListening, true)
cancelAttack()

newGame(WITH_RESEARCHER); give("p1", MODO_LEITOR); readyOgro("p2")
attack(TECHNIQUE, 1)
playCombatPowerUp("p1", MODO_LEITOR)
result = resolveAttack()
check("falha cancelada também consome a Escuta Ativa", [result.cancelled, result.activeListeningUsed, getState().combat.activeListeningUsed], [true, true, true])

newGame(WITH_RESEARCHER); readyOgro("p2")
attack(TECHNIQUE, 6)
result = resolveAttack()
check("Escuta usada no ataque que derrota o Ogro", [result.enemyDefeated, result.activeListeningUsed], [true, true])
setZoneResponsible("zona-3", "p1")
beginCombat(ESPECTRO); nextTurn()
check("combate novo reinicia a Escuta Ativa", attack(LOGIC, 4).activeListening, true)
check("Escuta no Espectro: 4+2+1+1=8", getAttackBreakdown().total, 8)
cancelAttack()

newGame(TWO_RESEARCHERS); readyOgro("p2")
check("duas Pesquisadoras: bônus único de +1", (attack(TECHNIQUE, 2), getAttackBreakdown().activeListeningBonus), 1)
resolveAttack()
check("duas Pesquisadoras: a habilidade é da equipe", [isAbilityAvailable("p1"), isAbilityAvailable("p3")], [false, false])

newGame(); readyOgro("p2")
check("sem Pesquisadora: sem Escuta", [attack(TECHNIQUE, 2).activeListening, getAttackBreakdown().activeListeningBonus], [false, 0])
cancelAttack()

newGame(WITH_RESEARCHER); readyOgro("p4")
check("a Pesquisadora responsável também recebe a Escuta (Técnica 1: 2+1+1+1=5)", (attack(TECHNIQUE, 2), getAttackBreakdown().total), 5)
cancelAttack()

newGame(); readyOgro()
check("sem ataque aberto: detalhamento nulo", getAttackBreakdown(), null)
check("sem ataque aberto: resolveAttack", resolveAttack().reason, COMBAT_BLOCK.NO_OPEN_ATTACK)
check("sem ataque aberto: cancelAttack", cancelAttack(), false)
startRoll("p1", "zone1", { handler: { evaluate: () => ({ failure: false }) } })
check("rolagem de outro tipo: detalhamento nulo", getAttackBreakdown(), null)
check("rolagem de outro tipo: resolveAttack recusa", resolveAttack().reason, COMBAT_BLOCK.NO_OPEN_ATTACK)
check("rolagem de outro tipo: cancelAttack não mexe", [cancelAttack(), hasOpenRoll()], [false, true])
cancelRoll()

newGame(); give("p1", LUPA); readyOgro()
playCombatPowerUp("p1", LUPA)
attack(LOGIC, 1)
check("cancelAttack: true", cancelAttack(), true)
check("cancelAttack: sem consequências", [trust(), getActiveEffects().map((e) => e.effectId), phase(), getEnemyState(OGRO).life, hasOpenRoll()], [8, [LUPA], PHASE.CHALLENGE, 2, false])

clearForcedRolls()
if (failures > 0) {
    console.log(`\n${failures} teste(s) falharam.`)
    process.exitCode = 1
} else {
    console.log("\nTodos os testes passaram.")
}