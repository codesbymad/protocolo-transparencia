import {
  ATTRIBUTE, getAllCharacters, getCharacter, characterExists, getAttribute,
  getPlayerCharacter, getPlayerAttribute, isAbilityAvailable, markAbilityUsed,
} from "./characters.js";
import { resetState, getState, setAbilityUsed, startCombat, endCombat } from "./gameState.js";

console.log("Total de personagens (4):", getAllCharacters().length);
console.log("Designer lógica (2):", getAttribute("designer-etico", ATTRIBUTE.LOGIC));
console.log("Pesquisadora empatia (3):", getAttribute("pesquisadora-usuario", ATTRIBUTE.EMPATHY));
console.log("Desenvolvedora técnica (3):", getAttribute("desenvolvedora", ATTRIBUTE.TECHNIQUE));
console.log("Mediador técnica (2):", getAttribute("mediador", ATTRIBUTE.TECHNIQUE));
console.log("Atributo inexistente (null):", getAttribute("mediador", "forca"));
console.log("Personagem inexistente (null):", getCharacter("mago"));
console.log("Existe designer-etico (true):", characterExists("designer-etico"));
console.log("Existe mago (false):", characterExists("mago"));
console.log("Nome da habilidade (Gestão de Crise):", getCharacter("mediador").ability.name);

try { getCharacter("mediador").attributes.tecnica = 99; } catch (e) {}
console.log("Congelado, ainda 2 (2):", getAttribute("mediador", ATTRIBUTE.TECHNIQUE));

resetState({
  players: [
    { id: "p1", name: "Ana", characterId: "designer-etico" },
    { id: "p2", name: "Bia", characterId: "designer-etico" },
    { id: "p3", name: "Caio", characterId: "pesquisadora-usuario" },
    { id: "p4", name: "Dani", characterId: "pesquisadora-usuario" },
  ],
});

console.log("Personagem de p1 (Designer Ético):", getPlayerCharacter("p1").name);
console.log("Atributo de p3 (3):", getPlayerAttribute("p3", ATTRIBUTE.EMPATHY));
console.log("Jogador inexistente (null):", getPlayerCharacter("xx"));

console.log("p1 disponível (true):", isAbilityAvailable("p1"));
console.log("p1 marca uso (true):", markAbilityUsed("p1"));
console.log("p1 disponível (false):", isAbilityAvailable("p1"));
console.log("p1 marca de novo (false):", markAbilityUsed("p1"));
console.log("p2 continua disponível (true):", isAbilityAvailable("p2"));
setAbilityUsed("p1", false); 
console.log("p1 após nova rodada (true):", isAbilityAvailable("p1"));

console.log("Sem combate, p3 (false):", isAbilityAvailable("p3"));
startCombat("ogro-popup");
console.log("Em combate, p3 (true):", isAbilityAvailable("p3"));
console.log("p3 usa (true):", markAbilityUsed("p3"));
console.log("p4 depois de p3 (false):", isAbilityAvailable("p4"));
console.log("p3 de novo (false):", markAbilityUsed("p3"));
endCombat();
startCombat("espectro-taxa");
console.log("Novo combate, p4 (true):", isAbilityAvailable("p4"));

console.log("Jogador inexistente (false):", isAbilityAvailable("xx"));
console.log("Marcar inexistente (false):", markAbilityUsed("xx"));

console.log("\n--- Testes de Desenvolvedora e Mediador ---");

resetState({
  players: [
    { id: "p1", name: "Ana", characterId: "desenvolvedora" },
    { id: "p2", name: "Bia", characterId: "desenvolvedora" },
    { id: "p3", name: "Caio", characterId: "mediador" },
    { id: "p4", name: "Dani", characterId: "mediador" },
  ],
});

console.log("p1 Desenvolvedora disponível (true):", isAbilityAvailable("p1"));
console.log("p1 usa Inspeção de Código (true):", markAbilityUsed("p1"));
console.log("p1 indisponível (false):", isAbilityAvailable("p1"));
console.log("p2 continua disponível (true):", isAbilityAvailable("p2"));

console.log("p3 mediador disponível (true):", isAbilityAvailable("p3"));
console.log("p3 usa Gestão de Crise (true):", markAbilityUsed("p3"));
console.log("p3 indisponível (false):", isAbilityAvailable("p3"));
console.log("p4 continua disponível (true):", isAbilityAvailable("p4"));