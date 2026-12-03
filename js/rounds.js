
import { PHASE, STATUS, getState, getCurrentPlayer, setRound, setCurrentPlayerIndex, setPhase, setTurnsCompleted, setSkipNextTurn, setAbilityUsed, resetBossPowerUpIds, clearActiveEffects, setStatus, getPendingRoll } from "./gameState.js"

export const ROUND_BLOCK = Object.freeze({
    GAME_OVER: "gameOver",
    ROUND_IN_PROGRESS: "roundInProgress",
    ROLL_OPEN: "rollOpen",
    TURNS_PENDING: "turnsPending",
    UNKNOWN_PHASE: "unknownPhase",
    PHASE_ORDER: "phaseOrder",
    MOVEMENT_BLOCKED_BY_COMBAT: "movementBlockedByCombat"
})

const ROUND_BLOCK_MESSAGES = Object.freeze({
    [ROUND_BLOCK.GAME_OVER]: "A partida já foi encerrada.",
    [ROUND_BLOCK.ROUND_IN_PROGRESS]: "A rodada já está em andamento.",
    [ROUND_BLOCK.ROLL_OPEN]: "Há uma rolagem aberta: feche ou cancele antes de encerrar o turno.",
    [ROUND_BLOCK.TURNS_PENDING]: "Ainda há jogadores que não concluíram o turno nesta rodada.",
    [ROUND_BLOCK.UNKNOWN_PHASE]: "Fase de turno desconhecida.",
    [ROUND_BLOCK.PHASE_ORDER]: "A fase deve avançar na ordem permitida. O desafio não pode ser pulado.",
    [ROUND_BLOCK.MOVEMENT_BLOCKED_BY_COMBAT]: "A equipe está presa em um combate: não há movimento, vá direto para o desafio."
})

export const END_REASON = Object.freeze({
    ROUND_LIMIT: "roundLimit"
})

const ALLOWED_PHASE_TRANSITIONS = Object.freeze({
    [PHASE.PREPARATION]: [PHASE.MOVEMENT, PHASE.CHALLENGE],
    [PHASE.MOVEMENT]: [PHASE.CHALLENGE],
    [PHASE.CHALLENGE]: [PHASE.END],
    [PHASE.END]: []
})

function blocked(reason) {
    return {
        ok: false,
        reason,
        message: ROUND_BLOCK_MESSAGES[reason]
    }
}

function isGameOver() {
    return getState().status !== STATUS.PLAYING
}

export function getNextPlayerId() {
    const { players, turn } = getState()

    if (players.length === 0) return null

    return players[(turn.currentPlayerIndex + 1) % players.length].id
}

export function getRoundInfo() {
    const state = getState()
    const total = state.players.length
    const current = getCurrentPlayer()

    return {
        round: state.round,
        maxRounds: state.maxRounds,
        currentPlayerId: current ? current.id : null,
        currentPlayerIndex: state.turn.currentPlayerIndex,
        nextPlayerId: getNextPlayerId(),
        turnsCompleted: state.turn.turnsCompleted,
        totalTurns: total,
        phase: state.turn.phase,
        skipNextTurn: state.turn.skipNextTurn,
        isLastRound: state.round >= state.maxRounds,
        isLastTurnOfRound: total > 0 && state.turn.turnsCompleted + 1 >= total,
        status: state.status,
        gameOver: state.status !== STATUS.PLAYING
    }
}

function resetRoundResources() {
    for (const player of getState().players) {
        setAbilityUsed(player.id, false)
    }

    resetBossPowerUpIds()
    setTurnsCompleted(0)
}

export function startRound() {
    if (isGameOver()) {
        return blocked(ROUND_BLOCK.GAME_OVER)
    }

    const state = getState()
    const current = getCurrentPlayer()

    if (
        state.turn.turnsCompleted !== 0 ||
        state.turn.currentPlayerIndex !== 0 ||
        state.turn.phase !== PHASE.PREPARATION ||
        !current
    ) {
        return blocked(ROUND_BLOCK.ROUND_IN_PROGRESS)
    }

    return {
        ok: true,
        round: state.round,
        currentPlayerId: current.id
    }
}

