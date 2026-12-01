// advisor.js — Motor de Matchmaking (Advisor) & Otimizador de Pai 2 (Fiel às 334 combinações válidas)
(function (root) {
    'use strict';

    const varRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./variations_data.js')
        : root;
    const dataRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./data.js')
        : root;
    const breedRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./breeding.js')
        : root;

    const { VARIATIONS, hasValidCombo, isRareSubKey } = varRef;
    const { GAIN_TO_MULT, MONSTER_DATA, BREED_LIST, STARTER_BREEDS } = dataRef;
    const {
        get_breed,
        get_combined_gains,
        get_combined_baseline,
        calc_lifespan,
        calc_adjusted,
        get_baseline_order,
        count_matches,
        breed_child_name,
        normalizeParentSub
    } = breedRef;

    function resolveAllowedPool(options) {
        if (Array.isArray(options?.allowedBreeds) && options.allowedBreeds.length > 0) {
            const valid = options.allowedBreeds.filter(b => Boolean(MONSTER_DATA[b]));
            if (valid.length > 0) return valid;
        }
        return options?.starterOnly ? STARTER_BREEDS : BREED_LIST;
    }

    /**
     * Calcula os status mínimos que um monstro (main/sub) precisa ter
     * para alinhar sua ordem ajustada com targetOrderIdx, gastando o menor esforço possível.
     */
    function computeMinimalStatsForOrder(main, sub, targetOrderIdx, minStatsOverride) {
        const effectiveSub = sub || main;
        const gains = get_combined_gains(main, effectiveSub);
        const baseline = get_combined_baseline(main, effectiveSub);
        const mults = gains.map(g => GAIN_TO_MULT[g] ?? 1.0);
        const stats = [0, 0, 0, 0, 0, 0];

        let maxLowerAdj = 0;

        for (let pos = 5; pos >= 0; pos--) {
            const idx = targetOrderIdx[pos];
            const floorVal = minStatsOverride
                ? Math.max(baseline[idx], Math.min(999, Math.floor(minStatsOverride[idx] || 0)))
                : baseline[idx];

            if (mults[idx] === 0) {
                stats[idx] = floorVal;
                continue;
            }

            const targetAdj = (pos === 5) ? 0 : (maxLowerAdj + 5);
            let req = Math.ceil(targetAdj / mults[idx]);
            req = Math.max(floorVal, Math.min(999, req));

            while (req < 999 && pos < 5 && Math.floor(req * mults[idx]) <= maxLowerAdj) {
                req++;
            }

            stats[idx] = req;
            const actualAdj = Math.floor(req * mults[idx]);
            if (actualAdj > maxLowerAdj) {
                maxLowerAdj = actualAdj;
            }
        }

        const adjInfo = calc_adjusted(main, effectiveSub, stats);
        const targetOrderAbbr = targetOrderIdx.map(i => dataRef.STAT_ABBR[i]);
        const matches = count_matches(adjInfo.order_abbr, targetOrderAbbr);

        let effort = 0;
        let totalStats = 0;
        for (let i = 0; i < 6; i++) {
            effort += Math.max(0, stats[i] - baseline[i]);
            totalStats += stats[i];
        }

        return {
            stats,
            baseline,
            adjusted: adjInfo.adjusted,
            order_abbr: adjInfo.order_abbr,
            order_idx: adjInfo.order_idx,
            matches,
            effort,
            totalStats
        };
    }

    /**
     * Encontra os melhores parceiros (Pai 2) para um Pai 1 informado.
     */
    function findBestPartners(p1, options = {}) {
        const limit = options.limit || 6;

        if (!p1 || !get_breed(p1.main)) return [];
        const p1Sub = normalizeParentSub(p1.main, p1.sub);
        const p1IsRare = isRareSubKey && isRareSubKey(p1Sub);
        const p1Stats = (p1.stats || [0,0,0,0,0,0]).map(v => Math.max(0, Math.min(999, Math.floor(Number(v) || 0))));
        const p1Calc = calc_adjusted(p1.main, p1Sub, p1Stats);

        const pool = resolveAllowedPool(options);
        const poolSet = new Set(pool);
        const bestByPartner = new Map();

        const p1Slots = p1IsRare ? [p1.main] : (p1Sub === p1.main ? [p1.main] : [p1.main, p1Sub]);

        const partnerPairs = [];
        if (Array.isArray(VARIATIONS) && VARIATIONS.length > 0) {
            for (let i = 0; i < VARIATIONS.length; i++) {
                const v = VARIATIONS[i];
                if (v.isRare) continue;
                if (poolSet.has(v.main) && poolSet.has(v.sub)) {
                    partnerPairs.push([v.main, v.sub]);
                }
            }
        } else {
            for (let i = 0; i < pool.length; i++) {
                for (let j = 0; j < pool.length; j++) {
                    partnerPairs.push([pool[i], pool[j]]);
                }
            }
        }

        for (let idx = 0; idx < partnerPairs.length; idx++) {
            const [p2Main, p2Sub] = partnerPairs[idx];
            const childCombos = new Set();
            const p2Slots = p2Main === p2Sub ? [p2Main] : [p2Main, p2Sub];
            const allSlots = Array.from(new Set([...p1Slots, ...p2Slots]));

            p1Slots.forEach(b1 => allSlots.forEach(b2 => {
                if (!hasValidCombo || hasValidCombo(b1, b2)) childCombos.add(`${b1}|${b2}`);
            }));
            p2Slots.forEach(b1 => allSlots.forEach(b2 => {
                if (!hasValidCombo || hasValidCombo(b1, b2)) childCombos.add(`${b1}|${b2}`);
            }));

            childCombos.forEach(combo => {
                const [cm, cs] = combo.split('|');
                const bl = get_baseline_order(cm, cs);

                const m1 = count_matches(p1Calc.order_abbr, bl.order_abbr);
                if (m1 < 4) return;

                const minP2 = computeMinimalStatsForOrder(p2Main, p2Sub, bl.order_idx);
                const m2 = minP2.matches;
                const total_matches = m1 + m2;
                if (total_matches < 10) return;

                const factor = (total_matches / 24) + 0.10 + (total_matches === 12 ? 0.04 : 0.02);
                const predicted_stats = [];
                let predTotal = 0;
                for (let k = 0; k < 6; k++) {
                    const inherited = Math.floor(((p1Stats[k] + minP2.stats[k]) / 2) * factor);
                    const val = Math.min(999, Math.max(1, bl.baseline[k] + inherited));
                    predicted_stats.push(val);
                    predTotal += val;
                }

                const lifespan = calc_lifespan(cm, cs);
                const partnerKey = `${p2Main}|${p2Sub}`;

                const candidate = {
                    p2Main,
                    p2Sub,
                    p2Starter: Boolean(MONSTER_DATA[p2Main].starter && MONSTER_DATA[p2Sub].starter),
                    p2Stats: minP2.stats,
                    p2Baseline: minP2.baseline,
                    p2Effort: minP2.effort,
                    p2TotalStats: minP2.totalStats,
                    p2ActualOrder: minP2.order_abbr,
                    childMain: cm,
                    childSub: cs,
                    childName: breed_child_name(cm, cs),
                    childOrder: bl.order_abbr,
                    childLifespan: lifespan,
                    m1,
                    m2,
                    total_matches,
                    predicted_stats,
                    predTotal
                };

                const existing = bestByPartner.get(partnerKey);
                if (
                    !existing ||
                    candidate.total_matches > existing.total_matches ||
                    (candidate.total_matches === existing.total_matches && candidate.p2Effort < existing.p2Effort) ||
                    (candidate.total_matches === existing.total_matches && candidate.p2Effort === existing.p2Effort && candidate.predTotal > existing.predTotal)
                ) {
                    bestByPartner.set(partnerKey, candidate);
                }
            });
        }

        const results = Array.from(bestByPartner.values());
        results.sort((a, b) => {
            if (b.total_matches !== a.total_matches) return b.total_matches - a.total_matches;
            if (a.p2Effort !== b.p2Effort) return a.p2Effort - b.p2Effort;
            return b.predTotal - a.predTotal;
        });

        return results.slice(0, limit);
    }

    /**
     * Otimiza os stats do Pai 2 atual para maximizar o match com o melhor filhote possível.
     */
    function optimizeParent2ForChild(p1, p2Main, p2Sub, targetChildMain, targetChildSub) {
        if (!p1 || !get_breed(p1.main) || !get_breed(p2Main)) return null;
        const p1Sub = normalizeParentSub(p1.main, p1.sub);
        const p2EffSub = normalizeParentSub(p2Main, p2Sub);
        const p1Stats = (p1.stats || [0,0,0,0,0,0]).map(v => Math.max(0, Math.min(999, Math.floor(Number(v) || 0))));
        const p1Calc = calc_adjusted(p1.main, p1Sub, p1Stats);

        let chosenMain = targetChildMain;
        let chosenSub = targetChildSub;

        if (!get_breed(chosenMain)) {
            const p1Slots = (isRareSubKey && isRareSubKey(p1Sub)) ? [p1.main] : (p1Sub === p1.main ? [p1.main] : [p1.main, p1Sub]);
            const p2Slots = (isRareSubKey && isRareSubKey(p2EffSub)) ? [p2Main] : (p2EffSub === p2Main ? [p2Main] : [p2Main, p2EffSub]);
            const allSlots = Array.from(new Set([...p1Slots, ...p2Slots]));

            const combos = new Set();
            p1Slots.forEach(b1 => allSlots.forEach(b2 => {
                if (!hasValidCombo || hasValidCombo(b1, b2)) combos.add(`${b1}|${b2}`);
            }));
            p2Slots.forEach(b1 => allSlots.forEach(b2 => {
                if (!hasValidCombo || hasValidCombo(b1, b2)) combos.add(`${b1}|${b2}`);
            }));
            if (combos.size === 0) combos.add(`${p1.main}|${p1.main}`);

            let bestScore = -1;
            combos.forEach(c => {
                const [cm, cs] = c.split('|');
                const bl = get_baseline_order(cm, cs);
                const m1 = count_matches(p1Calc.order_abbr, bl.order_abbr);
                const minP2 = computeMinimalStatsForOrder(p2Main, p2EffSub, bl.order_idx);
                const score = m1 + minP2.matches;
                if (score > bestScore) {
                    bestScore = score;
                    chosenMain = cm;
                    chosenSub = cs;
                }
            });
        }

        const bl = get_baseline_order(chosenMain, chosenSub || chosenMain);
        const minP2 = computeMinimalStatsForOrder(p2Main, p2EffSub, bl.order_idx);

        return {
            childMain: chosenMain,
            childSub: chosenSub || chosenMain,
            childName: breed_child_name(chosenMain, chosenSub || chosenMain),
            p2Stats: minP2.stats,
            matchesP2: minP2.matches,
            effort: minP2.effort
        };
    }

    const ADVISOR_EXPORTS = {
        computeMinimalStatsForOrder,
        findBestPartners,
        optimizeParent2ForChild
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = ADVISOR_EXPORTS;
    }
    if (root) {
        Object.assign(root, ADVISOR_EXPORTS);
    }
})(typeof window !== 'undefined' ? window : globalThis);
