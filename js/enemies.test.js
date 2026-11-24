import {
  ENEMY_TYPE, getAllEnemies, getEnemy, enemyExists, isMiniBoss, isFinalBoss,
  getDefense, getInitialLife, getWeakness, isWeakTo, grantsKey,
  requiresAllKeys, hasShield, getEnemySetup, getEnemyState,
} from "./enemies.js";
import { ATTRIBUTE } from "./characters.js";
import { resetState, setEnemyLife } from "./gameState.js";

let failures = 0;

function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(
    `${ok ? "OK    " : "FALHOU"} ${label}`,
    ok ? "" : `-> recebido ${JSON.stringify(actual)}, esperado ${JSON.stringify(expected)}`
  );
}

const OGRO = "ogro-popup-agarrado";
const ESPECTRO = "espectro-taxa-surpresa";
const LEVIATA = "leviata-aversao-perda";

check("total de inimigos", getAllEnemies().length, 3);
check("ids", getAllEnemies().map((e) => e.id), [OGRO, ESPECTRO, LEVIATA]);
check("nome do Ogro", getEnemy(OGRO).name, "Ogro do Pop-up Agarrado");
check("nome do Espectro", getEnemy(ESPECTRO).name, "Espectro da Taxa Surpresa");
check("nome do Leviatã", getEnemy(LEVIATA).name, "Leviatã da Aversão à Perda");

check("Defesa do Ogro", getDefense(OGRO), 7);
check("Defesa do Espectro", getDefense(ESPECTRO), 7);
check("Defesa do Leviatã", getDefense(LEVIATA), 8);
check("Vida do Ogro", getInitialLife(OGRO), 2);
check("Vida do Espectro", getInitialLife(ESPECTRO), 2);
check("Vida do Leviatã", getInitialLife(LEVIATA), 3);

check("Ogro é mini-chefe", isMiniBoss(OGRO), true);
check("Espectro é mini-chefe", isMiniBoss(ESPECTRO), true);
check("Leviatã não é mini-chefe", isMiniBoss(LEVIATA), false);
check("Leviatã é chefe final", isFinalBoss(LEVIATA), true);
check("Ogro não é chefe final", isFinalBoss(OGRO), false);
check("tipo guardado", getEnemy(LEVIATA).type, ENEMY_TYPE.FINAL_BOSS);

check("fraqueza do Ogro", getWeakness(OGRO), ATTRIBUTE.TECHNIQUE);
check("fraqueza do Espectro", getWeakness(ESPECTRO), ATTRIBUTE.LOGIC);
check("Leviatã sem fraqueza", getWeakness(LEVIATA), null);
check("Ogro fraco em Técnica", isWeakTo(OGRO, ATTRIBUTE.TECHNIQUE), true);
check("Ogro não é fraco em Lógica", isWeakTo(OGRO, ATTRIBUTE.LOGIC), false);
check("Espectro fraco em Lógica", isWeakTo(ESPECTRO, ATTRIBUTE.LOGIC), true);
check("Espectro não é fraco em Empatia", isWeakTo(ESPECTRO, ATTRIBUTE.EMPATHY), false);
check("Leviatã nunca é fraco (Técnica)", isWeakTo(LEVIATA, ATTRIBUTE.TECHNIQUE), false);
check("Leviatã nunca é fraco (null)", isWeakTo(LEVIATA, null), false);

check("Ogro concede chave", grantsKey(OGRO), true);
check("Espectro concede chave", grantsKey(ESPECTRO), true);
check("Leviatã não concede chave", grantsKey(LEVIATA), false);
check("Leviatã exige as chaves", requiresAllKeys(LEVIATA), true);
check("Ogro não exige as chaves", requiresAllKeys(OGRO), false);
check("Leviatã tem escudo", hasShield(LEVIATA), true);
check("Ogro não tem escudo", hasShield(OGRO), false);

check("getEnemy inexistente", getEnemy("dragao"), null);
check("enemyExists inexistente", enemyExists("dragao"), false);
check("enemyExists existente", enemyExists(OGRO), true);
check("getDefense inexistente", getDefense("dragao"), null);
check("getInitialLife inexistente", getInitialLife("dragao"), null);
check("getWeakness inexistente", getWeakness("dragao"), null);
check("isWeakTo inexistente", isWeakTo("dragao", ATTRIBUTE.LOGIC), false);
check("isMiniBoss inexistente", isMiniBoss("dragao"), false);
check("isFinalBoss inexistente", isFinalBoss("dragao"), false);
check("hasShield inexistente", hasShield("dragao"), false);

try { getEnemy(OGRO).defense = 99; } catch (e) {}
check("dados congelados: Defesa continua 7", getDefense(OGRO), 7);
try { getAllEnemies().push({ id: "extra" }); } catch (e) {}
check("lista congelada: continua com 3", getAllEnemies().length, 3);

const setup = getEnemySetup();
check("setup no formato do estado", setup, [
  { id: OGRO, life: 2 },
  { id: ESPECTRO, life: 2 },
  { id: LEVIATA, life: 3 },
]);
setup[0].life = 99;
check("alterar o setup não muda os dados oficiais", getInitialLife(OGRO), 2);

resetState({
  players: [
    { id: "p1", name: "Ana", characterId: "designer-etico" },
    { id: "p2", name: "Bia", characterId: "mediador" },
  ],
  enemies: getEnemySetup(),
});
check("estado do Ogro no início", getEnemyState(OGRO), { id: OGRO, life: 2, defeated: false });
check("estado do Leviatã no início", getEnemyState(LEVIATA), { id: LEVIATA, life: 3, defeated: false });
setEnemyLife(OGRO, 0);
check("Ogro derrotado no estado", getEnemyState(OGRO).defeated, true);
check("Espectro continua vivo", getEnemyState(ESPECTRO).defeated, false);
check("getEnemyState inexistente", getEnemyState("dragao"), null);
check("dados fixos não mudam com o estado", getInitialLife(OGRO), 2);

if (failures > 0) {
  console.log(`\n${failures} teste(s) falharam.`);
  process.exitCode = 1;
} else {
  console.log("\nTodos os testes passaram.");
}