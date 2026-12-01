// storage.js — Persistência local (Auto-Save, Progresso de Desbloqueios), Geladeira Virtual e Links Compartilháveis
(function (root) {
    'use strict';

    const varRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./variations_data.js')
        : root;
    const dataRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./data.js')
        : root;

    const { isRareSubKey, getVariation } = varRef;
    const { MONSTER_DATA, BREED_LIST, STARTER_BREEDS } = dataRef;

    const STORAGE_KEYS = {
        STATE: 'mr2_state_v2',
        FREEZER: 'mr2_freezer_v2',
        UNLOCKED: 'mr2_unlocked_v1',
        THEME: 'mr2_theme_v1',
        COPILOT: 'mr2_copilot_v1'
    };

    function getStore() {
        if (root && root.localStorage) return root.localStorage;
        if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
        if (typeof localStorage !== 'undefined') return localStorage;
        return null;
    }

    function safeGetItem(key) {
        try {
            const store = getStore();
            return store ? store.getItem(key) : null;
        } catch (_) {
            return null;
        }
    }

    function safeSetItem(key, value) {
        try {
            const store = getStore();
            if (!store) return false;
            store.setItem(key, value);
            return true;
        } catch (_) {
            return false;
        }
    }

    function getTheme() {
        const val = safeGetItem(STORAGE_KEYS.THEME);
        return val === 'light' ? 'light' : 'dark';
    }

    function setTheme(theme) {
        const clean = theme === 'light' ? 'light' : 'dark';
        safeSetItem(STORAGE_KEYS.THEME, clean);
        return clean;
    }

    function resolveSubBreed(main, sub) {
        if (!sub || sub === main) return main;
        if (isRareSubKey && isRareSubKey(sub)) {
            const v = getVariation ? getVariation(main, sub) : null;
            return v ? v.subKey : main;
        }
        return MONSTER_DATA[sub] ? sub : main;
    }

    function loadAppState() {
        const raw = safeGetItem(STORAGE_KEYS.STATE);
        if (!raw) return null;
        try {
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? parsed : null;
        } catch (_) {
            return null;
        }
    }

    function saveAppState(state) {
        if (!state || typeof state !== 'object') return false;
        return safeSetItem(STORAGE_KEYS.STATE, JSON.stringify(state));
    }

    function loadCopilotPrefs() {
        const raw = safeGetItem(STORAGE_KEYS.COPILOT);
        if (!raw) return null;
        try {
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? parsed : null;
        } catch (_) {
            return null;
        }
    }

    function saveCopilotPrefs(prefs) {
        if (!prefs || typeof prefs !== 'object') return false;
        return safeSetItem(STORAGE_KEYS.COPILOT, JSON.stringify(prefs));
    }

    function sanitizeMonster(m) {
        if (!m || typeof m !== 'object') return null;
        if (!MONSTER_DATA[m.main]) return null;
        const sub = resolveSubBreed(m.main, m.sub);
        const v = getVariation ? getVariation(m.main, sub) : null;
        const fallbackBase = v ? v.baseline : MONSTER_DATA[m.main].baseline;
        const rawStats = Array.isArray(m.stats) && m.stats.length === 6 ? m.stats : fallbackBase;
        const stats = rawStats.map(vStat => Math.max(1, Math.min(999, Math.floor(Number(vStat) || 1))));
        const name = (typeof m.name === 'string' && m.name.trim()) ? m.name.trim().slice(0, 24) : m.main;
        const note = typeof m.note === 'string' ? m.note.trim().slice(0, 80) : '';
        const tags = Array.isArray(m.tags)
            ? Array.from(new Set(m.tags.map(t => String(t || '').trim().slice(0, 18)).filter(Boolean))).slice(0, 4)
            : [];

        return {
            id: m.id || `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name,
            main: m.main,
            sub,
            stats,
            note,
            tags,
            createdAt: m.createdAt || new Date().toISOString()
        };
    }

    function getFreezer() {
        const raw = safeGetItem(STORAGE_KEYS.FREEZER);
        if (!raw) return [];
        try {
            const arr = JSON.parse(raw);
            if (!Array.isArray(arr)) return [];
            return arr.map(sanitizeMonster).filter(Boolean);
        } catch (_) {
            return [];
        }
    }

    function saveFreezerList(list) {
        return safeSetItem(STORAGE_KEYS.FREEZER, JSON.stringify(list));
    }

    function saveToFreezer(monster) {
        const clean = sanitizeMonster(monster);
        if (!clean) return null;
        const list = getFreezer();
        list.unshift(clean);
        saveFreezerList(list);
        return clean;
    }

    function updateFreezerMonster(id, patch) {
        if (!id || !patch || typeof patch !== 'object') return null;
        const list = getFreezer();
        const idx = list.findIndex(item => item.id === id);
        if (idx < 0) return null;
        const current = list[idx];
        const merged = sanitizeMonster({
            ...current,
            ...patch,
            id: current.id,
            createdAt: current.createdAt
        });
        if (!merged) return null;
        list[idx] = merged;
        saveFreezerList(list);
        return merged;
    }

    function addManyToFreezer(monsters) {
        if (!Array.isArray(monsters)) return { added: 0, total: getFreezer().length };
        const existing = getFreezer();
        const existingSigs = new Set(existing.map(m => `${m.name}|${m.main}|${m.sub}|${m.stats.join(',')}`));
        let added = 0;

        for (let i = monsters.length - 1; i >= 0; i--) {
            const clean = sanitizeMonster({ ...monsters[i], id: undefined });
            if (!clean) continue;
            const sig = `${clean.name}|${clean.main}|${clean.sub}|${clean.stats.join(',')}`;
            if (!existingSigs.has(sig)) {
                existing.unshift(clean);
                existingSigs.add(sig);
                added++;
            }
        }

        if (added > 0) saveFreezerList(existing);
        return { added, total: existing.length };
    }

    function deleteFromFreezer(id) {
        const list = getFreezer().filter(item => item.id !== id);
        saveFreezerList(list);
        return list;
    }

    function exportFreezerJSON() {
        const list = getFreezer();
        return JSON.stringify({
            app: 'MR2 Breeder',
            version: 3,
            exportedAt: new Date().toISOString(),
            unlockedBreeds: getUnlockedBreeds(),
            monsters: list
        }, null, 2);
    }

    function importFreezerJSON(jsonText) {
        const parsed = JSON.parse(jsonText);
        const items = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.monsters) ? parsed.monsters : null);
        if (!items) {
            throw new Error('Formato de arquivo inválido.');
        }

        const existing = getFreezer();
        const existingSigs = new Set(existing.map(m => `${m.name}|${m.main}|${m.sub}|${m.stats.join(',')}`));
        let added = 0;

        items.forEach(item => {
            const clean = sanitizeMonster({ ...item, id: undefined });
            if (!clean) return;
            const sig = `${clean.name}|${clean.main}|${clean.sub}|${clean.stats.join(',')}`;
            if (!existingSigs.has(sig)) {
                existing.unshift(clean);
                existingSigs.add(sig);
                added++;
            }
        });

        saveFreezerList(existing);

        let unlockedAdded = 0;
        if (parsed && Array.isArray(parsed.unlockedBreeds)) {
            const before = new Set(getUnlockedBreeds());
            const merged = saveUnlockedBreeds([...before, ...parsed.unlockedBreeds]);
            unlockedAdded = Math.max(0, merged.length - before.size);
        }

        return { added, total: existing.length, unlockedAdded };
    }

    // ==================== PROGRESSO DE RAÇAS DESBLOQUEADAS ====================

    function normalizeUnlockedList(arr) {
        const set = new Set(STARTER_BREEDS || []);
        if (Array.isArray(arr)) {
            arr.forEach(b => {
                if (MONSTER_DATA[b]) set.add(b);
            });
        }
        return (BREED_LIST || Object.keys(MONSTER_DATA).sort()).filter(b => set.has(b));
    }

    function getUnlockedBreeds() {
        const raw = safeGetItem(STORAGE_KEYS.UNLOCKED);
        if (!raw) return normalizeUnlockedList([]);
        try {
            const parsed = JSON.parse(raw);
            return normalizeUnlockedList(parsed);
        } catch (_) {
            return normalizeUnlockedList([]);
        }
    }

    function saveUnlockedBreeds(arr) {
        const clean = normalizeUnlockedList(arr);
        safeSetItem(STORAGE_KEYS.UNLOCKED, JSON.stringify(clean));
        return clean;
    }

    function isBreedUnlocked(breed) {
        if (!MONSTER_DATA[breed]) return false;
        if (MONSTER_DATA[breed].starter) return true;
        return getUnlockedBreeds().includes(breed);
    }

    function toggleUnlockedBreed(breed) {
        if (!MONSTER_DATA[breed]) return { unlocked: false, list: getUnlockedBreeds() };
        if (MONSTER_DATA[breed].starter) {
            return { unlocked: true, list: getUnlockedBreeds() };
        }
        const current = new Set(getUnlockedBreeds());
        let unlocked;
        if (current.has(breed)) {
            current.delete(breed);
            unlocked = false;
        } else {
            current.add(breed);
            unlocked = true;
        }
        const list = saveUnlockedBreeds(Array.from(current));
        return { unlocked, list };
    }

    function resetUnlockedBreeds() {
        return saveUnlockedBreeds([]);
    }

    // ==================== HASH COMPARTILHÁVEL ====================

    function toBase64Url(str) {
        const bytes = new TextEncoder().encode(str);
        let bin = '';
        bytes.forEach(b => { bin += String.fromCharCode(b); });
        return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    function fromBase64Url(b64) {
        const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
        const bin = atob(padded);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) {
            bytes[i] = bin.charCodeAt(i);
        }
        return new TextDecoder().decode(bytes);
    }

    function encodeComboToHash(state) {
        const payload = {
            v: 2,
            p1: {
                n: (state.p1.name || '').slice(0, 24),
                m: state.p1.main,
                s: state.p1.sub,
                st: state.p1.stats
            },
            p2: {
                n: (state.p2.name || '').slice(0, 24),
                m: state.p2.main,
                s: state.p2.sub,
                st: state.p2.stats
            },
            it: state.seasoning || '',
            gp: Boolean(state.goldenPeach),
            sp: Boolean(state.silverPeach)
        };
        return `#combo=${toBase64Url(JSON.stringify(payload))}`;
    }

    function decodeComboFromHash(hashStr) {
        if (!hashStr || !hashStr.startsWith('#combo=')) return null;
        try {
            const encoded = hashStr.slice('#combo='.length);
            const data = JSON.parse(fromBase64Url(encoded));
            if (!data || !data.p1 || !data.p2) return null;
            if (!MONSTER_DATA[data.p1.m] || !MONSTER_DATA[data.p2.m]) return null;

            const cleanStats = arr => (Array.isArray(arr) && arr.length === 6)
                ? arr.map(v => Math.max(1, Math.min(999, Math.floor(Number(v) || 1))))
                : null;

            const s1 = cleanStats(data.p1.st);
            const s2 = cleanStats(data.p2.st);
            if (!s1 || !s2) return null;

            return {
                p1: {
                    name: typeof data.p1.n === 'string' ? data.p1.n : '',
                    main: data.p1.m,
                    sub: resolveSubBreed(data.p1.m, data.p1.s),
                    stats: s1
                },
                p2: {
                    name: typeof data.p2.n === 'string' ? data.p2.n : '',
                    main: data.p2.m,
                    sub: resolveSubBreed(data.p2.m, data.p2.s),
                    stats: s2
                },
                seasoning: typeof data.it === 'string' ? data.it : '',
                goldenPeach: Boolean(data.gp),
                silverPeach: Boolean(data.sp)
            };
        } catch (_) {
            return null;
        }
    }

    const STORAGE_EXPORTS = {
        STORAGE_KEYS,
        getTheme,
        setTheme,
        loadAppState,
        saveAppState,
        loadCopilotPrefs,
        saveCopilotPrefs,
        getFreezer,
        saveToFreezer,
        updateFreezerMonster,
        addManyToFreezer,
        deleteFromFreezer,
        exportFreezerJSON,
        importFreezerJSON,
        getUnlockedBreeds,
        saveUnlockedBreeds,
        isBreedUnlocked,
        toggleUnlockedBreed,
        resetUnlockedBreeds,
        encodeComboToHash,
        decodeComboFromHash
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = STORAGE_EXPORTS;
    }
    if (root) {
        Object.assign(root, STORAGE_EXPORTS);
    }
})(typeof window !== 'undefined' ? window : globalThis);