function moveForward() {
    const state = getState()
    const total = state.players.length
    const skippedPlayerIds = []
    let roundEnded = false

    if (total === 0) {
        return {
            roundEnded: false,
            skippedPlayerIds,
            gameEnded: false,
            reason: null,
            status: state.status,
            round: state.round,
            currentPlayerId: null
        }
    }

    for (;;) {
        if (state.turn.turnsCompleted >= total) {
            roundEnded = true

            if (state.round >= state.maxRounds) {
                setStatus(STATUS.DEFEATED)
                setPhase(PHASE.END)

                return {
                    roundEnded,
                    skippedPlayerIds,
                    gameEnded: true,
                    reason: END_REASON.ROUND_LIMIT,
                    status: STATUS.DEFEATED,
                    round: state.round,
                    currentPlayerId: null
                }
            }

            setRound(state.round + 1)
            resetRoundResources()
        }

        const nextIndex = (state.turn.currentPlayerIndex + 1) % total
        setCurrentPlayerIndex(nextIndex)

        if (state.turn.skipNextTurn) {
            setSkipNextTurn(false)
            setTurnsCompleted(state.turn.turnsCompleted + 1)
            skippedPlayerIds.push(state.players[nextIndex].id)
            continue
        }

        break
    }

    setPhase(PHASE.PREPARATION)

    const current = getCurrentPlayer()

    return {
        roundEnded,
        skippedPlayerIds,
        gameEnded: false,
        reason: null,
        status: state.status,
        round: state.round,
        currentPlayerId: current ? current.id : null
    }
}


export function endTurn() {
    if (isGameOver()) {
        return blocked(ROUND_BLOCK.GAME_OVER)
    }

    if (getPendingRoll() !== null) {
        return blocked(ROUND_BLOCK.ROLL_OPEN)
    }

    if (getState().turn.phase !== PHASE.END) {
        return blocked(ROUND_BLOCK.PHASE_ORDER)
    }

    const current = getCurrentPlayer()

    if (!current) {
        return blocked(ROUND_BLOCK.ROUND_IN_PROGRESS)
    }

    const endedPlayerId = current.id

    clearActiveEffects()
    setTurnsCompleted(getState().turn.turnsCompleted + 1)

    return {
        ok: true,
        endedPlayerId,
        ...moveForward()
    }
}


export function endRound() {
    if (isGameOver()) {
        return blocked(ROUND_BLOCK.GAME_OVER)
    }

    if (getPendingRoll() !== null) {
        return blocked(ROUND_BLOCK.ROLL_OPEN)
    }

    const state = getState()

    if (state.turn.turnsCompleted < state.players.length) {
        return blocked(ROUND_BLOCK.TURNS_PENDING)
    }

    clearActiveEffects()

    return {
        ok: true,
        ...moveForward()
    }
}

export function enterPhase(phase) {
    if (!Object.values(PHASE).includes(phase)) {
        return blocked(ROUND_BLOCK.UNKNOWN_PHASE)
    }

    if (isGameOver()) {
        return blocked(ROUND_BLOCK.GAME_OVER)
    }

    const state = getState()
    const allowedTransitions = ALLOWED_PHASE_TRANSITIONS[state.turn.phase]

    if (!allowedTransitions || !allowedTransitions.includes(phase)) {
        return blocked(ROUND_BLOCK.PHASE_ORDER)
    }

    if (
        phase === PHASE.MOVEMENT &&
        state.combat.enemyId !== null
    ) {
        return blocked(ROUND_BLOCK.MOVEMENT_BLOCKED_BY_COMBAT)
    }

    setPhase(phase)

    return {
        ok: true,
        phase
    }
}