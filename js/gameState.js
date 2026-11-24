export const CONFIG = {
    MAX_ROUNDS: 5,
    INITIAL_TRUST: 8,
    MAX_TRUST: 8,
    KEYS_REQUIRED: 2,
    ZONE_COUNT: 5,
    MIN_PLAYERS: 2,
    MAX_PLAYERS: 4,
    BOSS_SHIELD_POWERUPS_REQUIRED: 2
}

export const STATUS = {
    PLAYING: 'playing',
    VICTORY: 'victory',
    DEFEATED: 'defeated'
}

export const PHASE = {
    PREPARATION: 'preparation',
    MOVEMENT: 'movement',
    CHALLENGE: 'challenge',
    END: 'end'
}

export function createGameState({players = [], enemies = []} = {}) {
    return{
        round: 1,
        maxRounds: CONFIG.MAX_ROUNDS,
        trust: CONFIG.INITIAL_TRUST,
        keys: 0,
        status: STATUS.PLAYING,

        players: players.map((p) => ({
            id: p.id,
            name: p.name,
            characterId: p.characterId,
            hand: [],
            abilityUsedThisRound: false
        })),

        turn: {
            currentPlayerIndex: 0,
            phase: PHASE.PREPARATION,
            turnsCompleted: 0,
            skipNextTurn: false
        },

        pawn: {position: null},
        powerUpDeck: {drawPile: [], discardPile: []},
        bossPowerUpIdsThisRound: [],
        bossShieldBroken: false,
        activeEffects: [],
        effectCounter: 0,
        pendingRoll: null,

        combat: {
            enemyId: null, 
            activeListeningUsed: false
        },

        enemies: enemies.map((e) => ({
            id: e.id,
            life: e.life,
            defeated: e.life <= 0
        })),

        zones: Array.from({length: CONFIG.ZONE_COUNT}, (_, i) => ({
            id: `zona-${i + 1}`,
            order: i + 1,
            visited: false,
            completed: false,
            responsiblePlayerId: null
        }))
    }
}

let state = createGameState()

export function getState(){
    return state
}

export function resetState(setup = {}){
    const count = (setup.players || []).length
    if (count < CONFIG.MIN_PLAYERS || count > CONFIG.MAX_PLAYERS){
        throw new Error(
            `A partida precisa de ${CONFIG.MIN_PLAYERS} a ${CONFIG.MAX_PLAYERS} jogadores (recebido: ${count})`
        )
    }
    state = createGameState(setup)
    return state
}

export function getPlayer(playerId){
    return state.players.find((p) => p.id === playerId) || null
}

export function getCurrentPlayer(){
    return state.players[state.turn.currentPlayerIndex] || null
}

export function getZone(zoneId){
    return state.zones.find((z) => z.id === zoneId) || null
}

export function getZoneByOrder(order){
    return state.zones.find((z) => z.order === order) || null
}

export function setRound(round){
    state.round = round
}

export function setCurrentPlayerIndex(index){
    state.turn.currentPlayerIndex = index
}

export function setPhase(phase){
    state.turn.phase = phase
}

export function setTurnsCompleted(count){
    state.turn.turnsCompleted = count
}

export function setSkipNextTurn(value){
    state.turn.skipNextTurn = value
}

export function setAbilityUsed(playerId, used){
    const player = getPlayer(playerId)
    if (!player) return false
    player.abilityUsedThisRound = used
    return true
}

export function changeTrust(amount){
    const newValue = state.trust + amount
    state.trust = Math.min(CONFIG.MAX_TRUST, Math.max(0, newValue))
    return state.trust
}

export function addKey(){
    state.keys = Math.min(CONFIG.KEYS_REQUIRED, state.keys + 1)
    return state.keys
}

export function setPawnPosition(row, col){
    state.pawn.position = {row, col}
}

export function addCardToHand(playerId, cardId){
    const player = getPlayer(playerId)
    if(!player) return false
    player.hand.push(cardId)
    return true
}

export function removeCardFromHand(playerId, cardId){
    const player = getPlayer(playerId)
    if(!player) return false
    const index = player.hand.indexOf(cardId)
    if (index === -1) return false
    player.hand.splice(index, 1)
    return true
}

export function addToDiscard(cardId){
    state.powerUpDeck.discardPile.push(cardId)
}

export function addBossPowerUp(powerUpId){
    if (typeof powerUpId !== "string" || powerUpId === ""){
        throw new Error("AddBossPowerUp precisa de um id de Power-up (texto não vazio).")
    }
    if (!state.bossPowerUpIdsThisRound.includes(powerUpId)){
        state.bossPowerUpIdsThisRound.push(powerUpId)
    }
    return state.bossPowerUpIdsThisRound.length
}

export function getBossPowerUpCount(){
    return state.bossPowerUpIdsThisRound.length
}

export function resetBossPowerUpIds(){
    state.bossPowerUpIdsThisRound = []
}

export function setBossShieldBroken(value){
    if (value === true) {
        state.bossShieldBroken = true
    }
}

export function addActiveEffect({effectId, playerId, data = {}} = {}){
    if (typeof effectId !== "string" || effectId === "" || !getPlayer(playerId)){
        return null
    }
    state.effectCounter += 1
    const effect = {
        instanceId: `efeito-${state.effectCounter}`,
        effectId,
        playerId,
        data: {...data}
    }
    state.activeEffects.push(effect)
    return effect
}

export function getActiveEffects(){
    return state.activeEffects
}

export function removeActiveEffect(instanceId){
    const index = state.activeEffects.findIndex((e) => e.instanceId === instanceId)
    if (index === -1) return false
    state.activeEffects.splice(index, 1)
    return true
}

export function clearActiveEffects(){
    state.activeEffects = []
}

export function setPendingRoll(roll){
    if (roll === null || typeof roll !== "object" || Array.isArray(roll)){
        throw new Error("setPendingRoll precisa de um objeto")
    }
    if (state.pendingRoll !== null){
        throw new Error("Já existe uma rolagem pendente. Use clearPendingRoll() antes.")
    }
    state.pendingRoll = {...roll}
    return state.pendingRoll
}

export function getPendingRoll(){
    return state.pendingRoll
}

export function updatePendingRoll(changes){
    if (state.pendingRoll === null) return null
    Object.assign(state.pendingRoll, changes)
    return state.pendingRoll
}

export function clearPendingRoll(){
    state.pendingRoll = null
}

export function startCombat(enemyId){
    state.combat = {enemyId, activeListeningUsed: false}
}

export function endCombat(){
    state.combat = {enemyId: null, activeListeningUsed: false}
}

export function setActiveListeningUsed(value){
    state.combat.activeListeningUsed = value
}

export function setEnemyLife(enemyId, life){
    const enemy = state.enemies.find((e) => e.id === enemyId)
    if (!enemy) return false
    enemy.life = Math.max(0, life)
    enemy.defeated = enemy.life === 0
    return true
}

export function markZoneVisited(zoneId){
    const zone = getZone(zoneId)
    if (zone) zone.visited = true
}

export function markZoneCompleted(zoneId){
    const zone = getZone(zoneId)
    if (zone) zone.completed = true
}

export function setZoneResponsible(zoneId, playerId){
    const zone = getZone(zoneId)
    if (!zone || !getPlayer(playerId)) return false
    zone.responsiblePlayerId = playerId
    return true
}

export function setStatus(newStatus){
    state.status = newStatus
}