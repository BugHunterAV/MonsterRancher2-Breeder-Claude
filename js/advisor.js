// advisor.js — Motor de Matchmaking (Advisor) & Otimizador de Pai 2
(function (root) {
    'use strict';

    const dataRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./data.js')
        : root;
    const breedRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./breeding.js')
        : root;

    const { GAIN_TO_MULT, MONSTER_DATA, BREED_LIST, STARTER_BREEDS } = dataRef;
    const {
        get_breed,
        get_combined_gains,
        get_combined_baseline,
        calc_lifespan,
        calc_adjusted,
        get_baseline_order,
        count_matches,
        breed_child_name
    } = breedRef;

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

        // Varre da pior posição (5) para a melhor (0) garantindo crescimento estrito
        for (let pos = 5; pos >= 0; pos--) {
            const idx = targetOrderIdx[pos];
            const floorVal = minStatsOverride
                ? Math.max(baseline[idx], Math.min(999, Math.floor(minStatsOverride[idx] || 0)))
                : baseline[idx];

            if (mults[idx] === 0) {
                // Ganho E (x0.0): valor ajustado é sempre 0, nunca gaste treino à toa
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
        const starterOnly = Boolean(options.starterOnly);
        const limit = options.limit || 6;

        if (!p1 || !get_breed(p1.main)) return [];
        const p1Sub = get_breed(p1.sub) ? p1.sub : p1.main;
        const p1Stats = (p1.stats || [0,0,0,0,0,0]).map(v => Math.max(0, Math.min(999, Math.floor(Number(v) || 0))));
        const p1Calc = calc_adjusted(p1.main, p1Sub, p1Stats);

        const pool = starterOnly ? STARTER_BREEDS : BREED_LIST;
        const bestByPartner = new Map();

        for (let i = 0; i < pool.length; i++) {
            const p2Main = pool[i];
            for (let j = 0; j < pool.length; j++) {
                const p2Sub = pool[j];

                const childCombos = new Set();
                const p1Slots = [p1.main, p1Sub];
                const p2Slots = [p2Main, p2Sub];
                const allSlots = [p1.main, p1Sub, p2Main, p2Sub];

                p1Slots.forEach(b1 => allSlots.forEach(b2 => childCombos.add(`${b1}|${b2}`)));
                p2Slots.forEach(b1 => allSlots.forEach(b2 => childCombos.add(`${b1}|${b2}`)));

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
        const p1Sub = get_breed(p1.sub) ? p1.sub : p1.main;
        const p2EffSub = get_breed(p2Sub) ? p2Sub : p2Main;
        const p1Stats = (p1.stats || [0,0,0,0,0,0]).map(v => Math.max(0, Math.min(999, Math.floor(Number(v) || 0))));
        const p1Calc = calc_adjusted(p1.main, p1Sub, p1Stats);

        let chosenMain = targetChildMain;
        let chosenSub = targetChildSub;

        if (!get_breed(chosenMain)) {
            // Escolhe automaticamente o filhote possível com melhor alinhamento pro Pai 1
            const combos = new Set();
            [p1.main, p1Sub, p2Main, p2EffSub].forEach(b1 => {
                [p1.main, p1Sub, p2Main, p2EffSub].forEach(b2 => combos.add(`${b1}|${b2}`));
            });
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
