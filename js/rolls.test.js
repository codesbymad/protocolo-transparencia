import {
    CODE_INSPECTION_BONUS, CRISIS_MANAGEMENT_RECOVERY, DEFAULT_TRUST_LOSS,
    ABILITY, ABILITY_BLOCK,
    startRoll, getOpenRoll, hasOpenRoll, sumModifiers,
    playReactionPowerUp, checkAbilityUse, useAbility, closeRoll, cancelRoll,
} from "./rolls.js"
import { POWERUP_ID, PLAY_BLOCK } from "./powerups.js"
import { getCharacter, ABILITY_USAGE, isAbilityAvailable } from "./characters.js"
import { forceNextRolls, clearForcedRolls, pendingForcedRolls } from "./dice.js"
import { getEnemySetup } from "./enemies.js"
import {
    resetState, getState, getPlayer, addCardToHand, changeTrust, setAbilityUsed,
    getPendingRoll, setPendingRoll, getActiveEffects, STATUS,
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

function checkThrows(label, fn) {
    let threw = false
    try { fn() } catch (error) { threw = true }
    if (!threw) failures++
    console.log(`${threw ? "OK    " : "FALHOU"} ${label}`)
}

const { LUPA, MODO_LEITOR, PRINT } = POWERUP_ID

function newGame(chars = ["designer-etico", "desenvolvedora", "mediador", "mediador"]) {
    clearForcedRolls()
    resetState({
        players: chars.map((characterId, i) => ({ id: `p${i + 1}`, name: `Jogador ${i + 1}`, characterId })),
        enemies: getEnemySetup(),
    })
}

function give(playerId, ...cards) { cards.forEach((card) => addCardToHand(playerId, card)) }
const hand = (id) => getPlayer(id).hand
const trust = () => getState().trust

function makeHandler({ threshold = 4, trustLoss, noTest = false, approve, failOnCall, onResolve, calls = [] } = {}) {
    const handler = {
        calls,
        evaluate(roll) {
            calls.push("evaluate")
            if (failOnCall !== undefined && calls.length === failOnCall) throw new Error("evaluate quebrou")
            if (noTest) return { failure: null }
            const lupas = getActiveEffects().filter((e) => e.effectId === LUPA).length
            const total = roll.value + sumModifiers(roll) + lupas * 2
            const evaluation = { failure: total < threshold }
            if (trustLoss !== undefined) evaluation.trustLoss = trustLoss
            return evaluation
        },
    }
    if (approve !== undefined) {
        handler.askedWith = []
        handler.canUseAbility = (abilityId, roll, userId) => {
            handler.askedWith.push({ abilityId, value: roll.value, userId })
            return typeof approve === "function" ? approve(abilityId, roll, userId) : approve
        }
    }
    if (onResolve !== undefined) handler.onResolve = onResolve
    return handler
}

for (const [characterId, abilityName, usage] of [
    ["designer-etico", "Revisão de Fluxo", ABILITY_USAGE.ONCE_PER_ROUND],
    ["desenvolvedora", "Inspeção de Código", ABILITY_USAGE.ONCE_PER_ROUND],
    ["mediador", "Gestão de Crise", ABILITY_USAGE.ONCE_PER_ROUND],
    ["pesquisadora-usuario", "Escuta Ativa", ABILITY_USAGE.ONCE_PER_COMBAT_TEAM],
]) {
    const character = getCharacter(characterId)
    check(`personagem ${characterId} existe`, character !== null, true)
    check(`habilidade de ${characterId}`, character && [character.ability.name, character.ability.usage], [abilityName, usage])
}
check("constantes", [CODE_INSPECTION_BONUS, CRISIS_MANAGEMENT_RECOVERY, DEFAULT_TRUST_LOSS], [2, 1, 1])
check("ids das habilidades", Object.values(ABILITY).length, 4)

newGame()
forceNextRolls([5])
const ctx = { enemyId: "ogro", nested: { a: 1 } }
let roll = startRoll("p1", "attack", { handler: makeHandler(), context: ctx })
check("rolagem criada", roll, {
    type: "attack", playerId: "p1", value: 5, failure: false, failureCancelled: false,
    modifiers: [], context: { enemyId: "ogro", nested: { a: 1 } },
})
check("hasOpenRoll", hasOpenRoll(), true)
check("getOpenRoll igual ao retorno", getOpenRoll(), roll)
check("estado guarda a rolagem", getPendingRoll().value, 5)
ctx.nested.a = 99
check("context original alterado depois não afeta a rolagem", getOpenRoll().context.nested.a, 1)
const copy = getOpenRoll()
copy.value = 1; copy.modifiers.push({ source: "x", amount: 9 }); copy.context.nested.a = 7
check("alterar a cópia devolvida não altera o estado", [getOpenRoll().value, getOpenRoll().modifiers, getOpenRoll().context.nested.a], [5, [], 1])
cancelRoll()

newGame(); forceNextRolls([2])
check("falha apurada (2 < 4)", startRoll("p1", "attack", { handler: makeHandler() }).failure, true)
cancelRoll()

newGame(); forceNextRolls([4])
check("sucesso no limite (4 >= 4)", startRoll("p1", "attack", { handler: makeHandler() }).failure, false)
cancelRoll()

newGame(); forceNextRolls([3])
roll = startRoll("p1", "movement", { handler: makeHandler({ noTest: true }) })
check("tipo sem teste: failure null", roll.failure, null)
check("context padrão é {}", roll.context, {})
cancelRoll()

newGame(); forceNextRolls([3])
startRoll("p1", "attack", { handler: makeHandler() })
forceNextRolls([6])
checkThrows("segunda rolagem aberta dá erro", () => startRoll("p2", "attack", { handler: makeHandler() }))
check("erro não consome dado", pendingForcedRolls(), 1)
check("rolagem original intacta", getOpenRoll().value, 3)
cancelRoll()

newGame(); forceNextRolls([6])
checkThrows("jogador inexistente", () => startRoll("xx", "attack", { handler: makeHandler() }))
checkThrows("type vazio", () => startRoll("p1", "", { handler: makeHandler() }))
checkThrows("type só com espaços", () => startRoll("p1", "   ", { handler: makeHandler() }))
checkThrows("type que não é texto", () => startRoll("p1", 5, { handler: makeHandler() }))
checkThrows("type indefinido", () => startRoll("p1", undefined, { handler: makeHandler() }))
checkThrows("sem opções (handler ausente)", () => startRoll("p1", "attack"))
checkThrows("opções nulas", () => startRoll("p1", "attack", null))
checkThrows("handler indefinido", () => startRoll("p1", "attack", {}))
checkThrows("handler sem evaluate", () => startRoll("p1", "attack", { handler: {} }))
checkThrows("evaluate que não é função", () => startRoll("p1", "attack", { handler: { evaluate: "x" } }))
checkThrows("canUseAbility inválido", () => startRoll("p1", "attack", { handler: { evaluate: () => ({ failure: false }), canUseAbility: 5 } }))
checkThrows("onResolve inválido", () => startRoll("p1", "attack", { handler: { evaluate: () => ({ failure: false }), onResolve: 5 } }))
checkThrows("context nulo", () => startRoll("p1", "attack", { handler: makeHandler(), context: null }))
checkThrows("context array", () => startRoll("p1", "attack", { handler: makeHandler(), context: [1] }))
checkThrows("context com função", () => startRoll("p1", "attack", { handler: makeHandler(), context: { fn() {} } }))
check("nenhum erro de validação consumiu o dado", pendingForcedRolls(), 1)
check("nenhuma rolagem ficou aberta", hasOpenRoll(), false)

for (const [label, bad] of [
    ["evaluate devolve undefined", () => undefined],
    ["evaluate devolve null", () => null],
    ["evaluate devolve array", () => []],
    ["failure fora de true/false/null", () => ({ failure: 1 })],
    ["failure ausente", () => ({})],
    ["trustLoss zero", () => ({ failure: true, trustLoss: 0 })],
    ["trustLoss decimal", () => ({ failure: true, trustLoss: 1.5 })],
    ["trustLoss em texto", () => ({ failure: true, trustLoss: "1" })],
    ["evaluate lança erro", () => { throw new Error("boom") }],
]) {
    newGame(); forceNextRolls([3, 3])
    checkThrows(label, () => startRoll("p1", "attack", { handler: { evaluate: bad } }))
    check(`${label}: rolagem desfeita`, hasOpenRoll(), false)
    check(`${label}: dá para abrir outra`, startRoll("p1", "attack", { handler: makeHandler() }).value, 3)
    cancelRoll()
}

newGame(); forceNextRolls([5])
startRoll("p1", "attack", {
    handler: { evaluate(r) { r.value = 99; r.modifiers.push({ source: "x", amount: 9 }); return { failure: false } } },
})
check("handler não altera a rolagem aberta", [getOpenRoll().value, getOpenRoll().modifiers], [5, []])
cancelRoll()

check("sumModifiers vazio", sumModifiers({ modifiers: [] }), 0)
check("sumModifiers sem lista", sumModifiers({}), 0)
check("sumModifiers nulo", sumModifiers(null), 0)
check("sumModifiers indefinido", sumModifiers(undefined), 0)
check("sumModifiers soma", sumModifiers({ modifiers: [{ source: "a", amount: 2 }, { source: "b", amount: 1 }] }), 3)

newGame(); give("p1", LUPA)
let reaction = playReactionPowerUp("p1", LUPA)
check("Lupa sem rolagem: ok", reaction.ok, true)
check("Lupa sem rolagem: roll null", reaction.roll, null)
check("Lupa sem rolagem: efeito armado", getActiveEffects().map((e) => e.effectId), [LUPA])

newGame(); give("p2", LUPA)
forceNextRolls([2])
const lupaCalls = []
roll = startRoll("p1", "attack", { handler: makeHandler({ calls: lupaCalls }) })
check("antes da Lupa: falha", roll.failure, true)
check("avaliações até aqui", lupaCalls.length, 1)
reaction = playReactionPowerUp("p2", LUPA)
check("Lupa na reação: ok", reaction.ok, true)
check("Lupa reapura: falha vira sucesso (2+2=4)", reaction.roll.failure, false)
check("Lupa: estado atualizado", getOpenRoll().failure, false)
check("Lupa: valor do dado intacto", getOpenRoll().value, 2)
check("Lupa: reavaliou uma vez", lupaCalls.length, 2)
cancelRoll()

newGame(); give("p1", PRINT)
forceNextRolls([2]); roll = startRoll("p1", "attack", { handler: makeHandler() })
forceNextRolls([6])
reaction = playReactionPowerUp("p1", PRINT)
check("Print: efeito", [reaction.effect.oldValue, reaction.effect.newValue], [2, 6])
check("Print reapura: falha vira sucesso", [getOpenRoll().value, getOpenRoll().failure], [6, false])
check("Print: carta consumida", hand("p1"), [])
cancelRoll()

newGame(); give("p1", PRINT)
forceNextRolls([5]); startRoll("p1", "attack", { handler: makeHandler() })
forceNextRolls([1])
playReactionPowerUp("p1", PRINT)
check("Print: resultado pior é obrigatório e reapura", [getOpenRoll().value, getOpenRoll().failure], [1, true])
cancelRoll()

newGame(); give("p1", PRINT)
forceNextRolls([2]); startRoll("p1", "movement", { handler: makeHandler({ noTest: true }) })
forceNextRolls([5])
check("Print vale em rolagem sem teste", playReactionPowerUp("p1", PRINT).ok, true)
check("Print em rolagem sem teste: failure continua null", getOpenRoll().failure, null)
cancelRoll()

newGame(); give("p1", MODO_LEITOR, MODO_LEITOR)
forceNextRolls([2]); startRoll("p1", "attack", { handler: makeHandler() })
reaction = playReactionPowerUp("p1", MODO_LEITOR)
check("Modo Leitor em falha de ataque: ok", reaction.ok, true)
check("Modo Leitor: cancelada e falha mantida", [getOpenRoll().failureCancelled, getOpenRoll().failure], [true, true])
check("Modo Leitor de novo na mesma falha", playReactionPowerUp("p1", MODO_LEITOR).reason, PLAY_BLOCK.NO_FAILURE)
cancelRoll()

newGame(); give("p1", MODO_LEITOR)
forceNextRolls([2]); startRoll("p1", "zone1", { handler: makeHandler() })
check("Modo Leitor em outro tipo: bloqueado", playReactionPowerUp("p1", MODO_LEITOR).reason, PLAY_BLOCK.WRONG_ROLL_TYPE)
check("Modo Leitor bloqueado: continua na mão", hand("p1"), [MODO_LEITOR])
cancelRoll()

newGame(); give("p1", MODO_LEITOR)
forceNextRolls([6]); startRoll("p1", "attack", { handler: makeHandler() })
check("Modo Leitor sem falha: bloqueado", playReactionPowerUp("p1", MODO_LEITOR).reason, PLAY_BLOCK.NO_FAILURE)
cancelRoll()

newGame(); give("p1", MODO_LEITOR)
check("Modo Leitor sem rolagem: bloqueado", playReactionPowerUp("p1", MODO_LEITOR).reason, PLAY_BLOCK.NO_PENDING_ROLL)

newGame()
const blockedCalls = []
forceNextRolls([2]); startRoll("p1", "attack", { handler: makeHandler({ calls: blockedCalls }) })
reaction = playReactionPowerUp("p2", LUPA)
check("carta fora da mão: bloqueio do powerups.js", [reaction.ok, reaction.reason], [false, PLAY_BLOCK.NOT_IN_HAND])
check("bloqueio não reapura nem altera", [blockedCalls.length, getOpenRoll().failure, getActiveEffects()], [1, true, []])
cancelRoll()

newGame(); give("p1", PRINT)
forceNextRolls([2])
startRoll("p1", "attack", { handler: makeHandler({ failOnCall: 2 }) })
forceNextRolls([6])
checkThrows("evaluate quebrando após a carta propaga o erro", () => playReactionPowerUp("p1", PRINT))
check("  carta fica consumida (powerups.js é o dono)", hand("p1"), [])
check("  rolagem segue aberta", hasOpenRoll(), true)
check("  cancelRoll resolve", cancelRoll(), true)

newGame()
forceNextRolls([1]); startRoll("p1", "attack", { handler: makeHandler() })
check("checkAbilityUse (Designer) ok", checkAbilityUse("p1"), { ok: true, abilityId: ABILITY.FLOW_REVIEW })
check("checkAbilityUse não consome", isAbilityAvailable("p1"), true)
forceNextRolls([6])
let ability = useAbility("p1")
check("Revisão na própria rolagem: ok", ability.ok, true)
check("Revisão: habilidade e efeito", [ability.abilityId, ability.effect], [ABILITY.FLOW_REVIEW, { type: "reroll", oldValue: 1, newValue: 6 }])
check("Revisão: reapura", [ability.roll.value, ability.roll.failure], [6, false])
check("Revisão: marca o uso", getPlayer("p1").abilityUsedThisRound, true)
forceNextRolls([2])
ability = useAbility("p1")
check("Revisão: segundo uso bloqueado", [ability.ok, ability.reason], [false, ABILITY_BLOCK.ALREADY_USED])
check("Revisão bloqueada: dado intacto", [getOpenRoll().value, pendingForcedRolls()], [6, 1])
setAbilityUsed("p1", false)
ability = useAbility("p1")
check("Revisão: nova rodada libera de novo", [ability.ok, ability.roll.value, ability.roll.failure], [true, 2, true])
cancelRoll()

newGame()
forceNextRolls([1]); startRoll("p2", "attack", { handler: makeHandler() })
forceNextRolls([5])
ability = useAbility("p1")
check("Revisão na rolagem de um aliado", [ability.ok, ability.roll.playerId, ability.roll.value, ability.roll.failure], [true, "p2", 5, false])
cancelRoll()

newGame()
forceNextRolls([3]); startRoll("p1", "movement", { handler: makeHandler({ noTest: true }) })
forceNextRolls([6])
check("Revisão vale em qualquer tipo", [useAbility("p1").ok, getOpenRoll().value], [true, 6])
cancelRoll()

newGame(); give("p1", PRINT)
forceNextRolls([1]); startRoll("p1", "attack", { handler: makeHandler() })
forceNextRolls([2, 6])
playReactionPowerUp("p1", PRINT)
useAbility("p1")
check("Print e Revisão encadeados", [getOpenRoll().value, getOpenRoll().failure], [6, false])
cancelRoll()

newGame()
forceNextRolls([1])
let denying = makeHandler({ approve: { ok: false, message: "Não neste desafio." } })
startRoll("p2", "attack", { handler: denying })
forceNextRolls([6])
ability = useAbility("p1")
check("Revisão negada pelo handler", [ability.ok, ability.reason, ability.message], [false, ABILITY_BLOCK.NOT_APPLICABLE, "Não neste desafio."])
check("Revisão negada: não consumiu nem alterou", [isAbilityAvailable("p1"), getOpenRoll().value, pendingForcedRolls()], [true, 1, 1])
check("canUseAbility recebeu o contexto certo", denying.askedWith, [{ abilityId: ABILITY.FLOW_REVIEW, value: 1, userId: "p1" }])
cancelRoll()

newGame()
forceNextRolls([1]); startRoll("p2", "attack", { handler: makeHandler({ approve: { ok: true } }) })
forceNextRolls([6])
check("Revisão aprovada pelo handler", useAbility("p1").ok, true)
cancelRoll()

const twoDevs = ["designer-etico", "desenvolvedora", "desenvolvedora", "mediador"]
newGame(twoDevs)
forceNextRolls([2]); startRoll("p2", "attack", { handler: makeHandler({ approve: { ok: true } }) })
ability = useAbility("p2")
check("Inspeção na própria rolagem: bloqueada", [ability.ok, ability.reason], [false, ABILITY_BLOCK.NOT_AN_ALLY])
check("Inspeção bloqueada: não consome", [isAbilityAvailable("p2"), getOpenRoll().modifiers], [true, []])
cancelRoll()

newGame(twoDevs)
forceNextRolls([2]); startRoll("p1", "attack", { handler: makeHandler() })
ability = useAbility("p2")
check("Inspeção sem canUseAbility: recusada", [ability.ok, ability.reason], [false, ABILITY_BLOCK.NOT_APPLICABLE])
check("  não marca nem adiciona modificador", [isAbilityAvailable("p2"), getOpenRoll().modifiers], [true, []])
cancelRoll()

newGame(twoDevs)
forceNextRolls([2]); startRoll("p1", "attack", { handler: makeHandler({ approve: { ok: false, message: "Só ataques de Técnica." } }) })
ability = useAbility("p2")
check("Inspeção negada pelo handler", [ability.ok, ability.reason, ability.message], [false, ABILITY_BLOCK.NOT_APPLICABLE, "Só ataques de Técnica."])
check("  não marca nem adiciona modificador", [isAbilityAvailable("p2"), getOpenRoll().modifiers], [true, []])
cancelRoll()

newGame(twoDevs)
forceNextRolls([2])
const inspectionHandler = makeHandler({ approve: { ok: true } })
startRoll("p1", "attack", { handler: inspectionHandler })
const modifiersBefore = getPendingRoll().modifiers
ability = useAbility("p2")
check("Inspeção aprovada: ok", ability.ok, true)
check("Inspeção: efeito", ability.effect, { type: "modifier", source: ABILITY.CODE_INSPECTION, amount: 2 })
check("Inspeção: modificador +2", ability.roll.modifiers, [{ source: ABILITY.CODE_INSPECTION, amount: 2 }])
check("Inspeção reapura (2+2=4): falha vira sucesso", ability.roll.failure, false)
check("Inspeção: marca o uso do p2", isAbilityAvailable("p2"), false)
check("Inspeção: o array de modificadores não é alterado no lugar", modifiersBefore.length, 0)
check("Inspeção: canUseAbility recebeu a habilidade e o usuário", inspectionHandler.askedWith[0], { abilityId: ABILITY.CODE_INSPECTION, value: 2, userId: "p2" })

ability = useAbility("p3")
check("segunda Inspeção na mesma rolagem: bloqueada", [ability.ok, ability.reason], [false, ABILITY_BLOCK.ALREADY_INSPECTED])
check("  p3 não consome e o bônus não acumula", [isAbilityAvailable("p3"), getOpenRoll().modifiers.length, sumModifiers(getOpenRoll())], [true, 1, 2])
ability = useAbility("p2")
check("mesma Desenvolvedora de novo: bloqueada (já usada)", ability.reason, ABILITY_BLOCK.ALREADY_USED)
cancelRoll()

forceNextRolls([1]); startRoll("p1", "attack", { handler: makeHandler({ approve: { ok: true } }) })
check("Inspeção de p3 em nova rolagem", useAbility("p3").ok, true)
check("p2 segue bloqueada na rodada", useAbility("p2").reason, ABILITY_BLOCK.ALREADY_USED)
cancelRoll()
setAbilityUsed("p2", false)
forceNextRolls([1]); startRoll("p1", "attack", { handler: makeHandler({ approve: { ok: true } }) })
check("nova rodada libera a Inspeção de p2", useAbility("p2").ok, true)
cancelRoll()

newGame()
forceNextRolls([2]); startRoll("p1", "attack", { handler: makeHandler() })
check("Mediador não usa como reação", useAbility("p3").reason, ABILITY_BLOCK.AUTOMATIC_ABILITY)
check("Mediador: checkAbilityUse também bloqueia", checkAbilityUse("p3").reason, ABILITY_BLOCK.AUTOMATIC_ABILITY)
check("jogador inexistente", useAbility("xx").reason, ABILITY_BLOCK.UNKNOWN_PLAYER)
check("bloqueios trazem mensagem", typeof useAbility("xx").message, "string")
cancelRoll()
check("Designer sem rolagem aberta", useAbility("p1").reason, ABILITY_BLOCK.NO_OPEN_ROLL)
check("Desenvolvedora sem rolagem aberta", useAbility("p2").reason, ABILITY_BLOCK.NO_OPEN_ROLL)
check("Mediador sem rolagem: ainda automática", useAbility("p3").reason, ABILITY_BLOCK.AUTOMATIC_ABILITY)

newGame(["pesquisadora-usuario", "designer-etico"])
forceNextRolls([2]); startRoll("p2", "attack", { handler: makeHandler() })
check("Pesquisadora: Escuta Ativa não passa pelo rolls.js", useAbility("p1").reason, ABILITY_BLOCK.AUTOMATIC_ABILITY)
cancelRoll()

newGame()
forceNextRolls([1])
startRoll("p1", "attack", { handler: makeHandler({ failOnCall: 2 }) })
forceNextRolls([6])
checkThrows("Revisão com evaluate quebrando lança erro", () => useAbility("p1"))
check("  rolagem restaurada", [getOpenRoll().value, getOpenRoll().failure, getOpenRoll().failureCancelled], [1, true, false])
check("  habilidade NÃO consumida", [isAbilityAvailable("p1"), getPlayer("p1").abilityUsedThisRound], [true, false])
cancelRoll()

newGame(twoDevs)
forceNextRolls([2])
startRoll("p1", "attack", { handler: makeHandler({ approve: { ok: true }, failOnCall: 2 }) })
checkThrows("Inspeção com evaluate quebrando lança erro", () => useAbility("p2"))
check("  modificadores restaurados", getOpenRoll().modifiers, [])
check("  habilidade NÃO consumida", isAbilityAvailable("p2"), true)
cancelRoll()

newGame(); forceNextRolls([6])
startRoll("p1", "attack", { handler: makeHandler() })
let summary = closeRoll()
check("sucesso: resumo", {
    failure: summary.failure, cancelled: summary.cancelled, trustLoss: summary.trustLoss,
    trustBefore: summary.trustBefore, trustAfter: summary.trustAfter, crisis: summary.crisis, defeat: summary.defeat,
}, { failure: false, cancelled: false, trustLoss: 0, trustBefore: 8, trustAfter: 8, crisis: [], defeat: false })
check("sucesso: tipo, jogador e valor", [summary.type, summary.playerId, summary.value], ["attack", "p1", 6])
check("sucesso: rolagem fechada", [hasOpenRoll(), getPendingRoll()], [false, null])
check("sucesso: dá para abrir outra", (forceNextRolls([4]), startRoll("p1", "attack", { handler: makeHandler() }).value), 4)
cancelRoll()

newGame(); forceNextRolls([1])
startRoll("p1", "attack", { handler: makeHandler() })
summary = closeRoll()
check("falha: perda e recuperação", [summary.failure, summary.trustLoss, summary.trustBefore, summary.trustAfter], [true, 1, 8, 8])
check("falha: só p3 recuperou", summary.crisis, [{ playerId: "p3", recovered: 1 }])
check("falha: p3 usou, p4 continua disponível", [isAbilityAvailable("p3"), isAbilityAvailable("p4")], [false, true])
check("falha: Confiança no estado", trust(), 8)

forceNextRolls([1]); startRoll("p1", "attack", { handler: makeHandler() })
summary = closeRoll()
check("2ª falha da rodada: p4 recupera", summary.crisis, [{ playerId: "p4", recovered: 1 }])
check("2ª falha: Confiança", trust(), 8)

forceNextRolls([1]); startRoll("p1", "attack", { handler: makeHandler() })
summary = closeRoll()
check("3ª falha da rodada: sem Gestão de Crise", [summary.crisis, summary.trustAfter], [[], 7])
check("3ª falha: Confiança no estado", trust(), 7)

newGame(); forceNextRolls([1])
startRoll("p1", "attack", { handler: makeHandler({ trustLoss: 2 }) })
summary = closeRoll()
check("perda 2: os dois recuperam", [summary.trustLoss, summary.crisis, summary.trustAfter], [2, [{ playerId: "p3", recovered: 1 }, { playerId: "p4", recovered: 1 }], 8])

newGame(); forceNextRolls([1])
startRoll("p1", "attack", { handler: makeHandler({ trustLoss: 3 }) })
summary = closeRoll()
check("perda 3: Confiança final 7", [summary.trustAfter, trust()], [7, 7])

newGame(); setAbilityUsed("p3", true); setAbilityUsed("p4", true); forceNextRolls([1])
startRoll("p1", "attack", { handler: makeHandler() })
summary = closeRoll()
check("Mediadores já usados: sem recuperação", [summary.crisis, summary.trustAfter], [[], 7])

newGame(); give("p1", MODO_LEITOR)
forceNextRolls([1]); startRoll("p1", "attack", { handler: makeHandler() })
playReactionPowerUp("p1", MODO_LEITOR)
summary = closeRoll()
check("falha cancelada: sem perda nem Gestão de Crise", [summary.failure, summary.cancelled, summary.trustLoss, summary.crisis, summary.trustAfter], [true, true, 0, [], 8])
check("falha cancelada: Mediadores intactos", [isAbilityAvailable("p3"), isAbilityAvailable("p4")], [true, true])
check("falha cancelada: sem derrota", summary.defeat, false)

newGame(); give("p1", MODO_LEITOR, PRINT)
forceNextRolls([1]); startRoll("p1", "attack", { handler: makeHandler() })
playReactionPowerUp("p1", MODO_LEITOR)
forceNextRolls([2])
playReactionPowerUp("p1", PRINT)
check("rerrolagem zera o cancelamento", [getOpenRoll().failure, getOpenRoll().failureCancelled], [true, false])
summary = closeRoll()
check("falha real após rerrolagem: perde Confiança", [summary.cancelled, summary.trustLoss, summary.crisis.length], [false, 1, 1])

newGame(); give("p1", MODO_LEITOR); give("p2", LUPA)
forceNextRolls([2]); startRoll("p1", "attack", { handler: makeHandler() })
playReactionPowerUp("p1", MODO_LEITOR)
playReactionPowerUp("p2", LUPA)
summary = closeRoll()
check("falha cancelada que virou sucesso: não conta como cancelamento", [summary.failure, summary.cancelled, summary.trustLoss], [false, false, 0])

newGame(); changeTrust(-7); forceNextRolls([1])
startRoll("p1", "attack", { handler: makeHandler() })
summary = closeRoll()
check("derrota imediata", [summary.defeat, summary.trustAfter, summary.trustLoss, trust()], [true, 0, 1, 0])
check("derrota: sem Gestão de Crise", [summary.crisis, isAbilityAvailable("p3"), isAbilityAvailable("p4")], [[], true, true])
check("rolls.js não chama setStatus", getState().status, STATUS.PLAYING)

newGame(); changeTrust(-7); forceNextRolls([1])
startRoll("p1", "attack", { handler: makeHandler({ trustLoss: 2 }) })
summary = closeRoll()
check("derrota com perda maior que a Confiança: perda efetiva é 1", [summary.defeat, summary.trustLoss, summary.trustBefore], [true, 1, 1])

newGame(); forceNextRolls([1])
startRoll("p1", "movement", { handler: makeHandler({ noTest: true }) })
summary = closeRoll()
check("sem teste (failure null): sem consequências", [summary.failure, summary.trustLoss, summary.crisis, summary.defeat, trust()], [null, 0, [], false, 8])

newGame(); forceNextRolls([1])
startRoll("p1", "zone1", { handler: makeHandler({ threshold: 4 }) })
summary = closeRoll()
check("falha em zone1: perde e Gestão de Crise age", [summary.trustLoss, summary.crisis.length], [1, 1])

newGame(); give("p1", LUPA); playReactionPowerUp("p1", LUPA)
forceNextRolls([6]); startRoll("p1", "attack", { handler: makeHandler() })
closeRoll()
check("closeRoll não consome efeitos armados", getActiveEffects().map((e) => e.effectId), [LUPA])

for (const [label, setup, dice, expected] of [
    ["sucesso", () => {}, 6, { failure: false, trustLoss: 0 }],
    ["falha", () => {}, 1, { failure: true, trustLoss: 1 }],
    ["falha cancelada", () => { give("p1", MODO_LEITOR) }, 1, { failure: true, trustLoss: 0 }],
    ["derrota", () => { changeTrust(-7) }, 1, { failure: true, trustLoss: 1 }],
]) {
    newGame(); setup()
    const seen = []
    forceNextRolls([dice])
    startRoll("p1", "attack", {
        handler: makeHandler({
            onResolve(finalRoll, resumo) {
                seen.push({ value: finalRoll.value, failure: resumo.failure, trustLoss: resumo.trustLoss, openInside: hasOpenRoll() })
                return { damage: 2 }
            },
        }),
    })
    if (label === "falha cancelada") playReactionPowerUp("p1", MODO_LEITOR)
    summary = closeRoll()
    check(`onResolve chamado: ${label}`, seen.length, 1)
    check(`onResolve recebe rolagem e resumo: ${label}`, [seen[0].value, seen[0].failure, seen[0].trustLoss], [dice, expected.failure, expected.trustLoss])
    check(`onResolve com a rolagem ainda aberta: ${label}`, seen[0].openInside, true)
    check(`resolution devolvida: ${label}`, summary.resolution, { damage: 2 })
}

newGame(); forceNextRolls([1])
const inside = {}

startRoll("p1", "attack", {
    handler: makeHandler({
        onResolve() {
            const attempts = [
                ["start", () => startRoll("p2", "attack", { handler: makeHandler() })],
                ["powerup", () => playReactionPowerUp("p1", LUPA)],
                ["checkAbility", () => checkAbilityUse("p1")],
                ["useAbility", () => useAbility("p1")],
                ["cancel", () => cancelRoll()],
                ["close", () => closeRoll()],
            ]

            for (const [name, action] of attempts) {
                try {
                    action()
                    inside[name] = "permitido"
                } catch (error) {
                    inside[name] = error.message
                }
            }

            inside.rollStillOpen = hasOpenRoll()
            inside.rollValue = getOpenRoll()?.value
        },
    }),
})

summary = closeRoll()

check(
    "onResolve: todas as operações protegidas são bloqueadas",
    ["start", "powerup", "checkAbility", "useAbility", "cancel"]
        .every((key) => inside[key]?.includes("encerramento da rolagem")),
    true
)

check(
    "onResolve: closeRoll reentrante é bloqueado",
    inside.close !== "permitido",
    true
)

check("onResolve: rolagem original continua aberta durante as tentativas", [
    inside.rollStillOpen,
    inside.rollValue,
], [true, 1])

check("onResolve: a perda foi aplicada uma única vez", [
    summary.trustLoss,
    trust(),
], [1, 8])

check("onResolve: rolagem fechada ao final", hasOpenRoll(), false)

newGame(); forceNextRolls([1])
startRoll("p1", "attack", { handler: makeHandler({ onResolve() { throw new Error("onResolve quebrou") } }) })
checkThrows("onResolve que lança propaga o erro", () => closeRoll())
check("  rolagem limpa mesmo assim", hasOpenRoll(), false)
check("  consequências já aplicadas (Gestão de Crise de p3)", [trust(), isAbilityAvailable("p3")], [8, false])
check("  dá para abrir outra rolagem", (forceNextRolls([6]), startRoll("p1", "attack", { handler: makeHandler() }).value), 6)
cancelRoll()

newGame(); forceNextRolls([1])
startRoll("p1", "attack", { handler: makeHandler({ failOnCall: 2 }) })
checkThrows("evaluate quebrando em closeRoll propaga o erro", () => closeRoll())
check("  rolagem descartada sem consequências", [hasOpenRoll(), trust(), isAbilityAvailable("p3")], [false, 8, true])

checkThrows("closeRoll sem rolagem aberta", () => { newGame(); closeRoll() })

newGame(); forceNextRolls([1])
startRoll("p1", "attack", { handler: makeHandler() })
check("cancelRoll com rolagem", cancelRoll(), true)
check("cancelRoll: sem consequências", [trust(), isAbilityAvailable("p3"), hasOpenRoll()], [8, true, false])
check("cancelRoll sem rolagem", cancelRoll(), false)
check("cancelRoll: handler descartado (nova rolagem usa o seu)", (() => {
    const calls = []
    forceNextRolls([6]); startRoll("p1", "attack", { handler: makeHandler({ calls }) })
    return calls.length
})(), 1)
cancelRoll()

newGame()
const orphanCalls = []
forceNextRolls([2]); startRoll("p1", "attack", { handler: makeHandler({ calls: orphanCalls }) })
newGame()
check("após resetState: sem rolagem aberta", [hasOpenRoll(), getOpenRoll()], [false, null])
checkThrows("após resetState: closeRoll lança", () => closeRoll())
check("após resetState: o handler antigo não é mais chamado", orphanCalls.length, 1)
const newCalls = []
forceNextRolls([6]); startRoll("p1", "attack", { handler: makeHandler({ calls: newCalls }) })
check("nova rolagem usa o handler novo", [orphanCalls.length, newCalls.length], [1, 1])
cancelRoll()

newGame()
setPendingRoll({ type: "attack", playerId: "p1", value: 3, failure: null, failureCancelled: false, modifiers: [], context: {} })
checkThrows("closeRoll em rolagem aberta fora do rolls.js", () => closeRoll())
give("p1", LUPA)
checkThrows("playReactionPowerUp em rolagem aberta fora do rolls.js", () => playReactionPowerUp("p1", LUPA))
checkThrows("checkAbilityUse (Designer) em rolagem aberta fora do rolls.js", () => checkAbilityUse("p1"))
checkThrows("startRoll com rolagem de fora aberta", () => startRoll("p1", "attack", { handler: makeHandler() }))
check("cancelRoll limpa a rolagem de fora", cancelRoll(), true)

clearForcedRolls()
if (failures > 0) {
    console.log(`\n${failures} teste(s) falharam.`)
    process.exitCode = 1
} else {
    console.log("\nTodos os testes passaram.")
}