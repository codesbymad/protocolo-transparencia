import {
  POWERUP_ID, POWERUP_KIND, POWERUP_RULES, PLAY_BLOCK,
  getAllPowerUps, getPowerUp, powerUpExists, buildDeckCardList, setupPowerUpDeck,
  drawPowerUpFor, dealInitialPowerUps, playerHasCard, canPlayPowerUp, playPowerUp,
  rerollPendingRoll,
} from "./powerups.js";
import { forceNextRolls, clearForcedRolls, pendingForcedRolls } from "./dice.js";
import { discardCard, getDrawCount } from "./deck.js";
import { getEnemySetup, getEnemyState } from "./enemies.js";
import {
  resetState, getState, getPlayer, addCardToHand, changeTrust,
  setPendingRoll, getPendingRoll, updatePendingRoll, clearPendingRoll,
  startCombat, setEnemyLife, getActiveEffects, getBossPowerUpCount,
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

const { LUPA, MODO_LEITOR, CHECKLIST, PRINT, BOTAO, CENTRAL } = POWERUP_ID;
const OGRO = "ogro-popup-agarrado";
const LEVIATA = "leviata-aversao-perda";
const CHARS = ["designer-etico", "desenvolvedora", "mediador", "pesquisadora-usuario"];
const keepOrder = () => 0.999;

function newGame(count = 2) {
  clearForcedRolls();
  resetState({
    players: CHARS.slice(0, count).map((c, i) => ({
      id: `p${i + 1}`, name: `Jogador ${i + 1}`, characterId: c,
    })),
    enemies: getEnemySetup(),
  });
}
function give(playerId, ...cards) { cards.forEach((c) => addCardToHand(playerId, c)); }
const hand = (id) => getPlayer(id).hand;
const discard = () => getState().powerUpDeck.discardPile;
const attackRoll = (extra = {}) => ({
  type: "attack", playerId: "p1", value: 3, failure: null, failureCancelled: false, ...extra,
});

check("total de Power-ups", getAllPowerUps().length, 6);
check("ids", getAllPowerUps().map((p) => p.id), [LUPA, MODO_LEITOR, CHECKLIST, PRINT, BOTAO, CENTRAL]);
check("nomes", getAllPowerUps().map((p) => p.name), [
  "Lupa da Transparência", "Modo Leitor", "Checklist Ético",
  "Print Evidência", "Botão de Cancelar Fácil", "Central de Ajuda Humana",
]);
check("carta inexistente", getPowerUp("xx"), null);
check("powerUpExists (existe)", powerUpExists(LUPA), true);
check("powerUpExists (não existe)", powerUpExists("xx"), false);
check("Lupa: dados", getPowerUp(LUPA).data, { attribute: "logica", bonus: 2 });
check("Checklist: dados", getPowerUp(CHECKLIST).data, { damageBonus: 1 });
check("Central: dados", getPowerUp(CENTRAL).data, { amount: 2 });
check("Botão: dados", getPowerUp(BOTAO).data, { amount: 1 });
check("só o Botão não conta contra o chefe",
  getAllPowerUps().filter((p) => !p.countsAgainstBoss).map((p) => p.id), [BOTAO]);
try { getPowerUp(LUPA).data.bonus = 99; } catch (e) {}
check("dados congelados (Lupa continua +2)", getPowerUp(LUPA).data.bonus, 2);
try { POWERUP_RULES.cancelFailureRollTypes.push("zone1"); } catch (e) {}
check("regras congeladas", POWERUP_RULES.cancelFailureRollTypes, ["attack"]);

check("composição padrão: 6 cartas", buildDeckCardList().length, 6);
check("composição padrão: uma de cada", [...buildDeckCardList()].sort(), Object.values(POWERUP_ID).sort());
check("composição personalizada", buildDeckCardList({ [LUPA]: 2, [CENTRAL]: 1 }), [LUPA, LUPA, CENTRAL]);
check("quantidade zero", buildDeckCardList({ [LUPA]: 0 }), []);
checkThrows("composição com id desconhecido", () => buildDeckCardList({ xx: 1 }));
checkThrows("composição com quantidade negativa", () => buildDeckCardList({ [LUPA]: -1 }));
checkThrows("composição com quantidade decimal", () => buildDeckCardList({ [LUPA]: 1.5 }));
checkThrows("composição com quantidade em texto", () => buildDeckCardList({ [LUPA]: "2" }));

newGame(4);
const deckRef = getState().powerUpDeck;
setupPowerUpDeck(undefined, keepOrder);
check("setup mantém o mesmo objeto do estado", getState().powerUpDeck === deckRef, true);
check("baralho montado", deckRef.drawPile, [LUPA, MODO_LEITOR, CHECKLIST, PRINT, BOTAO, CENTRAL]);
const dealt = dealInitialPowerUps(keepOrder);
check("distribuição inicial", dealt, [
  { playerId: "p1", cardId: LUPA }, { playerId: "p2", cardId: MODO_LEITOR },
  { playerId: "p3", cardId: CHECKLIST }, { playerId: "p4", cardId: PRINT },
]);
check("mão do p1", hand("p1"), [LUPA]);
check("mão do p4", hand("p4"), [PRINT]);
check("sobraram 2 cartas no baralho", getDrawCount(getState().powerUpDeck), 2);

newGame(4);
setupPowerUpDeck({ [LUPA]: 1, [CENTRAL]: 1 }, keepOrder);
check("poucas cartas: os últimos ficam sem",
  dealInitialPowerUps(keepOrder).map((d) => d.cardId), [LUPA, CENTRAL, null, null]);
check("jogador sem carta tem a mão vazia", hand("p3"), []);

newGame(2);
check("sem baralho montado, ninguém recebe",
  dealInitialPowerUps().map((d) => d.cardId), [null, null]);

newGame();
setupPowerUpDeck({ [LUPA]: 1 }, keepOrder);
check("compra para p1", drawPowerUpFor("p1", keepOrder), LUPA);
check("carta foi para a mão", hand("p1"), [LUPA]);
check("sem cartas: null", drawPowerUpFor("p2", keepOrder), null);
discardCard(getState().powerUpDeck, LUPA);
check("compra recicla o descarte", drawPowerUpFor("p2", keepOrder), LUPA);
check("mão do p2", hand("p2"), [LUPA]);

newGame();
setupPowerUpDeck(undefined, keepOrder);
check("jogador inexistente: null", drawPowerUpFor("xx", keepOrder), null);
check("jogador inexistente: baralho intacto", getDrawCount(getState().powerUpDeck), 6);
give("p1", LUPA, LUPA);
check("playerHasCard (tem)", playerHasCard("p1", LUPA), true);
check("playerHasCard (não tem)", playerHasCard("p1", PRINT), false);
check("playerHasCard (jogador inexistente)", playerHasCard("xx", LUPA), false);

newGame();
give("p1", LUPA);
check("carta desconhecida", canPlayPowerUp("p1", "xx").reason, PLAY_BLOCK.UNKNOWN_CARD);
check("jogador desconhecido", canPlayPowerUp("xx", LUPA).reason, PLAY_BLOCK.UNKNOWN_PLAYER);
check("carta fora da mão", canPlayPowerUp("p2", LUPA).reason, PLAY_BLOCK.NOT_IN_HAND);
check("bloqueio traz mensagem", typeof canPlayPowerUp("p2", LUPA).message, "string");
check("playPowerUp bloqueado não consome", playPowerUp("p2", LUPA).ok, false);
check("mão do p1 intacta", hand("p1"), [LUPA]);

newGame();
give("p1", CENTRAL, CENTRAL, CENTRAL);
changeTrust(-5);
let r = playPowerUp("p1", CENTRAL);
check("Central: ok", r.ok, true);
check("Central: tipo", r.effect.type, POWERUP_KIND.TRUST);
check("Central: antes e depois", [r.effect.trustBefore, r.effect.trustAfter], [3, 5]);
check("Central: Confiança no estado", getState().trust, 5);
check("Central: saiu da mão", hand("p1"), [CENTRAL, CENTRAL]);
check("Central: foi ao descarte", discard(), [CENTRAL]);
check("Central: fora do Leviatã não conta", r.bossPowerUpCount, null);
changeTrust(+3);
r = playPowerUp("p1", CENTRAL);
check("Central com Confiança 8 pode ser usada", r.ok, true);
check("Central respeita o teto de 8", getState().trust, 8);
changeTrust(-1);
playPowerUp("p1", CENTRAL);
check("Central de 7 para 8 (não 9)", getState().trust, 8);

newGame();
give("p1", LUPA, LUPA, CHECKLIST);
r = playPowerUp("p1", LUPA);
check("Lupa: ok", r.ok, true);
check("Lupa: tipo", r.effect.type, POWERUP_KIND.ARMED);
check("Lupa: effectId", r.effect.effectId, LUPA);
check("Lupa: instanceId", r.effect.effectInstanceId, "efeito-1");
check("Lupa: efeito armado", getActiveEffects().length, 1);
check("Lupa: dono do efeito", getActiveEffects()[0].playerId, "p1");
check("Lupa: dados no efeito", getActiveEffects()[0].data, { attribute: "logica", bonus: 2 });
playPowerUp("p1", LUPA);
r = playPowerUp("p1", CHECKLIST);
check("duas Lupas e um Checklist coexistem", getActiveEffects().map((e) => e.effectId), [LUPA, LUPA, CHECKLIST]);
check("Checklist: dados no efeito", getActiveEffects()[2].data, { damageBonus: 1 });
check("mão esvaziada", hand("p1"), []);

newGame();
setPendingRoll(attackRoll());
give("p2", LUPA);
check("Lupa na janela de reação", playPowerUp("p2", LUPA).ok, true);
check("a rolagem pendente não mudou", getPendingRoll().value, 3);

newGame();
give("p1", PRINT);
r = playPowerUp("p1", PRINT);
check("Print sem rolagem: bloqueado", r.reason, PLAY_BLOCK.NO_PENDING_ROLL);
check("Print bloqueado: continua na mão", hand("p1"), [PRINT]);
check("Print bloqueado: descarte vazio", discard(), []);

setPendingRoll(attackRoll({ value: 2, failure: true }));
forceNextRolls([6]);
r = playPowerUp("p1", PRINT);
check("Print: ok", r.ok, true);
check("Print: tipo", r.effect.type, POWERUP_KIND.REROLL);
check("Print: valores", [r.effect.oldValue, r.effect.newValue], [2, 6]);
check("Print: valor novo na rolagem", getPendingRoll().value, 6);
check("Print: failure volta a null", getPendingRoll().failure, null);
check("Print: usou o dado forçado", pendingForcedRolls(), 0);
check("Print: foi ao descarte", discard(), [PRINT]);

newGame();
give("p1", PRINT);
setPendingRoll(attackRoll({ value: 5, failure: false }));
forceNextRolls([1]);
playPowerUp("p1", PRINT);
check("Print: resultado pior é obrigatório", getPendingRoll().value, 1);

newGame();
give("p1", PRINT);
setPendingRoll({ type: "movement", playerId: "p1", value: 2, failure: null, failureCancelled: false });
forceNextRolls([4]);
check("Print vale para rolagem de movimento", playPowerUp("p1", PRINT).ok, true);

newGame();
give("p1", PRINT);
setPendingRoll(attackRoll({ value: 2, failure: true, failureCancelled: true }));
forceNextRolls([4]);
playPowerUp("p1", PRINT);
check("Print zera o cancelamento antigo", getPendingRoll().failureCancelled, false);

newGame();
give("p1", PRINT);
give("p2", PRINT);
setPendingRoll(attackRoll({ value: 1 }));
forceNextRolls([3, 4]);
playPowerUp("p2", PRINT);
check("outro jogador pode refazer: dono da rolagem não muda", getPendingRoll().playerId, "p1");
playPowerUp("p1", PRINT);
check("Print encadeado: segunda rerrolagem", getPendingRoll().value, 4);

newGame();
check("sem rolagem pendente: null", rerollPendingRoll(), null);
setPendingRoll(attackRoll({ value: 1 }));
forceNextRolls([5]);
check("rerrolagem direta", rerollPendingRoll(), { oldValue: 1, newValue: 5 });

newGame();
give("p1", MODO_LEITOR, MODO_LEITOR);
check("Modo Leitor sem rolagem", canPlayPowerUp("p1", MODO_LEITOR).reason, PLAY_BLOCK.NO_PENDING_ROLL);
setPendingRoll(attackRoll({ failure: false }));
check("Modo Leitor sem falha (false)", canPlayPowerUp("p1", MODO_LEITOR).reason, PLAY_BLOCK.NO_FAILURE);
updatePendingRoll({ failure: null });
check("Modo Leitor com falha não apurada (null)", canPlayPowerUp("p1", MODO_LEITOR).reason, PLAY_BLOCK.NO_FAILURE);
updatePendingRoll({ failure: true, type: "zone1" });
check("Modo Leitor em rolagem de outro tipo", canPlayPowerUp("p1", MODO_LEITOR).reason, PLAY_BLOCK.WRONG_ROLL_TYPE);
check("bloqueado não consome", hand("p1"), [MODO_LEITOR, MODO_LEITOR]);
updatePendingRoll({ type: "attack" });
r = playPowerUp("p1", MODO_LEITOR);
check("Modo Leitor com falha de ataque: ok", r.ok, true);
check("Modo Leitor: tipo", r.effect.type, POWERUP_KIND.CANCEL_FAILURE);
check("Modo Leitor: falha cancelada", getPendingRoll().failureCancelled, true);
check("Modo Leitor: segundo uso na mesma falha", canPlayPowerUp("p1", MODO_LEITOR).reason, PLAY_BLOCK.NO_FAILURE);
check("Modo Leitor: um consumido, um na mão", hand("p1"), [MODO_LEITOR]);

newGame();
give("p1", BOTAO, BOTAO);
check("Botão fora de combate", canPlayPowerUp("p1", BOTAO).reason, PLAY_BLOCK.NOT_MINI_BOSS_COMBAT);
startCombat(LEVIATA);
check("Botão contra o Leviatã", canPlayPowerUp("p1", BOTAO).reason, PLAY_BLOCK.NOT_MINI_BOSS_COMBAT);
startCombat(OGRO);
r = playPowerUp("p1", BOTAO);
check("Botão contra mini-chefe: ok", r.ok, true);
check("Botão: tipo", r.effect.type, POWERUP_KIND.MINI_BOSS_DAMAGE);
check("Botão: alvo", r.effect.enemyId, OGRO);
check("Botão: dano", r.effect.amount, 1);
check("Botão: dano automático", r.effect.automatic, true);
check("Botão: a vida NÃO é alterada aqui", getEnemyState(OGRO).life, 2);
check("Botão: não conta contra o chefe", r.bossPowerUpCount, null);
setEnemyLife(OGRO, 0);
check("Botão com mini-chefe já derrotado", canPlayPowerUp("p1", BOTAO).reason, PLAY_BLOCK.NOT_MINI_BOSS_COMBAT);

newGame();
give("p1", LUPA, LUPA, CHECKLIST, CENTRAL);
startCombat(LEVIATA);
check("1ª carta conta 1", playPowerUp("p1", LUPA).bossPowerUpCount, 1);
check("mesma carta de novo continua 1", playPowerUp("p1", LUPA).bossPowerUpCount, 1);
check("carta diferente conta 2", playPowerUp("p1", CHECKLIST).bossPowerUpCount, 2);
check("Central sem efeito prático também conta", playPowerUp("p1", CENTRAL).bossPowerUpCount, 3);
check("ids registrados no estado", getState().bossPowerUpIdsThisRound, [LUPA, CHECKLIST, CENTRAL]);
check("powerups.js não quebra o escudo", getState().bossShieldBroken, false);

newGame();
give("p1", LUPA, MODO_LEITOR, BOTAO);
startCombat(LEVIATA);
playPowerUp("p1", MODO_LEITOR);
playPowerUp("p1", BOTAO);
check("cartas bloqueadas não contam", getBossPowerUpCount(), 0);
check("cartas bloqueadas continuam na mão", hand("p1"), [LUPA, MODO_LEITOR, BOTAO]);

newGame();
give("p1", LUPA, BOTAO);
check("sem combate: carta não conta", playPowerUp("p1", LUPA).bossPowerUpCount, null);
startCombat(OGRO);
give("p1", LUPA);
check("combate com mini-chefe: carta não conta", playPowerUp("p1", LUPA).bossPowerUpCount, null);
check("Botão no mini-chefe não conta", playPowerUp("p1", BOTAO).bossPowerUpCount, null);
check("nada registrado no escudo", getBossPowerUpCount(), 0);

newGame();
give("p1", PRINT);
startCombat(LEVIATA);
playPowerUp("p1", PRINT);
check("bloqueio: mão", hand("p1"), [PRINT]);
check("bloqueio: descarte", discard(), []);
check("bloqueio: escudo", getBossPowerUpCount(), 0);
check("bloqueio: efeitos", getActiveEffects(), []);
check("sem dados consumidos", pendingForcedRolls(), 0);

clearForcedRolls();
if (failures > 0) {
  console.log(`\n${failures} teste(s) falharam.`);
  process.exitCode = 1;
} else {
  console.log("\nTodos os testes passaram.");
}
