import {
  CONFIG, STATUS, PHASE,
  getState, resetState, getPlayer, getCurrentPlayer, getZone, getZoneByOrder,
  setRound, setCurrentPlayerIndex, setPhase, setTurnsCompleted, setSkipNextTurn, setAbilityUsed,
  changeTrust, addKey, setPawnPosition,
  addCardToHand, removeCardFromHand, addToDiscard,
  addBossPowerUp, getBossPowerUpCount, resetBossPowerUpIds, setBossShieldBroken,
  addActiveEffect, getActiveEffects, removeActiveEffect, clearActiveEffects,
  setPendingRoll, getPendingRoll, updatePendingRoll, clearPendingRoll,
  startCombat, endCombat, setActiveListeningUsed,
  setEnemyLife, markZoneVisited, markZoneCompleted, setZoneResponsible, setStatus,
} from "./gameState.js";

let failures = 0;

function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(
    `${ok ? "OK    " : "FALHOU"} ${label}`,
    ok ? "" : `-> recebido ${JSON.stringify(actual)}, esperado ${JSON.stringify(expected)}`
  );
}

function checkThrows(label, fn) {
  let threw = false;
  try { fn(); } catch (e) { threw = true; }
  if (!threw) failures++;
  console.log(`${threw ? "OK    " : "FALHOU"} ${label}`);
}

function newGame() {
  return resetState({
    players: [
      { id: "p1", name: "Ana", characterId: "designer-etico" },
      { id: "p2", name: "Bia", characterId: "desenvolvedora" },
    ],
    enemies: [{ id: "ogro-popup-agarrado", life: 2 }],
  });
}

checkThrows("1 jogador dá erro", () => resetState({ players: [{ id: "x", name: "X", characterId: "a" }] }));
checkThrows("5 jogadores dão erro", () =>
  resetState({ players: ["a", "b", "c", "d", "e"].map((n) => ({ id: n, name: n, characterId: "a" })) }));
newGame();
check("rodada inicial", getState().round, 1);
check("confiança inicial", getState().trust, 8);
check("chaves iniciais", getState().keys, 0);
check("status inicial", getState().status, STATUS.PLAYING);
check("5 zonas", getState().zones.length, 5);
check("peão sem posição", getState().pawn.position, null);
check("sem rolagem pendente", getPendingRoll(), null);
check("sem efeitos armados", getActiveEffects(), []);
check("lista do escudo vazia", getState().bossPowerUpIdsThisRound, []);
check("escudo inteiro", getState().bossShieldBroken, false);
check("campo antigo do contador não existe mais", "powerupsUsedAgainstBossThisRound" in getState(), false);

newGame();
changeTrust(-3);  check("confiança 5", getState().trust, 5);
changeTrust(+10); check("teto 8", getState().trust, 8);
changeTrust(-20); check("piso 0", getState().trust, 0);
addKey(); addKey(); addKey();
check("máximo 2 chaves", getState().keys, 2);

newGame();
check("jogador da vez", getCurrentPlayer().name, "Ana");
setCurrentPlayerIndex(1);
check("jogador da vez muda", getCurrentPlayer().name, "Bia");
setPhase(PHASE.CHALLENGE);
check("fase", getState().turn.phase, PHASE.CHALLENGE);
setSkipNextTurn(true);
check("pular próximo", getState().turn.skipNextTurn, true);
setTurnsCompleted(2);
check("turnos concluídos", getState().turn.turnsCompleted, 2);
setRound(3);
check("rodada", getState().round, 3);
check("habilidade usada (jogador válido)", setAbilityUsed("p1", true), true);
check("marca da habilidade", getPlayer("p1").abilityUsedThisRound, true);
check("habilidade usada (jogador inválido)", setAbilityUsed("xx", true), false);

newGame();
addCardToHand("p1", "print-evidencia");
addCardToHand("p1", "print-evidencia");
check("remover uma cópia", removeCardFromHand("p1", "print-evidencia"), true);
check("sobra uma cópia", getPlayer("p1").hand, ["print-evidencia"]);
check("remover carta que não tem", removeCardFromHand("p1", "lupa"), false);
addToDiscard("lupa");
check("descarte", getState().powerUpDeck.discardPile, ["lupa"]);

newGame();
check("começa em 0", getBossPowerUpCount(), 0);
check("primeiro id -> 1", addBossPowerUp("lupa-transparencia"), 1);
check("mesmo id repetido continua 1", addBossPowerUp("lupa-transparencia"), 1);
check("id diferente -> 2", addBossPowerUp("checklist-etico"), 2);
check("lista guardada", getState().bossPowerUpIdsThisRound, ["lupa-transparencia", "checklist-etico"]);
check("a contagem bate com o CONFIG", getBossPowerUpCount() >= CONFIG.BOSS_SHIELD_POWERUPS_REQUIRED, true);
setBossShieldBroken(true);
setBossShieldBroken(false);
check("escudo não pode ser restaurado", getState().bossShieldBroken, true);
resetBossPowerUpIds();
check("lista zerada na rodada seguinte", getBossPowerUpCount(), 0);
check("escudo continua quebrado", getState().bossShieldBroken, true);
checkThrows("addBossPowerUp sem id dá erro", () => addBossPowerUp());
checkThrows("addBossPowerUp com texto vazio dá erro", () => addBossPowerUp(""));
checkThrows("addBossPowerUp com número dá erro", () => addBossPowerUp(5));

