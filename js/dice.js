export const DICE_SIDES = 6
let forcedRolls = []

export function rollD6(){
    if (forcedRolls.length > 0){
        return forcedRolls.shift()
    }
    return Math.floor(Math.random() * DICE_SIDES) + 1
}

export function forceNextRolls(values){
    for (const value of values){
        if(!Number.isInteger(value) || value < 1 || value > DICE_SIDES){
                throw new Error(`Valor inválido para o dado: ${value}. use inteiros de 1 a ${DICE_SIDES}.`)
        }
    }
    forcedRolls = [...values]
}

export function clearForcedRolls(){
    forcedRolls = []
}

export function pendingForcedRolls(){
    return forcedRolls.length
}