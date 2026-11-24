export function shuffle(cards, random = Math.random){
    const result = [...cards]
    for (let i = result.length - 1; i > 0; i--){
        const j = Math.floor(random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]]
    }
    return result
}

function assertDeck(deck){
    if (!deck || !Array.isArray(deck.drawPile) || !Array.isArray(deck.discardPile)){
        throw new Error("Baralho inválido: esperado {drawPile: [], discardPile: []}.")
    }
}

export function createDeck(cardIds = [], random = Math.random){
    return {drawPile: shuffle(cardIds, random), discardPile: []}
}

export function resetDeck(deck, cardIds = [], random = Math.random){
    assertDeck(deck)
    deck.drawPile = shuffle(cardIds, random)
    deck.discardPile = []
    return deck
}

export function drawCard(deck, random = Math.random){
    assertDeck(deck)
    if (deck.drawPile.length === 0 && deck.discardPile.length > 0){
        deck.drawPile = shuffle(deck.discardPile, random)
        deck.discardPile = []
    }
    if (deck.drawPile.length === 0) return null
    return deck.drawPile.shift()
}

export function discardCard(deck, cardId){
    assertDeck(deck)
    if (cardId === undefined || cardId === null){
        throw new Error("discardCard precisa de um id de carta")
    }
    deck.discardPile.push(cardId)
    return deck.discardPile.length
}

export function getDrawCount(deck){
    assertDeck(deck)
    return deck.drawPile.length
}

export function getDiscardCount(deck){
    assertDeck(deck)
    return deck.discardPile.length
}

export function getTotalCards(deck){
    assertDeck(deck)
    return deck.drawPile.length + deck.discardPile.length
}

export function isDeckEmpty(deck){
    return getTotalCards(deck) === 0
}