newGame();
const e1 = addActiveEffect({ effectId: "lupa-transparencia", playerId: "p1" });
const e2 = addActiveEffect({ effectId: "lupa-transparencia", playerId: "p2" });
const e3 = addActiveEffect({ effectId: "inspecao-codigo", playerId: "p2", data: { targetPlayerId: "p1" } });
check("ids únicos", [e1.instanceId, e2.instanceId, e3.instanceId], ["efeito-1", "efeito-2", "efeito-3"]);
check("3 efeitos armados", getActiveEffects().length, 3);
check("data guardada", e3.data, { targetPlayerId: "p1" });
check("jogador inválido -> null", addActiveEffect({ effectId: "lupa", playerId: "xx" }), null);
check("effectId vazio -> null", addActiveEffect({ effectId: "", playerId: "p1" }), null);
check("sem argumentos -> null", addActiveEffect(), null);
check("remover um específico", removeActiveEffect("efeito-2"), true);
check("sobram 2", getActiveEffects().map((e) => e.instanceId), ["efeito-1", "efeito-3"]);
check("remover inexistente", removeActiveEffect("efeito-99"), false);
const source = { targetPlayerId: "p1" };
const e4 = addActiveEffect({ effectId: "inspecao-codigo", playerId: "p2", data: source });
source.targetPlayerId = "alterado";
check("data é uma cópia", e4.data, { targetPlayerId: "p1" });
clearActiveEffects();
check("limpar todos", getActiveEffects(), []);
const e5 = addActiveEffect({ effectId: "lupa-transparencia", playerId: "p1" });
check("contador de ids não reinicia ao limpar", e5.instanceId, "efeito-5");

newGame();
check("sem rolagem", getPendingRoll(), null);
check("atualizar sem rolagem -> null", updatePendingRoll({ value: 3 }), null);
const roll = { type: "attack", playerId: "p1", value: 4, rerolls: 0 };
setPendingRoll(roll);
check("rolagem guardada", getPendingRoll(), roll);
roll.value = 99;
check("setPendingRoll guarda uma cópia", getPendingRoll().value, 4);
updatePendingRoll({ value: 2, rerolls: 1 });
check("atualização mescla campos", getPendingRoll(), { type: "attack", playerId: "p1", value: 2, rerolls: 1 });
checkThrows("segunda rolagem pendente dá erro", () => setPendingRoll({ type: "movement" }));
checkThrows("rolagem que não é objeto dá erro", () => { clearPendingRoll(); setPendingRoll("x"); });
checkThrows("rolagem null dá erro", () => setPendingRoll(null));
checkThrows("rolagem array dá erro", () => setPendingRoll([1, 2]));
setPendingRoll({ type: "zone1", value: 5 });
clearPendingRoll();
check("limpar a rolagem", getPendingRoll(), null);
setPendingRoll({ type: "movement", value: 6 });
check("nova rolagem depois de limpar", getPendingRoll().type, "movement");

addActiveEffect({ effectId: "lupa-transparencia", playerId: "p1" });
addBossPowerUp("lupa-transparencia");
setBossShieldBroken(true);
newGame();
check("reset: sem rolagem", getPendingRoll(), null);
check("reset: sem efeitos", getActiveEffects(), []);
check("reset: lista do escudo vazia", getBossPowerUpCount(), 0);
check("reset: escudo inteiro", getState().bossShieldBroken, false);
const novo = addActiveEffect({ effectId: "lupa-transparencia", playerId: "p1" });
check("reset: contador de efeitos reiniciado", novo.instanceId, "efeito-1");

newGame();
startCombat("ogro-popup-agarrado");
check("combate ativo", getState().combat.enemyId, "ogro-popup-agarrado");
setActiveListeningUsed(true);
check("escuta usada", getState().combat.activeListeningUsed, true);
startCombat("ogro-popup-agarrado");
check("novo combate libera a escuta", getState().combat.activeListeningUsed, false);
endCombat();
check("sem combate", getState().combat.enemyId, null);

newGame();
check("zona 2", getZoneByOrder(2).id, "zona-2");
check("zona inexistente", getZone("zona-9"), null);
check("zona 6 inexistente", getZoneByOrder(6), null);
check("responsável válido", setZoneResponsible("zona-1", "p2"), true);
check("responsável inválido", setZoneResponsible("zona-1", "xx"), false);
check("zona inválida", setZoneResponsible("zona-9", "p1"), false);
markZoneVisited("zona-1");
markZoneCompleted("zona-1");
check("zona 1 visitada", getZone("zona-1").visited, true);
check("zona 1 concluída", getZone("zona-1").completed, true);
check("zona 2 não concluída", getZone("zona-2").completed, false);
setPawnPosition(3, 4);
check("peão", getState().pawn.position, { row: 3, col: 4 });
setEnemyLife("ogro-popup-agarrado", 5);
check("inimigo vivo", getState().enemies[0].defeated, false);
setEnemyLife("ogro-popup-agarrado", 0);
check("inimigo derrotado", getState().enemies[0].defeated, true);
setEnemyLife("ogro-popup-agarrado", -3);
check("vida nunca negativa", getState().enemies[0].life, 0);
check("inimigo inexistente", setEnemyLife("dragao", 1), false);
setStatus(STATUS.DEFEATED);
check("status", getState().status, STATUS.DEFEATED);

if (failures > 0) {
  console.log(`\n${failures} teste(s) falharam.`);
  process.exitCode = 1;
} else {
  console.log("\nTodos os testes passaram.");
}
