import {
  ATTRIBUTE, getAllCharacters, getCharacter, characterExists, getAttribute,
  getPlayerCharacter, getPlayerAttribute, isAbilityAvailable, markAbilityUsed,
} from "./characters.js";
import { resetState, getState, setAbilityUsed, startCombat, endCombat } from "./gameState.js";

let failures = 0;

function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(
    `${ok ? "OK    " : "FALHOU"} ${label}`,
    ok ? "" : `-> recebido ${JSON.stringify(actual)}, esperado ${JSON.stringify(expected)}`
  );
}

check("Total de personagens", getAllCharacters().length, 4);
check("Designer lógica", getAttribute("designer-etico", ATTRIBUTE.LOGIC), 2);
check("Pesquisadora empatia", getAttribute("pesquisadora-usuario", ATTRIBUTE.EMPATHY), 3);
check("Desenvolvedora técnica", getAttribute("desenvolvedora", ATTRIBUTE.TECHNIQUE), 3);
check("Mediador técnica", getAttribute("mediador", ATTRIBUTE.TECHNIQUE), 2);
check("Atributo inexistente", getAttribute("mediador", "forca"), null);
check("Personagem inexistente", getCharacter("mago"), null);
check("Existe designer-etico", characterExists("designer-etico"), true);
check("Existe mago", characterExists("mago"), false);
check("Nome da habilidade do Mediador", getCharacter("mediador").ability.name, "Gestão de Crise");

try { getCharacter("mediador").attributes.tecnica = 99; } catch (e) {}
check("Congelado: Técnica do Mediador continua 2", getAttribute("mediador", ATTRIBUTE.TECHNIQUE), 2);

resetState({
  players: [
    { id: "p1", name: "Ana", characterId: "designer-etico" },
    { id: "p2", name: "Bia", characterId: "designer-etico" },
    { id: "p3", name: "Caio", characterId: "pesquisadora-usuario" },
    { id: "p4", name: "Dani", characterId: "pesquisadora-usuario" },
  ],
});

check("Personagem de p1", getPlayerCharacter("p1").name, "Designer Ético");
check("Atributo de p3 (Empatia)", getPlayerAttribute("p3", ATTRIBUTE.EMPATHY), 3);
check("Jogador inexistente", getPlayerCharacter("xx"), null);

check("p1 disponível", isAbilityAvailable("p1"), true);
check("p1 marca uso", markAbilityUsed("p1"), true);
check("p1 indisponível depois do uso", isAbilityAvailable("p1"), false);
check("p1 marca de novo", markAbilityUsed("p1"), false);
check("p2 continua disponível", isAbilityAvailable("p2"), true);
setAbilityUsed("p1", false);
check("p1 após nova rodada", isAbilityAvailable("p1"), true);

check("Sem combate, p3 indisponível", isAbilityAvailable("p3"), false);
startCombat("ogro-popup");
check("Em combate, p3 disponível", isAbilityAvailable("p3"), true);
check("p3 usa", markAbilityUsed("p3"), true);
check("p4 indisponível depois de p3", isAbilityAvailable("p4"), false);
check("p3 de novo", markAbilityUsed("p3"), false);
endCombat();
startCombat("espectro-taxa");
check("Depois de encerrar um combate e iniciar outro, p4 disponível", isAbilityAvailable("p4"), true);

check("Jogador inexistente: habilidade indisponível", isAbilityAvailable("xx"), false);
check("Marcar jogador inexistente", markAbilityUsed("xx"), false);

console.log("\n--- Testes de Desenvolvedora e Mediador ---");

resetState({
  players: [
    { id: "p1", name: "Ana", characterId: "desenvolvedora" },
    { id: "p2", name: "Bia", characterId: "desenvolvedora" },
    { id: "p3", name: "Caio", characterId: "mediador" },
    { id: "p4", name: "Dani", characterId: "mediador" },
  ],
});

check("p1 Desenvolvedora disponível", isAbilityAvailable("p1"), true);
check("p1 usa Inspeção de Código", markAbilityUsed("p1"), true);
check("p1 indisponível", isAbilityAvailable("p1"), false);
check("p2 continua disponível", isAbilityAvailable("p2"), true);

check("p3 Mediador disponível", isAbilityAvailable("p3"), true);
check("p3 usa Gestão de Crise", markAbilityUsed("p3"), true);
check("p3 indisponível", isAbilityAvailable("p3"), false);
check("p4 continua disponível", isAbilityAvailable("p4"), true);

if (failures > 0) {
  console.log(`\n${failures} teste(s) falharam.`);
  process.exitCode = 1;
} else {
  console.log("\nTodos os testes passaram.");
}