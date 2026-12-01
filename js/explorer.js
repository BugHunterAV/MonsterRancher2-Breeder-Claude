// explorer.js — Motor de Exploração com 1 Monstro (Cru vs Foco em Status vs Otimizado)
(function (root) {
    'use strict';

    const dataRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./data.js')
        : root;
    const breedRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./breeding.js')
        : root;
    const advRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./advisor.js')
        : root;

    const { STAT_NAMES, STAT_ABBR, GAIN_TO_MULT, MONSTER_DATA, BREED_LIST, STARTER_BREEDS } = dataRef;
    const {
        clampStat,
        get_breed,
        get_combined_gains,
        get_combined_baseline,
        get_baseline_order,
        calc_adjusted,
        calc_lifespan,
        count_matches,
        dadge_evaluation,
        breed_child_name,
        calc_all_combos
    } = breedRef;
    const { computeMinimalStatsForOrder } = advRef;

    function normalizeFocusStats(focusStats) {
        if (!Array.isArray(focusStats)) return [];
        const valid = [];
        const seen = new Set();
        for (let i = 0; i < focusStats.length; i++) {
            const idx = Number(focusStats[i]);
            if (Number.isInteger(idx) && idx >= 0 && idx <= 5 && !seen.has(idx)) {
                seen.add(idx);
                valid.push(idx);
            }
        }
        return valid.sort((a, b) => a - b);
    }

    function computeFocusAverage(stats, focusStats) {
        if (!focusStats.length) {
            return stats.reduce((a, b) => a + b, 0) / 6;
        }
        let sum = 0;
        for (let i = 0; i < focusStats.length; i++) {
            sum += stats[focusStats[i]];
        }
        return sum / focusStats.length;
    }

    function evaluatePlanStats(p1, p2Main, p2Sub, childMain, childSub, p2Stats, p2Base, focusStats, strategyType, strategyLabel) {
        const sim = calc_all_combos(p1.main, p1.sub, p1.stats, p2Main, p2Sub, p2Stats);
        const child = sim.children.find(c => c.main === childMain && c.sub === childSub) || sim.best_child;
        if (!child) return null;

        const deltas = [];
        const trainedStatsList = [];
        let effort = 0;
        for (let k = 0; k < 6; k++) {
            const d = Math.max(0, p2Stats[k] - p2Base[k]);
            deltas.push(d);
            effort += d;
            if (d > 0) {
                trainedStatsList.push({
                    statIndex: k,
                    abbr: STAT_ABBR[k],
                    name: STAT_NAMES[k],
                    from: p2Base[k],
                    to: p2Stats[k],
                    delta: d
                });
            }
        }

        const dadge = dadge_evaluation(child.min_matches, child.total_matches);
        const focusAvg = computeFocusAverage(child.predicted_stats, focusStats);

        return {
            p2Stats: p2Stats.slice(),
            p2Baseline: p2Base.slice(),
            deltas,
            trainedStatsList,
            effort,
            totalMatches: child.total_matches,
            m1: child.matches_p1,
            m2: child.matches_p2,
            minMatches: child.min_matches,
            dadge,
            predictedStats: child.predicted_stats.slice(),
            bonusStats: child.bonus_stats.slice(),
            predictedTotal: child.predicted_total,
            lifespan: child.lifespan,
            chance: child.chance,
            focusAvg,
            strategyType,
            strategyLabel
        };
    }

    function buildFocusOnlyStats(p1Stats, p2Main, p2Sub, p2Base, focusStats) {
        const gains = get_combined_gains(p2Main, p2Sub);
        const mults = gains.map(g => GAIN_TO_MULT[g] ?? 1.0);
        const stats = p2Base.slice();

        // Maior valor ajustado entre os stats ignorados (serve de referência se precisarmos subir um focado no ranking)
        let maxIgnoredAdj = 0;
        for (let k = 0; k < 6; k++) {
            if (!focusStats.includes(k)) {
                const adj = Math.floor(p2Base[k] * mults[k]);
                if (adj > maxIgnoredAdj) maxIgnoredAdj = adj;
            }
        }

        for (let i = 0; i < focusStats.length; i++) {
            const k = focusStats[i];
            const practical = Math.min(
                999,
                Math.max(
                    p2Base[k] + 180,
                    Math.min(p2Base[k] + 320, Math.round((p1Stats[k] + p2Base[k]) * 0.6))
                )
            );
            let target = practical;

            // Se o stat tem ganho ativo, tenta superar os ignorados na ordem ajustada sem exagero
            if (mults[k] > 0) {
                const neededToBeat = Math.ceil((maxIgnoredAdj + 10) / mults[k]);
                if (neededToBeat > target && neededToBeat - p2Base[k] <= 380) {
                    target = Math.min(999, neededToBeat);
                }
            }
            stats[k] = Math.max(p2Base[k], Math.min(999, target));
        }

        return stats;
    }

    function buildHybridLightStats(p1Stats, p2Main, p2Sub, p2Base, childOrderIdx, focusStats) {
        const minOrder = computeMinimalStatsForOrder(p2Main, p2Sub, childOrderIdx);
        const stats = minOrder.stats.slice();
        const gains = get_combined_gains(p2Main, p2Sub);
        const mults = gains.map(g => GAIN_TO_MULT[g] ?? 1.0);

        let currentEffort = stats.reduce((acc, v, idx) => acc + Math.max(0, v - p2Base[idx]), 0);
        const maxBudget = 480;
        const remaining = Math.max(0, maxBudget - currentEffort);

        if (remaining > 0 && focusStats.length > 0) {
            const perFocus = Math.floor(remaining / focusStats.length);
            for (let i = 0; i < focusStats.length; i++) {
                const k = focusStats[i];
                const boostCap = Math.min(999, Math.max(stats[k], p2Base[k] + 240));
                const nextVal = Math.min(boostCap, stats[k] + perFocus);
                // Preserva se não houver risco óbvio ou se melhorar stat focado
                if (mults[k] === 0) {
                    stats[k] = nextVal;
                } else {
                    const posInChild = childOrderIdx.indexOf(k);
                    if (posInChild <= 1) {
                        // Stat já é topo da ordem: pode subir livremente sem quebrar ordem
                        stats[k] = nextVal;
                    } else {
                        const upperIdx = childOrderIdx[posInChild - 1];
                        const upperAdj = Math.floor(stats[upperIdx] * mults[upperIdx]);
                        const maxAllowed = Math.floor((upperAdj - 1) / mults[k]);
                        stats[k] = Math.max(stats[k], Math.min(nextVal, maxAllowed));
                    }
                }
            }
        }
        return stats;
    }

    /**
     * Compara cenário Cru (0 treino) vs Melhor Plano Treinado/Focado para gerar um filhote.
     */
    function computeFocusedPartnerPlan(p1, p2Main, p2Sub, childMain, childSub, focusStats = []) {
        const effP1Sub = get_breed(p1.sub) ? p1.sub : p1.main;
        const effP2Sub = get_breed(p2Sub) ? p2Sub : p2Main;
        const effChildMain = get_breed(childMain) ? childMain : p2Main;
        const effChildSub = get_breed(childSub) ? childSub : effChildMain;
        const cleanP1 = {
            main: p1.main,
            sub: effP1Sub,
            stats: (p1.stats || [0, 0, 0, 0, 0, 0]).map(clampStat)
        };

        const focus = normalizeFocusStats(focusStats);
        const p2Base = get_combined_baseline(p2Main, effP2Sub);
        const bl = get_baseline_order(effChildMain, effChildSub);

        const rawPlan = evaluatePlanStats(
            cleanP1,
            p2Main,
            effP2Sub,
            effChildMain,
            effChildSub,
            p2Base,
            p2Base,
            focus,
            'raw',
            'Parceiro cru (sem treinar)'
        );

        let trainedPlan = null;

        if (focus.length === 0) {
            const minOrder = computeMinimalStatsForOrder(p2Main, effP2Sub, bl.order_idx);
            trainedPlan = evaluatePlanStats(
                cleanP1,
                p2Main,
                effP2Sub,
                effChildMain,
                effChildSub,
                minOrder.stats,
                p2Base,
                focus,
                'order-align',
                'Alinhamento genético mínimo'
            );
        } else {
            const candidates = [];

            // Estratégia A: treinar APENAS os status focados
            const focusOnlyStats = buildFocusOnlyStats(cleanP1.stats, p2Main, effP2Sub, p2Base, focus);
            const planA = evaluatePlanStats(
                cleanP1,
                p2Main,
                effP2Sub,
                effChildMain,
                effChildSub,
                focusOnlyStats,
                p2Base,
                focus,
                'focus-only',
                'Treino só nos status focados'
            );
            if (planA) candidates.push(planA);

            // Estratégia B: alinhamento mínimo da ordem
            const minOrder = computeMinimalStatsForOrder(p2Main, effP2Sub, bl.order_idx);
            const planB = evaluatePlanStats(
                cleanP1,
                p2Main,
                effP2Sub,
                effChildMain,
                effChildSub,
                minOrder.stats,
                p2Base,
                focus,
                'order-align',
                'Alinhamento mínimo'
            );
            if (planB) candidates.push(planB);

            // Estratégia C: híbrido leve (ordem + reforço nos focados dentro de orçamento contido)
            const hybridStats = buildHybridLightStats(cleanP1.stats, p2Main, effP2Sub, p2Base, bl.order_idx, focus);
            const planC = evaluatePlanStats(
                cleanP1,
                p2Main,
                effP2Sub,
                effChildMain,
                effChildSub,
                hybridStats,
                p2Base,
                focus,
                'hybrid-light',
                'Alinhamento + foco controlado'
            );
            if (planC) candidates.push(planC);

            // Seleciona o plano com maior retorno nos status focados por esforço razoável
            candidates.sort((a, b) => {
                const effPenaltyA = Math.max(0, a.effort - 520) * 0.12;
                const effPenaltyB = Math.max(0, b.effort - 520) * 0.12;
                const utilA = a.focusAvg + (a.totalMatches * 5.5) - (a.effort * 0.03) - effPenaltyA;
                const utilB = b.focusAvg + (b.totalMatches * 5.5) - (b.effort * 0.03) - effPenaltyB;
                if (Math.abs(utilB - utilA) > 0.01) return utilB - utilA;
                return a.effort - b.effort;
            });

            trainedPlan = candidates[0] || rawPlan;
        }

        return {
            raw: rawPlan,
            trained: trainedPlan
        };
    }

    function buildBreedRecommendations(p1, p1Calc, focus, starterOnly) {
        const pool = starterOnly ? STARTER_BREEDS : BREED_LIST;
        const recs = [];

        for (let i = 0; i < pool.length; i++) {
            const b = pool[i];
            const info = MONSTER_DATA[b];
            const bl = get_baseline_order(b, b);
            const m1 = count_matches(p1Calc.order_abbr, bl.order_abbr);
            const mRaw = count_matches(bl.order_abbr, bl.order_abbr); // 6 para raça pura vs ela mesma; medimos afinidade com ordem de p1

            let score = 0;
            const reasons = [];

            if (focus.length > 0) {
                let gainSum = 0;
                let baseSum = 0;
                const topLabels = [];
                for (let f = 0; f < focus.length; f++) {
                    const idx = focus[f];
                    gainSum += info.gains[idx];
                    baseSum += info.baseline[idx];
                    if (info.gains[idx] >= 4) {
                        topLabels.push(`Ganho ${dataRef.GAIN_TO_GRADE[info.gains[idx]]} em ${STAT_ABBR[idx]}`);
                    }
                }
                const avgGain = gainSum / focus.length;
                const avgBase = baseSum / focus.length;
                score = (avgGain * 26) + (avgBase * 0.45) + (m1 * 7) + (info.lifespan * 0.04);

                if (topLabels.length > 0) {
                    reasons.push(topLabels.slice(0, 2).join(' · '));
                } else {
                    reasons.push(`Base média ${Math.round(avgBase)} no foco`);
                }
                if (m1 >= 4) {
                    reasons.push(`Sinergia ${m1}/6 com seu monstro`);
                } else {
                    reasons.push(`${info.role}`);
                }
            } else {
                const avgBase = info.baseline.reduce((a, c) => a + c, 0) / 6;
                score = (m1 * 30) + (avgBase * 0.25) + (info.lifespan * 0.06);
                reasons.push(`Ordem alinha ${m1}/6 com seu monstro`);
                reasons.push(`${info.role} · ${info.lifespan} sem`);
            }

            recs.push({
                breed: b,
                starter: Boolean(info.starter),
                role: info.role,
                lifespan: info.lifespan,
                gains: info.gains.slice(),
                baseline: info.baseline.slice(),
                matchesP1: m1,
                reason: reasons.join(' · '),
                score
            });
        }

        recs.sort((a, b) => b.score - a.score);
        return recs.slice(0, 3);
    }

    function makeTags(raw, trained, childMain, childSub, focus) {
        const tags = [];
        const childGains = get_combined_gains(childMain, childSub);
        const focusRawAvg = raw ? raw.focusAvg : 0;
        const focusTrainedAvg = trained ? trained.focusAvg : 0;
        const scoreGain = (trained ? trained.totalMatches : 0) - (raw ? raw.totalMatches : 0);
        const focusGain = focusTrainedAvg - focusRawAvg;

        if (raw && (raw.totalMatches >= 9 || (focusGain < 18 && scoreGain <= 1 && raw.totalMatches >= 6))) {
            tags.push({ id: 'great-raw', label: 'Ótimo Cru' });
        }
        if (trained && trained.effort > 0 && (scoreGain >= 2 || focusGain >= 25)) {
            tags.push({ id: 'worth-training', label: 'Treino Compensa' });
        }
        if (focus.length > 0 && focus.some(idx => childGains[idx] >= 5)) {
            tags.push({ id: 'grade-a', label: 'Ganho A no Alvo' });
        }
        if (raw && raw.lifespan >= 480) {
            tags.push({ id: 'long-life', label: 'Alta Longevidade' });
        }
        return tags;
    }

    /**
     * Explora os melhores parceiros e filhotes a partir de 1 único monstro treinado.
     */
    function exploreFromMonster(p1, options = {}) {
        if (!p1 || !get_breed(p1.main)) {
            return { results: [], breedRecommendations: [], focusStats: [] };
        }

        const p1Sub = get_breed(p1.sub) ? p1.sub : p1.main;
        const p1Stats = (p1.stats || [0, 0, 0, 0, 0, 0]).map(clampStat);
        const cleanP1 = { main: p1.main, sub: p1Sub, stats: p1Stats };
        const p1Calc = calc_adjusted(p1.main, p1Sub, p1Stats);

        const mode = options.mode === 'raw' || options.mode === 'trained' ? options.mode : 'compare';
        const focus = normalizeFocusStats(options.focusStats);
        const starterOnly = Boolean(options.starterOnly);
        const purePartnersOnly = options.purePartnersOnly !== undefined ? Boolean(options.purePartnersOnly) : true;
        const targetChildMain = get_breed(options.targetChildMain) ? options.targetChildMain : '';
        const sortBy = options.sortBy || 'smart';
        const limit = options.limit || 12;

        const pool = starterOnly ? STARTER_BREEDS : BREED_LIST;
        const candidatePairs = [];

        if (purePartnersOnly) {
            for (let i = 0; i < pool.length; i++) {
                candidatePairs.push({ p2Main: pool[i], p2Sub: pool[i], preScore: 0 });
            }
        } else {
            // Pré-filtro rápido dos pares híbridos para manter resposta instantânea (< 80ms)
            for (let i = 0; i < pool.length; i++) {
                const m = pool[i];
                for (let j = 0; j < pool.length; j++) {
                    const s = pool[j];
                    const blP2 = get_baseline_order(m, s);
                    const baseP2 = blP2.baseline;
                    const gainsP2 = get_combined_gains(m, s);
                    const mAffinity = count_matches(p1Calc.order_abbr, blP2.order_abbr);

                    let preScore = mAffinity * 20 + (m === s ? 8 : 0);
                    if (focus.length > 0) {
                        for (let f = 0; f < focus.length; f++) {
                            const idx = focus[f];
                            preScore += baseP2[idx] * 0.35 + gainsP2[idx] * 14;
                        }
                    } else {
                        preScore += baseP2.reduce((a, b) => a + b, 0) * 0.05;
                    }
                    if (targetChildMain && (m === targetChildMain || s === targetChildMain)) {
                        preScore += 180;
                    }
                    candidatePairs.push({ p2Main: m, p2Sub: s, preScore });
                }
            }
            candidatePairs.sort((a, b) => b.preScore - a.preScore);
            if (candidatePairs.length > 80) {
                candidatePairs.length = 80;
            }
        }

        const bestByPartner = new Map();

        for (let i = 0; i < candidatePairs.length; i++) {
            const { p2Main, p2Sub } = candidatePairs[i];

            const childCombos = new Set();
            const p1Slots = [cleanP1.main, cleanP1.sub];
            const p2Slots = [p2Main, p2Sub];
            const allSlots = [cleanP1.main, cleanP1.sub, p2Main, p2Sub];

            p1Slots.forEach(b1 => allSlots.forEach(b2 => childCombos.add(`${b1}|${b2}`)));
            p2Slots.forEach(b1 => allSlots.forEach(b2 => childCombos.add(`${b1}|${b2}`)));

            const combosArr = Array.from(childCombos);

            for (let cIdx = 0; cIdx < combosArr.length; cIdx++) {
                const [cm, cs] = combosArr[cIdx].split('|');
                if (targetChildMain && cm !== targetChildMain) continue;

                const plan = computeFocusedPartnerPlan(cleanP1, p2Main, p2Sub, cm, cs, focus);
                if (!plan.raw || !plan.trained) continue;

                const childGains = get_combined_gains(cm, cs);
                const isStarterPartner = Boolean(MONSTER_DATA[p2Main].starter && MONSTER_DATA[p2Sub].starter);
                const tags = makeTags(plan.raw, plan.trained, cm, cs, focus);

                const activeView = mode === 'raw' ? plan.raw : plan.trained;
                const rawFocus = plan.raw.focusAvg;
                const trainedFocus = plan.trained.focusAvg;

                const gainFocusBonus = focus.length > 0
                    ? focus.reduce((acc, k) => acc + childGains[k], 0) / focus.length * 10
                    : 0;

                const smartScore = mode === 'raw'
                    ? (plan.raw.totalMatches * 18) + rawFocus + gainFocusBonus + (plan.raw.lifespan * 0.05)
                    : (plan.trained.totalMatches * 14) + (trainedFocus * 0.95) + (rawFocus * 0.25) + gainFocusBonus - (plan.trained.effort * 0.045) + (plan.trained.lifespan * 0.04);

                const item = {
                    p2Main,
                    p2Sub,
                    p2Starter: isStarterPartner,
                    p2Pure: p2Main === p2Sub,
                    childMain: cm,
                    childSub: cs,
                    childName: breed_child_name(cm, cs),
                    childGains,
                    childOrder: get_baseline_order(cm, cs).order_abbr,
                    lifespan: activeView.lifespan,
                    chance: activeView.chance,
                    raw: plan.raw,
                    trained: plan.trained,
                    tags,
                    smartScore
                };

                const partnerKey = `${p2Main}|${p2Sub}`;
                const existing = bestByPartner.get(partnerKey);

                // Se targetChildMain foi filtrado ou se queremos a melhor geração por parceiro
                if (!existing || item.smartScore > existing.smartScore) {
                    bestByPartner.set(partnerKey, item);
                }
            }
        }

        const results = Array.from(bestByPartner.values());

        results.sort((a, b) => {
            if (sortBy === 'focus') {
                const af = mode === 'raw' ? a.raw.focusAvg : a.trained.focusAvg;
                const bf = mode === 'raw' ? b.raw.focusAvg : b.trained.focusAvg;
                if (Math.abs(bf - af) > 0.01) return bf - af;
                return b.trained.totalMatches - a.trained.totalMatches;
            }
            if (sortBy === 'raw') {
                if (Math.abs(b.raw.focusAvg - a.raw.focusAvg) > 0.01) return b.raw.focusAvg - a.raw.focusAvg;
                return b.raw.totalMatches - a.raw.totalMatches;
            }
            if (sortBy === 'score') {
                const as = mode === 'raw' ? a.raw.totalMatches : a.trained.totalMatches;
                const bs = mode === 'raw' ? b.raw.totalMatches : b.trained.totalMatches;
                if (bs !== as) return bs - as;
                return b.smartScore - a.smartScore;
            }
            if (sortBy === 'effort') {
                if (a.trained.effort !== b.trained.effort) return a.trained.effort - b.trained.effort;
                return b.trained.totalMatches - a.trained.totalMatches;
            }
            if (sortBy === 'lifespan') {
                if (b.lifespan !== a.lifespan) return b.lifespan - a.lifespan;
                return b.smartScore - a.smartScore;
            }
            return b.smartScore - a.smartScore;
        });

        const breedRecommendations = buildBreedRecommendations(cleanP1, p1Calc, focus, starterOnly);

        return {
            focusStats: focus,
            mode,
            totalEvaluated: candidatePairs.length,
            breedRecommendations,
            results: results.slice(0, limit)
        };
    }

    const EXPLORER_EXPORTS = {
        computeFocusedPartnerPlan,
        exploreFromMonster
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = EXPLORER_EXPORTS;
    }
    if (root) {
        Object.assign(root, EXPLORER_EXPORTS);
    }
})(typeof window !== 'undefined' ? window : globalThis);
