// save_parser.js — Leitor 100% Client-Side de saves MR2 DX (BISLPS-*) e arquivos .sav/.mcr
(function (root) {
    'use strict';

    const dataRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./data.js')
        : root;
    const varRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./variations_data.js')
        : root;

    const { MONSTER_DATA } = dataRef;
    const { RARES_BY_MAIN } = varRef;

    // Mapeamento oficial MonsterGenus (MR2 / MR2 DX) — IDs 0..37
    const SAVE_BREED_MAP = {
        0: 'Pixie',
        1: 'Dragon',
        2: 'Centaur',
        3: 'ColorPandora',
        4: 'Beaclon',
        5: 'Henger',
        6: 'Wracky',
        7: 'Golem',
        8: 'Zuum',
        9: 'Durahan',
        10: 'Arrow Head',
        11: 'Tiger',
        12: 'Hopper',
        13: 'Hare',
        14: 'Baku',
        15: 'Gali',
        16: 'Kato',
        17: 'Zilla',
        18: 'Bajarl',
        19: 'Mew',
        20: 'Phoenix',
        21: 'Ghost',
        22: 'Metalner',
        23: 'Suezo',
        24: 'Jill',
        25: 'Mocchi',
        26: 'Joker',
        27: 'Gaboo',
        28: 'Jell',
        29: 'Undine',
        30: 'Niton',
        31: 'Mock',
        32: 'Ducken',
        33: 'Plant',
        34: 'Monol',
        35: 'Ape',
        36: 'Worm',
        37: 'Naga'
    };

    const RARE_SUB_IDS = new Set([38, 39, 40, 41, 42, 43]);

    const MR2_PUNCT = {
        0xB534: '.', 0xB535: '-', 0xB536: '!', 0xB537: '?', 0xB538: '-',
        0xB539: ',', 0xB53A: '.', 0xB53B: '+', 0xB53C: '@', 0xB53D: '/',
        0xB53E: '-', 0xB53F: '%', 0xB540: '=', 0xB546: 'x', 0xB549: "'",
        0xB54A: '"', 0xB54B: ':', 0xB54C: '~', 0xB54F: '(', 0xB550: ')',
        0xB561: ' '
    };

    function decodeMr2Char(code) {
        if (code >= 0xB500 && code <= 0xB519) {
            return String.fromCharCode(65 + (code - 0xB500));
        }
        if (code >= 0xB51A && code <= 0xB533) {
            return String.fromCharCode(97 + (code - 0xB51A));
        }
        if (code >= 0xB557 && code <= 0xB560) {
            return String.fromCharCode(48 + (code - 0xB557));
        }
        return MR2_PUNCT[code] || '';
    }

    function decodeMr2Text(data, start, maxBytes = 24) {
        let out = '';
        const end = Math.min(data.length, start + maxBytes);
        for (let i = start; i < end; ) {
            const b = data[i];
            if (b === 0x00 || b === 0xFF) break;
            if (b >= 0xB0 && b <= 0xCF && i + 1 < end) {
                const code = (b << 8) | data[i + 1];
                if (code === 0xFF00 || code === 0xFFFF) break;
                out += decodeMr2Char(code);
                i += 2;
                continue;
            }
            if (b >= 0xA2 && b <= 0xAB) {
                out += String.fromCharCode(48 + (b - 0xA2));
                i += 1;
                continue;
            }
            if (b >= 32 && b <= 126) {
                out += String.fromCharCode(b);
            }
            i += 1;
        }
        return out.trim();
    }

    function resolveSubFromGenusId(mainBreed, subIdx) {
        if (RARE_SUB_IDS.has(subIdx)) {
            const rares = RARES_BY_MAIN && RARES_BY_MAIN[mainBreed];
            if (Array.isArray(rares) && rares.length > 0) {
                return { sub: rares[0].subKey, isRareSub: true };
            }
            return { sub: mainBreed, isRareSub: true };
        }
        const subBreed = SAVE_BREED_MAP[subIdx];
        if (!subBreed || !MONSTER_DATA[subBreed]) return null;
        return { sub: subBreed, isRareSub: false };
    }

    function parseDxMonsterAtOffset(view, data, base) {
        if (base < 0 || base + 0x192 > data.length) return null;

        const mainIdx = data[base + 0x04];
        const subIdx = data[base + 0x08];
        const mainBreed = SAVE_BREED_MAP[mainIdx];
        if (!mainBreed || !MONSTER_DATA[mainBreed]) return null;

        // Bytes de padding esperados apos uint8 GenusMain/GenusSub (uint32 em RAM/DX)
        if (data[base + 0x05] !== 0 || data[base + 0x06] !== 0 || data[base + 0x07] !== 0) return null;
        if (data[base + 0x09] !== 0 || data[base + 0x0A] !== 0 || data[base + 0x0B] !== 0) return null;

        const subResolved = resolveSubFromGenusId(mainBreed, subIdx);
        if (!subResolved) return null;

        // Ordem no bloco DX: +0x0C LIF, +0x0E POW, +0x10 DEF, +0x12 SKI, +0x14 SPD, +0x16 INT
        const life = view.getUint16(base + 0x0C, true);
        const pow = view.getUint16(base + 0x0E, true);
        const def = view.getUint16(base + 0x10, true);
        const skl = view.getUint16(base + 0x12, true);
        const spd = view.getUint16(base + 0x14, true);
        const intl = view.getUint16(base + 0x16, true);
        const stats = [life, pow, intl, skl, spd, def];
        if (stats.some(s => s < 1 || s > 999)) return null;

        const age = view.getUint16(base + 0x00, true);
        const lifespan = view.getUint16(base + 0x1C, true);
        const initialLifespan = view.getUint16(base + 0x1E, true);
        if (age > 2000 || lifespan > 2000 || initialLifespan > 2000 || initialLifespan === 0) return null;

        const lifeStage = data[base + 0x18F];
        const lifeType = data[base + 0x190];
        if (lifeStage > 9 || lifeType > 4) return null;

        const name = decodeMr2Text(data, base + 0x16C, 24);
        if (!name || name.length < 1) return null;

        const fatigue = data[base + 0x23];
        const stress = view.getInt8(base + 0x27);
        const loyalSpoil = data[base + 0x28];
        const loyalFear = data[base + 0x29];
        const form = view.getInt8(base + 0x2A);

        const grPow = data[base + 0x2C];
        const grInt = data[base + 0x2D];
        const grLif = data[base + 0x2E];
        const grSkl = data[base + 0x2F];
        const grSpd = data[base + 0x30];
        const grDef = data[base + 0x31];
        const grRaw = [grLif, grPow, grInt, grSkl, grSpd, grDef];
        const maxGr = Math.max(...grRaw);
        const growthRates = maxGr <= 4
            ? grRaw.map(g => Math.max(1, Math.min(5, g + 1)))
            : grRaw.map(g => Math.max(1, Math.min(5, g)));

        return {
            name,
            main: mainBreed,
            sub: subResolved.sub,
            isRareSub: subResolved.isRareSub,
            stats,
            age,
            lifespan,
            initialLifespan,
            fatigue,
            stress,
            loyalSpoil,
            loyalFear,
            form,
            growthRates,
            usedPeachGold: data[base + 0xB2] !== 0,
            usedPeachSilver: data[base + 0xB3] !== 0,
            itemUsed: data[base + 0xFA] !== 0,
            itemLike: data[base + 0x106],
            itemDislike: data[base + 0x108],
            rank: data[base + 0x18E] <= 5 ? data[base + 0x18E] : 0,
            lifeStage,
            lifeType,
            source: 'dx_struct'
        };
    }

    function scanDxMonsters(view, data) {
        const found = [];
        const seen = new Set();
        const limit = data.length - 0x192;
        for (let base = 0; base <= limit; base += 4) {
            const mon = parseDxMonsterAtOffset(view, data, base);
            if (!mon) continue;
            const sig = `${mon.name}|${mon.main}|${mon.sub}|${mon.stats.join(',')}`;
            if (seen.has(sig)) continue;
            seen.add(sig);
            found.push(mon);
        }
        return found;
    }

    function scanLegacyWithStep(view, data, step) {
        const found = [];
        const seen = new Set();

        for (let base = 0; base <= data.length - 0x30; base += step) {
            try {
                let name = '';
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
                if (!mainBreed || !MONSTER_DATA[mainBreed]) continue;

                const subResolved = resolveSubFromGenusId(mainBreed, subIdx);
                if (!subResolved) continue;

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

                const sig = `${name}|${mainBreed}|${subResolved.sub}|${stats.join(',')}`;
                if (seen.has(sig)) continue;
                seen.add(sig);

                found.push({
                    name,
                    main: mainBreed,
                    sub: subResolved.sub,
                    isRareSub: subResolved.isRareSub,
                    stats,
                    source: 'legacy_scan'
                });
            } catch (_) {
                // Ignora bloco invalido
            }
        }
        return found;
    }

    function parseSaveBuffer(buffer) {
        if (!buffer || buffer.byteLength < 0x40) return [];
        const view = new DataView(buffer);
        const data = new Uint8Array(buffer);

        // 1. Tenta detectar structs nativos MR2 DX (saves / dumps completos)
        if (buffer.byteLength >= 0x192) {
            const dxMonsters = scanDxMonsters(view, data);
            if (dxMonsters.length > 0) {
                return dxMonsters;
            }
        }

        // 2. Fallback alinhamento de 0x200 bytes (padrao de blocos de geladeira/slot)
        let monsters = scanLegacyWithStep(view, data, 0x200);
        if (monsters.length === 0) {
            // 3. Fallback com passo de 0x10 bytes
            monsters = scanLegacyWithStep(view, data, 0x10);
        }
        return monsters;
    }

    const SAVE_EXPORTS = {
        SAVE_BREED_MAP,
        decodeMr2Text,
        parseDxMonsterAtOffset,
        parseSaveBuffer
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = SAVE_EXPORTS;
    }
    if (root) {
        Object.assign(root, SAVE_EXPORTS);
    }
})(typeof window !== 'undefined' ? window : globalThis);
