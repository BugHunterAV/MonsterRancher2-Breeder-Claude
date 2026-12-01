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

    const { STAT_ABBR, STAT_NAMES, GAIN_TO_GRADE, MONSTER_DATA } = dataRef;
    const { getVariation } = varRef;
    const { calc_adjusted, get_baseline_order, count_matches, get_combined_gains, normalizeParentSub } = breedRef;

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

    const ITEM_CATALOG = {
        0: { id: 0, name: 'Potato', cost: 0, role: 'food', label: 'Potato' },
        1: { id: 1, name: 'Fish', cost: 50, role: 'food', label: 'Fish' },
        2: { id: 2, name: 'Meat', cost: 100, role: 'food', label: 'Meat' },
        3: { id: 3, name: 'Milk', cost: 20, role: 'food', label: 'Milk' },
        4: { id: 4, name: 'Cup Jelly', cost: 30, role: 'stress', stressDelta: -4, fatigueDelta: 0, label: 'Cup Jelly' },
        5: { id: 5, name: 'Tablets', cost: 200, role: 'monthly', stressDelta: -15, fatigueDelta: 0, label: 'Tablets' },
        6: { id: 6, name: 'Sculpture', cost: 300, role: 'special', label: 'Sculpture' },
        7: { id: 7, name: "Gemini's Pot", cost: 2000, role: 'passive', stressReduction: 3, label: "Gemini's Pot" },
        8: { id: 8, name: 'Lump of Ice', cost: 300, role: 'fatigue', stressDelta: 0, fatigueDelta: -20, label: 'Lump of Ice' },
        9: { id: 9, name: 'Fire Stone', cost: 500, role: 'special', label: 'Fire Stone' },
        14: { id: 14, name: 'Mango', cost: 500, role: 'food', label: 'Mango' },
        15: { id: 15, name: 'Candy', cost: 50, role: 'food', label: 'Candy' },
        16: { id: 16, name: 'Smoked Snake', cost: 150, role: 'food', label: 'Smoked Snake' },
        17: { id: 17, name: 'Apple Cake', cost: 200, role: 'food', label: 'Apple Cake' },
        18: { id: 18, name: 'Mint Leaf', cost: 300, role: 'stress', stressMult: 0.5, fatigueDelta: 0, label: 'Mint Leaf' },
        19: { id: 19, name: 'Powder', cost: 100, role: 'special', label: 'Powder' },
        20: { id: 20, name: 'Sweet Jelly', cost: 150, role: 'food', label: 'Sweet Jelly' },
        21: { id: 21, name: 'Sour Jelly', cost: 150, role: 'food', label: 'Sour Jelly' },
        22: { id: 22, name: "Crab's Claw", cost: 300, role: 'special', label: "Crab's Claw" },
        23: { id: 23, name: 'Nuts Oil', cost: 500, role: 'fatigue', stressDelta: 0, fatigueDelta: -28, label: 'Nuts Oil' },
        25: { id: 25, name: 'Star Prune', cost: 300, role: 'special', label: 'Star Prune' },
        26: { id: 26, name: 'Golden Peach', cost: 0, role: 'peach', lifespanBonus: 50, label: 'Golden Peach' },
        27: { id: 27, name: 'Silver Peach', cost: 0, role: 'peach', lifespanBonus: 25, label: 'Silver Peach' },
        30: { id: 30, name: 'Magic Banana', cost: 1000, role: 'special', label: 'Magic Banana' },
        130: { id: 130, name: 'None', cost: 0, role: 'none', label: 'Nenhum' },
        255: { id: 255, name: 'None', cost: 0, role: 'none', label: 'Nenhum' }
    };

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
        const invIds = new Set(inventory.map(item => Number(item?.id ?? item)));
        const geminiPotsCount = inventory.filter(item => Number(item?.id ?? item) === 7).length;

        const lifeStage = Math.max(0, Math.min(9, Math.floor(Number(m.lifeStage ?? 4) || 0)));
        const lifeType = Math.max(0, Math.min(4, Math.floor(Number(m.lifeType ?? (variation ? variation.growthId - 1 : 0)) || 0)));
        const rank = Math.max(0, Math.min(5, Math.floor(Number(m.rank ?? 0) || 0)));

        return {
            source: rawInput.source || m.source || 'manual',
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
            form: Math.floor(Number(m.form ?? 0) || 0),
            loyalSpoil: Math.max(0, Math.floor(Number(m.loyalSpoil ?? 50) || 0)),
            loyalFear: Math.max(0, Math.floor(Number(m.loyalFear ?? 30) || 0)),
            growthRates,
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
            week: g.week ?? null,
            inventory,
            invIds,
            geminiPotsCount,
            unlockedBreeds: Array.isArray(g.unlockedBreeds) ? g.unlockedBreeds : []
        };
    }

    function simulateActionOutcome(state, itemId, actionType) {
        let f = Math.max(0, Number(state.fatigue) || 0);
        let s = Math.max(0, Number(state.stress) || 0);
        const passiveRed = Math.min(6, (state.geminiPotsCount || 0) * 3);
        const effItem = state.itemUsed ? 0 : (Number(itemId) || 0);

        if (effItem === 23) {
            f = Math.max(0, f - 28);
            // Bonus oficial MR2: Arrow Head, Henger e Durahan reduzem 20% do estresse com Nuts Oil
            const nutsOilBonusBreeds = new Set(['Arrow Head', 'Henger', 'Durahan']);
            if (nutsOilBonusBreeds.has(state.main) || nutsOilBonusBreeds.has(state.sub)) {
                s = Math.floor(s * 0.8);
            }
        } else if (effItem === 8) {
            f = Math.max(0, f - 20);
        } else if (effItem === 18) {
            s = Math.floor(s * 0.5);
        } else if (effItem === 5) {
            s = (state.itemDislike === 5) ? (s + 25) : Math.max(0, s - 15);
        } else if (effItem === 4) {
            s = Math.max(0, s - 4);
        }

        if (effItem > 0 && effItem !== 5 && state.itemDislike === effItem) {
            s += 20;
        }

        if (actionType === 'hard') {
            f += 15;
            s += Math.max(2, 12 - passiveRed);
        } else if (actionType === 'light') {
            f += 10;
            s += Math.max(1, 5 - passiveRed);
        } else if (actionType === 'rest') {
            f = Math.max(0, f - 35);
            s = Math.max(0, s - 8 - passiveRed);
        } else if (actionType === 'errantry') {
            f += 45;
            s += Math.max(8, 20 - passiveRed);
        } else if (actionType === 'tournament') {
            f += 25;
            s += Math.max(5, 15 - passiveRed);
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

    function derivePriorityStats(state, userPriority) {
        const unmaxed = [0, 1, 2, 3, 4, 5].filter(i => state.stats[i] < STAT_CAP);
        if (!unmaxed.length) return [];

        if (Array.isArray(userPriority) && userPriority.length > 0) {
            const validOpen = userPriority.filter(idx => idx >= 0 && idx <= 5 && state.stats[idx] < STAT_CAP);
            if (validOpen.length > 0) return validOpen;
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

    function rankDrills(state, allowedType, priorityStats, alignmentInfo) {
        const priSet = new Set(priorityStats);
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
                } else {
                    score += effectivePrimaryGain * 16;
                    if (drill.secondary !== null && state.stats[drill.secondary] < STAT_CAP) {
                        score += effectiveSecondaryGain * 5;
                    }
                    if (priSet.has(drill.primary)) score += 24;
                    if (drill.secondary !== null && state.stats[drill.secondary] < STAT_CAP && priSet.has(drill.secondary)) score += 8;
                    if (drill.type === 'hard') score += 10;

                    if (drill.penalty !== null) {
                        if (priSet.has(drill.penalty)) score -= 28;
                        else if (state.growthRates[drill.penalty] >= 4) score -= 10;
                    }

                    // Compensa LIF ou SKI muito defasados
                    if (drill.primary === 0 && state.stats[0] < avgStat * 0.65) score += 14;
                    if (drill.primary === 3 && state.stats[3] < avgStat * 0.72) score += 14;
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

                const motiv = Number(state.motivation[drill.motivKey] || 50);
                score += (motiv - 50) * 0.15;
            }

            return {
                ...drill,
                isCapped,
                score: Math.round(score),
                primaryAbbr: STAT_ABBR[drill.primary],
                secondaryAbbr: drill.secondary !== null ? STAT_ABBR[drill.secondary] : null,
                penaltyAbbr: drill.penalty !== null ? STAT_ABBR[drill.penalty] : null,
                primaryGrade: GAIN_TO_GRADE[effectivePrimaryGain] || 'C',
                motivation: Number(state.motivation[drill.motivKey] || 50)
            };
        }).sort((a, b) => b.score - a.score);
    }

    function chooseBestWeeklyItem(state, actionType) {
        if (state.itemUsed) {
            return { itemId: 0, label: 'Ja usou item esta semana', cost: 0, available: false };
        }

        const candidateIds = [0, 23, 18, 8, 4];
        const canAffordOrOwn = (id) => {
            if (id === 0) return true;
            if (state.invIds.has(id)) return true;
            const cost = ITEM_CATALOG[id]?.cost ?? 9999;
            return state.money >= cost;
        };

        let best = null;
        for (const id of candidateIds) {
            if (id > 0 && state.itemDislike === id) continue;
            if (!canAffordOrOwn(id)) continue;

            const sim = simulateActionOutcome(state, id, actionType);
            if (sim.extraWeeksLost > 0 && actionType !== 'rest') continue;

            // Penaliza custo para preferir economizar quando 0 ja e seguro
            const costPenalty = id === 0 ? 0 : (state.invIds.has(id) ? 4 : (ITEM_CATALOG[id]?.cost || 300) / 35);
            const liPenalty = sim.li * 0.6;
            const totalPenalty = costPenalty + liPenalty;

            if (!best || totalPenalty < best.totalPenalty) {
                best = {
                    itemId: id,
                    label: id === 0 ? 'Nenhum item necessario' : (ITEM_CATALOG[id]?.label || `Item #${id}`),
                    owned: id > 0 && state.invIds.has(id),
                    cost: id > 0 && !state.invIds.has(id) ? (ITEM_CATALOG[id]?.cost || 0) : 0,
                    sim,
                    totalPenalty
                };
            }
        }

        if (!best) {
            // Fallback mesmo com LI alto (caso precise de alivio maximo antes de Rest)
            const reliefOptions = [18, 23, 8, 4, 0].filter(id => id === 0 || (state.itemDislike !== id && canAffordOrOwn(id)));
            const picked = reliefOptions.reduce((acc, id) => {
                const sim = simulateActionOutcome(state, id, actionType);
                if (!acc || sim.li < acc.sim.li) return { itemId: id, sim };
                return acc;
            }, null);
            const pid = picked ? picked.itemId : 0;
            return {
                itemId: pid,
                label: pid === 0 ? 'Sem item (orcamento baixo)' : (ITEM_CATALOG[pid]?.label || 'Item'),
                owned: pid > 0 && state.invIds.has(pid),
                cost: pid > 0 && !state.invIds.has(pid) ? (ITEM_CATALOG[pid]?.cost || 0) : 0,
                sim: picked ? picked.sim : simulateActionOutcome(state, 0, actionType)
            };
        }
        return best;
    }

    function buildThreeWeekProjection(state, firstItem, firstAction, firstDrill, options, spoilerMode) {
        const weeks = [];
        let cursor = {
            ...state,
            stats: state.stats.slice(),
            invIds: new Set(state.invIds)
        };

        for (let step = 0; step < 3; step++) {
            const openStats = [0, 1, 2, 3, 4, 5].filter(i => cursor.stats[i] < STAT_CAP);
            const stepPriority = derivePriorityStats(cursor, options.priorityStats);
            const stepAlign = options.goalMode === 'breeding'
                ? evaluateBreedingAlignment(cursor, options.breedingTarget)
                : null;
            const stepRanked = rankDrills(cursor, 'both', stepPriority, stepAlign);

            let chosenItem;
            let chosenAct = step === 0 ? firstAction : null;
            let chosenDrill = step === 0 ? firstDrill : null;
            let drillLabel = '';
            let drillId = chosenAct;

            if (step === 0) {
                chosenItem = firstItem;
            } else {
                cursor.itemUsed = false;
                const liNow = calcLifespanIndex(cursor.fatigue, cursor.stress);
                if (!openStats.length || stepRanked.every(d => d.isCapped)) {
                    chosenAct = (options.goalMode === 'breeding' && stepAlign && stepAlign.matches >= 6) ? 'freeze' : 'tournament';
                    chosenItem = { itemId: 0, label: 'Nenhum item necessario', cost: 0 };
                    chosenDrill = null;
                } else if (liNow.li >= 68 || cursor.fatigue >= 62 || cursor.stress >= 32) {
                    chosenAct = 'rest';
                    chosenItem = chooseBestWeeklyItem(cursor, 'rest');
                    chosenDrill = null;
                } else {
                    const bestHard = stepRanked.find(d => d.type === 'hard' && !d.isCapped);
                    const bestLight = stepRanked.find(d => d.type === 'light' && !d.isCapped) || stepRanked[0];
                    const tryHard = Boolean(
                        bestHard
                        && (cursor.lifeStageInfo.phase === 'prime' || cursor.lifeStageInfo.phase === 'pre_prime')
                        && bestHard.score >= (bestLight ? bestLight.score - 5 : -999)
                    );
                    const hardItem = tryHard ? chooseBestWeeklyItem(cursor, 'hard') : null;
                    if (hardItem && hardItem.sim && hardItem.sim.li < 70 && cursor.money >= 500) {
                        chosenAct = 'hard';
                        chosenItem = hardItem;
                        chosenDrill = bestHard;
                    } else {
                        chosenAct = 'light';
                        chosenItem = chooseBestWeeklyItem(cursor, 'light');
                        chosenDrill = bestLight;
                    }
                }
            }

            if (chosenAct === 'hard' && chosenDrill) {
                drillId = chosenDrill.id;
                drillLabel = `Hard: ${chosenDrill.name} (+${chosenDrill.primaryAbbr})`;
                cursor.stats[chosenDrill.primary] = Math.min(STAT_CAP, cursor.stats[chosenDrill.primary] + 14);
                if (chosenDrill.secondary !== null) {
                    cursor.stats[chosenDrill.secondary] = Math.min(STAT_CAP, cursor.stats[chosenDrill.secondary] + 4);
                }
                if (chosenDrill.penalty !== null) {
                    cursor.stats[chosenDrill.penalty] = Math.max(1, cursor.stats[chosenDrill.penalty] - 4);
                }
            } else if (chosenAct === 'light' && chosenDrill) {
                drillId = chosenDrill.id;
                drillLabel = `Light: ${chosenDrill.name} (+${chosenDrill.primaryAbbr})`;
                cursor.stats[chosenDrill.primary] = Math.min(STAT_CAP, cursor.stats[chosenDrill.primary] + 8);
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

            const simAction = (chosenAct === 'freeze') ? 'rest' : chosenAct;
            const sim = simulateActionOutcome(cursor, chosenItem.itemId, simAction);

            weeks.push({
                offset: step,
                title: step === 0 ? 'Agora' : `Semana +${step}`,
                itemId: chosenItem.itemId || 0,
                itemLabel: chosenItem.label,
                drillId,
                actionLabel: drillLabel,
                actionType: chosenAct,
                afterZone: sim.zone,
                afterLI: spoilerMode === 'minmax' ? sim.li : null
            });

            cursor.fatigue = sim.fatigue;
            cursor.stress = sim.stress;
            if (chosenItem.cost > 0) cursor.money = Math.max(0, cursor.money - chosenItem.cost);
        }
        return weeks;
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
        const goalMode = options.goalMode === 'breeding' ? 'breeding' : 'competitive';
        const priorityStats = derivePriorityStats(state, options.priorityStats);
        const alignmentInfo = goalMode === 'breeding'
            ? evaluateBreedingAlignment(state, options.breedingTarget)
            : null;

        const currentLI = calcLifespanIndex(state.fatigue, state.stress);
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
                message: 'Rejeita Nuts Oil! O plano priorizou Lump of Ice ou descanso extra em vez de Nuts Oil.'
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

        // 3. Alertas de Orcamento, Forma, Lealdade
        const lowBudget = state.money < 500 && !state.invIds.has(23) && !state.invIds.has(18);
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
                message: 'Acima do peso ideal; evite abusar de doces/Cup Jelly fora de hora.'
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

        // 5. Decisao Nao-Linear Estilo GPS
        const rankedAll = rankDrills(state, 'both', priorityStats, alignmentInfo);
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

        const lightBestItem = chooseBestWeeklyItem(state, 'light');
        const hardBestItem = chooseBestWeeklyItem(state, 'hard');
        const restBestItem = chooseBestWeeklyItem(state, 'rest');

        let mode = 'train';
        let severity = 'safe';
        let headline = '';
        let reason = '';
        let actionType = 'light';
        let chosenItem = lightBestItem;
        let recommendedDrill = topLight;

        const needsRecovery = currentLI.li >= 70
            || state.fatigue >= 65
            || state.stress >= 35
            || (lightBestItem.sim && lightBestItem.sim.li >= 70);

        if (needsRecovery) {
            mode = 'recovery';
            severity = 'critical';
            actionType = 'rest';
            chosenItem = restBestItem;
            recommendedDrill = null;
            headline = 'Recuperacao Imediata: Restar esta semana';
            reason = spoilerMode === 'minmax'
                ? `LI atual em ${currentLI.li} (Fadiga ${state.fatigue}, Estresse ${state.stress}) — seguir treinando queimaria semanas extras de vida.`
                : 'Cansaço e tensao acumulados passaram do ponto seguro. Descanse agora para proteger a vida util antes de retomar o treino.';
        } else if (goalMode === 'breeding' && alignmentInfo && alignmentInfo.matches >= 6) {
            mode = 'freeze_ready';
            severity = 'gold';
            actionType = 'freeze';
            chosenItem = { itemId: 0, label: 'Nenhum item necessario', cost: 0 };
            recommendedDrill = null;
            headline = `Alinhamento 6/6 concluido para ${alignmentInfo.childMain}!`;
            reason = 'A ordem genética ja bate 100% com o alvo. Hora ideal de congelar na Geladeira para nao perder o alinhamento.';
        } else if (unmaxedStats.length === 0 || rankedAll.every(d => d.isCapped)) {
            mode = 'maxed_out';
            severity = 'gold';
            actionType = 'tournament';
            chosenItem = { itemId: 0, label: 'Nenhum item necessario', cost: 0 };
            recommendedDrill = null;
            headline = 'Atributos no Maximo (999/999)! Foque em Torneios ou Congele';
            reason = 'Todos os atributos treinaveis bateram o teto de 999. Nao gaste semanas em drills — conquiste o Hall of Fame ou congele.';
        } else if (state.lifeStageInfo.phase === 'decline') {
            mode = 'decline';
            severity = 'warn';
            if (goalMode === 'breeding' && alignmentInfo && alignmentInfo.matches >= 5) {
                actionType = 'freeze';
                chosenItem = { itemId: 0, label: 'Nenhum item necessario', cost: 0 };
                recommendedDrill = null;
                headline = `Declinio com alinhamento ${alignmentInfo.matches}/6 — Recomenda-se Congelar`;
                reason = 'Os ganhos semanais cairam na fase Veterano/Idoso; vale congelar agora para preservar os stats na cruza.';
            } else {
                actionType = 'light';
                chosenItem = lightBestItem;
                recommendedDrill = topLight;
                headline = `Fase de Declinio: Focar Torneios ou ${topLight.name}`;
                reason = 'Ganhos de treino estao baixos nesta fase; priorize fechar torneios de Rank ou manter forma com Light Drill seguro.';
            }
        } else if (state.lifeStageInfo.phase === 'early' && currentLI.li < 30 && goalMode === 'competitive' && state.money >= 1500) {
            mode = 'errantry_window';
            severity = 'info';
            actionType = 'light';
            chosenItem = lightBestItem;
            recommendedDrill = topLight;
            headline = `Janela de Errantry ou ${topLight.name} (+${topLight.primaryAbbr})`;
            reason = 'Ainda antes do Prime: otimo momento para mandar em Errantry e aprender tecnicas sem sacrificar o pico de crescimento.';
            alerts.unshift({
                level: 'info',
                priority: 'secondary',
                itemId: 0,
                title: 'Melhor Janela para Errantry',
                message: 'A fase inicial (Crianca/Adolescente) e a hora certa de buscar golpes em Errantry antes de entrar no Prime.'
            });
        } else {
            // Prime, Pre-Prime ou treino normal
            const canDoHardSafely = Boolean(
                topHard
                && !topHard.isCapped
                && hardBestItem.sim
                && hardBestItem.sim.li < 70
                && !lowBudget
                && (state.lifeStageInfo.phase === 'prime' || currentLI.li <= 28)
                && topHard.score >= (topLight.score - 5)
            );

            if (canDoHardSafely) {
                mode = state.lifeStageInfo.phase === 'prime' ? 'prime_push' : 'train_hard';
                severity = state.lifeStageInfo.phase === 'prime' ? 'gold' : 'safe';
                actionType = 'hard';
                chosenItem = hardBestItem;
                recommendedDrill = topHard;
                headline = `Hard Drill: ${topHard.name} (+${topHard.primaryAbbr})`;
                reason = state.lifeStageInfo.phase === 'prime'
                    ? `No auge (Prime), ${topHard.name} maximiza seu ganho principal${topHard.penaltyAbbr ? ` (atencao a leve queda em ${topHard.penaltyAbbr})` : ''}.`
                    : `Energia sobrando para acelerar com ${topHard.name} mantendo o indice de vida seguro.`;
            } else {
                mode = lowBudget ? 'economy' : 'train_light';
                severity = 'safe';
                actionType = 'light';
                chosenItem = lightBestItem;
                recommendedDrill = topLight;
                headline = `Light Drill: ${topLight.name} (+${topLight.primaryAbbr})`;
                reason = lowBudget
                    ? `Modo economico com ${topLight.name}: zero penalidade de status e baixo custo de fadiga.`
                    : `Treino limpo e seguro com ${topLight.name}, sem derrubar nenhum outro atributo.`;
            }
        }

        const projection = buildThreeWeekProjection(state, chosenItem, actionType, recommendedDrill, { priorityStats: options.priorityStats, goalMode, breedingTarget: options.breedingTarget }, spoilerMode);
        const afterOutcome = simulateActionOutcome(
            state,
            chosenItem.itemId || 0,
            actionType === 'freeze' ? 'rest' : actionType
        );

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

        return {
            ready: true,
            spoilerMode,
            goalMode,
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
                drill: recommendedDrill
            },
            afterOutcome,
            priorityStats: priorityStats.map(idx => ({ index: idx, abbr: STAT_ABBR[idx], name: STAT_NAMES[idx], grade: GAIN_TO_GRADE[state.growthRates[idx]] })),
            rankedDrills: rankedAll.slice(0, 6),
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
                week: 128,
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
                age: 128,
                stats: [265, 210, 415, 560, 435, 165],
                lifespan: 192,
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
            base.monster = {
                ...base.monster,
                name: 'ApexTiger',
                main: 'Tiger',
                sub: 'Suezo',
                age: 168,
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
            base.game.inventory = [{ slot: 0, id: 18, name: 'Mint Leaf' }, { slot: 1, id: 23, name: 'Nuts Oil' }];
            base.monster = {
                ...base.monster,
                name: 'Rex',
                main: 'Zuum',
                sub: 'Zuum',
                age: 96,
                stats: [280, 310, 175, 290, 260, 240],
                lifespan: 210,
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
            base.game.inventory = [{ slot: 0, id: 23, name: 'Nuts Oil' }, { slot: 1, id: 18, name: 'Mint Leaf' }];
            base.monster = {
                ...base.monster,
                name: 'Pudding',
                main: 'Mocchi',
                sub: 'Plant',
                age: 112,
                stats: [340, 230, 290, 390, 360, 270],
                lifespan: 250,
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
            base.game.inventory = [];
            base.monster = {
                ...base.monster,
                name: 'Breeze',
                main: 'Hare',
                sub: 'Hare',
                age: 36,
                stats: [125, 220, 80, 175, 240, 70],
                lifespan: 264,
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
            base.monster = {
                ...base.monster,
                name: 'DainaBase',
                main: 'Pixie',
                sub: 'Dragon',
                age: 140,
                stats: [210, 260, 520, 310, 395, 175],
                lifespan: 130,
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

    const COPILOT_EXPORTS = {
        LIFE_STAGES,
        LIFE_TYPES,
        RANKS,
        DRILLS,
        ITEM_CATALOG,
        calcLifespanIndex,
        normalizeSnapshot,
        simulateActionOutcome,
        evaluateBreedingAlignment,
        evaluateCopilot,
        getMockScenarios,
        buildMockSnapshot
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = COPILOT_EXPORTS;
    }
    if (root) {
        Object.assign(root, COPILOT_EXPORTS);
    }
})(typeof window !== 'undefined' ? window : globalThis);
