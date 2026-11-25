import {
  CHALLENGE_TYPE, COMPLETION, ACCESS_BLOCK,
  getAllZoneDefinitions, getZoneDefinition, getZoneDefinitionById,
  getChallengeType, getZoneEnemyId, getZoneForEnemy,
  getZoneAccess, isZoneUnlocked, hasActiveChallenge,
  getRollTest, isRollTestFailure,
} from "./zones.js";
import { enemyExists, isMiniBoss, isFinalBoss, grantsKey, getEnemySetup } from "./enemies.js";
import {
  CONFIG, resetState, getState, markZoneCompleted, addKey, setPawnPosition, startCombat,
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

const MSG_PREVIOUS = "Acesso bloqueado: conclua a zona anterior para liberar esta área.";
const MSG_FINAL =
  "Acesso ao Leviatã bloqueado: conclua a Zona 4 e obtenha as 2 Chaves de Transparência.";

function newGame() {
  resetState({
    players: [
      { id: "p1", name: "Ana", characterId: "designer-etico" },
      { id: "p2", name: "Bia", characterId: "desenvolvedora" },
    ],
    enemies: getEnemySetup(),
  });
}
const complete = (order) => markZoneCompleted(`zona-${order}`);

check("total de zonas", getAllZoneDefinitions().length, 5);
check("ordens", getAllZoneDefinitions().map((z) => z.order), [1, 2, 3, 4, 5]);
check("ids", getAllZoneDefinitions().map((z) => z.id), ["zona-1", "zona-2", "zona-3", "zona-4", "zona-5"]);
check("nomes", getAllZoneDefinitions().map((z) => z.name), [
  "Anúncio Chamativo", "Cadastro Sem Fim", "Carrinho com Taxas",
  "Labirinto do Cancelamento", "Núcleo de Conversão",
]);
check("tipos de desafio", getAllZoneDefinitions().map((z) => z.challenge.type), [
  CHALLENGE_TYPE.ROLL_TEST, CHALLENGE_TYPE.COMBAT, CHALLENGE_TYPE.COMBAT,
  CHALLENGE_TYPE.EVENT, CHALLENGE_TYPE.COMBAT,
]);
check("regras de conclusão", getAllZoneDefinitions().map((z) => z.completesOn), [
  COMPLETION.TEST_RESOLVED, COMPLETION.ENEMY_DEFEATED, COMPLETION.ENEMY_DEFEATED,
  COMPLETION.EVENT_RESOLVED, COMPLETION.ENEMY_DEFEATED,
]);
check("só a Zona 5 exige as chaves",
  getAllZoneDefinitions().filter((z) => z.requiresAllKeys).map((z) => z.order), [5]);
check("Zona 1 nunca tem mensagem de bloqueio", getZoneDefinition(1).lockedMessage, null);
check("mensagem das zonas 2 a 4",
  [2, 3, 4].map((o) => getZoneDefinition(o).lockedMessage), [MSG_PREVIOUS, MSG_PREVIOUS, MSG_PREVIOUS]);
check("mensagem da Zona 5", getZoneDefinition(5).lockedMessage, MSG_FINAL);

newGame();
check("ids e ordens batem com o estado",
  getState().zones.map((z) => [z.id, z.order]),
  getAllZoneDefinitions().map((z) => [z.id, z.order]));
check("quantidade bate com CONFIG.ZONE_COUNT", getAllZoneDefinitions().length, CONFIG.ZONE_COUNT);
check("todos os inimigos das zonas existem",
  getAllZoneDefinitions().filter((z) => z.challenge.type === CHALLENGE_TYPE.COMBAT)
    .every((z) => enemyExists(z.challenge.enemyId)), true);
check("Zona 2: mini-chefe", isMiniBoss(getZoneEnemyId(2)), true);
check("Zona 3: mini-chefe", isMiniBoss(getZoneEnemyId(3)), true);
check("Zona 5: chefe final", isFinalBoss(getZoneEnemyId(5)), true);
check("zonas com inimigo que dá chave = chaves necessárias",
  getAllZoneDefinitions().filter((z) => getZoneEnemyId(z.order) !== null && grantsKey(getZoneEnemyId(z.order))).length,
  CONFIG.KEYS_REQUIRED);
check("nenhum campo 'unlocked' no estado", "unlocked" in getState().zones[0], false);

check("zona 3 por número", getZoneDefinition(3).id, "zona-3");
check("zona 3 por id", getZoneDefinitionById("zona-3").order, 3);
check("zona inexistente (0)", getZoneDefinition(0), null);
check("zona inexistente (6)", getZoneDefinition(6), null);
check("zona com texto não é aceita", getZoneDefinition("2"), null);
check("zona nula", getZoneDefinition(null), null);
check("id inexistente", getZoneDefinitionById("zona-9"), null);
check("tipo da Zona 1", getChallengeType(1), CHALLENGE_TYPE.ROLL_TEST);
check("tipo da Zona 4", getChallengeType(4), CHALLENGE_TYPE.EVENT);
check("tipo de zona inexistente", getChallengeType(9), null);
check("inimigo da Zona 2", getZoneEnemyId(2), "ogro-popup-agarrado");
check("inimigo da Zona 3", getZoneEnemyId(3), "espectro-taxa-surpresa");
check("inimigo da Zona 5", getZoneEnemyId(5), "leviata-aversao-perda");
check("Zona 1 não tem inimigo", getZoneEnemyId(1), null);
check("Zona 4 não tem inimigo", getZoneEnemyId(4), null);
check("inimigo de zona inexistente", getZoneEnemyId(9), null);
check("zona do Ogro", getZoneForEnemy("ogro-popup-agarrado").order, 2);
check("zona do Espectro", getZoneForEnemy("espectro-taxa-surpresa").order, 3);
check("zona do Leviatã", getZoneForEnemy("leviata-aversao-perda").order, 5);
check("zona de inimigo inexistente", getZoneForEnemy("dragao"), null);

try { getZoneDefinition(1).name = "Outra"; } catch (e) {}
check("nome congelado", getZoneDefinition(1).name, "Anúncio Chamativo");
try { getZoneDefinition(1).challenge.trustLoss = 9; } catch (e) {}
check("desafio congelado", getRollTest(1).trustLoss, 1);
try { getZoneDefinition(1).challenge.failValues.push(6); } catch (e) {}
check("valores de falha congelados", getRollTest(1).failValues, [1, 2, 3]);
try { getAllZoneDefinitions().push({ order: 6 }); } catch (e) {}
check("lista congelada", getAllZoneDefinitions().length, 5);

newGame();
check("início: Zona 1 liberada", isZoneUnlocked(1), true);
check("início: Zona 1 sem bloqueio", getZoneAccess(1), { unlocked: true });
check("início: Zona 2 bloqueada", isZoneUnlocked(2), false);
check("início: Zona 3 bloqueada", isZoneUnlocked(3), false);
check("início: Zona 4 bloqueada", isZoneUnlocked(4), false);
check("início: Zona 5 bloqueada", isZoneUnlocked(5), false);
check("Zona 2 bloqueada: motivo e mensagem", getZoneAccess(2),
  { unlocked: false, reason: ACCESS_BLOCK.PREVIOUS_ZONE_INCOMPLETE, message: MSG_PREVIOUS });
check("Zona 5 bloqueada: motivo e mensagem", getZoneAccess(5),
  { unlocked: false, reason: ACCESS_BLOCK.PREVIOUS_ZONE_INCOMPLETE, message: MSG_FINAL });

complete(1);
check("Zona 1 concluída: Zona 2 liberada", isZoneUnlocked(2), true);
check("Zona 1 concluída: Zona 3 ainda bloqueada", isZoneUnlocked(3), false);
complete(2);
check("Zona 2 concluída: Zona 3 liberada", isZoneUnlocked(3), true);
check("Zona 2 concluída: Zona 4 bloqueada", isZoneUnlocked(4), false);
complete(3);
check("Zona 3 concluída: Zona 4 liberada", isZoneUnlocked(4), true);
check("Zona 3 concluída: Zona 5 bloqueada", isZoneUnlocked(5), false);

newGame();
check("sem Zona 4, com as 2 chaves: bloqueada", (addKey(), addKey(), getZoneAccess(5)),
  { unlocked: false, reason: ACCESS_BLOCK.PREVIOUS_ZONE_INCOMPLETE, message: MSG_FINAL });

newGame();
[1, 2, 3, 4].forEach(complete);
check("Zona 4 concluída, 0 chaves: bloqueada", getZoneAccess(5),
  { unlocked: false, reason: ACCESS_BLOCK.MISSING_KEYS, message: MSG_FINAL });
addKey();
check("Zona 4 concluída, 1 chave: bloqueada", getZoneAccess(5).reason, ACCESS_BLOCK.MISSING_KEYS);
addKey();
check("Zona 4 concluída, 2 chaves: liberada", getZoneAccess(5), { unlocked: true });
check("isZoneUnlocked(5)", isZoneUnlocked(5), true);

newGame();
complete(1);
check("Zona 2 liberada", isZoneUnlocked(2), true);
setPawnPosition(9, 9);
startCombat("ogro-popup-agarrado");
check("depois de mover o peão e iniciar combate, continua liberada", isZoneUnlocked(2), true);
check("Zona 1 concluída continua liberada", isZoneUnlocked(1), true);

newGame();
check("Zona 0", getZoneAccess(0).reason, ACCESS_BLOCK.UNKNOWN_ZONE);
check("Zona 6", getZoneAccess(6).unlocked, false);
check("Zona 'zona-1' (texto)", isZoneUnlocked("zona-1"), false);
check("Zona nula", isZoneUnlocked(null), false);
check("zona inexistente traz mensagem", typeof getZoneAccess(9).message, "string");

newGame();
check("todas as zonas começam com desafio ativo",
  [1, 2, 3, 4, 5].map(hasActiveChallenge), [true, true, true, true, true]);
complete(1);
check("Zona 1 concluída: desafio não é mais ativo", hasActiveChallenge(1), false);
check("Zona 2 continua ativa", hasActiveChallenge(2), true);
complete(4);
check("Zona 4 concluída: corredor comum", hasActiveChallenge(4), false);
check("zona inexistente: sem desafio ativo", hasActiveChallenge(9), false);
check("concluir não bloqueia nem libera sozinho (Zona 4 sem 3)", isZoneUnlocked(4), false);

check("dados do teste da Zona 1", getRollTest(1),
  { type: CHALLENGE_TYPE.ROLL_TEST, failValues: [1, 2, 3], trustLoss: 1 });
check("Zona 2 não tem teste de dado", getRollTest(2), null);
check("zona inexistente não tem teste", getRollTest(9), null);
check("resultados 1 a 6 na Zona 1",
  [1, 2, 3, 4, 5, 6].map((v) => isRollTestFailure(1, v)), [true, true, true, false, false, false]);
checkThrows("teste em zona sem dado dá erro", () => isRollTestFailure(2, 3));
checkThrows("teste em zona inexistente dá erro", () => isRollTestFailure(9, 3));
checkThrows("resultado 0 dá erro", () => isRollTestFailure(1, 0));
checkThrows("resultado 7 dá erro", () => isRollTestFailure(1, 7));
checkThrows("resultado decimal dá erro", () => isRollTestFailure(1, 2.5));
checkThrows("resultado em texto dá erro", () => isRollTestFailure(1, "3"));

if (failures > 0) {
  console.log(`\n${failures} teste(s) falharam.`);
  process.exitCode = 1;
} else {
  console.log("\nTodos os testes passaram.");
}