import {
  shuffle, createDeck, resetDeck, drawCard, discardCard,
  getDrawCount, getDiscardCount, getTotalCards, isDeckEmpty,
} from "./deck.js";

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

const alwaysZero = () => 0;
const keepOrder = () => 0.999;

const original = ["a", "b", "c", "d"];
check("shuffle com random=0", shuffle(original, alwaysZero), ["b", "c", "d", "a"]);
check("shuffle que mantém a ordem", shuffle(original, keepOrder), ["a", "b", "c", "d"]);
check("shuffle não altera a lista original", original, ["a", "b", "c", "d"]);
check("shuffle de lista vazia", shuffle([]), []);
check("shuffle de uma carta", shuffle(["x"]), ["x"]);

let sameCards = true;
const permutations = new Set();
for (let i = 0; i < 1000; i++) {
  const r = shuffle(["a", "b", "c", "d", "e"]);
  if (JSON.stringify([...r].sort()) !== JSON.stringify(["a", "b", "c", "d", "e"])) sameCards = false;
  permutations.add(JSON.stringify(shuffle(["a", "b", "c"])));
}
check("shuffle aleatório nunca perde nem duplica cartas (1000x)", sameCards, true);
check("shuffle aleatório gera as 6 ordens de 3 cartas", permutations.size, 6);

const ids = ["lupa", "lupa", "modo"];
const deck = createDeck(ids, keepOrder);
check("createDeck: drawPile (com repetidas)", deck.drawPile, ["lupa", "lupa", "modo"]);
check("createDeck: descarte vazio", deck.discardPile, []);
ids.push("extra");
check("createDeck é independente da lista original", getTotalCards(deck), 3);
check("createDeck sem argumentos", createDeck(), { drawPile: [], discardPile: [] });

const stateLike = { drawPile: ["velha"], discardPile: ["velha2"] };
const sameRef = stateLike;
resetDeck(stateLike, ["a", "b"], keepOrder);
check("resetDeck mantém o mesmo objeto", sameRef === stateLike, true);
check("resetDeck: drawPile novo", stateLike.drawPile, ["a", "b"]);
check("resetDeck: descarte limpo", stateLike.discardPile, []);

const d = createDeck(["a", "b", "c"], keepOrder);
check("compra 1", drawCard(d, keepOrder), "a");
check("compra 2", drawCard(d, keepOrder), "b");
check("restam 1 para comprar", getDrawCount(d), 1);

check("descartar devolve o tamanho do descarte", discardCard(d, "a"), 1);
discardCard(d, "b");
check("descarte", d.discardPile, ["a", "b"]);
check("compra a última do baralho", drawCard(d, keepOrder), "c");
check("baralho de compra vazio", getDrawCount(d), 0);

check("compra com baralho vazio reembaralha o descarte", drawCard(d, keepOrder), "a");
check("sobra 1 no baralho de compra", getDrawCount(d), 1);
check("descarte ficou vazio", getDiscardCount(d), 0);

const d2 = { drawPile: [], discardPile: ["x", "y", "z"] };
check("reembaralha de forma previsível (random=0)", drawCard(d2, alwaysZero), "y");
check("restante após reembaralhar", d2.drawPile, ["z", "x"]);
check("descarte vazio após reembaralhar", d2.discardPile, []);

const vazio = createDeck();
check("compra sem cartas devolve null", drawCard(vazio), null);
check("baralho vazio", isDeckEmpty(vazio), true);
check("baralho continua vazio e intacto", vazio, { drawPile: [], discardPile: [] });
check("baralho com cartas não está vazio", isDeckEmpty(createDeck(["a"])), false);

const big = createDeck(["a", "b", "c", "d", "e"]);
const hand = [];
let nullDraws = 0;
for (let i = 0; i < 200; i++) {
  const c = drawCard(big);
  if (c === null) nullDraws++; else hand.push(c);
  if (hand.length > 2) discardCard(big, hand.shift());
}
const all = [...big.drawPile, ...big.discardPile, ...hand].sort();
check("conservação das 5 cartas após 200 ciclos", all, ["a", "b", "c", "d", "e"]);
check("nenhuma compra nula nesse cenário", nullDraws, 0);

checkThrows("drawCard(null) dá erro", () => drawCard(null));
checkThrows("drawCard({}) dá erro", () => drawCard({}));
checkThrows("drawCard com lista inválida dá erro", () => drawCard({ drawPile: 3, discardPile: [] }));
checkThrows("discardCard sem id dá erro", () => discardCard(createDeck(), undefined));
checkThrows("discardCard com null dá erro", () => discardCard(createDeck(), null));
checkThrows("getDrawCount(null) dá erro", () => getDrawCount(null));

if (failures > 0) {
  console.log(`\n${failures} teste(s) falharam.`);
  process.exitCode = 1;
} else {
  console.log("\nTodos os testes passaram.");
}