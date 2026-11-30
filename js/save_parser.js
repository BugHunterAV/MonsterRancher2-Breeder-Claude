// save_parser.js — Leitor 100% Client-Side de arquivos .sav de Monster Rancher 2 DX
(function (root) {
    'use strict';

    const dataRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./data.js')
        : root;

    const { MONSTER_DATA } = dataRef;

    // Mapeamento dos IDs internos do MR2 / MR2 DX para as 38 raças oficiais em MONSTER_DATA
    const SAVE_BREED_MAP = {
        0: "Pixie",
        1: "Dragon",
        2: "Centaur",
        3: "ColorPandora",
        4: "Beaclon",
        5: "Henger",
        6: "Wracky",
        7: "Golem",
        8: "Zuum",
        9: "Durahan",
        10: "Arrow Head",
        11: "Tiger",
        12: "Hopper",
        13: "Suezo",
        14: "Baku",
        15: "Gali",
        16: "Kato",
        17: "Zilla",
        18: "Bajarl",
        19: "Mew",
        20: "Phoenix",
        21: "Ghost",
        22: "Metalner",
        24: "Jell",
        25: "Hare",
        28: "Plant",
        29: "Monol",
        30: "Naga",
        31: "Worm",
        33: "Ape",
        34: "Mock",
        35: "Joker",
        36: "Gaboo",
        37: "Jill",
        38: "Undine",
        39: "Niton",
        40: "Mocchi",
        42: "Ducken"
    };

    function scanWithStep(view, data, step) {
        const found = [];
        const seen = new Set();

        for (let base = 0; base <= data.length - 0x30; base += step) {
            try {
                let name = "";
                let validChars = true;
                for (let i = 0; i < 16; i++) {
                    const c = data[base + i];
                    if (c === 0) break;
                    if (c < 32 || c > 126) {
                        validChars = false;
                        break;
                    }
                    name += String.fromCharCode(c);
                }
                name = name.trim();
                if (!validChars || name.length < 2) continue;

                const mainIdx = data[base + 0x10];
                const subIdx = data[base + 0x11];

                const mainBreed = SAVE_BREED_MAP[mainIdx];
                const subBreed = SAVE_BREED_MAP[subIdx];

                if (!mainBreed || !subBreed) continue;
                if (!MONSTER_DATA[mainBreed] || !MONSTER_DATA[subBreed]) continue;

                const stats = [];
                let statsOk = true;
                for (let i = 0; i < 6; i++) {
                    const s = view.getUint16(base + 0x20 + (i * 2), true);
                    if (s < 10 || s > 999) {
                        statsOk = false;
                        break;
                    }
                    stats.push(s);
                }
                if (!statsOk) continue;

                const sig = `${name}|${mainBreed}|${subBreed}|${stats.join(',')}`;
                if (seen.has(sig)) continue;
                seen.add(sig);

                found.push({
                    name,
                    main: mainBreed,
                    sub: subBreed,
                    stats
                });
            } catch (_) {
                // Ignora bloco inválido
            }
        }
        return found;
    }

    function parseSaveBuffer(buffer) {
        if (!buffer || buffer.byteLength < 0x40) return [];
        const view = new DataView(buffer);
        const data = new Uint8Array(buffer);

        // Primeiro tenta alinhamento rápido de 0x200 bytes (padrão de blocos de geladeira/slot)
        let monsters = scanWithStep(view, data, 0x200);
        if (monsters.length === 0) {
            // Fallback com passo menor caso o wrapper do save tenha deslocamento diferente
            monsters = scanWithStep(view, data, 0x10);
        }
        return monsters;
    }

    const SAVE_EXPORTS = {
        SAVE_BREED_MAP,
        parseSaveBuffer
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = SAVE_EXPORTS;
    }
    if (root) {
        Object.assign(root, SAVE_EXPORTS);
    }
})(typeof window !== 'undefined' ? window : globalThis);
