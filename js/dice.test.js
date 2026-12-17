import {
  rollD6, forceNextRolls, clearForcedRolls, pendingForcedRolls, DICE_SIDES,
} from "./dice.js";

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

const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
let invalid = 0;
for (let i = 0; i < 6000; i++) {
  const r = rollD6();
  if (counts[r] === undefined) invalid++;
  else counts[r]++;
}
check("Valores fora de 1-6", invalid, 0);
for (const face of [1, 2, 3, 4, 5, 6]) {
  check(
    `Face ${face} aparece entre 800 e 1200 vezes (apareceu ${counts[face]})`,
    counts[face] >= 800 && counts[face] <= 1200,
    true
  );
}

forceNextRolls([6, 1, 4]);
check("Pendentes depois de forçar 3", pendingForcedRolls(), 3);
check("Forçado 1", rollD6(), 6);
check("Forçado 2", rollD6(), 1);
check("Forçado 3", rollD6(), 4);
check("Pendentes depois de usar as 3", pendingForcedRolls(), 0);
const aleatorio = rollD6();
check("Volta ao aleatório: valor entre 1 e 6", aleatorio >= 1 && aleatorio <= 6, true);

forceNextRolls([2, 2]);
clearForcedRolls();
check("Fila limpa", pendingForcedRolls(), 0);

for (const bad of [[7], [0], [2.5], ["3"]]) {
  checkThrows(`forceNextRolls(${JSON.stringify(bad)}) dá erro`, () => forceNextRolls(bad));
}
check("Lados do dado", DICE_SIDES, 6);

if (failures > 0) {
  console.log(`\n${failures} teste(s) falharam.`);
  process.exitCode = 1;
} else {
  console.log("\nTodos os testes passaram.");
}