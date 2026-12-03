
import {
    ROUND_BLOCK, END_REASON, getNextPlayerId, getRoundInfo, startRound, endTurn, endRound, enterPhase,
} from "./rounds.js"
import { startRoll, cancelRoll } from "./rolls.js"
import { beginCombat, startAttack, resolveAttack, COMBAT_BLOCK } from "./combat.js"
import { POWERUP_ID, playPowerUp } from "./powerups.js"
import { forceNextRolls, clearForcedRolls } from "./dice.js"
import { getEnemySetup } from "./enemies.js"
import {
    PHASE, STATUS, resetState, getState, getPlayer, setStatus, setSkipNextTurn, setAbilityUsed,
    setTurnsCompleted, setCurrentPlayerIndex, setPhase, changeTrust, addKey, markZoneCompleted,
    setZoneResponsible, addBossPowerUp, setBossShieldBroken, getBossPowerUpCount,
    addActiveEffect, getActiveEffects, addCardToHand, startCombat, setActiveListeningUsed,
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

const CHARS = ["designer-etico", "desenvolvedora", "mediador", "mediador"]
const OGRO = "ogro-popup-agarrado"

function newGame(count = 3) {
    clearForcedRolls()
    resetState({
        players: CHARS.slice(0, count).map((characterId, i) => ({ id: `p${i + 1}`, name: `Jogador ${i + 1}`, characterId })),
        enemies: getEnemySetup(),
    })
}

const info = () => getRoundInfo()
const turn = () => getState().turn
const abilitiesUsed = () => getState().players.map((p) => p.abilityUsedThisRound)

function finishCurrentTurn() {
    const phase = turn().phase

    if (phase === PHASE.PREPARATION || phase === PHASE.MOVEMENT) {
        const challenge = enterPhase(PHASE.CHALLENGE)
        if (!challenge.ok) return challenge
    }

    if (turn().phase === PHASE.CHALLENGE) {
        const end = enterPhase(PHASE.END)
        if (!end.ok) return end
    }

    return endTurn()
}

function endTurns(n) {
    let result = null
    for (let i = 0; i < n; i++) result = finishCurrentTurn()
    return result
}

// Bloqueio de encerramento antes da fase END
newGame(3)

let stateBefore = [turn().phase, turn().turnsCompleted, turn().currentPlayerIndex]
let result = endTurn()

check("não encerra turno durante PREPARATION", [result.ok, result.reason], [false, ROUND_BLOCK.PHASE_ORDER])
check("bloqueio em PREPARATION não altera o estado",
    [turn().phase, turn().turnsCompleted, turn().currentPlayerIndex],
    stateBefore
)

enterPhase(PHASE.MOVEMENT)
stateBefore = [turn().phase, turn().turnsCompleted, turn().currentPlayerIndex]
result = endTurn()

check("não encerra turno durante MOVEMENT", [result.ok, result.reason], [false, ROUND_BLOCK.PHASE_ORDER])
check("bloqueio em MOVEMENT não altera o estado",
    [turn().phase, turn().turnsCompleted, turn().currentPlayerIndex],
    stateBefore
)

enterPhase(PHASE.CHALLENGE)
stateBefore = [turn().phase, turn().turnsCompleted, turn().currentPlayerIndex]
result = endTurn()

check("não encerra turno durante CHALLENGE", [result.ok, result.reason], [false, ROUND_BLOCK.PHASE_ORDER])
check("bloqueio em CHALLENGE não altera o estado",
    [turn().phase, turn().turnsCompleted, turn().currentPlayerIndex],
    stateBefore
)

// Retrato inicial
newGame(3)
check("retrato inicial", pick(info(), [
    "round", "maxRounds", "currentPlayerId", "currentPlayerIndex", "nextPlayerId", "turnsCompleted",
    "totalTurns", "phase", "skipNextTurn", "isLastRound", "isLastTurnOfRound", "status", "gameOver",
]), {
    round: 1, maxRounds: 5, currentPlayerId: "p1", currentPlayerIndex: 0, nextPlayerId: "p2", turnsCompleted: 0,
    totalTurns: 3, phase: PHASE.PREPARATION, skipNextTurn: false, isLastRound: false, isLastTurnOfRound: false,
    status: STATUS.PLAYING, gameOver: false,
})
check("próximo jogador (circular)", getNextPlayerId(), "p2")
setCurrentPlayerIndex(2)
check("depois do último volta ao primeiro", getNextPlayerId(), "p1")
check("último turno da rodada", info().isLastTurnOfRound, false)
setTurnsCompleted(2)
check("último turno da rodada (2 concluídos de 3)", info().isLastTurnOfRound, true)

// Inicialização da rodada
newGame(3)
for (const p of getState().players) setAbilityUsed(p.id, true)
addBossPowerUp("lupa-transparencia"); addBossPowerUp("checklist-etico")
changeTrust(-2); addKey(); setBossShieldBroken(true)

let started = startRound()
check("startRound no início da partida", started, { ok: true, round: 1, currentPlayerId: "p1" })
check("startRound não reinicia as habilidades por rodada", abilitiesUsed(), [true, true, true])
check("startRound não reinicia a lista de Power-ups contra o escudo", getBossPowerUpCount(), 2)
check("startRound preserva Confiança, chaves e escudo quebrado", [getState().trust, getState().keys, getState().bossShieldBroken], [6, 1, true])
check("startRound preserva a rodada e o turno", [info().round, info().currentPlayerId, turn().turnsCompleted], [1, "p1", 0])

newGame(3); setPhase(PHASE.CHALLENGE)
check("startRound com o turno já em andamento", startRound().reason, ROUND_BLOCK.ROUND_IN_PROGRESS)
newGame(3); setTurnsCompleted(1)
check("startRound com turnos concluídos", startRound().reason, ROUND_BLOCK.ROUND_IN_PROGRESS)
newGame(3); setCurrentPlayerIndex(1)
check("startRound com outro jogador da vez", startRound().reason, ROUND_BLOCK.ROUND_IN_PROGRESS)
newGame(3); setStatus(STATUS.VICTORY)
check("startRound depois da vitória", startRound().reason, ROUND_BLOCK.GAME_OVER)
check("bloqueios trazem mensagem", typeof startRound().message, "string")

// Encerramento normal e expiração de efeitos
newGame(3)
changeTrust(-3); addKey(); addBossPowerUp("lupa-transparencia"); setBossShieldBroken(true)
addActiveEffect({ effectId: POWERUP_ID.LUPA, playerId: "p1", data: { attribute: "logica", bonus: 2 } })
setAbilityUsed("p1", true)
setPhase(PHASE.CHALLENGE)

result = finishCurrentTurn()
check("1º turno: resultado", result, {
    ok: true, endedPlayerId: "p1", roundEnded: false, skippedPlayerIds: [], gameEnded: false, reason: null,
    status: STATUS.PLAYING, round: 1, currentPlayerId: "p2",
})
check("1º turno: estado", [turn().turnsCompleted, turn().currentPlayerIndex, turn().phase], [1, 1, PHASE.PREPARATION])
check("os efeitos armados expiram no fim do turno", getActiveEffects(), [])
check("habilidades por rodada NÃO reiniciam no meio da rodada", abilitiesUsed(), [true, false, false])
check("lista do escudo não reinicia no meio da rodada", getBossPowerUpCount(), 1)

setPhase(PHASE.MOVEMENT)
result = finishCurrentTurn()
check("2º turno", [result.endedPlayerId, result.currentPlayerId, result.roundEnded, info().turnsCompleted, info().phase], ["p2", "p3", false, 2, PHASE.PREPARATION])

addActiveEffect({ effectId: POWERUP_ID.CHECKLIST, playerId: "p3", data: { damageBonus: 1 } })
result = finishCurrentTurn()
check("3º turno encerra a rodada", pick(result, ["endedPlayerId", "roundEnded", "round", "currentPlayerId", "gameEnded", "skippedPlayerIds"]),
    { endedPlayerId: "p3", roundEnded: true, round: 2, currentPlayerId: "p1", gameEnded: false, skippedPlayerIds: [] })
check("nova rodada: contador e vez", [info().round, info().currentPlayerId, turn().turnsCompleted, turn().phase], [2, "p1", 0, PHASE.PREPARATION])
check("nova rodada: habilidades reiniciadas", abilitiesUsed(), [false, false, false])
check("nova rodada: lista do escudo reiniciada", getBossPowerUpCount(), 0)
check("nova rodada: efeitos armados limpos", getActiveEffects(), [])
check("nova rodada: Confiança, chaves e escudo quebrado preservados", [getState().trust, getState().keys, getState().bossShieldBroken], [5, 1, true])
check("nova rodada: status continua em jogo", getState().status, STATUS.PLAYING)

// Quantidade de jogadores
for (const count of [2, 3, 4]) {
    newGame(count)
    endTurns(count - 1)
    check(`${count} jogadores: antes do último turno ainda é a rodada 1`, [info().round, info().currentPlayerId], [1, `p${count}`])
    result = finishCurrentTurn()
    check(`${count} jogadores: o último turno fecha a rodada`, [result.roundEnded, info().round, info().currentPlayerId], [true, 2, "p1"])
}

// Pular o próximo turno
newGame(3)
setSkipNextTurn(true)
result = finishCurrentTurn()
check("turno perdido: o próximo é pulado", pick(result, ["endedPlayerId", "skippedPlayerIds", "currentPlayerId", "roundEnded", "round"]),
    { endedPlayerId: "p1", skippedPlayerIds: ["p2"], currentPlayerId: "p3", roundEnded: false, round: 1 })
check("turno perdido conta como turno realizado", turn().turnsCompleted, 2)
check("turno perdido consome o efeito", turn().skipNextTurn, false)
check("só um turno é perdido", [turn().currentPlayerIndex, turn().phase], [2, PHASE.PREPARATION])
result = finishCurrentTurn()
check("depois do turno perdido a rodada fecha normalmente", [result.roundEnded, info().round, info().currentPlayerId], [true, 2, "p1"])

newGame(3)
endTurns(2)
setSkipNextTurn(true)
result = finishCurrentTurn()
check("turno perdido atravessa a rodada: o 1º da nova rodada é pulado", pick(result, ["roundEnded", "round", "skippedPlayerIds", "currentPlayerId"]),
    { roundEnded: true, round: 2, skippedPlayerIds: ["p1"], currentPlayerId: "p2" })
check("turno perdido na nova rodada já conta", [turn().turnsCompleted, turn().skipNextTurn], [1, false])

newGame(3)
finishCurrentTurn()
setSkipNextTurn(true)
result = finishCurrentTurn()
check("último jogador pulado: a rodada fecha", pick(result, ["roundEnded", "round", "skippedPlayerIds", "currentPlayerId"]),
    { roundEnded: true, round: 2, skippedPlayerIds: ["p3"], currentPlayerId: "p1" })
check("último jogador pulado: habilidades reiniciadas na nova rodada", abilitiesUsed(), [false, false, false])

newGame(2)
setSkipNextTurn(true)
result = finishCurrentTurn()
check("2 jogadores: o outro é pulado e a rodada fecha", pick(result, ["roundEnded", "round", "skippedPlayerIds", "currentPlayerId"]),
    { roundEnded: true, round: 2, skippedPlayerIds: ["p2"], currentPlayerId: "p1" })

// Limite de rodadas
newGame(2)
for (let round = 1; round <= 4; round++) {
    endTurns(2)
    check(`fim da rodada ${round}: avança para a ${round + 1}`, [info().round, getState().status], [round + 1, STATUS.PLAYING])
}
check("na rodada 5, primeiro jogador", [info().round, info().isLastRound, info().currentPlayerId, info().isLastTurnOfRound], [5, true, "p1", false])
changeTrust(-4); addKey(); addKey()
finishCurrentTurn()
check("rodada 5, segundo jogador: último turno do jogo", [info().currentPlayerId, info().isLastTurnOfRound, getState().status], ["p2", true, STATUS.PLAYING])
result = finishCurrentTurn()
check("terminar a 5ª rodada sem vitória é derrota", pick(result, ["ok", "roundEnded", "gameEnded", "reason", "status", "round", "currentPlayerId"]),
    { ok: true, roundEnded: true, gameEnded: true, reason: END_REASON.ROUND_LIMIT, status: STATUS.DEFEATED, round: 5, currentPlayerId: null })
check("estado final: derrota, rodada 5, fase END", [getState().status, getState().round, turn().phase], [STATUS.DEFEATED, 5, PHASE.END])
check("o contador não passa de 5", getState().round <= getState().maxRounds, true)
check("Confiança e chaves preservadas no fim", [getState().trust, getState().keys], [4, 2])
check("depois da derrota: endTurn bloqueado", endTurn().reason, ROUND_BLOCK.GAME_OVER)
check("depois da derrota: startRound bloqueado", startRound().reason, ROUND_BLOCK.GAME_OVER)
check("depois da derrota: endRound bloqueado", endRound().reason, ROUND_BLOCK.GAME_OVER)
check("depois da derrota: enterPhase bloqueado", enterPhase(PHASE.CHALLENGE).reason, ROUND_BLOCK.GAME_OVER)
check("nada mudou depois do bloqueio", [getState().round, turn().turnsCompleted, getState().status], [5, 2, STATUS.DEFEATED])

newGame(2)
endTurns(8)
setSkipNextTurn(true)
result = finishCurrentTurn()
check("limite com o último jogador pulado", pick(result, ["gameEnded", "reason", "skippedPlayerIds", "status"]),
    { gameEnded: true, reason: END_REASON.ROUND_LIMIT, skippedPlayerIds: ["p2"], status: STATUS.DEFEATED })

newGame(2)
endTurns(9)
check("último turno do jogo", [info().round, info().currentPlayerId, info().isLastTurnOfRound], [5, "p2", true])
setStatus(STATUS.VICTORY)
result = endTurn()
check("vitória já registrada: endTurn bloqueado", [result.ok, result.reason], [false, ROUND_BLOCK.GAME_OVER])
check("vitória não vira derrota pelo limite de rodadas", [getState().status, getState().round, turn().turnsCompleted], [STATUS.VICTORY, 5, 1])

newGame(2)
endTurns(2)
setStatus(STATUS.VICTORY)
check("vitória antes do limite: nenhuma nova rodada começa", [endTurn().ok, info().round, getState().status], [false, 2, STATUS.VICTORY])
newGame(2)
endTurns(9)
setStatus(STATUS.DEFEATED)
check("derrota já registrada (ex.: Confiança 0): nada é alterado", [endTurn().reason, info().round, turn().turnsCompleted], [ROUND_BLOCK.GAME_OVER, 5, 1])

// Rolagem aberta
newGame(3)
addActiveEffect({ effectId: POWERUP_ID.LUPA, playerId: "p1", data: { attribute: "logica", bonus: 2 } })

check("preparação -> desafio antes da rolagem", enterPhase(PHASE.CHALLENGE).ok, true)
check("desafio -> fim antes da rolagem", enterPhase(PHASE.END).ok, true)

forceNextRolls([3])
startRoll("p1", "teste", { handler: { evaluate: () => ({ failure: null }) } })

result = endTurn()
check("rolagem aberta bloqueia o fim do turno", [result.ok, result.reason], [false, ROUND_BLOCK.ROLL_OPEN])
check("bloqueio não altera o estado", [turn().turnsCompleted, turn().currentPlayerIndex, getActiveEffects().length], [0, 0, 1])
check("rolagem aberta bloqueia endRound", endRound().reason, ROUND_BLOCK.ROLL_OPEN)

cancelRoll()
check("sem rolagem aberta o turno termina", endTurn().ok, true)

// Encerramento manual de rodada
newGame(3)
check("endRound com turnos pendentes", endRound().reason, ROUND_BLOCK.TURNS_PENDING)
check("endRound bloqueado não altera nada", [info().round, turn().turnsCompleted], [1, 0])
setAbilityUsed("p2", true); addBossPowerUp("a")
setTurnsCompleted(3); setCurrentPlayerIndex(2)
addActiveEffect({ effectId: POWERUP_ID.LUPA, playerId: "p1", data: { attribute: "logica", bonus: 2 } })
result = endRound()
check("endRound com todos os turnos concluídos", pick(result, ["ok", "roundEnded", "round", "currentPlayerId"]), { ok: true, roundEnded: true, round: 2, currentPlayerId: "p1" })
check("endRound reinicia os recursos da rodada", [abilitiesUsed(), getBossPowerUpCount(), turn().turnsCompleted, getActiveEffects()], [[false, false, false], 0, 0, []])

// Ordem das fases
newGame(3)
check("o turno começa na preparação", turn().phase, PHASE.PREPARATION)
check("preparação -> movimento", enterPhase(PHASE.MOVEMENT), { ok: true, phase: PHASE.MOVEMENT })
check("mesma fase de novo", enterPhase(PHASE.MOVEMENT).reason, ROUND_BLOCK.PHASE_ORDER)
check("não volta para a preparação", enterPhase(PHASE.PREPARATION).reason, ROUND_BLOCK.PHASE_ORDER)
check("movimento -> desafio", enterPhase(PHASE.CHALLENGE).ok, true)
check("desafio -> fim", enterPhase(PHASE.END).ok, true)
check("não volta do fim", enterPhase(PHASE.CHALLENGE).reason, ROUND_BLOCK.PHASE_ORDER)
check("fase desconhecida", enterPhase("voar").reason, ROUND_BLOCK.UNKNOWN_PHASE)
check("fase indefinida", enterPhase().reason, ROUND_BLOCK.UNKNOWN_PHASE)
endTurn()
check("o turno seguinte volta à preparação", turn().phase, PHASE.PREPARATION)
check("o movimento pode ser pulado: preparação -> desafio", enterPhase(PHASE.CHALLENGE).ok, true)

// Combate bloqueia movimento
newGame(3)
startCombat(OGRO)
check("com combate ativo a equipe não tem fase de movimento", enterPhase(PHASE.MOVEMENT).reason, ROUND_BLOCK.MOVEMENT_BLOCKED_BY_COMBAT)
check("com combate ativo vai direto ao desafio", enterPhase(PHASE.CHALLENGE).ok, true)

// Ações ilimitadas e preservação de estado
newGame(3)
check("nenhum contador de ações no retrato do ciclo", Object.keys(info()).filter((k) => /action/i.test(k)), [])
check("o turno só tem os campos conhecidos", Object.keys(turn()), ["currentPlayerIndex", "phase", "turnsCompleted", "skipNextTurn"])
for (let i = 0; i < 10; i++) addCardToHand("p1", POWERUP_ID.CENTRAL)
for (let i = 0; i < 5; i++) addCardToHand("p1", POWERUP_ID.LUPA)
changeTrust(-8)
let played = 0
for (let i = 0; i < 10; i++) if (playPowerUp("p1", POWERUP_ID.CENTRAL).ok) played++
for (let i = 0; i < 5; i++) if (playPowerUp("p1", POWERUP_ID.LUPA).ok) played++
check("15 Power-ups no mesmo turno, sem bloqueio", played, 15)
check("a vez continua com o mesmo jogador", [info().currentPlayerId, turn().turnsCompleted], ["p1", 0])
check("Confiança respeita o teto de 8", getState().trust, 8)
check("os 5 efeitos armados existem até o fim do turno", getActiveEffects().length, 5)
finishCurrentTurn()
check("ao terminar o turno todos expiram", getActiveEffects(), [])

// Integração com combate
newGame(3)
markZoneCompleted("zona-1")
setZoneResponsible("zona-2", "p2")
check("combate iniciado", beginCombat(OGRO).ok, true)
check("fase de desafio", enterPhase(PHASE.CHALLENGE).ok, true)
forceNextRolls([3])
check("ataque aberto", startAttack("tecnica").ok, true)
const attackResult = resolveAttack()
check("o ataque termina na fase END", [attackResult.ok, attackResult.turnOver, turn().phase], [true, true, PHASE.END])
check("a fase END não passa a vez sozinha", [info().currentPlayerId, turn().turnsCompleted], ["p1", 0])
check("sem novo ataque no mesmo turno", startAttack("tecnica").reason, COMBAT_BLOCK.WRONG_PHASE)
endTurn()
check("endTurn passa a vez", [info().currentPlayerId, turn().phase], ["p2", PHASE.PREPARATION])
check("o combate segue ativo no turno seguinte", getState().combat.enemyId, OGRO)
check("no turno seguinte o novo ataque é liberado", [enterPhase(PHASE.CHALLENGE).ok, (forceNextRolls([3]), startAttack("tecnica").ok)], [true, true])

// Preservação entre rodadas
newGame(3)
startCombat(OGRO); setActiveListeningUsed(true)
changeTrust(-1); addKey(); addKey(); setBossShieldBroken(true)
markZoneCompleted("zona-1"); setZoneResponsible("zona-2", "p2")
addCardToHand("p3", POWERUP_ID.PRINT)
endTurns(6)
check("depois de duas rodadas: rodada 3", info().round, 3)
check("Confiança, chaves, escudo, zonas e responsáveis preservados", [getState().trust, getState().keys, getState().bossShieldBroken,
    getState().zones[0].completed, getState().zones[1].responsiblePlayerId], [7, 2, true, true, "p2"])
check("combate ativo e Escuta Ativa NÃO são reiniciados pela rodada", [getState().combat.enemyId, getState().combat.activeListeningUsed], [OGRO, true])
check("a mão dos jogadores é preservada", getPlayer("p3").hand, [POWERUP_ID.PRINT])
check("peão e baralho não são tocados", [getState().pawn.position, getState().powerUpDeck], [null, { drawPile: [], discardPile: [] }])

clearForcedRolls()
if (failures > 0) {
    console.log(`\n${failures} teste(s) falharam.`)
    process.exitCode = 1
} else {
    console.log("\nTodos os testes passaram.")
}
