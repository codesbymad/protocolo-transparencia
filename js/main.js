import {
  resetState, getState, getCurrentPlayer, getPlayer, getZone, getZoneByOrder,
  changeTrust, addKey, setPawnPosition, setEnemyLife, setZoneResponsible,
  markZoneCompleted, setStatus, setPhase, setCurrentPlayerIndex, setSkipNextTurn,
  setAbilityUsed, addCardToHand, removeCardFromHand, addToDiscard,
  addPowerupUsedAgainstBoss, resetPowerupsUsedAgainstBoss, setBossShieldBroken,
  startCombat, endCombat, setActiveListeningUsed, STATUS, PHASE,
} from "./gameState.js";

const setup = {
  players: [
    { id: "p1", name: "Ana", characterId: "designer-etico" },
    { id: "p2", name: "Bia", characterId: "desenvolvedor" },
  ],
  enemies: [{ id: "ogro-popup", life: 2 }],
};

try { resetState({ players: [{ id: "x", name: "X", characterId: "a" }] }); }
catch (e) { console.log("Erro esperado (1 jogador):", e.message); }
resetState(setup);

changeTrust(-3);  console.log("Confiança (5):", getState().trust);
changeTrust(+10); console.log("Confiança (8):", getState().trust);
changeTrust(-20); console.log("Confiança (0):", getState().trust);

addKey(); addKey(); addKey();
console.log("Chaves (2):", getState().keys);

console.log("Jogador da vez (Ana):", getCurrentPlayer().name);
setCurrentPlayerIndex(1);
console.log("Jogador da vez (Bia):", getCurrentPlayer().name);
setPhase(PHASE.CHALLENGE);
console.log("Fase (challenge):", getState().turn.phase);
setSkipNextTurn(true);
console.log("Pular próximo (true):", getState().turn.skipNextTurn);
setAbilityUsed("p1", true);
console.log("Habilidade usada (true):", getPlayer("p1").abilityUsedThisRound);

addCardToHand("p1", "print-evidencia");
addCardToHand("p1", "print-evidencia");
console.log("Remover (true):", removeCardFromHand("p1", "print-evidencia"));
console.log("Mão (1 carta):", getPlayer("p1").hand);
console.log("Remover inexistente (false):", removeCardFromHand("p1", "lupa"));
addToDiscard("print-evidencia");
console.log("Descarte:", getState().powerUpDeck.discardPile);

console.log("Contador inicial (0):", getState().powerupsUsedAgainstBossThisRound);
addPowerupUsedAgainstBoss();
console.log("Contador (2):", addPowerupUsedAgainstBoss());
setBossShieldBroken(true);
console.log("Escudo quebrado (true):", getState().bossShieldBroken);
setBossShieldBroken(false);
console.log("Escudo continua quebrado (true):", getState().bossShieldBroken);
resetPowerupsUsedAgainstBoss();
console.log("Contador zerado (0):", getState().powerupsUsedAgainstBossThisRound);
console.log("Escudo continua quebrado (true):", getState().bossShieldBroken);

startCombat("ogro-popup");
console.log("Combate ativo (ogro-popup):", getState().combat.enemyId);

setActiveListeningUsed(true);
console.log("Escuta usada (true):", getState().combat.activeListeningUsed);

endCombat();
startCombat("ogro-popup");
console.log("Escuta liberada (false):", getState().combat.activeListeningUsed);

endCombat();
console.log("Sem combate (null):", getState().combat.enemyId);

console.log("Zona 2 (zona-2):", getZoneByOrder(2).id);
console.log("Zona inexistente (null):", getZone("zona-9"));
console.log("Responsável válido (true):", setZoneResponsible("zona-1", "p2"));
console.log("Responsável inválido (false):", setZoneResponsible("zona-1", "xx"));
markZoneCompleted("zona-1");
console.log("Zona 1 concluída (true):", getZone("zona-1").completed);

setPawnPosition(3, 4);
console.log("Peão ({row:3, col:4}):", getState().pawn.position);
setEnemyLife("ogro-popup", 0);
console.log("Inimigo derrotado (true):", getState().enemies[0].defeated);
setStatus(STATUS.DEFEATED);
console.log("Status (defeated):", getState().status);