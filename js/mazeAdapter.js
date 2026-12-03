
import { createMaze } from "./maze.js";

const POSITION_SCALE = 100;

function normalizeSpecialConnections(value) {
    if (value === null || value === undefined) return [];

    return Array.isArray(value) ? value : [value];
}

function connectionKey(from, to) {
    return JSON.stringify([from, to].sort());
}

const CHALLENGE_POINT_IDS = new Set([
    "H00303",
    "H00384",
]);

export function adaptLogicalMaze(data) {
    if (!data || !Array.isArray(data.houses)) {
        throw new Error("Dados do labirinto inválidos: casas ausentes.");
    }

    if (!Array.isArray(data.connections)) {
        throw new Error("Dados do labirinto inválidos: conexões ausentes.");
    }

    if (typeof data.spawn_id !== "string") {
        throw new Error("Identificador do SPAWN inválido.");
    }

    const nodes = data.houses.map((house) => {
        if (
            typeof house.x !== "number" ||
            typeof house.y !== "number" ||
            !Number.isFinite(house.x) ||
            !Number.isFinite(house.y)
        ) {
            throw new Error(`Coordenadas visuais inválidas: ${house.id}.`);
        }

        if (
            house.zoneOrder !== null &&
            house.zoneOrder !== undefined &&
            (!Number.isInteger(house.zoneOrder) ||
                house.zoneOrder < 1 ||
                house.zoneOrder > 5)
        ) {
            throw new Error(`Zona inválida na casa ${house.id}.`);
        }

        return {
            id: house.id,
            row: Math.round(house.y * POSITION_SCALE),
            col: Math.round(house.x * POSITION_SCALE),
            x: house.x,
            y: house.y,
            type: house.type,
            component: house.component,
            ...(Number.isInteger(house.zoneOrder)
                ? { zoneOrder: house.zoneOrder }
                : {}),
            ...(
    typeof house.challengePoint === "boolean" ||
    CHALLENGE_POINT_IDS.has(house.id)
        ? {
            challengePoint:
                house.challengePoint === true ||
                CHALLENGE_POINT_IDS.has(house.id),
        }
        : {}
),
        };
    });

    const nodeIds = new Set(nodes.map((node) => node.id));

    if (!nodeIds.has(data.spawn_id)) {
        throw new Error("A casa inicial do SPAWN não existe.");
    }

    const entrances = (data.entrances || []).map((entrance) => {
        const houseId = entrance.nearest_house_candidate?.house_id;

        if (!nodeIds.has(houseId)) {
            throw new Error(
                `Entrada ${entrance.id || "sem identificação"} aponta para uma casa inexistente.`
            );
        }

        return Object.freeze({ ...entrance, houseId });
    });

    const specialConnections = normalizeSpecialConnections(
        data.special_connections
    ).map((connection) => {
        if (
            !connection ||
            typeof connection.from !== "string" ||
            typeof connection.to !== "string" ||
            !nodeIds.has(connection.from) ||
            !nodeIds.has(connection.to) ||
            connection.from === connection.to
        ) {
            throw new Error(
                "Conexão especial inválida ou aponta para casa inexistente."
            );
        }

        return Object.freeze({ ...connection });
    });

    // As conexões especiais participam da movimentação,
    // mas continuam identificadas separadamente.
    const allConnections = [...data.connections];
    const registeredConnections = new Set(
        allConnections.map((connection) =>
            connectionKey(connection.from, connection.to)
        )
    );

    for (const connection of specialConnections) {
        const key = connectionKey(connection.from, connection.to);

        if (!registeredConnections.has(key)) {
            allConnections.push({
                from: connection.from,
                to: connection.to,
            });

            registeredConnections.add(key);
        }
    }

    const maze = createMaze({
        nodes,
        connections: allConnections,
    });

    return Object.freeze({
        ...maze,
        spawnId: data.spawn_id,
        entrances: Object.freeze(entrances),
        specialConnections: Object.freeze(specialConnections),
        geometryStatus: data.status,
        spacingPx: data.spacing_px,
        zoneClassification: data.zone_classification || null,
        requiresGeometryValidation:
            data.status !== "validated" ||
            data.zone_classification?.status !== "validated" ||
            entrances.some((entrance) => entrance.requires_validation) ||
            specialConnections.some(
                (connection) => connection.requires_validation
            ),
    });
}
