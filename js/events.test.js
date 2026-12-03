import {
    PHANTOM_BUTTON_TRUST_LOSS, TERMS_SKIP_VALUES, CONFIRMSHAMING_THRESHOLD, CONFIRMSHAMING_TRUST_LOSS,
    CONFIRMSHAMING_ACTOR, DEFAULT_CONFIRMSHAMING_ACTOR, EVENT_ROLL_TYPE, MOVEMENT_REQUEST, EVENT_BLOCK,
    EVENT_ID, SHORTCUT_BLOCK, getAllEvents, getEventById, getEventByRoll, getShortcutDestination,
    startEvent, cancelEvent, resolveEvent, finishEvent,
} from "./events.js"
import { endTurn, getNextPlayerId } from "./rounds.js"
import {
    startRoll, hasOpenRoll, getOpenRoll, playReactionPowerUp, useAbility, ABILITY_BLOCK,
} from "./rolls.js"
import { POWERUP_ID, PLAY_BLOCK, setupPowerUpDeck } from "./powerups.js"
import { isAbilityAvailable } from "./characters.js"
import { forceNextRolls, clearForcedRolls, pendingForcedRolls } from "./dice.js"
import { getEnemySetup } from "./enemies.js"
import {
    PHASE, STATUS, resetState, getState, getPlayer, getZone, setStatus, setPhase, setCurrentPlayerIndex,
    changeTrust, addKey, markZoneCompleted, setZoneResponsible, setAbilityUsed, addCardToHand,
    startCombat, addToDiscard,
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

const { PRINT, MODO_LEITOR, LUPA } = POWERUP_ID
const OGRO = "ogro-popup-agarrado"
const keepOrder = () => 0.999

const BASE = ["designer-etico", "desenvolvedora", "mediador", "mediador"]
const TWO_DEVS = ["designer-etico", "desenvolvedora", "desenvolvedora", "mediador"]

function newGame(chars = BASE) {
    clearForcedRolls()
    resetState({
        players: chars.map((characterId, i) => ({ id: `p${i + 1}`, name: `Jogador ${i + 1}`, characterId })),
        enemies: getEnemySetup(),
    })
}

function completeZones(upTo) { for (let i = 1; i <= upTo; i++) markZoneCompleted(`zona-${i}`) }
function give(playerId, ...cards) { cards.forEach((card) => addCardToHand(playerId, card)) }
const trust = () => getState().trust
const zone4Done = () => getZone("zona-4").completed

function readyEvent(responsible = "p2", currentIndex = 0) {
    completeZones(3); addKey(); addKey()
    setZoneResponsible("zona-4", responsible)
    setCurrentPlayerIndex(currentIndex)
    setPhase(PHASE.CHALLENGE)
}

function openEvent(value, options) {
    forceNextRolls([value])
    const started = startEvent(options)
    if (!started.ok) throw new Error(`startEvent bloqueado: ${started.reason}`)
    return started
}

check("seis eventos", getAllEvents().length, 6)
check("ids", getAllEvents().map((e) => e.id), ["evt_01", "evt_02", "evt_03", "evt_04", "evt_05", "evt_06"])
check("títulos", getAllEvents().map((e) => e.title), [
    "Atalho Escondido", "Botão Fantasma", "Suporte Humano", "Termos de Uso (48 Páginas)",
    "Confirmshaming (Culpa)", "Loop Infinito",
])
check("só Termos de Uso e Confirmshaming exigem uma 2ª rolagem", getAllEvents().filter((e) => e.needsRoll).map((e) => e.id), ["evt_04", "evt_05"])
check("o dado aponta para a carta de mesmo número", [1, 2, 3, 4, 5, 6].map((v) => getEventByRoll(v).id),
    ["evt_01", "evt_02", "evt_03", "evt_04", "evt_05", "evt_06"])
check("valores inválidos não têm carta", [0, 7, 2.5, "3", null, undefined, -1].map(getEventByRoll), [null, null, null, null, null, null, null])
check("busca por id", [getEventById("evt_05").title, getEventById("evt_99")], ["Confirmshaming (Culpa)", null])
check("EVENT_ID bate com as cartas", Object.values(EVENT_ID), getAllEvents().map((e) => e.id))
try { getEventByRoll(1).title = "x" } catch (e) {}
try { getAllEvents().push({}) } catch (e) {}
check("cartas e lista congeladas", [getEventByRoll(1).title, getAllEvents().length], ["Atalho Escondido", 6])
check("regras configuráveis", [PHANTOM_BUTTON_TRUST_LOSS, TERMS_SKIP_VALUES, CONFIRMSHAMING_THRESHOLD, CONFIRMSHAMING_TRUST_LOSS],
    [1, [1, 2, 3], 6, 1])
check("padrão de quem rola o Confirmshaming", DEFAULT_CONFIRMSHAMING_ACTOR, CONFIRMSHAMING_ACTOR.ZONE_RESPONSIBLE)

newGame(); readyEvent(); setStatus(STATUS.VICTORY)
forceNextRolls([4])
check("partida encerrada", startEvent().reason, EVENT_BLOCK.GAME_OVER)

newGame(); readyEvent()
check("opção inválida", startEvent({ confirmshamingActor: "ninguem" }).reason, EVENT_BLOCK.INVALID_OPTION)

newGame(); readyEvent(); startCombat(OGRO)
check("combate em andamento", startEvent().reason, EVENT_BLOCK.COMBAT_ACTIVE)

newGame(); readyEvent()
for (const phase of [PHASE.PREPARATION, PHASE.MOVEMENT, PHASE.END]) {
    setPhase(phase)
    check(`fase ${phase}`, startEvent().reason, EVENT_BLOCK.WRONG_PHASE)
}

newGame(); readyEvent(); markZoneCompleted("zona-4")
check("o evento só acontece uma vez", startEvent().reason, EVENT_BLOCK.CHALLENGE_DONE)

newGame(); completeZones(2); addKey(); setZoneResponsible("zona-4", "p2"); setPhase(PHASE.CHALLENGE)
let lockedStart = startEvent()
check("Zona 4 bloqueada (Zona 3 incompleta)", [lockedStart.ok, lockedStart.reason], [false, EVENT_BLOCK.ZONE_LOCKED])
check("Zona 4 bloqueada: mensagem", lockedStart.message, "Acesso bloqueado: conclua a zona anterior para liberar esta área.")

newGame(); readyEvent()
forceNextRolls([3])
startRoll("p1", "teste", { handler: { evaluate: () => ({ failure: null }) } })
check("rolagem já aberta", startEvent().reason, EVENT_BLOCK.ROLL_ALREADY_OPEN)

newGame(); completeZones(3); addKey(); addKey(); setPhase(PHASE.CHALLENGE)
forceNextRolls([4])
let noResponsible = startEvent()
check("sem responsável", [noResponsible.ok, noResponsible.reason, typeof noResponsible.message], [false, EVENT_BLOCK.NO_RESPONSIBLE, "string"])
check("ninguém é escolhido sozinho", getZone("zona-4").responsiblePlayerId, null)
check("bloqueios não consomem dado nem abrem rolagem", [pendingForcedRolls(), hasOpenRoll()], [1, false])

newGame(); readyEvent()
check("resolveEvent sem rolagem aberta", resolveEvent().reason, EVENT_BLOCK.NO_OPEN_EVENT_ROLL)
check("finishEvent sem rolagem aberta", finishEvent().reason, EVENT_BLOCK.NO_PENDING_TEST)
check("cancelEvent sem rolagem aberta", cancelEvent(), false)


function testInvalidEventState(action, expectedReason, label) {
    newGame()
    readyEvent("p2")

    if (action === "resolve") {
        openEvent(2)
    } else {
        forceNextRolls([4, 2])
        startEvent()
        resolveEvent()
    }

    if (expectedReason === EVENT_BLOCK.GAME_OVER) {
        setStatus(STATUS.VICTORY)
    } else if (expectedReason === EVENT_BLOCK.COMBAT_ACTIVE) {
        startCombat(OGRO)
    } else if (expectedReason === EVENT_BLOCK.WRONG_PHASE) {
        setPhase(PHASE.MOVEMENT)
    } else if (expectedReason === EVENT_BLOCK.CHALLENGE_DONE) {
        markZoneCompleted("zona-4")
    } else if (expectedReason === EVENT_BLOCK.ZONE_LOCKED) {
        getZone("zona-3").completed = false
    }

    const result = action === "resolve" ? resolveEvent() : finishEvent()

    check(`${label}: bloqueia com o motivo correto`, result.reason, expectedReason)
    check(`${label}: preserva a rolagem pendente`, hasOpenRoll(), true)
}

for (const action of ["resolve", "finish"]) {
    const functionName = action === "resolve" ? "resolveEvent" : "finishEvent"

    testInvalidEventState(action, EVENT_BLOCK.GAME_OVER, `${functionName}: partida encerrada`)
    testInvalidEventState(action, EVENT_BLOCK.COMBAT_ACTIVE, `${functionName}: combate iniciado`)
    testInvalidEventState(action, EVENT_BLOCK.WRONG_PHASE, `${functionName}: fase alterada`)
    testInvalidEventState(action, EVENT_BLOCK.CHALLENGE_DONE, `${functionName}: desafio concluído`)
    testInvalidEventState(action, EVENT_BLOCK.ZONE_LOCKED, `${functionName}: acesso bloqueado`)
}


newGame(); readyEvent("p2")
let started = openEvent(5)
check("evento aberto", pick(started, ["ok", "responsibleId", "zoneOrder", "confirmshamingActor"]),
    { ok: true, responsibleId: "p2", zoneOrder: 4, confirmshamingActor: "zoneResponsible" })
check("quem rola é o responsável pela zona", [started.roll.type, started.roll.playerId, started.roll.value, started.roll.failure],
    [EVENT_ROLL_TYPE.SELECT, "p2", 5, null])
check("o jogador da vez não rola a carta", getState().turn.currentPlayerIndex, 0)
check("passo errado: finishEvent com a rolagem da carta aberta", finishEvent().reason, EVENT_BLOCK.NO_PENDING_TEST)
check("a rolagem continua aberta", hasOpenRoll(), true)

newGame(); readyEvent("p2"); give("p1", PRINT)
openEvent(1)
forceNextRolls([2])
let reaction = playReactionPowerUp("p1", PRINT)
check("aliado refaz a rolagem da carta (Print Evidência)", [reaction.ok, getOpenRoll().value], [true, 2])
let revealed = resolveEvent()
check("vale o novo resultado", [revealed.eventRollValue, revealed.event.id], [2, "evt_02"])

newGame(); readyEvent("p2")
openEvent(1)
forceNextRolls([3])
let ability = useAbility("p1")
check("Revisão de Fluxo refaz a rolagem da carta", [ability.ok, ability.roll.value], [true, 3])
check("vale o novo resultado (Suporte Humano)", resolveEvent({ random: keepOrder }).event.id, "evt_03")

newGame(); readyEvent("p2"); give("p1", MODO_LEITOR)
openEvent(2)
check("Modo Leitor não vale na rolagem da carta", playReactionPowerUp("p1", MODO_LEITOR).reason, PLAY_BLOCK.WRONG_ROLL_TYPE)
cancelEvent()

newGame(TWO_DEVS); readyEvent("p2")
openEvent(2)
check("Inspeção de Código não vale na rolagem da carta", useAbility("p3").reason, ABILITY_BLOCK.NOT_APPLICABLE)
cancelEvent()

for (let value = 1; value <= 6; value++) {
    newGame(); readyEvent("p2")
    openEvent(value)
    forceNextRolls([4])
    const revealedCard = resolveEvent({ random: keepOrder })
    check(`dado ${value} revela ${getEventByRoll(value).id}`, [revealedCard.ok, revealedCard.event.id, revealedCard.eventRollValue],
        [true, getEventByRoll(value).id, value])
    check(`dado ${value}: aguarda 2ª rolagem apenas em evt_04 e evt_05`, [revealedCard.awaitingRoll, hasOpenRoll()],
        value === 4 || value === 5 ? [true, true] : [false, false])
}

newGame(); readyEvent()
let shortcut = (openEvent(1), resolveEvent())
check("Atalho com as 2 chaves: pedido de deslocamento para a Zona 5", pick(shortcut, ["ok", "zoneCompleted", "effect", "movementRequest", "warnings", "awaitingRoll", "defeat"]), {
    ok: true, zoneCompleted: true, effect: { type: "shortcut", destinationZoneOrder: 5 },
    movementRequest: { type: MOVEMENT_REQUEST.TELEPORT_TO_ZONE_ENTRY, zoneOrder: 5, source: "evt_01" },
    warnings: [], awaitingRoll: false, defeat: false,
})
check("Atalho: Zona 4 concluída antes de avaliar o deslocamento", zone4Done(), true)
check("Atalho: o peão não é movido por events.js", getState().pawn.position, null)
check("Atalho: nenhum combate é iniciado", getState().combat.enemyId, null)
check("Atalho: Confiança e chaves intactas", [trust(), getState().keys], [8, 2])
check("Atalho não deixa rolagem aberta", hasOpenRoll(), false)

newGame(); completeZones(3); addKey(); addKey()
let destination = getShortcutDestination()
check("Atalho com as 2 chaves, mas Zona 4 ainda aberta: não contorna a progressão",
    [destination.ok, destination.reason, destination.message],
    [false, SHORTCUT_BLOCK.ZONE_LOCKED, "Acesso ao Leviatã bloqueado: conclua a Zona 4 e obtenha as 2 Chaves de Transparência."])
markZoneCompleted("zona-4")
check("Atalho com as 2 chaves e Zona 4 concluída", getShortcutDestination(), { ok: true, zoneOrder: 5 })

newGame(); markZoneCompleted("zona-1")
check("sem as chaves: Zona 2 e Zona 3 pendentes -> Zona 2", getShortcutDestination(), { ok: true, zoneOrder: 2 })
markZoneCompleted("zona-2"); addKey()
check("só a Zona 3 pendente -> Zona 3", getShortcutDestination(), { ok: true, zoneOrder: 3 })
markZoneCompleted("zona-3")
destination = getShortcutDestination()
check("as duas já concluídas: sem deslocamento e com aviso", [destination.ok, destination.reason, typeof destination.message],
    [false, SHORTCUT_BLOCK.NO_KEY_ZONE, "string"])
newGame()
destination = getShortcutDestination()
check("zona de chave bloqueada pela progressão", [destination.ok, destination.reason], [false, SHORTCUT_BLOCK.ZONE_LOCKED])

newGame(); completeZones(3); setZoneResponsible("zona-4", "p2"); setPhase(PHASE.CHALLENGE)
shortcut = (openEvent(1), resolveEvent())
check("Atalho sem as 2 chaves e sem zona pendente: sem pedido e com aviso", [shortcut.movementRequest, shortcut.warnings.length, shortcut.effect, shortcut.zoneCompleted],
    [null, 1, { type: "shortcut", destinationZoneOrder: null }, true])

newGame(); readyEvent()
let phantom = (openEvent(2), resolveEvent())
check("Botão Fantasma: perde 1 de Confiança", pick(phantom, ["ok", "effect", "zoneCompleted", "defeat", "movementRequest"]), {
    ok: true, effect: { type: "trustLoss", requested: 1, trustLoss: 1, trustBefore: 8, trustAfter: 7 },
    zoneCompleted: true, defeat: false, movementRequest: null,
})
check("Botão Fantasma: Confiança no estado", trust(), 7)
check("perda automática não ativa a Gestão de Crise", [isAbilityAvailable("p3"), isAbilityAvailable("p4")], [true, true])
check("Botão Fantasma: Zona 4 concluída e chaves intactas", [zone4Done(), getState().keys], [true, 2])

newGame(); readyEvent(); changeTrust(-7)
phantom = (openEvent(2), resolveEvent())
check("Botão Fantasma com Confiança 1: vai a 0 e sinaliza derrota", [phantom.effect.trustAfter, phantom.defeat, trust()], [0, true, 0])
check("events.js não decreta a derrota", getState().status, STATUS.PLAYING)

newGame(); readyEvent(); changeTrust(-8)
phantom = (openEvent(2), resolveEvent())
check("Confiança nunca fica negativa", [trust(), phantom.effect.trustLoss, phantom.effect.trustAfter], [0, 0, 0])

newGame(); readyEvent("p2", 2); setupPowerUpDeck(undefined, keepOrder)
let support = (openEvent(3), resolveEvent({ random: keepOrder }))
check("Suporte Humano: o jogador da vez compra 1 carta", support.effect, { type: "drawPowerUp", playerId: "p3", cardId: LUPA, deckEmpty: false })
check("a carta vai para a mão do jogador da vez, não do responsável", [getPlayer("p3").hand, getPlayer("p2").hand], [[LUPA], []])
check("Suporte Humano: baralho e Zona 4", [getState().powerUpDeck.drawPile.length, zone4Done()], [5, true])
check("Suporte Humano: Confiança intacta", trust(), 8)

newGame(); readyEvent("p2", 0)
support = (openEvent(3), resolveEvent())
check("baralho vazio: nenhuma carta e o evento resolve mesmo assim", [support.effect.cardId, support.effect.deckEmpty, support.zoneCompleted, getPlayer("p1").hand], [null, true, true, []])

newGame(); readyEvent("p2", 1)
addToDiscard(POWERUP_ID.CENTRAL)
support = (openEvent(3), resolveEvent({ random: keepOrder }))
check("o descarte é reembaralhado para a compra", [support.effect.cardId, getPlayer("p2").hand], [POWERUP_ID.CENTRAL, [POWERUP_ID.CENTRAL]])

newGame(); readyEvent("p2")
forceNextRolls([4, 2])
startEvent()
let terms = resolveEvent()
check("Termos de Uso: abre uma 2ª rolagem e aguarda", pick(terms, ["ok", "awaitingRoll", "zoneCompleted", "effect"]), { ok: true, awaitingRoll: true, zoneCompleted: false, effect: null })
check("2ª rolagem do responsável", [terms.roll.type, terms.roll.playerId, terms.roll.value, terms.roll.failure], [EVENT_ROLL_TYPE.TERMS_OF_USE, "p2", 2, null])
check("a Zona 4 ainda não foi concluída", zone4Done(), false)
check("passo errado: resolveEvent com a 2ª rolagem aberta", resolveEvent().reason, EVENT_BLOCK.NO_OPEN_EVENT_ROLL)
check("depois de revelada a carta não dá para desistir", cancelEvent(), false)
terms = finishEvent()
check("Termos de Uso com 2: o próximo jogador perde o turno", pick(terms, ["ok", "zoneCompleted", "effect", "awaitingRoll", "defeat"]), {
    ok: true, zoneCompleted: true, effect: { type: "termsOfUse", value: 2, skipNextTurn: true, nextPlayerId: "p2" },
    awaitingRoll: false, defeat: false,
})
check("Termos de Uso: efeito guardado no estado e Zona 4 concluída", [getState().turn.skipNextTurn, zone4Done()], [true, true])
check("Termos de Uso não é um teste: sem perda de Confiança nem Gestão de Crise", [trust(), isAbilityAvailable("p3"), hasOpenRoll()], [8, true, false])
setPhase(PHASE.END)

let turnResult = endTurn()
check("integração com rounds.js: o jogador seguinte é pulado", [
    turnResult.endedPlayerId,
    turnResult.skippedPlayerIds,
    turnResult.currentPlayerId
], ["p1", ["p2"], "p3"])

for (const [second, skip] of [[1, true], [2, true], [3, true], [4, false], [5, false], [6, false]]) {
    newGame(); readyEvent("p2")
    forceNextRolls([4, second])
    startEvent(); resolveEvent()
    const finished = finishEvent()
    check(`Termos de Uso com ${second}: ${skip ? "perde o turno" : "nada acontece"}`,
        [finished.effect.skipNextTurn, getState().turn.skipNextTurn, finished.effect.nextPlayerId], [skip, skip, skip ? getNextPlayerId() : null])
}

newGame(); readyEvent("p2"); give("p1", PRINT)
forceNextRolls([4, 6])
startEvent(); resolveEvent()
forceNextRolls([2])
playReactionPowerUp("p1", PRINT)
terms = finishEvent()
check("aliado refaz a rolagem de Termos de Uso: vale o novo resultado", [terms.effect.value, terms.effect.skipNextTurn], [2, true])

newGame(); readyEvent("p2")
forceNextRolls([4, 1])
startEvent(); resolveEvent()
check("Termos de Uso pode ser cancelado só pelo rolls.js (cancelEvent não vale depois da carta)", cancelEvent(), false)
terms = finishEvent()
check("depois de concluído, finishEvent de novo", finishEvent().reason, EVENT_BLOCK.NO_PENDING_TEST)

newGame(); readyEvent("p2"); setAbilityUsed("p3", true); setAbilityUsed("p4", true)
forceNextRolls([5, 4])
startEvent()
let shaming = resolveEvent()
check("Confirmshaming: abre a rolagem do responsável", [shaming.awaitingRoll, shaming.roll.type, shaming.roll.playerId, shaming.roll.value, shaming.roll.failure],
    [true, EVENT_ROLL_TYPE.CONFIRMSHAMING, "p2", 4, true])
shaming = finishEvent()
check("Confirmshaming 4 + Empatia 1 = 5 < 6: perde 1 de Confiança", pick(shaming.effect, ["type", "actorId", "value", "empathy", "total", "threshold", "failed", "trustLoss", "trustBefore", "trustAfter", "crisis"]), {
    type: "confirmshaming", actorId: "p2", value: 4, empathy: 1, total: 5, threshold: 6, failed: true,
    trustLoss: 1, trustBefore: 8, trustAfter: 7, crisis: [],
})
check("Confirmshaming: Confiança, Zona 4 e derrota", [trust(), shaming.zoneCompleted, zone4Done(), shaming.defeat], [7, true, true, false])

newGame(); readyEvent("p2")
forceNextRolls([5, 4]); startEvent(); resolveEvent()
shaming = finishEvent()
check("falha de teste ativa a Gestão de Crise (Mediador recupera)", [shaming.effect.trustLoss, shaming.effect.crisis, shaming.effect.trustAfter, trust()],
    [1, [{ playerId: "p3", recovered: 1 }], 8, 8])

newGame(); readyEvent("p2")
forceNextRolls([5, 5]); startEvent(); resolveEvent()
shaming = finishEvent()
check("5 + Empatia 1 = 6: não falha (igual ao limite)", [shaming.effect.total, shaming.effect.failed, shaming.effect.trustLoss, trust()], [6, false, 0, 8])

newGame(); readyEvent("p2")
forceNextRolls([5, 6]); startEvent(); resolveEvent()
shaming = finishEvent()
check("6 + Empatia 1 = 7: não falha", [shaming.effect.total, shaming.effect.failed, trust()], [7, false, 8])

newGame(); readyEvent("p2"); setAbilityUsed("p3", true); setAbilityUsed("p4", true)
forceNextRolls([5, 1]); startEvent(); resolveEvent()
shaming = finishEvent()
check("1 + Empatia 1 = 2: falha", [shaming.effect.total, shaming.effect.failed, trust()], [2, true, 7])

newGame(); readyEvent("p1")
forceNextRolls([5, 4]); startEvent(); resolveEvent()
shaming = finishEvent()
check("responsável com Empatia 2: 4+2=6 não falha", [shaming.effect.actorId, shaming.effect.empathy, shaming.effect.total, shaming.effect.failed], ["p1", 2, 6, false])

newGame(); readyEvent("p2", 2)
forceNextRolls([5, 4]); startEvent(); resolveEvent()
shaming = finishEvent()
check("padrão: o responsável (p2, Empatia 1) rola, mesmo com a vez de p3", [shaming.effect.actorId, shaming.effect.empathy, shaming.effect.failed], ["p2", 1, true])

newGame(); readyEvent("p2", 2)
forceNextRolls([5, 4]); started = startEvent({ confirmshamingActor: CONFIRMSHAMING_ACTOR.CURRENT_PLAYER }); resolveEvent()
check("opção currentPlayer: registrada na abertura", started.confirmshamingActor, "currentPlayer")
check("opção currentPlayer: quem rolou a carta continua sendo o responsável", started.roll.playerId, "p2")
shaming = finishEvent()
check("opção currentPlayer: o jogador da vez (p3, Empatia 2) rola o teste", [shaming.effect.actorId, shaming.effect.empathy, shaming.effect.total, shaming.effect.failed], ["p3", 2, 6, false])

newGame(); readyEvent("p2"); give("p1", PRINT); setAbilityUsed("p3", true); setAbilityUsed("p4", true)
forceNextRolls([5, 1]); startEvent(); resolveEvent()
check("antes do Print: 1+1=2 falha", getOpenRoll().failure, true)
forceNextRolls([6])
reaction = playReactionPowerUp("p1", PRINT)
check("Print do aliado refaz o teste e reapura", [reaction.ok, getOpenRoll().value, getOpenRoll().failure], [true, 6, false])
shaming = finishEvent()
check("sem falha depois do Print: Confiança intacta", [shaming.effect.failed, trust()], [false, 8])

newGame(); readyEvent("p2"); setAbilityUsed("p3", true); setAbilityUsed("p4", true)
forceNextRolls([5, 1]); startEvent(); resolveEvent()
forceNextRolls([5])
ability = useAbility("p1")
check("Revisão de Fluxo do aliado refaz o teste", [ability.ok, ability.roll.value, ability.roll.failure], [true, 5, false])
check("Confirmshaming: resultado final", finishEvent().effect.failed, false)

newGame(); readyEvent("p2"); give("p1", MODO_LEITOR); setAbilityUsed("p3", true); setAbilityUsed("p4", true)
forceNextRolls([5, 1]); startEvent(); resolveEvent()
check("Modo Leitor não cancela a falha do Confirmshaming", playReactionPowerUp("p1", MODO_LEITOR).reason, PLAY_BLOCK.WRONG_ROLL_TYPE)
shaming = finishEvent()
check("a falha vale", [shaming.effect.failed, shaming.effect.trustLoss, trust()], [true, 1, 7])

newGame(TWO_DEVS); readyEvent("p2"); setAbilityUsed("p4", true)
forceNextRolls([5, 1]); startEvent(); resolveEvent()
check("Inspeção de Código não vale no Confirmshaming", useAbility("p3").reason, ABILITY_BLOCK.NOT_APPLICABLE)
finishEvent()

newGame(); readyEvent("p2"); changeTrust(-7)
forceNextRolls([5, 1]); startEvent(); resolveEvent()
shaming = finishEvent()
check("falha com Confiança 1: Confiança 0 e derrota sinalizada", [shaming.effect.trustAfter, shaming.defeat, shaming.effect.crisis, trust()], [0, true, [], 0])
check("Confiança 0: Gestão de Crise não age e events.js não decreta a derrota", [isAbilityAvailable("p3"), getState().status, zone4Done()], [true, STATUS.PLAYING, true])

newGame(); readyEvent()
let loop = (openEvent(6), resolveEvent())
check("Loop Infinito: pedido identificado, sem deslocamento inventado", pick(loop, ["ok", "effect", "movementRequest", "zoneCompleted", "awaitingRoll", "warnings", "defeat"]), {
    ok: true, effect: { type: "loop", status: "pendingGroupDecision" },
    movementRequest: { type: MOVEMENT_REQUEST.LOOP, status: "pendingGroupDecision", source: "evt_06" },
    zoneCompleted: true, awaitingRoll: false, warnings: [], defeat: false,
})
check("Loop Infinito: nada é alterado no jogo", [getState().pawn.position, getState().combat.enemyId, trust(), getState().keys, hasOpenRoll()], [null, null, 8, 2, false])
check("Loop Infinito: sem 2ª rolagem", pendingForcedRolls(), 0)
check("Loop Infinito: o pedido não traz coordenadas nem destino", Object.keys(loop.movementRequest).sort(), ["source", "status", "type"])

for (let value = 1; value <= 6; value++) {
    newGame(); readyEvent("p2", 0)
    forceNextRolls([value, 3])
    startEvent()
    const revealedCard = resolveEvent({ random: keepOrder })
    if (revealedCard.awaitingRoll) {
        check(`evento ${value}: antes da 2ª rolagem a Zona 4 não está concluída`, zone4Done(), false)
        finishEvent()
    }
    check(`evento ${value}: Zona 4 concluída ao resolver`, zone4Done(), true)
    check(`evento ${value}: não acontece de novo`, startEvent().reason, EVENT_BLOCK.CHALLENGE_DONE)
    check(`evento ${value}: a fase do turno não é alterada por events.js`, getState().turn.phase, PHASE.CHALLENGE)
}

newGame(); readyEvent()
openEvent(2)
check("cancelEvent antes de revelar a carta", cancelEvent(), true)
check("cancelar: sem consequências", [hasOpenRoll(), zone4Done(), trust()], [false, false, 8])
check("depois de cancelar dá para começar de novo", (forceNextRolls([3]), startEvent().ok), true)
cancelEvent()

newGame(); readyEvent()
openEvent(2)
newGame(); readyEvent()
check("depois de resetState a rolagem antiga some", [hasOpenRoll(), resolveEvent().reason], [false, EVENT_BLOCK.NO_OPEN_EVENT_ROLL])

newGame(); readyEvent()
forceNextRolls([4, 3]); startEvent(); resolveEvent()
newGame(); readyEvent()
check("depois de resetState a 2ª rolagem antiga também some", finishEvent().reason, EVENT_BLOCK.NO_PENDING_TEST)

clearForcedRolls()
if (failures > 0) {
    console.log(`\n${failures} teste(s) falharam.`)
    process.exitCode = 1
} else {
    console.log("\nTodos os testes passaram.")
}