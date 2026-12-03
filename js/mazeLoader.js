
import { adaptLogicalMaze } from "./mazeAdapter.js";

const MAZE_DATA_PATH = "../assets/data/logical-maze.json";

let loadedMaze = null;
let loadingPromise = null;

export async function loadMaze({ forceReload = false } = {}) {
    if (loadedMaze !== null && !forceReload) {
        return loadedMaze;
    }

    if (loadingPromise !== null && !forceReload) {
        return loadingPromise;
    }

    loadingPromise = (async () => {
        const url = new URL(MAZE_DATA_PATH, import.meta.url);

        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(
                `Não foi possível carregar o labirinto. HTTP ${response.status}.`
            );
        }

        const data = await response.json();
        const maze = adaptLogicalMaze(data);

        loadedMaze = maze;

        return maze;
    })();


    try {
        const maze = await loadingPromise;
        loadedMaze = maze;
        return maze;
    } catch (error) {
        loadedMaze = null;
        throw error;
    } finally {
        loadingPromise = null;
    }

}

export function getLoadedMaze() {
    return loadedMaze;
}
