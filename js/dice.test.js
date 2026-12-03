import {
  rollD6, forceNextRolls, clearForcedRolls, pendingForcedRolls, DICE_SIDES,
} from "./dice.js";

const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
let invalid = 0;
for (let i = 0; i < 6000; i++) {
  const r = rollD6();
  if (counts[r] === undefined) invalid++;
  else counts[r]++;
}
console.log("Contagem por face (cada uma ~1000):", counts);
console.log("Valores fora de 1-6 (0):", invalid);

forceNextRolls([6, 1, 4]);
console.log("Pendentes (3):", pendingForcedRolls());
console.log("Forçado 1 (6):", rollD6());
console.log("Forçado 2 (1):", rollD6());
console.log("Forçado 3 (4):", rollD6());
console.log("Pendentes (0):", pendingForcedRolls());
const aleatorio = rollD6();
console.log("Volta ao aleatório (1 a 6):", aleatorio, aleatorio >= 1 && aleatorio <= 6);

forceNextRolls([2, 2]);
clearForcedRolls();
console.log("Fila limpa (0):", pendingForcedRolls());

for (const bad of [[7], [0], [2.5], ["3"]]) {
  try {
    forceNextRolls(bad);
    console.log("ERRO: aceitou", bad);
  } catch (e) {
    console.log("Erro esperado para", bad, "->", e.message);
  }
}
console.log("Lados do dado (6):", DICE_SIDES);