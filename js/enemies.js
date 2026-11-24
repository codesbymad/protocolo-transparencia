import { ATTRIBUTE } from "./characters.js"
import { getState } from "./gameState.js"

export const ENEMY_TYPE = Object.freeze({
    MINI_BOSS: "miniBoss",
    FINAL_BOSS: "finalBoss"
})

function defineEnemy({ id, name, type, defense, life, weakness = null, grantsKey = false, requiresAllKeys = false, hasShield = false }){
    if (weakness !== null && !Object.values(ATTRIBUTE).includes(weakness)){
        throw new Error(`Fraqueza inválida para ${id}: ${weakness}`)
    }
    return Object.freeze({ id, name, type, defense, life, weakness, grantsKey, requiresAllKeys, hasShield })
}

const ENEMIES = Object.freeze([
    defineEnemy({
        id: "ogro-popup-agarrado",
        name: "Ogro do Pop-up Agarrado",
        type: ENEMY_TYPE.MINI_BOSS,
        defense: 7,
        life: 2,
        weakness: ATTRIBUTE.TECHNIQUE,
        grantsKey: true,
    }),

    defineEnemy({
        id: "espectro-taxa-surpresa",
        name: "Espectro da Taxa Surpresa",
        type: ENEMY_TYPE.MINI_BOSS,
        defense: 7,
        life: 2,
        weakness: ATTRIBUTE.LOGIC,
        grantsKey: true,
    }),

    defineEnemy({
        id: "leviata-aversao-perda",
        name: "Leviatã da Aversão à Perda",
        type: ENEMY_TYPE.FINAL_BOSS,
        defense: 8,
        life: 3,
        weakness: null,
        requiresAllKeys: true,
        hasShield: true,
    }),
]);

export function getAllEnemies(){
    return ENEMIES
}

export function getEnemy(enemyId){
    return ENEMIES.find((e) => e.id === enemyId) || null
}

export function enemyExists(enemyId){
    return getEnemy(enemyId) !== null
}

export function isMiniBoss(enemyId){
    const enemy = getEnemy(enemyId)
    return enemy !== null && enemy.type === ENEMY_TYPE.MINI_BOSS
}

export function isFinalBoss(enemyId){
    const enemy = getEnemy(enemyId)
    return enemy !== null && enemy.type === ENEMY_TYPE.FINAL_BOSS
}

export function getDefense(enemyId){
    const enemy = getEnemy(enemyId)
    return enemy ? enemy.defense : null
}

export function getInitialLife(enemyId){
    const enemy = getEnemy(enemyId)
    return enemy ? enemy.life : null
}

export function getWeakness(enemyId){
    const enemy = getEnemy(enemyId)
    return enemy ? enemy.weakness : null
}

export function isWeakTo(enemyId, attribute){
    const enemy = getEnemy(enemyId)
    return enemy !== null && enemy.weakness !== null && enemy.weakness === attribute
}

export function grantsKey(enemyId){
    const enemy = getEnemy(enemyId)
    return enemy !== null && enemy.grantsKey
}

export function requiresAllKeys(enemyId){
    const enemy = getEnemy(enemyId)
    return enemy !== null && enemy.requiresAllKeys
}

export function hasShield(enemyId){
    const enemy = getEnemy(enemyId)
    return enemy !== null && enemy.hasShield
}

export function getEnemySetup(){
    return ENEMIES.map((e) => ({ id: e.id, life: e.life }))
}

export function getEnemyState(enemyId){
    return getState().enemies.find((e) => e.id === enemyId) || null
}