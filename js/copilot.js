// js/copilot.js — Motor Inteligente Nao-Linear do Copiloto MR2 DX (100% Client-Side)
(function (root) {
    'use strict';

    const dataRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./data.js')
        : root;
    const varRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./variations_data.js')
        : root;
    const breedRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./breeding.js')
        : root;

    const { STAT_ABBR, STAT_NAMES, GAIN_TO_GRADE, GAIN_TO_MULT, MONSTER_DATA } = dataRef;
    const STAT_GAIN_MULT = GAIN_TO_MULT || { 0: 0.0, 1: 0.0, 2: 0.5, 3: 1.0, 4: 1.5, 5: 2.0 };
    const { getVariation } = varRef;
    const { calc_adjusted, get_baseline_order, count_matches, get_combined_gains, normalizeParentSub } = breedRef;

    const LIFE_STAGE_MULTIPLIERS = {
        0: 0.30,
        1: 0.50,
        2: 0.70,
        3: 0.85,
        4: 1.00,
        5: 0.90,
        6: 0.80,
        7: 0.65,
        8: 0.45,
        9: 0.25
    };

    const LIFE_STAGE_SHORT_FOCUS = {
        0: 'Adaptar',
        1: 'Errantry',
        2: 'Errantry',
        3: 'Limpar LI',
        4: 'Auge + Peach',
        5: 'Push Final',
        6: 'Torneios',
        7: 'Torneios',
        8: 'Congelar',
        9: 'Congelar'
    };

    const LIFE_STAGE_SHORT_LABELS = {
        0: 'Bebe',
        1: 'Crianca',
        2: 'Adolesc.',
        3: 'Pre-Prime',
        4: 'Prime',
        5: 'Sub-Prime',
        6: 'Veterano',
        7: 'Idoso',
        8: 'Velhice',
        9: 'Crepusculo'
    };

    const LIFE_STAGES = [
        { id: 0, key: 'Baby', label: 'Bebe', phase: 'early', desc: 'Inicio da vida; ganhos baixos, otimo para adaptar rotina.' },
        { id: 1, key: 'Child', label: 'Crianca', phase: 'early', desc: 'Fase inicial; bom momento para Errantries de tecnicas basicas.' },
        { id: 2, key: 'Adolescent', label: 'Adolescente', phase: 'early', desc: 'Ultima janela tranquila para Errantries antes do Prime.' },
        { id: 3, key: 'LateAdolescent', label: 'Pre-Prime', phase: 'pre_prime', desc: 'Quase no auge; economize fadiga/vida para entrar limpo no Prime.' },
        { id: 4, key: 'Prime', label: 'Prime (Auge)', phase: 'prime', desc: 'Pico absoluto de ganhos! Evite Errantry e priorize treino continuo.' },
        { id: 5, key: 'SubPrime', label: 'Sub-Prime', phase: 'prime', desc: 'Ainda com ganhos excelentes; aproveite antes do declinio.' },
        { id: 6, key: 'Elder', label: 'Veterano', phase: 'decline', desc: 'Ganhos comecando a cair; bom momento para torneios ou Silver Peach.' },
        { id: 7, key: 'LateElder', label: 'Idoso', phase: 'decline', desc: 'Rendimento reduzido; feche torneios pendentes ou prepare cruza.' },
        { id: 8, key: 'OldAge', label: 'Velhice', phase: 'decline', desc: 'Risco alto de falha nos treinos; hora ideal de congelar ou aposentar.' },
        { id: 9, key: 'Twilight', label: 'Crepusculo', phase: 'decline', desc: 'Reta final de vida; congele para heranca se ainda nao fez.' }
    ];

    const LIFE_TYPES = [
        { id: 0, key: 'Normal', label: 'Normal', note: 'Prime equilibrado no meio da vida.' },
        { id: 1, key: 'Precocious', label: 'Precoce', note: 'Atinge o Prime cedo; Golden Peach rende muito logo no inicio.' },
        { id: 2, key: 'LateBloom', label: 'Tardio', note: 'Demora para entrar no Prime, mas explode na segunda metade.' },
        { id: 3, key: 'Sustainable', label: 'Sustentado', note: 'Prime longo e estavel por varias semanas.' },
        { id: 4, key: 'Prodigy', label: 'Prodigio', note: 'Crescimento forte e acelerado.' }
    ];

    const MR2_MONTHS = ['Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez', 'Jan', 'Fev', 'Mar'];

    // Limites acumulados de vida consumida (elapsedRatio = (initialLifespan - lifespan) / initialLifespan)
    const LIFE_STAGE_THRESHOLDS = {
        0: [0.10, 0.20, 0.30, 0.40, 0.55, 0.70, 0.80, 0.90, 0.95, 1.01], // Normal
        1: [0.05, 0.10, 0.15, 0.25, 0.45, 0.60, 0.75, 0.85, 0.95, 1.01], // Precocious
        2: [0.10, 0.25, 0.40, 0.55, 0.70, 0.80, 0.85, 0.90, 0.95, 1.01], // LateBloom
        3: [0.05, 0.15, 0.25, 0.40, 0.65, 0.80, 0.85, 0.90, 0.95, 1.01], // Sustainable
        4: [0.05, 0.10, 0.20, 0.30, 0.55, 0.70, 0.80, 0.90, 0.95, 1.01]  // Prodigy
    };

    // Tabelas de ganho base MR2 por estagio (0..9) x grau (0=E .. 4=A)
    const LIGHT_GAIN_TABLE = {
        0: [[1, 3], [1, 3], [1, 4], [2, 5], [3, 6]],
        1: [[1, 4], [2, 5], [3, 6], [4, 7], [6, 9]],
        2: [[2, 5], [3, 6], [5, 8], [7, 10], [9, 12]],
        3: [[2, 5], [4, 7], [6, 9], [8, 11], [11, 14]],
        4: [[4, 7], [6, 9], [8, 11], [11, 14], [13, 16]],
        5: [[3, 6], [5, 8], [7, 10], [10, 13], [12, 15]],
        6: [[2, 5], [4, 7], [6, 9], [8, 11], [11, 14]],
        7: [[2, 5], [3, 6], [5, 8], [7, 10], [9, 12]],
        8: [[1, 4], [2, 5], [3, 6], [4, 7], [6, 9]],
        9: [[1, 3], [1, 3], [1, 4], [2, 5], [3, 6]]
    };

    const HARD_PRIMARY_GAIN_TABLE = {
        0: [[2, 4], [2, 5], [3, 6], [4, 7], [5, 9]],
        1: [[2, 5], [3, 7], [5, 9], [6, 11], [9, 13]],
        2: [[3, 7], [5, 9], [7, 11], [10, 14], [13, 17]],
        3: [[4, 8], [6, 10], [9, 13], [12, 16], [15, 19]],
        4: [[6, 10], [9, 13], [12, 16], [15, 19], [18, 22]],
        5: [[5, 9], [8, 12], [11, 15], [14, 18], [16, 20]],
        6: [[4, 8], [6, 10], [9, 13], [12, 16], [15, 19]],
        7: [[3, 7], [5, 9], [7, 11], [10, 14], [13, 17]],
        8: [[2, 5], [3, 7], [5, 9], [6, 11], [9, 13]],
        9: [[2, 4], [2, 5], [3, 6], [4, 7], [5, 9]]
    };

    const RANKS = ['E', 'D', 'C', 'B', 'A', 'S'];

    const DRILLS = [
        { id: 'Run', name: 'Run', type: 'light', primary: 0, secondary: null, penalty: null, fatigue: 10, stress: 5, motivKey: 'Run' },
        { id: 'Domino', name: 'Domino', type: 'light', primary: 1, secondary: null, penalty: null, fatigue: 10, stress: 5, motivKey: 'Domino' },
        { id: 'Study', name: 'Study', type: 'light', primary: 2, secondary: null, penalty: null, fatigue: 10, stress: 5, motivKey: 'Study' },
        { id: 'Shoot', name: 'Shoot', type: 'light', primary: 3, secondary: null, penalty: null, fatigue: 10, stress: 5, motivKey: 'Shoot' },
        { id: 'Dodge', name: 'Dodge', type: 'light', primary: 4, secondary: null, penalty: null, fatigue: 10, stress: 5, motivKey: 'Dodge' },
        { id: 'Endure', name: 'Endure', type: 'light', primary: 5, secondary: null, penalty: null, fatigue: 10, stress: 5, motivKey: 'Endure' },
        { id: 'Pull', name: 'Pull', type: 'hard', primary: 1, secondary: 0, penalty: 4, fatigue: 15, stress: 12, motivKey: 'Pull' },
        { id: 'Meditate', name: 'Meditate', type: 'hard', primary: 2, secondary: 3, penalty: 5, fatigue: 15, stress: 12, motivKey: 'Meditate' },
        { id: 'Leap', name: 'Leap', type: 'hard', primary: 4, secondary: 2, penalty: 1, fatigue: 15, stress: 12, motivKey: 'Leap' },
        { id: 'Swim', name: 'Swim', type: 'hard', primary: 5, secondary: 0, penalty: 2, fatigue: 15, stress: 12, motivKey: 'Swim', swimBug: true }
    ];

    const STAT_CAP = 999;
    const STAT_NEAR_CAP = 985;

    const BUILD_FOCUSES = [
        { id: 'auto', label: 'Auto (Genetica)', desc: 'Segue os melhores ganhos naturais A/B do monstro.' },
        { id: 'early_farm', label: 'Early Farm (Torneios)', desc: 'Sobe ataque principal + SKI rapido para varrer torneios E/D/C.' },
        { id: 'physical', label: 'Fisico (POW + SKI)', desc: 'Foco em dano fisico (POW), precisao (SKI) e suporte LIF/SPD.' },
        { id: 'magic', label: 'Magico (INT + SKI)', desc: 'Foco em dano magico (INT), precisao (SKI) e SPD/LIF.' },
        { id: 'speed', label: 'Veloz (SPD + SKI)', desc: 'Foco em esquiva (SPD), acerto (SKI) e melhor ataque.' },
        { id: 'tank', label: 'Tanque (LIF + DEF)', desc: 'Foco em resistencia (LIF + DEF) e ataque principal.' },
        { id: 'custom', label: 'Foco Manual (1-2 Stats)', desc: 'Concentra treinos nos 1 ou 2 atributos escolhidos por voce.' },
        { id: 'breeding', label: 'Alinhar Cruza (6/6)', desc: 'Alinha a ordem genetica para heranca maxima na cruza.' }
    ];

    // Precos e efeitos oficiais da loja (Tia Verde) no MR2 / MR2 DX
    const ITEM_CATALOG = {
        0: { id: 0, name: 'Potato', cost: 10, role: 'monthly', stressDelta: 4, fatigueDelta: 0, formDelta: -1, label: 'Potato' },
        1: { id: 1, name: 'Fish', cost: 100, role: 'monthly', stressDelta: -3, fatigueDelta: 0, formDelta: 2, label: 'Fish' },
        2: { id: 2, name: 'Meat', cost: 300, role: 'monthly', stressDelta: -6, fatigueDelta: 0, formDelta: 6, label: 'Meat' },
        3: { id: 3, name: 'Milk', cost: 50, role: 'monthly', stressDelta: -2, fatigueDelta: 0, formDelta: 1, label: 'Milk' },
        4: { id: 4, name: 'Cup Jelly', cost: 150, role: 'monthly', stressDelta: -5, fatigueDelta: 0, formDelta: -3, label: 'Cup Jelly' },
        5: { id: 5, name: 'Tablets', cost: 500, role: 'monthly', stressDelta: -13, fatigueDelta: 0, formDelta: 3, label: 'Tablets' },
        6: { id: 6, name: 'Sculpture', cost: 300, role: 'special', label: 'Sculpture' },
        7: { id: 7, name: "Gemini's Pot", cost: 0, role: 'passive', monthlyStressReduction: 1, label: "Gemini's Pot" },
        8: { id: 8, name: 'Lump of Ice', cost: 0, role: 'passive', restFatigueBonus: 8, restStressBonus: 1, label: 'Lump of Ice' },
        9: { id: 9, name: 'Fire Stone', cost: 0, role: 'passive', restFatigueBonus: 8, restStressBonus: 1, label: 'Fire Stone' },
        14: { id: 14, name: 'Mango', cost: 500, role: 'food', label: 'Mango' },
        15: { id: 15, name: 'Candy', cost: 50, role: 'food', label: 'Candy' },
        16: { id: 16, name: 'Smoked Snake', cost: 150, role: 'food', label: 'Smoked Snake' },
        17: { id: 17, name: 'Apple Cake', cost: 200, role: 'food', label: 'Apple Cake' },
        18: { id: 18, name: 'Mint Leaf', cost: 200, role: 'stress', stressMult: 0.5, formDelta: -5, fatigueDelta: 0, label: 'Mint Leaf' },
        19: { id: 19, name: 'Powder', cost: 100, role: 'special', label: 'Powder' },
        20: { id: 20, name: 'Sweet Jelly', cost: 150, role: 'food', label: 'Sweet Jelly' },
        21: { id: 21, name: 'Sour Jelly', cost: 150, role: 'food', label: 'Sour Jelly' },
        22: { id: 22, name: "Crab's Claw", cost: 300, role: 'special', label: "Crab's Claw" },
        23: { id: 23, name: 'Nuts Oil', cost: 200, role: 'fatigue', stressDelta: 0, fatigueDelta: -28, label: 'Nuts Oil' },
        25: { id: 25, name: 'Star Prune', cost: 300, role: 'special', label: 'Star Prune' },
        26: { id: 26, name: 'Golden Peach', cost: 0, role: 'peach', lifespanBonus: 50, label: 'Golden Peach' },
        27: { id: 27, name: 'Silver Peach', cost: 0, role: 'peach', lifespanBonus: 25, label: 'Silver Peach' },
        30: { id: 30, name: 'Magic Banana', cost: 150, role: 'special', label: 'Magic Banana' },
        130: { id: 130, name: 'None', cost: 0, role: 'none', label: 'Nenhum' },
        255: { id: 255, name: 'None', cost: 0, role: 'none', label: 'Nenhum' }
    };

    function calcLifeStageFromLifespan(lifespan, initialLifespan, lifeType = 0) {
        const init = Math.max(1, Number(initialLifespan) || 300);
        const rem = Math.max(0, Number(lifespan) || 0);
        const elapsedRatio = Math.max(0, Math.min(1, (init - rem) / init));
        const thresholds = LIFE_STAGE_THRESHOLDS[lifeType] || LIFE_STAGE_THRESHOLDS[0];
        let stage = 9;
        for (let i = 0; i < thresholds.length; i++) {
            if (thresholds[i] > elapsedRatio) {
                stage = i;
                break;
            }
        }
        const weeksToNextStage = stage < 9
            ? Math.max(1, Math.ceil(rem - init * (1 - thresholds[stage])))
            : rem;
        return {
            stage,
            stageInfo: LIFE_STAGES[stage] || LIFE_STAGES[4],
            elapsedPct: Math.round(elapsedRatio * 100),
            weeksToNextStage
        };
    }

    function calcLifespanIndex(fatigue, stress) {
        const f = Math.max(0, Math.floor(Number(fatigue) || 0));
        const s = Math.max(0, Math.floor(Number(stress) || 0));
        const li = (s * 2) + f;
        const extraWeeksLost = li < 70 ? 0 : Math.min(7, Math.floor((li - 70) / 35) + 1);
        let zone = 'safe';
        let zoneLabel = 'Zona Segura';
        if (li >= 70) {
            zone = 'critical';
            zoneLabel = 'Perda de Vida';
        } else if (li >= 65) {
            zone = 'danger';
            zoneLabel = 'No Limite';
        } else if (li >= 45) {
            zone = 'caution';
            zoneLabel = 'Atencao';
        }
        return { li, fatigue: f, stress: s, extraWeeksLost, zone, zoneLabel };
    }

    function normalizeSnapshot(rawInput) {
        if (!rawInput || typeof rawInput !== 'object') return null;

        const m = rawInput.monster ? rawInput.monster : rawInput;
        const g = rawInput.game ? rawInput.game : {};

        if (!m || !MONSTER_DATA[m.main]) return null;

        const sub = normalizeParentSub ? normalizeParentSub(m.main, m.sub) : (m.sub || m.main);
        const variation = getVariation ? getVariation(m.main, sub) : null;
        const fallbackGains = get_combined_gains ? get_combined_gains(m.main, sub) : MONSTER_DATA[m.main].gains.slice();
        const rawStats = Array.isArray(m.stats) && m.stats.length === 6
            ? m.stats.map(v => Math.max(1, Math.min(999, Math.floor(Number(v) || 1))))
            : (variation ? variation.baseline.slice() : MONSTER_DATA[m.main].baseline.slice());

        const growthRates = Array.isArray(m.growthRates) && m.growthRates.length === 6
            ? m.growthRates.map(v => Math.max(1, Math.min(5, Math.floor(Number(v) || 1))))
            : fallbackGains;

        const inventory = Array.isArray(g.inventory) ? g.inventory : (Array.isArray(m.inventory) ? m.inventory : []);
        const invCounts = new Map();
        inventory.forEach(item => {
            const id = Number(item?.id ?? item);
            if (Number.isFinite(id) && id > 0 && id !== 130 && id !== 255) {
                invCounts.set(id, (invCounts.get(id) || 0) + 1);
            }
        });
        const invIds = new Set(invCounts.keys());
        const geminiPotsCount = invCounts.get(7) || 0;
        const hasLumpOfIce = invIds.has(8);
        const hasFireStone = invIds.has(9);
        const source = rawInput.source || m.source || 'manual';
        const isSaveSource = source === 'save_watch' || source === 'save_file';
        const hasGameMoney = Number.isFinite(Number(g.money ?? m.money)) && !isSaveSource;
        const inventoryKnown = !isSaveSource;

        const lifeStage = Math.max(0, Math.min(9, Math.floor(Number(m.lifeStage ?? 4) || 0)));
        const lifeType = Math.max(0, Math.min(4, Math.floor(Number(m.lifeType ?? (variation ? variation.growthId - 1 : 0)) || 0)));
        const rank = Math.max(0, Math.min(5, Math.floor(Number(m.rank ?? 0) || 0)));

        return {
            source,
            name: String(m.name || m.main).slice(0, 24),
            main: m.main,
            sub,
            variationName: variation ? variation.name : m.main,
            isRareSub: Boolean(m.isRareSub || (variation && variation.isRare)),
            age: Math.max(0, Math.floor(Number(m.age ?? 0) || 0)),
            stats: rawStats,
            lifespan: Math.max(0, Math.floor(Number(m.lifespan ?? (variation ? variation.lifespan : 300)) || 0)),
            initialLifespan: Math.max(1, Math.floor(Number(m.initialLifespan ?? (variation ? variation.lifespan : 300)) || 300)),
            fatigue: Math.max(0, Math.floor(Number(m.fatigue ?? 0) || 0)),
            stress: Math.floor(Number(m.stress ?? 0) || 0),
            fame: Math.max(0, Math.floor(Number(m.fame ?? 0) || 0)),
            natureMod: Math.floor(Number(m.natureMod ?? 0) || 0),
            form: Math.floor(Number(m.form ?? 0) || 0),
            loyalSpoil: Math.max(0, Math.floor(Number(m.loyalSpoil ?? 50) || 0)),
            loyalFear: Math.max(0, Math.floor(Number(m.loyalFear ?? 30) || 0)),
            growthRates,
            trainBoost: Math.max(0, Math.floor(Number(m.trainBoost ?? 0) || 0)),
            usedPeachGold: Boolean(m.usedPeachGold),
            usedPeachSilver: Boolean(m.usedPeachSilver),
            itemUsed: Boolean(m.itemUsed),
            itemLike: Number.isFinite(Number(m.itemLike)) ? Number(m.itemLike) : 130,
            itemDislike: Number.isFinite(Number(m.itemDislike)) ? Number(m.itemDislike) : 130,
            motivation: (m.motivation && typeof m.motivation === 'object') ? m.motivation : {},
            rank,
            rankLabel: RANKS[rank] || 'E',
            lifeStage,
            lifeStageInfo: LIFE_STAGES[lifeStage] || LIFE_STAGES[4],
            lifeType,
            lifeTypeInfo: LIFE_TYPES[lifeType] || LIFE_TYPES[0],
            money: Number.isFinite(Number(g.money ?? m.money)) ? Math.max(0, Math.floor(Number(g.money ?? m.money))) : 5000,
            moneyKnown: hasGameMoney,
            inventoryKnown,
            week: g.week ?? null,
            inventory,
            invCounts,
            invIds,
            geminiPotsCount,
            hasLumpOfIce,
            hasFireStone,
            unlockedBreeds: Array.isArray(g.unlockedBreeds) ? g.unlockedBreeds : []
        };
    }

    function applyWeeklyItemPreDrill(state, itemId) {
        let f = Math.max(0, Number(state.fatigue) || 0);
        let s = Math.max(0, Number(state.stress) || 0);
        const rawId = Number(itemId) || 0;
        const isWeeklyConsumable = rawId === 23 || rawId === 18;
        const effItem = (state.itemUsed || !isWeeklyConsumable) ? 0 : rawId;

        if (effItem === 23) {
            f = Math.max(0, f - 28);
            // Bonus oficial MR2: Arrow Head, Henger e Durahan reduzem 20% do estresse com Nuts Oil
            const nutsOilBonusBreeds = new Set(['Arrow Head', 'Henger', 'Durahan']);
            if (nutsOilBonusBreeds.has(state.main) || nutsOilBonusBreeds.has(state.sub)) {
                s = Math.floor(s * 0.8);
            }
        } else if (effItem === 18) {
            s = Math.floor(s * 0.5);
        }

        if (effItem > 0 && state.itemDislike === effItem) {
            s += 20;
        }

        return { effItem, fatigue: f, stress: s };
    }

    function getPassiveRestBonus(state) {
        const hasIce = Boolean(state.hasLumpOfIce || state.invIds?.has(8));
        const hasFire = Boolean(state.hasFireStone || state.invIds?.has(9));
        if (!hasIce && !hasFire) return { fatigueBonus: 0, stressBonus: 0 };

        const hasWeek = state.week !== null && state.week !== undefined && state.week !== '' && Number.isFinite(Number(state.week));
        if (!hasWeek) {
            return { fatigueBonus: 5, stressBonus: 1 };
        }
        const monthIndex = Math.floor(Number(state.week) / 4) % 12;
        const iceActive = hasIce && (monthIndex === 1 || monthIndex === 2 || monthIndex === 3); // Mai, Jun, Jul
        const fireActive = hasFire && (monthIndex === 8 || monthIndex === 9 || monthIndex === 10); // Dez, Jan, Fev
        if (iceActive || fireActive) {
            return { fatigueBonus: 8, stressBonus: 1 };
        }
        return { fatigueBonus: 0, stressBonus: 0 };
    }

    function simulateActionOutcome(state, itemId, actionType) {
        const pre = applyWeeklyItemPreDrill(state, itemId);
        let f = pre.fatigue;
        let s = pre.stress;
        const hasWeek = state.week !== null && state.week !== undefined && state.week !== '' && Number.isFinite(Number(state.week));
        const isMonthRollover = hasWeek && (Math.floor(Number(state.week)) % 4 === 3);
        const monthlyPotRed = isMonthRollover ? Math.min(10, state.geminiPotsCount || 0) : 0;
        const effItem = pre.effItem;

        if (actionType === 'hard') {
            f += 15;
            s = Math.max(0, s + 12 - monthlyPotRed);
        } else if (actionType === 'light') {
            f += 10;
            s = Math.max(0, s + 5 - monthlyPotRed);
        } else if (actionType === 'rest') {
            const restBonus = getPassiveRestBonus(state);
            f = Math.max(0, f - (35 + restBonus.fatigueBonus));
            s = Math.max(0, s - (8 + restBonus.stressBonus) - monthlyPotRed);
        } else if (actionType === 'errantry') {
            f += 45;
            s = Math.max(0, s + 20 - monthlyPotRed);
        } else if (actionType === 'tournament') {
            f += 37;
            s = Math.max(0, s - 50 - monthlyPotRed);
        }

        const idxInfo = calcLifespanIndex(f, s);
        return {
            itemId: effItem,
            itemName: effItem > 0 ? (ITEM_CATALOG[effItem]?.label || `Item #${effItem}`) : 'Nenhum',
            actionType,
            fatigue: f,
            stress: s,
            li: idxInfo.li,
            extraWeeksLost: idxInfo.extraWeeksLost,
            zone: idxInfo.zone,
            zoneLabel: idxInfo.zoneLabel
        };
    }

    function calcFailAndCheat(f, s, drill, state, loyalty) {
        const motiv = Number(state.motivation?.[drill.motivKey] ?? 50);
        const lifeStage = Math.max(0, Math.min(9, Math.floor(Number(state.lifeStage ?? 4) || 0)));

        let fail = drill.type === 'hard' ? 6 : 2;
        fail += f <= 25 ? 0 : (f <= 45 ? (f - 25) * 0.45 : (f <= 70 ? 9 + (f - 45) * 1.1 : 36.5 + (f - 70) * 1.4));
        fail += s <= 20 ? 0 : (s <= 45 ? (s - 20) * 0.5 : 12.5 + (s - 45) * 0.9);
        fail += loyalty >= 85 ? -3 : (loyalty >= 50 ? (85 - loyalty) * 0.25 : 9 + (50 - loyalty) * 0.45);
        fail += motiv < 40 ? (40 - motiv) * 0.25 : (motiv >= 70 ? -(motiv - 70) * 0.15 : 0);
        fail += lifeStage === 9 ? 14 : (lifeStage === 8 ? 6 : (lifeStage === 0 ? 3 : 0));
        fail += (state.form <= -30 || state.form >= 35) ? 4 : 0;
        const failPct = Math.max(0, Math.min(95, Math.round(fail)));

        let cheatPct = 0;
        if (loyalty < 90) {
            const spoilGap = Math.max(0, (state.loyalSpoil || 0) - (state.loyalFear || 0) - 20);
            const cheatRaw = (
                Math.max(0, (90 - loyalty) * 0.2)
                + spoilGap * 0.28
                + (motiv < 35 ? (35 - motiv) * 0.15 : 0)
                + ((state.natureMod || 0) < -30 ? 3 : 0)
            ) * (drill.type === 'hard' ? 1.2 : 1.0);
            cheatPct = Math.max(0, Math.min(45, Math.round(cheatRaw)));
        }
        if (failPct + cheatPct > 95) {
            cheatPct = Math.max(0, 95 - failPct);
        }

        const greatRaw = 5
            + Math.max(0, (motiv - 50) * 0.35)
            + Math.max(0, (loyalty - 50) * 0.22)
            - f * 0.22
            - s * 0.25
            + ((lifeStage === 4 || lifeStage === 5) ? 4 : 0);
        const greatPct = Math.max(0, Math.min(45, 100 - failPct - cheatPct, Math.round(greatRaw)));
        const successPct = Math.max(0, 100 - failPct - cheatPct - greatPct);
        const totalRiskPct = Math.min(95, failPct + cheatPct);
        const riskLevel = totalRiskPct >= 25 ? 'high' : (totalRiskPct >= 11 ? 'medium' : 'low');

        return { failPct, cheatPct, greatPct, successPct, totalRiskPct, riskLevel, motiv };
    }

    function estimateDrillOutcome(state, drill, options = {}) {
        const drillObj = typeof drill === 'string' ? DRILLS.find(d => d.id === drill) : drill;
        if (!drillObj || !state) return null;

        const spoilerMode = options.spoilerMode === 'minmax' ? 'minmax' : 'trainer';
        const itemId = Number(options.itemId) || 0;
        const lifeStage = Math.max(0, Math.min(9, Math.floor(Number(state.lifeStage ?? 4) || 0)));
        const stageInfo = LIFE_STAGES[lifeStage] || LIFE_STAGES[4];
        const loyalty = Math.max(0, Math.min(100, Math.floor(((state.loyalSpoil || 0) + (state.loyalFear || 0)) / 2)));

        const pGainRate = state.growthRates[drillObj.primary] || 1;
        const sGainRate = drillObj.secondary !== null ? (state.growthRates[drillObj.secondary] || 1) : 0;
        const effectivePrimaryGain = drillObj.swimBug ? (state.growthRates[0] || 1) : pGainRate;
        const effectiveSecondaryGain = drillObj.swimBug ? (state.growthRates[5] || 1) : sGainRate;

        const table = drillObj.type === 'hard' ? HARD_PRIMARY_GAIN_TABLE : LIGHT_GAIN_TABLE;
        const [baseMin, baseMax] = table[lifeStage][Math.max(0, Math.min(4, effectivePrimaryGain - 1))];
        const loyalBonusMax = loyalty >= 75 ? 1 : 0;
        const boostMin = (state.trainBoost || 0) > 0 ? 1 : 0;
        const boostMax = (state.trainBoost || 0) > 0 ? 2 : 0;

        const min = baseMin + boostMin;
        const max = baseMax + boostMax + loyalBonusMax;
        const greatMin = Math.round(min * 1.45);
        const greatMax = Math.round(max * 1.5);

        const room = Math.max(0, STAT_CAP - (state.stats[drillObj.primary] || 1));
        const effectiveMin = Math.min(room, min);
        const effectiveMax = Math.min(room, max);
        const willCap = room > 0 && max >= room;
        const isCapped = room === 0;

        let secondaryGain = null;
        if (drillObj.secondary !== null) {
            const secRaw = LIGHT_GAIN_TABLE[lifeStage][Math.max(0, Math.min(4, effectiveSecondaryGain - 1))];
            const secMin = Math.max(1, Math.round(secRaw[0] * 0.35));
            const secMax = Math.max(secMin + 1, Math.round(secRaw[1] * 0.45));
            const secRoom = Math.max(0, STAT_CAP - (state.stats[drillObj.secondary] || 1));
            secondaryGain = {
                statIndex: drillObj.secondary,
                statAbbr: STAT_ABBR[drillObj.secondary],
                grade: GAIN_TO_GRADE[effectiveSecondaryGain] || 'C',
                min: secMin,
                max: secMax,
                effectiveMin: Math.min(secRoom, secMin),
                effectiveMax: Math.min(secRoom, secMax),
                isCapped: secRoom === 0
            };
        }

        const penaltyDrop = drillObj.penalty !== null
            ? { min: 2, max: 5, statIndex: drillObj.penalty, statAbbr: STAT_ABBR[drillObj.penalty] }
            : null;

        const pre = applyWeeklyItemPreDrill(state, itemId);
        const baselinePre = applyWeeklyItemPreDrill(state, 0);
        const probs = calcFailAndCheat(pre.fatigue, pre.stress, drillObj, state, loyalty);
        const baselineProbs = calcFailAndCheat(baselinePre.fatigue, baselinePre.stress, drillObj, state, loyalty);
        const itemFailDelta = probs.failPct - baselineProbs.failPct;

        const reasons = [];
        const gradeLabel = GAIN_TO_GRADE[effectivePrimaryGain] || 'C';
        if (lifeStage === 4 || lifeStage === 5) {
            reasons.push({ impact: 'pos', label: `Fase ${stageInfo.label}`, detail: 'Multiplicador maximo de ganho semanal.' });
        } else if (lifeStage >= 6) {
            reasons.push({ impact: 'neg', label: `Fase ${stageInfo.label}`, detail: 'Ganhos naturais reduzidos pelo declinio.' });
        } else {
            reasons.push({ impact: 'neutral', label: `Fase ${stageInfo.label}`, detail: 'Ganhos ainda subindo ate chegar no Prime.' });
        }

        if (effectivePrimaryGain >= 4) {
            reasons.push({ impact: 'pos', label: `Potencial ${gradeLabel} em ${STAT_ABBR[drillObj.primary]}`, detail: 'Aptidao genetica alta multiplica o ganho.' });
        } else if (effectivePrimaryGain <= 2) {
            reasons.push({ impact: 'neg', label: `Potencial ${gradeLabel} em ${STAT_ABBR[drillObj.primary]}`, detail: 'Aptidao baixa limita os pontos por semana.' });
        }

        if (drillObj.swimBug) {
            reasons.push({
                impact: effectivePrimaryGain >= 4 ? 'pos' : 'neutral',
                label: 'Regra Swim (LIF -> DEF)',
                detail: `No MR2, Swim usa o grau de LIF (${gradeLabel}) para calcular DEF.`
            });
        }

        if (isCapped) {
            reasons.push({ impact: 'neg', label: 'Stat ja em 999', detail: `${STAT_ABBR[drillObj.primary]} atingiu o teto e nao sobe mais.` });
        } else if (willCap) {
            reasons.push({ impact: 'neutral', label: 'Perto do teto 999', detail: `Faltam apenas ${room} pts para travar em 999.` });
        }

        if (pre.fatigue > 25 || pre.stress > 20) {
            reasons.push({
                impact: 'neg',
                label: pre.fatigue > 45 || pre.stress > 35 ? 'Cansaco / tensao altos' : 'Cansaco acumulado',
                detail: spoilerMode === 'minmax'
                    ? `Pre-treino: Fadiga ${pre.fatigue}, Estresse ${pre.stress} elevam falha para ${probs.failPct}%.`
                    : 'Fadiga ou tensao acumuladas aumentam a chance de erro no treino.'
            });
        } else {
            reasons.push({
                impact: 'pos',
                label: 'Energia limpa',
                detail: spoilerMode === 'minmax'
                    ? `Pre-treino: Fadiga ${pre.fatigue}, Estresse ${pre.stress} mantem risco baixo.`
                    : 'Monstro descansado garante boa execucao e menos falhas.'
            });
        }

        if (loyalty >= 80) {
            reasons.push({
                impact: 'pos',
                label: 'Lealdade alta',
                detail: spoilerMode === 'minmax'
                    ? `Lealdade ~${loyalty} reduz falha e libera bonus +1 / Great.`
                    : 'Obediencia alta reduz falhas e evita trapacas.'
            });
        } else if (loyalty < 55) {
            reasons.push({
                impact: 'neg',
                label: 'Lealdade baixa',
                detail: spoilerMode === 'minmax'
                    ? `Lealdade ~${loyalty} eleva risco de falha e trapaca.`
                    : 'Falta confianca/disciplina, elevando erros e preguica.'
            });
        }

        if (probs.motiv < 40) {
            reasons.push({ impact: 'neg', label: 'Baixa motivacao no drill', detail: 'Monstro pouco empolgado para este exercicio.' });
        } else if (probs.motiv >= 70) {
            reasons.push({ impact: 'pos', label: 'Alta motivacao no drill', detail: 'Aumenta a chance de Great Success.' });
        }

        if (state.form <= -30 || state.form >= 35) {
            reasons.push({ impact: 'neg', label: 'Forma fora do ideal', detail: 'Peso extremo adiciona pequeno risco extra de falha.' });
        }

        const tips = [];
        if (pre.effItem > 0 && itemFailDelta <= -3) {
            const itemName = ITEM_CATALOG[pre.effItem]?.label || `Item #${pre.effItem}`;
            tips.push(`Usar ${itemName} reduz o risco de falha em ${Math.abs(itemFailDelta)}% (de ${baselineProbs.failPct}% para ${probs.failPct}%).`);
        } else if (pre.effItem === 0 && !state.itemUsed) {
            let bestAlt = null;
            for (const candId of [23, 18]) {
                if (state.itemDislike === candId) continue;
                const candPre = applyWeeklyItemPreDrill(state, candId);
                const candProbs = calcFailAndCheat(candPre.fatigue, candPre.stress, drillObj, state, loyalty);
                const drop = probs.failPct - candProbs.failPct;
                if (drop >= 4 && (!bestAlt || drop > bestAlt.drop)) {
                    bestAlt = { name: ITEM_CATALOG[candId]?.label || `Item #${candId}`, failPct: candProbs.failPct, drop };
                }
            }
            if (bestAlt) {
                tips.push(`${bestAlt.name} antes do treino derrubaria a falha para ~${bestAlt.failPct}% (-${bestAlt.drop}%).`);
            }
        }

        if (probs.totalRiskPct >= 25) {
            tips.push('Risco elevado: fazer Rest esta semana zera a fadiga acumulada e recupera a seguranca.');
        }
        if (probs.cheatPct >= 5) {
            tips.push(
                spoilerMode === 'minmax'
                    ? `Lealdade 90+ zera trapacas (atual ~${loyalty}). Se ele enrolar, de bronca (Scold) para conter Spoil (${state.loyalSpoil}) vs Fear (${state.loyalFear}).`
                    : 'Subir lealdade zera trapacas; se o monstro enrolar ou falhar, de bronca (Scold) para equilibrar mimo.'
            );
        } else if (loyalty < 75) {
            tips.push('Elevar Lealdade (elogios nos acertos + bronca nos erros) reduz falhas e da bonus no ganho.');
        }
        if (probs.motiv < 45) {
            tips.push('Alternar treinos ou esperar o monstro pedir este drill aumenta a chance de Great Success.');
        }
        if (drillObj.type === 'hard' && probs.failPct >= 12) {
            tips.push('Se quiser seguranca maxima, um Light Drill tem menor chance de falha e zero perda de stat.');
        }
        if (lifeStage <= 3) {
            tips.push('Ao entrar no estagio Prime (auge), os ganhos desse treino sobem para o maximo da especie.');
        } else if ((lifeStage === 4 || lifeStage === 5) && !state.usedPeachGold) {
            tips.push('Use Golden Peach no Prime para estender +50 semanas mantendo essa faixa maxima de ganho.');
        }
        if (state.form <= -25 || state.form >= 25) {
            tips.push(state.form <= -25 ? 'Peso muito baixo: reforce comida nutritiva (Meat/Fish) para estabilizar o treino.' : 'Peso alto: maneire em doces para evitar queda de rendimento.');
        }

        return {
            drillId: drillObj.id,
            drillName: drillObj.name,
            drillType: drillObj.type,
            itemId: pre.effItem,
            primaryGain: {
                statIndex: drillObj.primary,
                statAbbr: STAT_ABBR[drillObj.primary],
                grade: gradeLabel,
                min,
                max,
                effectiveMin,
                effectiveMax,
                greatMin,
                greatMax,
                willCap,
                isCapped
            },
            secondaryGain,
            penaltyDrop,
            failPct: probs.failPct,
            cheatPct: probs.cheatPct,
            greatPct: probs.greatPct,
            successPct: probs.successPct,
            totalRiskPct: probs.totalRiskPct,
            riskLevel: probs.riskLevel,
            baselineFailPct: baselineProbs.failPct,
            itemFailDelta,
            reasons: reasons.slice(0, 5),
            tips: tips.slice(0, 4)
        };
    }

    function normalizeRoutineMode(rawMode) {
        if (rawMode === 'no_rest') return 'no_rest';
        if (rawMode === 'economy' || rawMode === 'rest') return 'economy';
        return 'hybrid';
    }

    function normalizeBuildFocus(rawFocus, goalMode) {
        if (goalMode === 'breeding' || rawFocus === 'breeding') return 'breeding';
        const valid = new Set(['auto', 'early_farm', 'physical', 'magic', 'speed', 'tank', 'custom']);
        return valid.has(rawFocus) ? rawFocus : 'auto';
    }

    function derivePriorityStats(state, userPriority, buildFocus = 'auto', focusStats = []) {
        const unmaxed = [0, 1, 2, 3, 4, 5].filter(i => state.stats[i] < STAT_CAP);
        if (!unmaxed.length) return [];

        if (Array.isArray(userPriority) && userPriority.length > 0) {
            const validOpen = userPriority.filter(idx => idx >= 0 && idx <= 5 && state.stats[idx] < STAT_CAP);
            if (validOpen.length > 0) return validOpen;
        }

        const focus = normalizeBuildFocus(buildFocus);
        if (focus === 'custom' && Array.isArray(focusStats) && focusStats.length > 0) {
            const validCustom = focusStats
                .map(n => Math.floor(Number(n)))
                .filter((idx, pos, arr) => idx >= 0 && idx <= 5 && arr.indexOf(idx) === pos && state.stats[idx] < STAT_CAP);
            if (validCustom.length > 0) return validCustom.slice(0, 2);
        }

        const bestAtk = (
            state.growthRates[1] > state.growthRates[2]
            || (state.growthRates[1] === state.growthRates[2] && state.stats[1] >= state.stats[2])
        ) ? 1 : 2;

        let presetOrder = null;
        if (focus === 'early_farm') {
            presetOrder = (state.stats[3] < 240 && state.stats[3] < state.stats[bestAtk] * 0.85)
                ? [3, bestAtk, 0]
                : [bestAtk, 3, 0];
        } else if (focus === 'physical') {
            presetOrder = [1, 3, 0, 4];
        } else if (focus === 'magic') {
            presetOrder = [2, 3, 4, 0];
        } else if (focus === 'speed') {
            presetOrder = [4, 3, bestAtk];
        } else if (focus === 'tank') {
            presetOrder = [0, 5, bestAtk];
        }

        if (presetOrder) {
            const validPreset = presetOrder.filter(idx => state.stats[idx] < STAT_CAP);
            if (validPreset.length > 0) return validPreset;
        }

        // Reorganiza automaticamente para atributos < 999 priorizando melhor ganho + utilidade (LIF/SKI)
        const utilityBoost = { 0: 0.4, 1: 0.1, 2: 0.1, 3: 0.45, 4: 0.25, 5: 0.2 };
        const sortedOpen = unmaxed.slice().sort((a, b) => {
            const scoreA = state.growthRates[a] + (utilityBoost[a] || 0);
            const scoreB = state.growthRates[b] + (utilityBoost[b] || 0);
            if (scoreB !== scoreA) return scoreB - scoreA;
            return state.stats[a] - state.stats[b];
        });
        return sortedOpen.slice(0, 3);
    }

    function evaluateBreedingAlignment(state, breedingTarget) {
        if (!breedingTarget || !MONSTER_DATA[breedingTarget.childMain] || !calc_adjusted || !get_baseline_order) {
            return null;
        }
        const cMain = breedingTarget.childMain;
        const cSub = breedingTarget.childSub || cMain;
        const pCalc = calc_adjusted(state.main, state.sub, state.stats);
        const childBl = get_baseline_order(cMain, cSub);
        const matches = count_matches(pCalc.order_abbr, childBl.order_abbr);

        const neededStats = [];
        const protectStats = [];
        for (let pos = 0; pos < 6; pos++) {
            const targetIdx = childBl.order_idx[pos];
            const currentPos = pCalc.order_idx.indexOf(targetIdx);
            if (currentPos > pos && pCalc.gains[targetIdx] > 1) {
                neededStats.push({
                    statIndex: targetIdx,
                    abbr: STAT_ABBR[targetIdx],
                    gapPositions: currentPos - pos,
                    currentRank: currentPos + 1,
                    targetRank: pos + 1,
                    capped: state.stats[targetIdx] >= STAT_CAP
                });
            } else if (pos <= 2 && currentPos === pos) {
                protectStats.push(targetIdx);
            }
        }

        return {
            childMain: cMain,
            childSub: cSub,
            matches,
            targetOrder: childBl.order_abbr,
            targetOrderIdx: childBl.order_idx,
            currentOrder: pCalc.order_abbr,
            neededStats,
            protectStats
        };
    }

    function rankDrills(state, allowedType, priorityStats, alignmentInfo, spoilerMode = 'trainer', itemByType = null, buildFocus = 'auto', focusStats = []) {
        const priSet = new Set(priorityStats);
        const priRank = new Map(priorityStats.map((idx, pos) => [idx, pos]));
        const focus = normalizeBuildFocus(buildFocus);
        const hasCustomFocus = focus === 'custom' && Array.isArray(focusStats) && focusStats.some(idx => state.stats[idx] < STAT_CAP);
        const isPresetFocus = focus !== 'auto' && focus !== 'breeding';
        const neededMap = new Map();
        if (alignmentInfo) {
            alignmentInfo.neededStats.forEach(item => {
                if (!item.capped) neededMap.set(item.statIndex, item.gapPositions);
            });
        }
        const protectSet = new Set(alignmentInfo ? alignmentInfo.protectStats : []);

        const openStats = [0, 1, 2, 3, 4, 5].filter(i => state.stats[i] < STAT_CAP);
        const avgStat = openStats.length
            ? openStats.reduce((acc, idx) => acc + state.stats[idx], 0) / openStats.length
            : STAT_CAP;
        const hasOtherOpenBelowNearCap = openStats.some(idx => state.stats[idx] < STAT_NEAR_CAP);
        const candidates = DRILLS.filter(d => allowedType === 'both' || d.type === allowedType);

        return candidates.map(drill => {
            let score = 0;
            const pVal = state.stats[drill.primary];
            const isCapped = pVal >= STAT_CAP;
            const pGain = state.growthRates[drill.primary] || 1;
            const sGain = drill.secondary !== null ? (state.growthRates[drill.secondary] || 1) : 0;

            // Swim bug: usa growthRate de DEF para LIF e LIF para DEF
            const effectivePrimaryGain = drill.swimBug ? (state.growthRates[0] || 1) : pGain;
            const effectiveSecondaryGain = drill.swimBug ? (state.growthRates[5] || 1) : sGain;

            if (isCapped) {
                score = -999;
            } else {
                if (alignmentInfo && neededMap.size > 0) {
                    const needPrimary = neededMap.get(drill.primary) || 0;
                    const needSec = (drill.secondary !== null && state.stats[drill.secondary] < STAT_CAP)
                        ? (neededMap.get(drill.secondary) || 0)
                        : 0;
                    score += needPrimary * 35 + needSec * 12;
                    score += effectivePrimaryGain * 6;
                    if (drill.penalty !== null && protectSet.has(drill.penalty)) {
                        score -= 45;
                    }
                    if (drill.penalty !== null && neededMap.has(drill.penalty)) {
                        score -= 40;
                    }
                } else if (hasCustomFocus) {
                    score += effectivePrimaryGain * 7;
                    if (drill.secondary !== null && state.stats[drill.secondary] < STAT_CAP) {
                        score += effectiveSecondaryGain * 3;
                    }
                    const pPos = priRank.get(drill.primary);
                    if (pPos === 0) score += 78;
                    else if (pPos === 1) score += 62;
                    if (drill.secondary !== null && state.stats[drill.secondary] < STAT_CAP && priSet.has(drill.secondary)) score += 24;
                    if (drill.type === 'hard') score += 9;
                    if (drill.penalty !== null && priSet.has(drill.penalty)) score -= 65;
                } else {
                    score += effectivePrimaryGain * (isPresetFocus ? 8 : 16);
                    if (drill.secondary !== null && state.stats[drill.secondary] < STAT_CAP) {
                        score += effectiveSecondaryGain * (isPresetFocus ? 3 : 4);
                    }
                    const pPos = priRank.get(drill.primary);
                    if (isPresetFocus) {
                        if (pPos === 0) score += 64;
                        else if (pPos === 1) score += 48;
                        else if (pPos !== undefined) score += 12;
                        if (drill.secondary !== null && state.stats[drill.secondary] < STAT_CAP) {
                            const sPos = priRank.get(drill.secondary);
                            if (sPos === 0) score += 22;
                            else if (sPos === 1) score += 16;
                        }
                    } else {
                        if (priSet.has(drill.primary)) score += 24;
                        if (drill.secondary !== null && state.stats[drill.secondary] < STAT_CAP && priSet.has(drill.secondary)) score += 8;
                    }
                    if (drill.type === 'hard') score += 10;

                    if (drill.penalty !== null) {
                        const penPos = priRank.get(drill.penalty);
                        if (isPresetFocus && penPos !== undefined && penPos <= 1) score -= 50;
                        else if (isPresetFocus && penPos !== undefined) score -= 24;
                        else if (priSet.has(drill.penalty)) score -= 28;
                        else if (state.growthRates[drill.penalty] >= 4) score -= 10;
                    }

                    // Compensa LIF ou SKI muito defasados
                    if (!isPresetFocus) {
                        if (drill.primary === 0 && state.stats[0] < avgStat * 0.65) score += 14;
                        if (drill.primary === 3 && state.stats[3] < avgStat * 0.72) score += 14;
                    }
                }

                // Protege stats ja maximizados ou quase maximizados contra queda de Hard Drill
                if (drill.penalty !== null) {
                    const penVal = state.stats[drill.penalty];
                    if (penVal >= 950) score -= 55;
                    else if (penVal >= 850 && priSet.has(drill.penalty)) score -= 35;
                }

                // Evita desperdiçar Hard Drill quando o stat ja esta encostando em 999
                if (pVal >= STAT_NEAR_CAP && hasOtherOpenBelowNearCap) {
                    score -= (drill.type === 'hard' ? 35 : 15);
                }

                const motiv = Number(state.motivation?.[drill.motivKey] ?? 50);
                score += (motiv - 50) * 0.15;
            }

            const itemId = itemByType ? (Number(itemByType[drill.type]) || 0) : 0;
            const forecast = estimateDrillOutcome(state, drill, { itemId, spoilerMode });

            return {
                ...drill,
                isCapped,
                score: Math.round(score),
                primaryAbbr: STAT_ABBR[drill.primary],
                secondaryAbbr: drill.secondary !== null ? STAT_ABBR[drill.secondary] : null,
                penaltyAbbr: drill.penalty !== null ? STAT_ABBR[drill.penalty] : null,
                primaryGrade: GAIN_TO_GRADE[effectivePrimaryGain] || 'C',
                motivation: Number(state.motivation?.[drill.motivKey] ?? 50),
                forecast
            };
        }).sort((a, b) => b.score - a.score);
    }

    function chooseBestWeeklyItem(state, actionType, options = {}) {
        if (state.itemUsed) {
            return {
                itemId: 0,
                label: 'Ja usou item esta semana',
                owned: false,
                cost: 0,
                available: false,
                sim: simulateActionOutcome(state, 0, actionType)
            };
        }

        const allowPurchase = options.allowPurchase !== false;
        const hasOwned = (id) => {
            if (state.invCounts instanceof Map) return (state.invCounts.get(id) || 0) > 0;
            return Boolean(state.invIds && state.invIds.has(id));
        };
        const canUseOrBuy = (id) => {
            if (id === 0) return true;
            if (hasOwned(id)) return true;
            if (!allowPurchase) return false;
            const cost = ITEM_CATALOG[id]?.cost ?? 9999;
            return state.money >= cost;
        };

        const simNone = simulateActionOutcome(state, 0, actionType);
        if (actionType === 'rest') {
            if (simNone.extraWeeksLost === 0 && simNone.stress < 22 && simNone.li < 50) {
                return {
                    itemId: 0,
                    label: 'Nenhum item necessario',
                    owned: false,
                    cost: 0,
                    sim: simNone
                };
            }
            const restCandidates = [0, 18];
            if (simNone.extraWeeksLost > 0) restCandidates.push(23);
            let bestRest = null;
            for (const id of restCandidates) {
                if (id > 0 && state.itemDislike === id) continue;
                if (!canUseOrBuy(id)) continue;
                const sim = id === 0 ? simNone : simulateActionOutcome(state, id, 'rest');
                if (id === 18 && simNone.stress < 22 && simNone.li < 55) continue;
                const owned = id > 0 && hasOwned(id);
                const cost = id > 0 && !owned ? (ITEM_CATALOG[id]?.cost || 0) : 0;
                const costPenalty = id === 0 ? 0 : (owned ? 6 : cost / 25);
                const liPenalty = sim.li * 0.65 + (sim.extraWeeksLost * 100);
                const totalPenalty = costPenalty + liPenalty;
                if (!bestRest || totalPenalty < bestRest.totalPenalty) {
                    bestRest = {
                        itemId: id,
                        label: id === 0 ? 'Nenhum item necessario' : (ITEM_CATALOG[id]?.label || `Item #${id}`),
                        owned,
                        cost,
                        sim,
                        totalPenalty
                    };
                }
            }
            return bestRest || {
                itemId: 0,
                label: 'Nenhum item necessario',
                owned: false,
                cost: 0,
                sim: simNone
            };
        }

        const candidateIds = [0, 23, 18];
        let best = null;
        for (const id of candidateIds) {
            if (id > 0 && state.itemDislike === id) continue;
            if (!canUseOrBuy(id)) continue;

            const sim = id === 0 ? simNone : simulateActionOutcome(state, id, actionType);
            if (sim.extraWeeksLost > 0) continue;

            // Economiza quando treinar sem item ja fica seguro (< 55 LI)
            const owned = id > 0 && hasOwned(id);
            if (id > 0 && simNone.extraWeeksLost === 0 && simNone.li < 55) {
                if (!owned) continue;
                if (id === 23 && (state.fatigue || 0) < 25) continue;
                if (id === 18 && (state.stress || 0) < 16) continue;
            }

            const cost = id > 0 && !owned ? (ITEM_CATALOG[id]?.cost || 0) : 0;
            const costPenalty = id === 0 ? 0 : (owned ? 4 : cost / 35);
            const liPenalty = sim.li * 0.6;
            const totalPenalty = costPenalty + liPenalty;

            if (!best || totalPenalty < best.totalPenalty) {
                best = {
                    itemId: id,
                    label: id === 0 ? 'Nenhum item necessario' : (ITEM_CATALOG[id]?.label || `Item #${id}`),
                    owned,
                    cost,
                    sim,
                    totalPenalty
                };
            }
        }

        if (!best) {
            const reliefOptions = [18, 23, 0].filter(id => id === 0 || (state.itemDislike !== id && canUseOrBuy(id)));
            const picked = reliefOptions.reduce((acc, id) => {
                const sim = id === 0 ? simNone : simulateActionOutcome(state, id, actionType);
                if (!acc || sim.li < acc.sim.li) return { itemId: id, sim };
                return acc;
            }, null);
            const pid = picked ? picked.itemId : 0;
            const owned = pid > 0 && hasOwned(pid);
            return {
                itemId: pid,
                label: pid === 0 ? 'Sem item (orcamento baixo)' : (ITEM_CATALOG[pid]?.label || 'Item'),
                owned,
                cost: pid > 0 && !owned ? (ITEM_CATALOG[pid]?.cost || 0) : 0,
                sim: picked ? picked.sim : simNone
            };
        }
        return best;
    }

    function getMonthlyFoodStressDelta(state, foodId) {
        const id = Number(foodId) || 0;
        const liked = state.itemLike === id;
        const disliked = state.itemDislike === id;
        if (id === 5) return liked ? -15 : (disliked ? -10 : -13); // Tablets
        if (id === 2) return liked ? -8 : (disliked ? 0 : -6);   // Meat
        if (id === 4) return liked ? -7 : (disliked ? 1 : -5);   // Cup Jelly
        if (id === 1) return liked ? -6 : (disliked ? 2 : -3);   // Fish
        if (id === 3) return liked ? -3 : (disliked ? 4 : -2);   // Milk
        return liked ? 0 : (disliked ? 16 : 4);                  // Potato
    }

    function getDrillNetValue(state, drill, spoilerMode = 'trainer') {
        if (!drill || drill.isCapped) return 0;
        const f = drill.forecast || estimateDrillOutcome(state, drill, { itemId: 0, spoilerMode });
        if (!f) return drill.type === 'hard' ? 14 : 7;
        const priMid = (f.primaryGain.effectiveMin + f.primaryGain.effectiveMax) / 2;
        const secMid = f.secondaryGain && !f.secondaryGain.isCapped
            ? (f.secondaryGain.effectiveMin + f.secondaryGain.effectiveMax) / 2
            : 0;
        const penMid = f.penaltyDrop ? (f.penaltyDrop.min + f.penaltyDrop.max) / 2 : 0;
        return Math.max(2, priMid + secMid * 0.75 - penMid * 0.2);
    }

    function planFourWeekSchedule(state, cfg = {}) {
        const routineMode = normalizeRoutineMode(cfg.routineMode);
        const topHard = cfg.topHard || null;
        const topLight = cfg.topLight || DRILLS[0];
        const monthlyFood = cfg.monthlyFood || { id: 0, cost: 10 };
        const spoilerMode = cfg.spoilerMode === 'minmax' ? 'minmax' : 'trainer';
        const allowHard = Boolean(cfg.allowHard && topHard && !topHard.isCapped);

        const lightVal = getDrillNetValue(state, topLight, spoilerMode);
        const hardVal = allowHard ? getDrillNetValue(state, topHard, spoilerMode) : 0;
        const scoreDiff = allowHard ? (topHard.score - topLight.score) : 0;
        const hardPrefBoost = allowHard
            ? (scoreDiff >= 0 ? 1.12 + Math.min(0.12, scoreDiff * 0.004) : 0.96)
            : 1.0;
        const stageWeight = (state.lifeStage === 4 || state.lifeStage === 5)
            ? 1.40
            : (state.lifeStage === 3 ? 1.12 : (state.lifeStage <= 2 ? 0.88 : 0.65));

        const weights = routineMode === 'economy'
            ? { allowBuy: false, buyCostWeight: 0.08, ownedCost: 2.2, restBias: -0.5, endLiWeight: 0.055, fatigueSlope: 0.30 }
            : (routineMode === 'no_rest'
                ? { allowBuy: true, buyCostWeight: 0.014, ownedCost: 0.6, restBias: -1.2, endLiWeight: 0.04, fatigueSlope: 0.26 }
                : { allowBuy: true, buyCostWeight: 0.032, ownedCost: 1.4, restBias: -0.7, endLiWeight: 0.045, fatigueSlope: 0.28 });

        const loyalty = Math.max(0, Math.min(100, Math.floor(((state.loyalSpoil || 0) + (state.loyalFear || 0)) / 2)));
        const freshLightFail = calcFailAndCheat(0, 0, topLight, state, loyalty).failPct;
        const freshHardFail = (allowHard && topHard) ? calcFailAndCheat(0, 0, topHard, state, loyalty).failPct : 0;
        const initNuts = state.invCounts instanceof Map ? (state.invCounts.get(23) || 0) : (state.invIds?.has(23) ? 1 : 0);
        const initMint = state.invCounts instanceof Map ? (state.invCounts.get(18) || 0) : (state.invIds?.has(18) ? 1 : 0);
        const hasWeek = state.week !== null && state.week !== undefined && state.week !== '' && Number.isFinite(Number(state.week));
        const startWeek = hasWeek ? Math.floor(Number(state.week)) : null;

        let beam = [{
            fatigue: state.fatigue,
            stress: state.stress,
            money: state.money,
            ownedNuts: initNuts,
            ownedMint: initMint,
            week: startWeek,
            score: 0,
            path: []
        }];

        for (let step = 0; step < 4; step++) {
            const nextNodes = [];
            for (const node of beam) {
                let baseF = node.fatigue;
                let baseS = node.stress;
                let baseMoney = node.money;

                if (step > 0 && node.week !== null && (node.week % 4 === 0)) {
                    const canBuyFood = baseMoney >= (monthlyFood.cost || 0);
                    const foodId = canBuyFood ? monthlyFood.id : 0;
                    const foodCost = canBuyFood ? (monthlyFood.cost || 0) : (baseMoney >= 10 ? 10 : 0);
                    baseMoney = Math.max(0, baseMoney - foodCost);
                    baseS = Math.max(0, baseS + getMonthlyFoodStressDelta(state, foodId));
                }

                const itemChoices = [0];
                if (!(step === 0 && state.itemUsed)) {
                    if (state.itemDislike !== 23 && (node.ownedNuts > 0 || (weights.allowBuy && baseMoney >= 200))) {
                        itemChoices.push(23);
                    }
                    if (state.itemDislike !== 18 && (node.ownedMint > 0 || (weights.allowBuy && baseMoney >= 200))) {
                        itemChoices.push(18);
                    }
                }

                const actionChoices = ['rest', 'light'];
                if (allowHard) actionChoices.push('hard');

                for (const itemId of itemChoices) {
                    const isOwned = (itemId === 23 && node.ownedNuts > 0) || (itemId === 18 && node.ownedMint > 0);
                    const itemCost = (itemId > 0 && !isOwned) ? (ITEM_CATALOG[itemId]?.cost || 200) : 0;

                    for (const actionType of actionChoices) {
                        if (itemId === 23 && actionType === 'rest') {
                            const restOnly = simulateActionOutcome({ ...state, fatigue: baseF, stress: baseS, week: node.week }, 0, 'rest');
                            if (restOnly.extraWeeksLost === 0) continue;
                        }
                        if (itemId === 18 && actionType === 'rest' && baseS < 16 && calcLifespanIndex(baseF, baseS).li < 55) {
                            continue;
                        }
                        if (itemId > 0 && !isOwned && actionType !== 'rest') {
                            if (itemId === 23 && baseF < 14) continue;
                            if (itemId === 18 && baseS < 10) continue;
                        }

                        const simState = {
                            ...state,
                            fatigue: baseF,
                            stress: baseS,
                            week: node.week,
                            itemUsed: step === 0 ? state.itemUsed : false
                        };
                        const sim = simulateActionOutcome(simState, itemId, actionType);

                        let stepValue = 0;
                        if (actionType === 'rest') {
                            const baseLI = calcLifespanIndex(baseF, baseS).li;
                            if (baseF < 15 && baseS < 8) {
                                stepValue = weights.restBias - 10;
                            } else if (baseF < 28 && baseS < 16 && baseLI < 45) {
                                stepValue = weights.restBias - 3.5;
                            } else {
                                stepValue = weights.restBias;
                            }
                        } else {
                            const drillObj = actionType === 'hard' ? topHard : topLight;
                            const rawGain = actionType === 'hard' ? (hardVal * hardPrefBoost) : lightVal;
                            const pre = applyWeeklyItemPreDrill(simState, itemId);
                            const probs = calcFailAndCheat(pre.fatigue, pre.stress, drillObj, state, loyalty);
                            const freshFail = actionType === 'hard' ? freshHardFail : freshLightFail;
                            const tiredFailDelta = Math.max(0, probs.failPct - freshFail);
                            const effMult = (probs.successPct + probs.greatPct * 1.45) / 100;
                            stepValue = Math.max(2.0, rawGain * stageWeight * effMult) - tiredFailDelta * 0.28;
                            if (sim.fatigue > 45) {
                                stepValue -= (sim.fatigue - 45) * weights.fatigueSlope;
                            }
                            if (sim.stress > 24) {
                                stepValue -= (sim.stress - 24) * 0.42;
                            }
                        }

                        if (sim.extraWeeksLost > 0) {
                            stepValue -= 350 * sim.extraWeeksLost;
                        } else if (sim.li >= 65) {
                            stepValue -= (sim.li - 64) * 1.6;
                        }

                        const itemPenalty = itemId === 0 ? 0 : (isOwned ? weights.ownedCost : itemCost * weights.buyCostWeight);
                        stepValue -= itemPenalty;

                        if (step === 3) {
                            stepValue -= Math.max(0, sim.li - 25) * weights.endLiWeight;
                        }

                        const nextNuts = itemId === 23 && isOwned ? node.ownedNuts - 1 : node.ownedNuts;
                        const nextMint = itemId === 18 && isOwned ? node.ownedMint - 1 : node.ownedMint;
                        const nextMoney = Math.max(0, baseMoney - itemCost);
                        const nextWeek = node.week !== null ? node.week + 1 : null;

                        const discount = Math.pow(0.95, step);
                        nextNodes.push({
                            fatigue: sim.fatigue,
                            stress: sim.stress,
                            money: nextMoney,
                            ownedNuts: nextNuts,
                            ownedMint: nextMint,
                            week: nextWeek,
                            score: node.score + stepValue * discount,
                            path: node.path.concat([{
                                itemId,
                                owned: isOwned,
                                cost: itemCost,
                                label: itemId === 0
                                    ? (step === 0 && state.itemUsed ? 'Ja usou item esta semana' : 'Nenhum item necessario')
                                    : (ITEM_CATALOG[itemId]?.label || `Item #${itemId}`),
                                actionType,
                                sim
                            }])
                        });
                    }
                }
            }

            nextNodes.sort((a, b) => b.score - a.score);
            const deduped = [];
            const seen = new Set();
            for (const cand of nextNodes) {
                const key = `${Math.floor(cand.fatigue / 3)}|${Math.floor(cand.stress / 2)}|${Math.floor(cand.money / 200)}|${cand.ownedNuts}|${cand.ownedMint}|${cand.path[0]?.actionType}|${cand.path[0]?.itemId}`;
                if (seen.has(key)) continue;
                seen.add(key);
                deduped.push(cand);
                if (deduped.length >= 32) break;
            }
            beam = deduped;
        }

        const bestPlan = beam[0] || {
            score: 0,
            path: [0, 1, 2, 3].map(() => ({
                itemId: 0,
                owned: false,
                cost: 0,
                label: 'Nenhum item necessario',
                actionType: 'rest',
                sim: simulateActionOutcome(state, 0, 'rest')
            }))
        };
        return { routineMode, score: bestPlan.score, steps: bestPlan.path };
    }

    function consumeProjectedInventory(cursor, itemId) {
        if (!itemId || itemId <= 0 || !(cursor.invCounts instanceof Map)) return;
        const count = cursor.invCounts.get(itemId) || 0;
        if (count > 1) {
            cursor.invCounts.set(itemId, count - 1);
        } else {
            cursor.invCounts.delete(itemId);
            cursor.invIds.delete(itemId);
        }
    }

    function buildFourWeekProjection(state, plannedSteps, firstDrill, options, spoilerMode) {
        const weeks = [];
        const focus = normalizeBuildFocus(options.buildFocus, options.goalMode);
        let cursor = {
            ...state,
            stats: state.stats.slice(),
            invIds: new Set(state.invIds),
            invCounts: state.invCounts instanceof Map ? new Map(state.invCounts) : new Map()
        };

        for (let step = 0; step < 4; step++) {
            const pStep = plannedSteps[step] || { itemId: 0, owned: false, cost: 0, label: 'Nenhum item necessario', actionType: 'light' };
            const stepPriority = derivePriorityStats(cursor, options.priorityStats, focus, options.focusStats);
            const stepAlign = focus === 'breeding'
                ? evaluateBreedingAlignment(cursor, options.breedingTarget)
                : null;
            const stepRanked = rankDrills(cursor, 'both', stepPriority, stepAlign, spoilerMode, null, focus, options.focusStats);

            let chosenAct = pStep.actionType;
            let chosenItem = {
                itemId: pStep.itemId || 0,
                label: pStep.label || 'Nenhum item necessario',
                owned: Boolean(pStep.owned),
                cost: pStep.cost || 0
            };
            let chosenDrill = null;

            if (step === 0 && firstDrill && (chosenAct === 'hard' || chosenAct === 'light')) {
                chosenDrill = firstDrill;
            } else if (chosenAct === 'hard') {
                chosenDrill = stepRanked.find(d => d.type === 'hard' && !d.isCapped) || stepRanked.find(d => !d.isCapped) || null;
                if (!chosenDrill) chosenAct = 'tournament';
            } else if (chosenAct === 'light') {
                chosenDrill = stepRanked.find(d => d.type === 'light' && !d.isCapped) || stepRanked.find(d => !d.isCapped) || null;
                if (!chosenDrill) chosenAct = 'tournament';
            }

            let drillId = chosenAct;
            let drillLabel = '';
            let gainSummary = '';
            let failPct = null;
            let riskLevel = 'low';

            if ((chosenAct === 'hard' || chosenAct === 'light') && chosenDrill) {
                drillId = chosenDrill.id;
                drillLabel = `${chosenAct === 'hard' ? 'Hard' : 'Light'}: ${chosenDrill.name} (+${chosenDrill.primaryAbbr})`;
                const f = estimateDrillOutcome(cursor, chosenDrill, {
                    itemId: chosenItem.itemId || 0,
                    spoilerMode
                });
                if (f) {
                    failPct = f.failPct;
                    riskLevel = f.riskLevel;
                    if (f.primaryGain.isCapped) {
                        gainSummary = 'MAX 999';
                    } else if (f.primaryGain.effectiveMin === f.primaryGain.effectiveMax) {
                        gainSummary = `+${f.primaryGain.effectiveMin} ${f.primaryGain.statAbbr}`;
                    } else {
                        gainSummary = `+${f.primaryGain.effectiveMin}-${f.primaryGain.effectiveMax} ${f.primaryGain.statAbbr}`;
                    }
                    const pMid = Math.round((f.primaryGain.effectiveMin + f.primaryGain.effectiveMax) / 2);
                    cursor.stats[chosenDrill.primary] = Math.min(STAT_CAP, cursor.stats[chosenDrill.primary] + pMid);
                    if (chosenDrill.secondary !== null && f.secondaryGain) {
                        const sMid = Math.round((f.secondaryGain.effectiveMin + f.secondaryGain.effectiveMax) / 2);
                        cursor.stats[chosenDrill.secondary] = Math.min(STAT_CAP, cursor.stats[chosenDrill.secondary] + sMid);
                    }
                    if (chosenDrill.penalty !== null && f.penaltyDrop) {
                        const penMid = Math.round((f.penaltyDrop.min + f.penaltyDrop.max) / 2);
                        cursor.stats[chosenDrill.penalty] = Math.max(1, cursor.stats[chosenDrill.penalty] - penMid);
                    }
                }
            } else if (chosenAct === 'rest') {
                drillId = 'rest';
                drillLabel = 'Rest (Recuperacao)';
            } else if (chosenAct === 'freeze') {
                drillId = 'freeze';
                drillLabel = 'Congelar na Geladeira';
            } else {
                drillId = 'tournament';
                drillLabel = 'Torneios / Hall of Fame';
            }

            const sim = pStep.sim || (chosenAct === 'freeze'
                ? {
                    fatigue: cursor.fatigue,
                    stress: cursor.stress,
                    li: calcLifespanIndex(cursor.fatigue, cursor.stress).li,
                    extraWeeksLost: 0,
                    zone: calcLifespanIndex(cursor.fatigue, cursor.stress).zone
                }
                : simulateActionOutcome(cursor, chosenItem.itemId, chosenAct));

            weeks.push({
                offset: step,
                title: step === 0 ? 'Agora' : `Sem +${step}`,
                itemId: chosenItem.itemId || 0,
                itemLabel: chosenItem.label,
                itemOwned: chosenItem.owned,
                itemCost: chosenItem.cost,
                drillId,
                actionLabel: drillLabel,
                actionType: chosenAct,
                gainSummary,
                failPct,
                riskLevel,
                afterZone: sim.zone,
                afterLI: spoilerMode === 'minmax' ? sim.li : null
            });

            if (chosenItem.owned && chosenItem.itemId > 0) {
                consumeProjectedInventory(cursor, chosenItem.itemId);
            }
            if (chosenItem.cost > 0) cursor.money = Math.max(0, cursor.money - chosenItem.cost);

            if (chosenAct !== 'freeze') {
                cursor.fatigue = sim.fatigue;
                cursor.stress = sim.stress;
                const tourneyWeeks = chosenAct === 'tournament' ? 3 : 0;
                cursor.lifespan = Math.max(1, cursor.lifespan - 1 - tourneyWeeks - (sim.extraWeeksLost || 0));
                cursor.age = (cursor.age || 0) + 1;
                if (cursor.week !== null && cursor.week !== undefined && Number.isFinite(Number(cursor.week))) {
                    cursor.week = Number(cursor.week) + 1;
                }
                const nextStageMeta = calcLifeStageFromLifespan(cursor.lifespan, cursor.initialLifespan, cursor.lifeType);
                cursor.lifeStage = nextStageMeta.stage;
                cursor.lifeStageInfo = nextStageMeta.stageInfo;
            }
        }
        return weeks;
    }

    function evaluateMonsterCondition(state, spoilerMode = 'trainer') {
        const mode = spoilerMode === 'minmax' ? 'minmax' : 'trainer';
        const spoil = Math.max(0, Math.min(100, Math.floor(Number(state?.loyalSpoil) || 0)));
        const fear = Math.max(0, Math.min(100, Math.floor(Number(state?.loyalFear) || 0)));
        const loyalty = Math.max(0, Math.min(100, Math.floor((spoil + fear) / 2)));
        const diff = spoil - fear;
        const toZeroCheat = Math.max(0, 90 - loyalty);

        let loyaltyInfo;
        if (loyalty >= 90) {
            loyaltyInfo = { tier: 'max', label: 'Maxima (0% trapaca)', zone: 'good', impact: 'Trapaca zerada, falha minima e bonus +1 nos treinos.' };
        } else if (loyalty >= 75) {
            loyaltyInfo = { tier: 'high', label: 'Alta', zone: 'good', impact: 'Bonus +1 em treinos, Great mais frequente e poucos erros.' };
        } else if (loyalty >= 50) {
            loyaltyInfo = { tier: 'mid', label: 'Media', zone: 'warn', impact: 'Boa obediencia, mas ainda pode falhar ou enrolar.' };
        } else {
            loyaltyInfo = { tier: 'low', label: 'Baixa', zone: 'crit', impact: 'Risco alto de falha, preguica no treino e confusao na arena.' };
        }

        let style;
        if (diff <= -60) {
            style = { key: 'spartan', label: 'Espartano (Spartan)', zone: 'crit', impact: 'Medo extremo: risco de fuga e estresse sobe mais rapido.' };
        } else if (diff <= -20) {
            style = { key: 'strict', label: 'Rigido (Strict)', zone: 'warn', impact: 'Quase nao trapaceia, mas exige elogios (Praise) para nao assustar.' };
        } else if (diff < 20) {
            style = { key: 'even', label: 'Equilibrado (Even)', zone: 'good', impact: 'Equilibrio saudavel entre mimo e respeito.' };
        } else if (diff < 60) {
            style = { key: 'soft', label: 'Brando (Soft)', zone: 'warn', impact: 'Mais mimo que respeito: pode tentar enrolar nos treinos.' };
        } else {
            style = { key: 'doting', label: 'Mimado (Doting)', zone: 'crit', impact: 'Mimo excessivo: alta chance de trapaca enquanto Lealdade < 90.' };
        }

        const spoilLevel = spoil >= 80 ? 'Muito Alto' : (spoil >= 55 ? 'Alto' : (spoil >= 30 ? 'Moderado' : 'Baixo'));
        const fearLevel = fear >= 80 ? 'Critico' : (fear >= 55 ? 'Alto' : (fear >= 30 ? 'Moderado' : 'Baixo'));
        const spoilSharePct = (spoil + fear) > 0 ? Math.round((spoil / (spoil + fear)) * 100) : 50;

        let balanceHint;
        if (fear > 80) {
            balanceHint = 'Medo muito alto (risco de fuga): elogie (Praise) acertos.';
        } else if (diff > 25 && loyalty < 90) {
            balanceHint = 'Mais mimo que respeito: de bronca (Scold) se enganar no treino.';
        } else if (loyalty < 90) {
            balanceHint = `Faltam ${toZeroCheat} pts de Lealdade para zerar trapacas (90+).`;
        } else {
            balanceHint = 'Disciplina no ponto ideal: obediencia maxima.';
        }

        const formRaw = Math.max(-100, Math.min(100, Math.floor(Number(state?.form) || 0)));
        const formPct = Math.round(((formRaw + 100) / 200) * 100);
        let formTier;
        if (formRaw <= -60) {
            formTier = { key: 'skinny', label: 'Muito Magro (Skinny)', zone: 'crit', impact: '+Evasao / -Defesa na arena; +4% falha no treino.' };
        } else if (formRaw <= -20) {
            formTier = { key: 'slim', label: 'Magro (Slim)', zone: 'warn', impact: 'Leve +Evasao / -Defesa; reforce Meat/Fish se cair mais.' };
        } else if (formRaw < 20) {
            formTier = { key: 'normal', label: 'Normal (Ideal)', zone: 'good', impact: 'Peso ideal — sem penalidades em treino ou batalha.' };
        } else if (formRaw < 60) {
            formTier = { key: 'plump', label: 'Pesado (Plump)', zone: 'warn', impact: 'Leve +Defesa / -Evasao; evite excesso de doces.' };
        } else {
            formTier = { key: 'fat', label: 'Muito Pesado (Fat)', zone: 'crit', impact: '+Defesa / -Evasao na arena; +4% falha no treino.' };
        }

        return {
            loyalty,
            toZeroCheat,
            loyaltyInfo,
            style,
            styleDiff: mode === 'minmax' ? diff : null,
            spoil: mode === 'minmax' ? spoil : null,
            fear: mode === 'minmax' ? fear : null,
            spoilLevel,
            fearLevel,
            spoilSharePct,
            balanceHint,
            form: {
                ...formTier,
                value: mode === 'minmax' ? formRaw : null,
                pct: formPct
            }
        };
    }

    function calcMr2Calendar(week, age = 0) {
        const hasWeek = week !== null && week !== undefined && week !== '' && Number.isFinite(Number(week)) && Number(week) >= 0;
        const total = hasWeek ? Math.floor(Number(week)) : Math.max(0, Math.floor(Number(age) || 0));
        const year = 1000 + Math.floor(total / 48);
        const monthIndex = Math.floor(total / 4) % 12;
        const monthName = MR2_MONTHS[monthIndex];
        const weekOfMonth = (total % 4) + 1;
        const isFeedWeek = weekOfMonth === 1;
        const label = hasWeek
            ? `${monthName} · Sem ${weekOfMonth}/4`
            : `Mes ${monthIndex + 1} · Sem ${weekOfMonth}/4`;
        return {
            totalWeeks: total,
            year,
            monthIndex,
            monthName,
            weekOfMonth,
            isFeedWeek,
            fromGameWeek: hasWeek,
            label
        };
    }

    function evaluateWeeklyCoaching(state, condition, actionType, spoilerMode = 'trainer') {
        const calendar = calcMr2Calendar(state.week, state.age);
        const cond = condition || evaluateMonsterCondition(state, spoilerMode);

        let pickedFood;
        if (state.form <= -20 && state.money >= 300 && state.itemDislike !== 2) {
            pickedFood = { id: 2, name: 'Meat', cost: 300, reason: 'Recupera peso (+6 Forma)' };
        } else if (state.form <= -20 && state.money >= 100 && state.itemDislike !== 1) {
            pickedFood = { id: 1, name: 'Fish', cost: 100, reason: 'Recupera peso (+2 Forma)' };
        } else if (state.form >= 25) {
            if (state.itemDislike !== 4 && state.money >= 150) {
                pickedFood = { id: 4, name: 'Cup Jelly', cost: 150, reason: 'Emagrece (-3 Forma)' };
            } else {
                pickedFood = { id: 0, name: 'Potato', cost: 10, reason: 'Emagrece (-1 Forma)' };
            }
        } else if (state.itemDislike !== 5 && state.money >= 1000) {
            pickedFood = { id: 5, name: 'Tablets', cost: 500, reason: '-13 estresse/mes' };
        } else if (state.itemDislike !== 4 && state.money >= 400 && state.form >= 0) {
            pickedFood = { id: 4, name: 'Cup Jelly', cost: 150, reason: '-5 estresse / -3 Forma' };
        } else if (state.itemDislike !== 1 && state.money >= 250) {
            pickedFood = { id: 1, name: 'Fish', cost: 100, reason: 'Equilibrada' };
        } else if (state.itemDislike !== 3 && state.money >= 100) {
            pickedFood = { id: 3, name: 'Milk', cost: 50, reason: 'Economica' };
        } else {
            pickedFood = { id: 0, name: 'Potato', cost: 10, reason: 'Barata (10G)' };
        }

        const monthlyFood = {
            ...pickedFood,
            isFeedWeek: Boolean(calendar.fromGameWeek && calendar.isFeedWeek),
            isPreferred: pickedFood.id === state.itemLike
        };

        const spoil = Math.max(0, Math.min(100, Math.floor(Number(state.loyalSpoil) || 0)));
        const fear = Math.max(0, Math.min(100, Math.floor(Number(state.loyalFear) || 0)));
        const loyalty = cond.loyalty;
        const diff = spoil - fear;

        let discipline;
        if (fear > 80) {
            discipline = { action: 'Praise se acertar · Sem Scold', shortTag: 'Reduzir Fear', zone: 'crit' };
        } else if (diff > 25 && loyalty < 90) {
            discipline = { action: 'Scold se falhar/enganar', shortTag: 'Subir Fear (Scold)', zone: 'warn' };
        } else if (diff < -25 && loyalty < 90) {
            discipline = { action: 'Praise se acertar · Sem Scold', shortTag: 'Subir Spoil (Praise)', zone: 'warn' };
        } else if (loyalty < 90) {
            discipline = { action: 'Praise em Great · Scold se enganar', shortTag: 'Subir p/ 90+', zone: 'info' };
        } else {
            discipline = { action: 'Manter (Praise em Great)', shortTag: 'Lealdade 90+', zone: 'good' };
        }

        let formAction;
        if (state.form <= -25) {
            formAction = { action: 'Engordar (Meat/Fish ou Rest)', shortTag: 'Engordar', zone: 'warn' };
        } else if (state.form >= 25) {
            formAction = { action: 'Controlar peso (evitar doces)', shortTag: 'Controlar peso', zone: 'warn' };
        } else {
            formAction = { action: 'Peso ideal — manter', shortTag: 'Peso Ideal', zone: 'good' };
        }

        return { calendar, monthlyFood, discipline, formAction };
    }

    function buildVitalitySummary(state, afterOutcome, spoilerMode = 'trainer') {
        const showExact = spoilerMode === 'minmax';
        const fNow = Math.max(0, Math.floor(Number(state.fatigue) || 0));
        const fNext = afterOutcome ? Math.max(0, Math.floor(Number(afterOutcome.fatigue) || 0)) : fNow;
        const sNow = Math.max(0, Math.floor(Number(state.stress) || 0));
        const sNext = afterOutcome ? Math.max(0, Math.floor(Number(afterOutcome.stress) || 0)) : sNow;

        const fatigueZone = fNow >= 60 ? 'critical' : (fNow >= 40 ? 'caution' : 'safe');
        const fatigueLabel = fNow >= 60 ? 'Critica' : (fNow >= 40 ? 'Moderada' : (fNow >= 20 ? 'Leve' : 'Descansado'));

        const stressZone = sNow >= 30 ? 'critical' : (sNow >= 18 ? 'caution' : 'safe');
        const stressLabel = sNow >= 30 ? 'Critico' : (sNow >= 18 ? 'Tenso' : (sNow >= 10 ? 'Estavel' : 'Calmo'));

        const toFatiguePct = v => Math.max(2, Math.min(98, Math.round((Math.max(0, v) / 100) * 100)));
        const toStressPct = v => Math.max(2, Math.min(98, Math.round((Math.max(0, v) / 60) * 100)));

        return {
            fatigue: {
                pct: toFatiguePct(fNow),
                afterPct: toFatiguePct(fNext),
                zone: fatigueZone,
                label: fatigueLabel,
                value: showExact ? fNow : null,
                afterValue: showExact ? fNext : null
            },
            stress: {
                pct: toStressPct(sNow),
                afterPct: toStressPct(sNext),
                warnMarkPct: 50,
                zone: stressZone,
                label: stressLabel,
                value: showExact ? sNow : null,
                afterValue: showExact ? sNext : null
            }
        };
    }

    function buildMonsterTrainingProfile(state, options = {}) {
        if (!state) return null;
        const buildFocus = normalizeBuildFocus(options.buildFocus, options.goalMode);
        const goalMode = buildFocus === 'breeding' ? 'breeding' : 'competitive';
        const focusStats = Array.isArray(options.focusStats) ? options.focusStats.slice(0, 2) : [];
        const priorityStats = derivePriorityStats(state, options.priorityStats, buildFocus, focusStats);
        const alignmentInfo = goalMode === 'breeding'
            ? evaluateBreedingAlignment(state, options.breedingTarget)
            : null;
        const rankedDrills = options.rankedDrills
            || rankDrills(state, 'both', priorityStats, alignmentInfo, 'minmax', null, buildFocus, focusStats);

        const statMultipliers = [0, 1, 2, 3, 4, 5].map(idx => {
            const gr = state.growthRates[idx] || 1;
            const grade = GAIN_TO_GRADE[gr] || 'C';
            const mult = STAT_GAIN_MULT[gr] ?? 1.0;
            return {
                statIndex: idx,
                abbr: STAT_ABBR[idx],
                name: STAT_NAMES[idx],
                value: state.stats[idx],
                growthRate: gr,
                grade,
                mult,
                multLabel: `${mult.toFixed(1)}x`,
                isCapped: state.stats[idx] >= STAT_CAP,
                isTop: gr >= 4
            };
        });

        const openDrills = rankedDrills.filter(d => !d.isCapped);
        const poolDrills = openDrills.length ? openDrills : rankedDrills;
        const picked = [];
        const pickedIds = new Set();

        const bestHard = poolDrills.find(d => d.type === 'hard');
        const bestLight = poolDrills.find(d => d.type === 'light');
        [poolDrills[0], bestHard, bestLight].forEach(d => {
            if (d && !pickedIds.has(d.id)) {
                picked.push(d);
                pickedIds.add(d.id);
            }
        });
        for (const d of poolDrills) {
            if (picked.length >= 4) break;
            if (!pickedIds.has(d.id)) {
                picked.push(d);
                pickedIds.add(d.id);
            }
        }
        picked.sort((a, b) => b.score - a.score);

        const formatSkillEntry = (d) => {
            const effRate = d.swimBug ? (state.growthRates[0] || 1) : (state.growthRates[d.primary] || 1);
            const table = d.type === 'hard' ? HARD_PRIMARY_GAIN_TABLE : LIGHT_GAIN_TABLE;
            const [curMin, curMax] = table[state.lifeStage][Math.max(0, Math.min(4, effRate - 1))];
            const [primeMin, primeMax] = table[4][Math.max(0, Math.min(4, effRate - 1))];
            const mult = STAT_GAIN_MULT[effRate] ?? 1.0;
            return {
                drillId: d.id,
                name: d.name,
                type: d.type,
                primaryIndex: d.primary,
                primaryAbbr: d.primaryAbbr,
                primaryGrade: GAIN_TO_GRADE[effRate] || d.primaryGrade,
                primaryMult: mult,
                primaryMultLabel: `${mult.toFixed(1)}x`,
                secondaryAbbr: d.secondaryAbbr,
                penaltyAbbr: d.penaltyAbbr,
                swimBug: Boolean(d.swimBug),
                isCapped: Boolean(d.isCapped),
                currentMin: curMin,
                currentMax: curMax,
                currentRange: `+${curMin}-${curMax}`,
                primeMin,
                primeMax,
                primeRange: `+${primeMin}-${primeMax}`
            };
        };

        const bestSkills = picked.map(formatSkillEntry);
        const defaultLightDrill = bestLight || DRILLS.find(d => d.type === 'light');
        const defaultHardDrill = bestHard || DRILLS.find(d => d.type === 'hard');

        const thresholds = LIFE_STAGE_THRESHOLDS[state.lifeType] || LIFE_STAGE_THRESHOLDS[0];
        const initLife = Math.max(1, Number(state.initialLifespan) || 300);

        const buildStageTableForPair = (lightDrill, hardDrill) => {
            const lightEffRate = lightDrill
                ? (lightDrill.swimBug ? (state.growthRates[0] || 1) : (state.growthRates[lightDrill.primary] || 1))
                : 1;
            const hardEffRate = hardDrill
                ? (hardDrill.swimBug ? (state.growthRates[0] || 1) : (state.growthRates[hardDrill.primary] || 1))
                : null;

            return LIFE_STAGES.map((st, s) => {
                const prevThr = s === 0 ? 0 : thresholds[s - 1];
                const curThr = Math.min(1, thresholds[s]);
                const startWeek = Math.round(prevThr * initLife);
                const endWeek = Math.round(curThr * initLife);
                const durationWeeks = Math.max(1, endWeek - startWeek);
                const mult = LIFE_STAGE_MULTIPLIERS[s] ?? 0.5;

                const [lMin, lMax] = LIGHT_GAIN_TABLE[s][Math.max(0, Math.min(4, lightEffRate - 1))];
                const hardPair = hardEffRate !== null
                    ? HARD_PRIMARY_GAIN_TABLE[s][Math.max(0, Math.min(4, hardEffRate - 1))]
                    : null;

                return {
                    stage: s,
                    key: st.key,
                    label: st.label,
                    shortLabel: LIFE_STAGE_SHORT_LABELS[s] || st.label,
                    phase: st.phase,
                    isCurrent: s === state.lifeStage,
                    isPassed: s < state.lifeStage,
                    isPrime: s === 4,
                    mult,
                    multLabel: `${mult.toFixed(2)}x`,
                    efficiencyPct: Math.round(mult * 100),
                    focus: LIFE_STAGE_SHORT_FOCUS[s] || '',
                    startWeek,
                    endWeek,
                    durationWeeks,
                    lightMin: lMin,
                    lightMax: lMax,
                    lightRange: `+${lMin}-${lMax}`,
                    hardMin: hardPair ? hardPair[0] : null,
                    hardMax: hardPair ? hardPair[1] : null,
                    hardRange: hardPair ? `+${hardPair[0]}-${hardPair[1]}` : '-'
                };
            });
        };

        const statStageViews = {};
        for (let idx = 0; idx < 6; idx++) {
            const lDrill = DRILLS.find(d => d.type === 'light' && d.primary === idx) || null;
            const hDrill = DRILLS.find(d => d.type === 'hard' && d.primary === idx) || null;
            const lRate = lDrill ? (state.growthRates[lDrill.primary] || 1) : 1;
            const hRate = hDrill ? (hDrill.swimBug ? (state.growthRates[0] || 1) : (state.growthRates[hDrill.primary] || 1)) : null;
            statStageViews[idx] = {
                statIndex: idx,
                statAbbr: STAT_ABBR[idx],
                lightDrill: lDrill ? { id: lDrill.id, name: lDrill.name, primaryAbbr: STAT_ABBR[lDrill.primary], grade: GAIN_TO_GRADE[lRate] || 'C', swimBug: false } : null,
                hardDrill: hDrill ? { id: hDrill.id, name: hDrill.name, primaryAbbr: STAT_ABBR[hDrill.primary], grade: GAIN_TO_GRADE[hRate] || 'C', swimBug: Boolean(hDrill.swimBug) } : null,
                rows: buildStageTableForPair(lDrill, hDrill)
            };
        }

        const defLightRate = defaultLightDrill ? (state.growthRates[defaultLightDrill.primary] || 1) : 1;
        const defHardRate = defaultHardDrill
            ? (defaultHardDrill.swimBug ? (state.growthRates[0] || 1) : (state.growthRates[defaultHardDrill.primary] || 1))
            : 1;
        const focusMeta = BUILD_FOCUSES.find(f => f.id === buildFocus);

        return {
            variationName: state.variationName || state.main,
            lifeTypeInfo: state.lifeTypeInfo,
            focusId: buildFocus,
            focusLabel: focusMeta ? focusMeta.label : 'Auto (Genetica)',
            currentStage: state.lifeStage,
            currentStageLabel: state.lifeStageInfo.label,
            currentMultLabel: `${(LIFE_STAGE_MULTIPLIERS[state.lifeStage] ?? 0.5).toFixed(2)}x`,
            statMultipliers,
            bestSkills,
            defaultPair: {
                lightDrill: defaultLightDrill ? { id: defaultLightDrill.id, name: defaultLightDrill.name, primaryIndex: defaultLightDrill.primary, primaryAbbr: STAT_ABBR[defaultLightDrill.primary], grade: GAIN_TO_GRADE[defLightRate] || 'C', swimBug: false } : null,
                hardDrill: defaultHardDrill ? { id: defaultHardDrill.id, name: defaultHardDrill.name, primaryIndex: defaultHardDrill.primary, primaryAbbr: STAT_ABBR[defaultHardDrill.primary], grade: GAIN_TO_GRADE[defHardRate] || 'C', swimBug: Boolean(defaultHardDrill.swimBug) } : null
            },
            stageExamples: buildStageTableForPair(defaultLightDrill, defaultHardDrill),
            statStageViews
        };
    }

    function evaluateCopilot(rawInput, options = {}) {
        const state = normalizeSnapshot(rawInput);
        if (!state) {
            return {
                ready: false,
                reason: 'Nenhum monstro ativo carregado.'
            };
        }

        const spoilerMode = options.spoilerMode === 'minmax' ? 'minmax' : 'trainer';
        const buildFocus = normalizeBuildFocus(options.buildFocus, options.goalMode);
        const goalMode = buildFocus === 'breeding' ? 'breeding' : 'competitive';
        const routineMode = normalizeRoutineMode(options.routineMode);
        const focusStats = Array.isArray(options.focusStats) ? options.focusStats.slice(0, 2) : [];
        const priorityStats = derivePriorityStats(state, options.priorityStats, buildFocus, focusStats);
        const alignmentInfo = goalMode === 'breeding'
            ? evaluateBreedingAlignment(state, options.breedingTarget)
            : null;

        const currentLI = calcLifespanIndex(state.fatigue, state.stress);
        const lifeMeta = calcLifeStageFromLifespan(state.lifespan, state.initialLifespan, state.lifeType);
        const alerts = [];

        // 1. Alertas de Pêssego (Golden / Silver Peach)
        if ((state.lifeStage === 4 || state.lifeStage === 5) && !state.usedPeachGold) {
            const hasGold = state.invIds.has(26);
            alerts.push({
                level: 'gold',
                priority: 'critical',
                itemId: 26,
                title: 'Janela Ideal de Golden Peach',
                message: hasGold
                    ? 'Seu monstro esta no auge (Prime) e voce ja tem Golden Peach no inventario! Use para ganhar +50 semanas no pico.'
                    : 'Seu monstro esta no Prime e ainda nao usou Golden Peach (+50 semanas de vida util).'
            });
        } else if (state.usedPeachGold && !state.usedPeachSilver && (state.lifeStage === 5 || state.lifeStage === 6)) {
            const hasSilver = state.invIds.has(27);
            alerts.push({
                level: 'gold',
                priority: 'critical',
                itemId: 27,
                title: 'Janela de Silver Peach',
                message: hasSilver
                    ? 'Voce tem Silver Peach no inventario e ja usou o Golden Peach. Hora ideal para estender +25 semanas.'
                    : 'Momento bom para aplicar Silver Peach (+25 semanas) apos o Golden Peach.'
            });
        } else if (state.lifeStage === 3 && lifeMeta.weeksToNextStage <= 4) {
            alerts.push({
                level: 'info',
                priority: 'secondary',
                itemId: 26,
                title: 'Prime Chegando',
                message: spoilerMode === 'minmax'
                    ? `Faltam ~${lifeMeta.weeksToNextStage} semanas para o Prime: entre descansado e prepare a Golden Peach.`
                    : 'Seu monstro esta prestes a entrar no auge (Prime): mantenha a energia limpa e guarde uma Golden Peach.'
            });
        }

        // 2. Alertas de Gostos Ocultos (ItemDislike)
        if (state.itemDislike === 5) {
            alerts.push({
                level: 'warn',
                priority: 'critical',
                itemId: 5,
                title: 'Odeia Tablets',
                message: 'Este monstro rejeita Tablets (estresse dispara). O plano substituiu Tablets por alivio com Mint Leaf / Cup Jelly.'
            });
        } else if (state.itemDislike === 23) {
            alerts.push({
                level: 'warn',
                priority: 'critical',
                itemId: 23,
                title: 'Odeia Nuts Oil',
                message: 'Rejeita Nuts Oil! O plano priorizou descanso (Rest) para aliviar fadiga em vez de Nuts Oil.'
            });
        } else if (state.itemDislike === 18) {
            alerts.push({
                level: 'warn',
                priority: 'critical',
                itemId: 18,
                title: 'Odeia Mint Leaf',
                message: 'Rejeita Mint Leaf! Use Rest ou Cup Jelly para controlar estresse sem irritar o monstro.'
            });
        }

        // 3. Alertas de Estresse 2x, Orcamento, Forma, Lealdade
        if (state.stress >= 28) {
            alerts.push({
                level: 'warn',
                priority: 'critical',
                itemId: 18,
                title: 'Estresse Elevado (Peso 2x na Vida)',
                message: spoilerMode === 'minmax'
                    ? `Estresse em ${state.stress} (pesa ${state.stress * 2} no LI). Use Mint Leaf (-50%), Tablets mensais ou Gemini's Pot.`
                    : 'Nivel de tensao alto: o estresse consome o dobro da longevidade. Priorize Mint Leaf, Tablets ou descanso.'
            });
        }

        const lowBudget = state.money < 400 && !state.invIds.has(23) && !state.invIds.has(18);
        if (lowBudget) {
            alerts.push({
                level: 'info',
                priority: 'critical',
                itemId: 0,
                title: 'Orcamento Apertado',
                message: `Saldo baixo (${state.money}G). Rota adaptada para rotina economica ou torneio rapido de farm.`
            });
        }

        if (state.form <= -25) {
            alerts.push({
                level: 'info',
                priority: 'secondary',
                itemId: 2,
                title: 'Forma Muito Magra',
                message: 'O monstro esta abaixo do peso ideal; priorize comida nutritiva (Meat/Fish) e evite excesso de treinos pesados seguidos.'
            });
        } else if (state.form >= 25) {
            alerts.push({
                level: 'info',
                priority: 'secondary',
                itemId: 4,
                title: 'Forma Pesada',
                message: 'Acima do peso ideal; evite excesso de comidas pesadas (Meat/Milk) e doces.'
            });
        }

        if (state.loyalFear < 20 && state.loyalSpoil > 75) {
            alerts.push({
                level: 'info',
                priority: 'secondary',
                itemId: 0,
                title: 'Risco de Trapaca no Treino',
                message: 'Muito mimado com pouco respeito (Fear baixo). De bronca (Scold) se ele falhar ou tentar enganar.'
            });
        } else if (state.loyalFear > 80) {
            alerts.push({
                level: 'warn',
                priority: 'secondary',
                itemId: 0,
                title: 'Risco de Fuga',
                message: 'Medo muito alto! Elogie (Praise) quando acertar e evite pressao excessiva.'
            });
        }

        // 4. Alertas de Fim de Vida Iminente e Teto 999
        if (state.lifespan > 0 && state.lifespan <= 10) {
            alerts.unshift({
                level: 'critical',
                priority: 'critical',
                itemId: 0,
                title: 'Fim de Vida Iminente',
                message: spoilerMode === 'minmax'
                    ? `Restam apenas ${state.lifespan} semanas de vida! Congele na Geladeira ou faca sua despedida agora.`
                    : 'Seu monstro esta na reta final de vida! Congele na Geladeira para nao perde-lo antes da cruza.'
            });
        }

        const unmaxedStats = [0, 1, 2, 3, 4, 5].filter(i => state.stats[i] < STAT_CAP);
        const cappedStats = [0, 1, 2, 3, 4, 5].filter(i => state.stats[i] >= STAT_CAP);

        if (cappedStats.length > 0 && unmaxedStats.length > 0) {
            alerts.push({
                level: 'info',
                priority: 'secondary',
                itemId: 0,
                title: 'Atributos no Teto (999)',
                message: `Ja atingiram o maximo (999): ${cappedStats.map(i => STAT_ABBR[i]).join(', ')}. Treino redirecionado automaticamente para os atributos restantes.`
            });
        }

        if (goalMode === 'breeding' && alignmentInfo && alignmentInfo.neededStats.some(n => n.capped)) {
            const blockedNames = alignmentInfo.neededStats.filter(n => n.capped).map(n => n.abbr).join(', ');
            alerts.push({
                level: 'warn',
                priority: 'critical',
                itemId: 0,
                title: 'Stat Alvo Travado em 999',
                message: `${blockedNames} ja esta em 999 e nao sobe mais. Segure os stats acima dele, troque o alvo ou congele assim mesmo.`
            });
        }

        const condition = evaluateMonsterCondition(state, spoilerMode);
        const prelimCoaching = evaluateWeeklyCoaching(state, condition, 'light', spoilerMode);

        // 5. Decisao Nao-Linear com Lookahead de 4 Semanas
        const rankedAll = rankDrills(
            state,
            'both',
            priorityStats,
            alignmentInfo,
            spoilerMode,
            { light: 0, hard: 0 },
            buildFocus,
            focusStats
        );
        const topHard = rankedAll.find(d => d.type === 'hard' && !d.isCapped) || null;
        const topLight = rankedAll.find(d => d.type === 'light' && !d.isCapped) || rankedAll[0];

        if (topHard && topHard.swimBug) {
            alerts.push({
                level: 'info',
                priority: 'secondary',
                itemId: 0,
                title: 'Nota sobre Swim (MR2)',
                message: 'No MR2, o drill Swim inverte os ganhos de LIF e DEF internamente. O calculo do Copiloto ja considera isso.'
            });
        }

        const allowHardInPlan = Boolean(
            topHard
            && !topHard.isCapped
            && state.lifeStageInfo.phase !== 'decline'
            && (!lowBudget || routineMode !== 'economy')
            && (
                state.lifeStageInfo.phase === 'prime'
                || currentLI.li <= 32
                || routineMode === 'no_rest'
                || (routineMode === 'hybrid' && state.money >= 400 && topHard.score >= topLight.score - 4)
            )
            && topHard.score >= (topLight.score - 5)
        );

        const planned4W = planFourWeekSchedule(state, {
            routineMode,
            topHard,
            topLight,
            monthlyFood: prelimCoaching.monthlyFood,
            spoilerMode,
            allowHard: allowHardInPlan
        });

        let mode = 'train';
        let severity = 'safe';
        let headline = '';
        let reason = '';
        let actionType = 'light';
        let chosenItem = { itemId: 0, label: state.itemUsed ? 'Ja usou item esta semana' : 'Nenhum item necessario', owned: false, cost: 0 };
        let recommendedDrill = topLight;
        let projectionSteps = planned4W.steps;

        if (state.lifespan > 0 && state.lifespan <= 8) {
            mode = 'freeze_ready';
            severity = 'critical';
            actionType = 'freeze';
            chosenItem = { itemId: 0, label: 'Nenhum item necessario', owned: false, cost: 0 };
            recommendedDrill = null;
            headline = 'Fim de Vida Iminente: Congelar na Geladeira agora!';
            reason = spoilerMode === 'minmax'
                ? `Restam apenas ${state.lifespan} semanas de vida — nao arrisque drills ou torneios antes de congelar para preservacao/cruza.`
                : 'Seu monstro esta nos ultimos dias de vida. Congele na Geladeira imediatamente para nao perde-lo.';
            projectionSteps = [0, 1, 2, 3].map(() => ({ itemId: 0, owned: false, cost: 0, label: 'Nenhum item necessario', actionType: 'freeze' }));
        } else if (goalMode === 'breeding' && alignmentInfo && alignmentInfo.matches >= 6) {
            mode = 'freeze_ready';
            severity = 'gold';
            actionType = 'freeze';
            chosenItem = { itemId: 0, label: 'Nenhum item necessario', owned: false, cost: 0 };
            recommendedDrill = null;
            headline = `Alinhamento 6/6 concluido para ${alignmentInfo.childMain}!`;
            reason = 'A ordem genética ja bate 100% com o alvo. Hora ideal de congelar na Geladeira para nao perder o alinhamento.';
            projectionSteps = [0, 1, 2, 3].map(() => ({ itemId: 0, owned: false, cost: 0, label: 'Nenhum item necessario', actionType: 'freeze' }));
        } else if (unmaxedStats.length === 0 || rankedAll.every(d => d.isCapped)) {
            if (state.fatigue >= 70) {
                mode = 'recovery';
                severity = 'critical';
                actionType = 'rest';
                recommendedDrill = null;
                headline = 'Recuperacao antes do Torneio: Restar esta semana';
                reason = 'Atributos ja estao em 999, mas a fadiga esta muito alta para competir com seguranca.';
                projectionSteps = [
                    { itemId: 0, owned: false, cost: 0, label: 'Nenhum item necessario', actionType: 'rest' },
                    { itemId: 0, owned: false, cost: 0, label: 'Nenhum item necessario', actionType: 'tournament' },
                    { itemId: 0, owned: false, cost: 0, label: 'Nenhum item necessario', actionType: 'tournament' },
                    { itemId: 0, owned: false, cost: 0, label: 'Nenhum item necessario', actionType: 'tournament' }
                ];
            } else {
                mode = 'maxed_out';
                severity = 'gold';
                actionType = 'tournament';
                recommendedDrill = null;
                headline = 'Atributos no Maximo (999/999)! Foque em Torneios ou Congele';
                reason = 'Todos os atributos treinaveis bateram o teto de 999. Nao gaste semanas em drills — conquiste o Hall of Fame ou congele.';
                projectionSteps = [0, 1, 2, 3].map(() => ({ itemId: 0, owned: false, cost: 0, label: 'Nenhum item necessario', actionType: 'tournament' }));
            }
        } else if (state.lifeStageInfo.phase === 'decline' && goalMode === 'breeding' && alignmentInfo && alignmentInfo.matches >= 5) {
            mode = 'decline';
            severity = 'warn';
            actionType = 'freeze';
            chosenItem = { itemId: 0, label: 'Nenhum item necessario', owned: false, cost: 0 };
            recommendedDrill = null;
            headline = `Declinio com alinhamento ${alignmentInfo.matches}/6 — Recomenda-se Congelar`;
            reason = 'Os ganhos semanais cairam na fase Veterano/Idoso; vale congelar agora para preservar os stats na cruza.';
            projectionSteps = [0, 1, 2, 3].map(() => ({ itemId: 0, owned: false, cost: 0, label: 'Nenhum item necessario', actionType: 'freeze' }));
        } else {
            const s0 = planned4W.steps[0];
            actionType = s0.actionType;
            chosenItem = {
                itemId: s0.itemId || 0,
                label: s0.label || 'Nenhum item necessario',
                owned: Boolean(s0.owned),
                cost: s0.cost || 0
            };

            const futureSteps = planned4W.steps.slice(1);
            const cleanDrillsAfter = futureSteps.filter(st => st.actionType === 'hard' || st.actionType === 'light').length;
            const nextRestIdx = futureSteps.findIndex(st => st.actionType === 'rest');
            const nextStep = futureSteps[0];

            if (actionType === 'rest') {
                mode = 'recovery';
                const isCritRest = currentLI.li >= 70 || state.fatigue >= 65 || (s0.sim && s0.sim.li >= 70);
                severity = isCritRest ? 'critical' : 'warn';
                recommendedDrill = null;
                headline = chosenItem.itemId === 18
                    ? 'Recuperacao Combinada: Mint Leaf + Rest'
                    : (isCritRest ? 'Recuperacao Imediata: Restar esta semana' : 'Descanso Estrategico: Restar esta semana');

                if (chosenItem.itemId === 18) {
                    reason = `Mint Leaf + Rest reduz estresse e fadiga juntos, liberando ${cleanDrillsAfter} semana(s) de treino limpo.`;
                } else if (isCritRest) {
                    reason = spoilerMode === 'minmax'
                        ? `LI em ${currentLI.li} (Fadiga ${state.fatigue}, Estresse ${state.stress}) — descansar agora evita perda de vida e libera ${cleanDrillsAfter} treino(s).`
                        : `Cansaco passou do ponto seguro; descansar agora protege a vida util e libera ${cleanDrillsAfter} treino(s) limpo(s).`;
                } else {
                    reason = `Rest agora zera fadiga/estresse e garante ${cleanDrillsAfter} treino(s) seguro(s) nas proximas semanas.`;
                }
            } else {
                const chosenDrill = actionType === 'hard' ? topHard : (topLight || topHard);
                recommendedDrill = chosenDrill;
                actionType = chosenDrill ? chosenDrill.type : 'light';

                const lookaheadNote = nextRestIdx >= 0
                    ? ` Proximo Rest previsto na Sem +${nextRestIdx + 1}.`
                    : (nextStep && nextStep.itemId > 0
                        ? ` Na Sem +1: ${ITEM_CATALOG[nextStep.itemId]?.label} + ${nextStep.actionType === 'hard' ? 'Hard' : 'Light'}.`
                        : '');

                if (state.lifeStageInfo.phase === 'decline') {
                    mode = 'decline';
                    severity = 'warn';
                    headline = `Fase de Declinio: Torneios ou ${chosenDrill.name}`;
                    reason = `Ganhos reduzidos no declinio; priorize torneios de Rank ou ${chosenDrill.name} seguro.${lookaheadNote}`;
                } else if ((state.lifeStage === 1 || state.lifeStage === 2) && currentLI.li < 30 && goalMode === 'competitive' && state.money >= 2000 && state.stats.reduce((a, b) => a + b, 0) >= 500 && (buildFocus === 'auto' || buildFocus === 'early_farm')) {
                    mode = 'errantry_window';
                    severity = 'info';
                    headline = `Janela de Errantry ou ${chosenDrill.name} (+${chosenDrill.primaryAbbr})`;
                    reason = `Antes do Prime: otimo momento para Errantry ou seguir com ${chosenDrill.name}.${lookaheadNote}`;
                    alerts.unshift({
                        level: 'info',
                        priority: 'secondary',
                        itemId: 0,
                        title: 'Melhor Janela para Errantry',
                        message: 'A fase inicial (Crianca/Adolescente) e a hora certa de buscar golpes em Errantry antes de entrar no Prime.'
                    });
                } else if (actionType === 'hard') {
                    mode = state.lifeStageInfo.phase === 'prime' ? 'prime_push' : 'train_hard';
                    severity = state.lifeStageInfo.phase === 'prime' ? 'gold' : 'safe';
                    headline = `${chosenItem.itemId > 0 ? `${chosenItem.label} + ` : ''}${chosenDrill.name} (Hard +${chosenDrill.primaryAbbr})`;
                    reason = state.lifeStageInfo.phase === 'prime'
                        ? `No auge (Prime), ${chosenDrill.name} maximiza seu ganho.${lookaheadNote}`
                        : `Energia boa para acelerar com ${chosenDrill.name}.${lookaheadNote}`;
                } else {
                    mode = lowBudget ? 'economy' : 'train_light';
                    severity = 'safe';
                    headline = `${chosenItem.itemId > 0 ? `${chosenItem.label} + ` : ''}${chosenDrill.name} (Light +${chosenDrill.primaryAbbr})`;
                    reason = lowBudget
                        ? `Modo economico com ${chosenDrill.name} (zero penalidade).${lookaheadNote}`
                        : `Treino seguro com ${chosenDrill.name} no ciclo de 4 semanas.${lookaheadNote}`;
                }
            }
        }

        const projection = buildFourWeekProjection(
            state,
            projectionSteps,
            recommendedDrill,
            { priorityStats: options.priorityStats, goalMode, routineMode, buildFocus, focusStats, breedingTarget: options.breedingTarget },
            spoilerMode
        );
        const afterOutcome = actionType === 'freeze'
            ? {
                itemId: 0,
                itemName: 'Nenhum',
                actionType: 'freeze',
                fatigue: state.fatigue,
                stress: state.stress,
                li: currentLI.li,
                extraWeeksLost: 0,
                zone: currentLI.zone,
                zoneLabel: currentLI.zoneLabel
            }
            : simulateActionOutcome(state, chosenItem.itemId || 0, actionType);

        let recForecast = null;
        if (recommendedDrill && (actionType === 'hard' || actionType === 'light')) {
            recForecast = estimateDrillOutcome(state, recommendedDrill, {
                itemId: chosenItem.itemId || 0,
                spoilerMode
            });
        } else if (actionType === 'rest') {
            const refDrill = topLight || DRILLS[0];
            const beforeRest = estimateDrillOutcome(state, refDrill, { itemId: 0, spoilerMode });
            const afterRestState = {
                ...state,
                fatigue: afterOutcome.fatigue,
                stress: afterOutcome.stress
            };
            const afterRest = estimateDrillOutcome(afterRestState, refDrill, { itemId: 0, spoilerMode });
            recForecast = {
                isRecovery: true,
                drillName: refDrill.name,
                beforeFailPct: beforeRest ? beforeRest.failPct : 0,
                afterFailPct: afterRest ? afterRest.failPct : 0,
                riskDrop: Math.max(0, (beforeRest?.failPct || 0) - (afterRest?.failPct || 0)),
                afterZone: afterOutcome.zone
            };
        }

        // Visibilidade condicionada ao modo Treinador vs Min-Max
        const trainerStatusLabel = currentLI.zone === 'critical'
            ? 'Esgotado — Risco de Vida'
            : (currentLI.zone === 'danger' ? 'No Limite Seguro' : (currentLI.zone === 'caution' ? 'Cansaco Moderado' : 'Energia Excelente'));

        const metrics = spoilerMode === 'minmax'
            ? {
                visible: true,
                fatigue: state.fatigue,
                stress: state.stress,
                li: currentLI.li,
                liMax: 70,
                extraWeeksLost: currentLI.extraWeeksLost,
                lifespan: state.lifespan,
                initialLifespan: state.initialLifespan,
                lifeStage: `${state.lifeStageInfo.label} (${state.lifeStage})`,
                lifeType: state.lifeTypeInfo.label,
                weeksToNextStage: lifeMeta.weeksToNextStage,
                lifeProgressPct: lifeMeta.elapsedPct,
                itemLike: ITEM_CATALOG[state.itemLike]?.label || ITEM_CATALOG[state.itemLike]?.name || 'Nenhum',
                itemDislike: ITEM_CATALOG[state.itemDislike]?.label || ITEM_CATALOG[state.itemDislike]?.name || 'Nenhum',
                form: state.form,
                loyalSpoil: state.loyalSpoil,
                loyalFear: state.loyalFear,
                zone: currentLI.zone,
                zoneLabel: currentLI.zoneLabel
            }
            : {
                visible: false,
                statusText: trainerStatusLabel,
                phaseText: state.lifeStageInfo.phase === 'prime'
                    ? 'No Auge (Prime)'
                    : (state.lifeStageInfo.phase === 'early' ? 'Fase Inicial' : (state.lifeStageInfo.phase === 'pre_prime' ? 'Quase no Auge' : 'Fase Veterana')),
                zone: currentLI.zone,
                zoneLabel: trainerStatusLabel
            };

        const coaching = prelimCoaching;
        const vitality = buildVitalitySummary(state, afterOutcome, spoilerMode);
        const trainingProfile = buildMonsterTrainingProfile(state, {
            priorityStats: options.priorityStats,
            buildFocus,
            goalMode,
            focusStats,
            breedingTarget: options.breedingTarget,
            rankedDrills: rankedAll
        });

        return {
            ready: true,
            spoilerMode,
            goalMode,
            routineMode,
            buildFocus,
            focusStats,
            monster: state,
            mode,
            severity,
            headline,
            reason,
            recommendation: {
                itemId: chosenItem.itemId || 0,
                itemLabel: chosenItem.label || 'Nenhum item',
                itemOwned: Boolean(chosenItem.owned),
                itemCost: chosenItem.cost || 0,
                actionType,
                drill: recommendedDrill,
                forecast: recForecast
            },
            afterOutcome,
            vitality,
            trainingProfile,
            condition,
            coaching,
            priorityStats: priorityStats.map(idx => ({ index: idx, abbr: STAT_ABBR[idx], name: STAT_NAMES[idx], grade: GAIN_TO_GRADE[state.growthRates[idx]] })),
            rankedDrills: rankedAll,
            alignment: alignmentInfo,
            alerts,
            projection,
            metrics
        };
    }

    function getMockScenarios() {
        return [
            { id: 'prime_healthy', label: 'Prime + Golden Peach (Tiger/Suezo)', desc: 'No auge com Golden Peach na bolsa e energia segura.' },
            { id: 'stat_capped_999', label: 'Stats no Teto 999 (Redistribuir)', desc: 'SKI/INT ja em 999 — Copiloto reorganiza treinos sem desperdicio.' },
            { id: 'post_error_overload', label: 'Pos-Erro / Fadiga Alta (Zuum)', desc: 'Estourou fadiga e estresse apos treino errado ou KO.' },
            { id: 'hates_tablets', label: 'Odeia Tablets (Mocchi/Plant)', desc: 'Monstro rejeita Tablets; copiloto adapta dieta.' },
            { id: 'low_budget', label: 'Orcamento Baixo + Inicio (Hare)', desc: 'Pouco dinheiro (320G) na janela inicial de Errantry.' },
            { id: 'breeding_align', label: 'Alinhamento de Cruza 5/6 (Pixie/Dragon)', desc: 'Falta pouco em SKI para fechar 6/6 e congelar.' }
        ];
    }

    function buildMockSnapshot(scenarioId = 'prime_healthy') {
        const base = {
            source: 'mock',
            game: {
                money: 18400,
                week: 184,
                inventory: [
                    { slot: 0, id: 7, name: "Gemini's Pot" },
                    { slot: 1, id: 23, name: 'Nuts Oil' },
                    { slot: 2, id: 18, name: 'Mint Leaf' },
                    { slot: 3, id: 26, name: 'Golden Peach' }
                ],
                unlockedBreeds: ['Pixie', 'Tiger', 'Suezo', 'Zuum', 'Mocchi', 'Plant', 'Hare', 'Dragon', 'Joker']
            },
            monster: {
                name: 'Collie',
                main: 'Tiger',
                sub: 'Suezo',
                age: 184,
                stats: [265, 210, 415, 560, 435, 165],
                lifespan: 136,
                initialLifespan: 320,
                fatigue: 22,
                stress: 12,
                form: 2,
                loyalSpoil: 78,
                loyalFear: 38,
                growthRates: [2, 2, 4, 5, 3, 1],
                usedPeachGold: false,
                usedPeachSilver: false,
                itemUsed: false,
                itemLike: 1,
                itemDislike: 4,
                rank: 3,
                lifeStage: 4,
                lifeType: 2,
                motivation: { Domino: 45, Study: 65, Run: 50, Shoot: 78, Dodge: 60, Endure: 40, Pull: 45, Meditate: 72, Leap: 66, Swim: 42 }
            }
        };

        if (scenarioId === 'stat_capped_999') {
            base.game.money = 24000;
            base.game.week = 180;
            base.monster = {
                ...base.monster,
                name: 'ApexTiger',
                main: 'Tiger',
                sub: 'Suezo',
                age: 180,
                stats: [420, 310, 999, 999, 992, 260],
                lifespan: 140,
                initialLifespan: 320,
                fatigue: 20,
                stress: 10,
                growthRates: [2, 2, 4, 5, 3, 1],
                lifeStage: 4,
                lifeType: 2,
                rank: 4
            };
        } else if (scenarioId === 'post_error_overload') {
            base.game.money = 6200;
            base.game.week = 126;
            base.game.inventory = [{ slot: 0, id: 18, name: 'Mint Leaf' }, { slot: 1, id: 23, name: 'Nuts Oil' }];
            base.monster = {
                ...base.monster,
                name: 'Rex',
                main: 'Zuum',
                sub: 'Zuum',
                age: 126,
                stats: [280, 310, 175, 290, 260, 240],
                lifespan: 224,
                initialLifespan: 350,
                fatigue: 58,
                stress: 31,
                growthRates: [3, 4, 2, 4, 3, 3],
                lifeStage: 3,
                lifeType: 0,
                rank: 2
            };
        } else if (scenarioId === 'hates_tablets') {
            base.game.money = 12400;
            base.game.week = 175;
            base.game.inventory = [{ slot: 0, id: 23, name: 'Nuts Oil' }, { slot: 1, id: 18, name: 'Mint Leaf' }];
            base.monster = {
                ...base.monster,
                name: 'Pudding',
                main: 'Mocchi',
                sub: 'Plant',
                age: 175,
                stats: [340, 230, 290, 390, 360, 270],
                lifespan: 215,
                initialLifespan: 390,
                fatigue: 28,
                stress: 16,
                growthRates: [4, 2, 3, 4, 3, 3],
                itemDislike: 5,
                lifeStage: 4,
                lifeType: 0
            };
        } else if (scenarioId === 'low_budget') {
            base.game.money = 320;
            base.game.week = 72;
            base.game.inventory = [];
            base.monster = {
                ...base.monster,
                name: 'Breeze',
                main: 'Hare',
                sub: 'Hare',
                age: 72,
                stats: [125, 220, 80, 175, 240, 70],
                lifespan: 228,
                initialLifespan: 300,
                fatigue: 12,
                stress: 7,
                growthRates: [3, 5, 1, 3, 5, 1],
                lifeStage: 2,
                lifeType: 0,
                rank: 0
            };
        } else if (scenarioId === 'breeding_align') {
            base.game.money = 14000;
            base.game.week = 110;
            base.monster = {
                ...base.monster,
                name: 'DainaBase',
                main: 'Pixie',
                sub: 'Dragon',
                age: 110,
                stats: [210, 260, 520, 310, 395, 175],
                lifespan: 170,
                initialLifespan: 280,
                fatigue: 18,
                stress: 10,
                growthRates: [2, 3, 5, 4, 3, 2],
                lifeStage: 4,
                lifeType: 1,
                rank: 3
            };
        }

        return base;
    }

    function advanceMockSnapshot(snap, options = {}, weeks = 1) {
        if (!snap || !snap.monster) return snap;
        const steps = Math.max(1, Math.min(24, Math.floor(Number(weeks) || 1)));
        const m = snap.monster;

        for (let i = 0; i < steps; i++) {
            const evalNow = evaluateCopilot(snap, options);
            const simAct = evalNow?.recommendation?.actionType || 'light';
            const simItem = evalNow?.recommendation?.itemId || 0;
            const itemCost = evalNow?.recommendation?.itemCost || 0;
            const norm = normalizeSnapshot(snap);
            const next = simulateActionOutcome(norm, simItem, simAct === 'freeze' ? 'rest' : simAct);

            m.age = (m.age || 0) + 1;
            m.lifespan = Math.max(1, (m.lifespan || 100) - 1 - (next.extraWeeksLost || 0));
            const stageMeta = calcLifeStageFromLifespan(m.lifespan, m.initialLifespan, m.lifeType);
            m.lifeStage = stageMeta.stage;
            m.fatigue = next.fatigue;
            m.stress = next.stress;

            // Evolucao dinamica de Forma, Spoil/Fear e Motivacao no modo Demo
            let formVal = Number.isFinite(Number(m.form)) ? Number(m.form) : 0;
            if (simAct === 'hard') formVal -= 3;
            else if (simAct === 'light') formVal -= 1;
            else formVal += 3;
            if (m.age % 4 === 0) formVal += 2;
            m.form = Math.max(-100, Math.min(100, formVal));

            let spoilVal = Number.isFinite(Number(m.loyalSpoil)) ? Number(m.loyalSpoil) : 50;
            let fearVal = Number.isFinite(Number(m.loyalFear)) ? Number(m.loyalFear) : 30;
            if (simItem > 0 || simAct === 'rest' || simAct === 'freeze') {
                spoilVal = Math.min(100, spoilVal + 2);
            }
            if (simAct === 'hard') {
                fearVal = Math.min(100, fearVal + 2);
            } else if (simAct === 'light') {
                if (spoilVal <= fearVal) spoilVal = Math.min(100, spoilVal + 1);
                else fearVal = Math.min(100, fearVal + 1);
            }
            if ((simAct === 'hard' || simAct === 'light') && (spoilVal - fearVal) > 30) {
                fearVal = Math.min(100, fearVal + 2);
                spoilVal = Math.max(0, spoilVal - 1);
            }
            m.loyalSpoil = spoilVal;
            m.loyalFear = fearVal;

            if ((simAct === 'hard' || simAct === 'light') && evalNow?.recommendation?.drill) {
                const drill = evalNow.recommendation.drill;
                const f = evalNow.recommendation.forecast || estimateDrillOutcome(norm, drill, {
                    itemId: simItem,
                    spoilerMode: options.spoilerMode || 'trainer'
                });
                const pMid = f
                    ? Math.round((f.primaryGain.effectiveMin + f.primaryGain.effectiveMax) / 2)
                    : (simAct === 'hard' ? 14 : 8);
                m.stats[drill.primary] = Math.min(STAT_CAP, (m.stats[drill.primary] || 100) + pMid);
                if (drill.secondary !== null) {
                    const sMid = f?.secondaryGain
                        ? Math.round((f.secondaryGain.effectiveMin + f.secondaryGain.effectiveMax) / 2)
                        : 4;
                    m.stats[drill.secondary] = Math.min(STAT_CAP, (m.stats[drill.secondary] || 100) + sMid);
                }
                if (drill.penalty !== null) {
                    const penMid = f?.penaltyDrop
                        ? Math.round((f.penaltyDrop.min + f.penaltyDrop.max) / 2)
                        : 4;
                    m.stats[drill.penalty] = Math.max(1, (m.stats[drill.penalty] || 100) - penMid);
                }
                if (m.motivation && typeof m.motivation === 'object') {
                    Object.keys(m.motivation).forEach(k => {
                        const cur = Number(m.motivation[k] ?? 50);
                        m.motivation[k] = k === drill.motivKey
                            ? Math.max(25, cur - 3)
                            : Math.min(90, cur + 1);
                    });
                }
            }

            if (snap.game) {
                snap.game.week = (snap.game.week || 0) + 1;
                if (itemCost > 0) {
                    snap.game.money = Math.max(0, (snap.game.money || 0) - itemCost);
                }
                if ((snap.game.week % 4) === 0) {
                    const food = evalNow?.coaching?.monthlyFood;
                    const canBuyFood = food && (snap.game.money || 0) >= (food.cost || 0);
                    const foodId = canBuyFood ? food.id : 0;
                    const foodCost = canBuyFood ? (food.cost || 0) : ((snap.game.money || 0) >= 10 ? 10 : 0);
                    snap.game.money = Math.max(0, (snap.game.money || 0) - foodCost);
                    m.stress = Math.max(0, (m.stress || 0) + getMonthlyFoodStressDelta(norm, foodId));
                }
            }
        }
        return snap;
    }

    const COPILOT_EXPORTS = {
        LIFE_STAGES,
        LIFE_TYPES,
        LIFE_STAGE_THRESHOLDS,
        LIFE_STAGE_MULTIPLIERS,
        LIFE_STAGE_SHORT_FOCUS,
        MR2_MONTHS,
        RANKS,
        DRILLS,
        BUILD_FOCUSES,
        ITEM_CATALOG,
        calcLifeStageFromLifespan,
        calcLifespanIndex,
        calcMr2Calendar,
        normalizeSnapshot,
        simulateActionOutcome,
        estimateDrillOutcome,
        buildMonsterTrainingProfile,
        evaluateMonsterCondition,
        evaluateWeeklyCoaching,
        evaluateBreedingAlignment,
        planFourWeekSchedule,
        evaluateCopilot,
        getMockScenarios,
        buildMockSnapshot,
        advanceMockSnapshot
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = COPILOT_EXPORTS;
    }
    if (root) {
        Object.assign(root, COPILOT_EXPORTS);
    }
})(typeof window !== 'undefined' ? window : globalThis);
