// target.js — Planejador Reverso de Filhote (Target Breeder) Otimizado e Revalidado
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

    const { GAIN_TO_MULT, MONSTER_DATA, BREED_LIST, STARTER_BREEDS } = dataRef;
    const {
        get_breed,
        get_combined_gains,
        get_combined_baseline,
        get_baseline_order,
        calc_all_combos,
        calc_lifespan
    } = breedRef;
    const { computeMinimalStatsForOrder } = advRef;

    /**
     * Sobe stats para atingir os requisitos do filhote desejado preservando ao máximo
     * a ordem ajustada de baixo para cima (evitando quebrar o Dadge Score).
     */
    function scaleParentPreservingOrder(main, sub, baseOrderedStats, targetStatsForParent, targetOrderIdx) {
        const gains = get_combined_gains(main, sub);
        const baseline = get_combined_baseline(main, sub);
        const mults = gains.map(g => GAIN_TO_MULT[g] ?? 1.0);
        const stats = baseOrderedStats.slice();

        for (let i = 0; i < 6; i++) {
            stats[i] = Math.max(baseline[i], Math.min(999, Math.max(stats[i], targetStatsForParent[i])));
        }

        // Passo corretivo de baixo para cima: mantém hierarquia sem quebrar a ordem
        let maxLowerAdj = 0;
        for (let pos = 5; pos >= 0; pos--) {
            const idx = targetOrderIdx[pos];
            if (mults[idx] === 0) continue;

            if (pos < 5) {
                const curAdj = Math.floor(stats[idx] * mults[idx]);
                if (curAdj <= maxLowerAdj) {
                    let req = Math.ceil((maxLowerAdj + 4) / mults[idx]);
                    while (req < 999 && Math.floor(req * mults[idx]) <= maxLowerAdj) {
                        req++;
                    }
                    stats[idx] = Math.max(stats[idx], Math.min(999, req));
                }
            }

            const finalAdj = Math.floor(stats[idx] * mults[idx]);
            if (finalAdj > maxLowerAdj) maxLowerAdj = finalAdj;
        }

        return stats;
    }

    /**
     * Encontra pares ideais (Pai 1 x Pai 2) para gerar tgtMain/tgtSub perto de tStats.
     * Complexidade reduzida de 3,4M para ~2.000 avaliações (< 20ms) com revalidação exata.
     */
    function findIdealParents(tgtMain, tgtSub, tStats, options = {}) {
        if (!get_breed(tgtMain)) return [];
        const effTgtSub = get_breed(tgtSub) ? tgtSub : tgtMain;
        const starterOnly = Boolean(options.starterOnly);
        const limit = options.limit || 5;

        const cleanTarget = (tStats || [150,150,150,150,150,150]).map(v =>
            Math.max(1, Math.min(999, Math.floor(Number(v) || 0)))
        );

        const bl = get_baseline_order(tgtMain, effTgtSub);
        const childOrderIdx = bl.order_idx;
        const childBase = bl.baseline;

        // Se o alvo exige uma raça desbloqueável mas starterOnly está ativo,
        // ainda permitimos as raças do alvo nos slots obrigatórios e filtramos o restante pelas iniciais.
        const pool = starterOnly ? STARTER_BREEDS : BREED_LIST;
        const extendedPoolSet = new Set(pool);
        if (!starterOnly || MONSTER_DATA[tgtMain].starter) extendedPoolSet.add(tgtMain);
        if (!starterOnly || MONSTER_DATA[effTgtSub].starter) extendedPoolSet.add(effTgtSub);

        // Pré-calcula candidatos que contêm pelo menos uma parte do alvo, mais top gerais
        const relevantCandidates = [];
        const generalCandidates = [];

        const evalPool = Array.from(new Set([...pool, tgtMain, effTgtSub]));

        for (let i = 0; i < evalPool.length; i++) {
            const m = evalPool[i];
            if (starterOnly && !MONSTER_DATA[m].starter && m !== tgtMain && m !== effTgtSub) continue;

            for (let j = 0; j < evalPool.length; j++) {
                const s = evalPool[j];
                if (starterOnly && !MONSTER_DATA[s].starter && s !== tgtMain && s !== effTgtSub) continue;

                const minInfo = computeMinimalStatsForOrder(m, s, childOrderIdx);
                if (minInfo.matches < 4) continue;

                const cand = {
                    main: m,
                    sub: s,
                    isStarterPair: Boolean(MONSTER_DATA[m].starter && MONSTER_DATA[s].starter),
                    minInfo
                };

                const touchesTarget = (m === tgtMain || s === tgtMain || m === effTgtSub || s === effTgtSub);
                if (touchesTarget) {
                    relevantCandidates.push(cand);
                } else if (!starterOnly || cand.isStarterPair) {
                    generalCandidates.push(cand);
                }
            }
        }

        const sortCand = (a, b) => {
            if (b.minInfo.matches !== a.minInfo.matches) return b.minInfo.matches - a.minInfo.matches;
            return a.minInfo.effort - b.minInfo.effort;
        };

        relevantCandidates.sort(sortCand);
        generalCandidates.sort(sortCand);

        const topRelevant = relevantCandidates.slice(0, 60);
        const topGeneral = generalCandidates.slice(0, 20);
        const allPool = Array.from(new Set([...topRelevant, ...topGeneral]));

        const evaluatedPairs = [];
        const seenPairs = new Set();

        for (let i = 0; i < topRelevant.length; i++) {
            const c1 = topRelevant[i];
            for (let j = 0; j < allPool.length; j++) {
                const c2 = allPool[j];

                // Verifica se c1 x c2 realmente pode gerar tgtMain / effTgtSub
                const p1Slots = [c1.main, c1.sub];
                const p2Slots = [c2.main, c2.sub];
                const canMakeChild =
                    (p1Slots.includes(tgtMain) && (p1Slots.includes(effTgtSub) || p2Slots.includes(effTgtSub))) ||
                    (p2Slots.includes(tgtMain) && (p1Slots.includes(effTgtSub) || p2Slots.includes(effTgtSub)));

                if (!canMakeChild) continue;

                // Se starterOnly ativo e alvo também for starter, exigir ambos starter
                if (starterOnly && MONSTER_DATA[tgtMain].starter && MONSTER_DATA[effTgtSub].starter) {
                    if (!c1.isStarterPair || !c2.isStarterPair) continue;
                }

                const sigA = `${c1.main}|${c1.sub}|${c2.main}|${c2.sub}`;
                const sigB = `${c2.main}|${c2.sub}|${c1.main}|${c1.sub}`;
                if (seenPairs.has(sigA) || seenPairs.has(sigB)) continue;
                seenPairs.add(sigA);

                const approxTotal = c1.minInfo.matches + c2.minInfo.matches;
                const estFactor = (approxTotal / 24) + 0.10 + (approxTotal === 12 ? 0.04 : 0.02);

                const p1Req = c1.minInfo.stats.slice();
                const p2Req = c2.minInfo.stats.slice();

                for (let k = 0; k < 6; k++) {
                    const need = Math.max(0, cleanTarget[k] - childBase[k]);
                    const reqSum = Math.ceil((need / estFactor) * 2);

                    if (p1Req[k] + p2Req[k] < reqSum) {
                        let missing = reqSum - (p1Req[k] + p2Req[k]);
                        if (p1Req[k] < p2Req[k]) {
                            const add1 = Math.min(missing, p2Req[k] - p1Req[k]);
                            p1Req[k] += add1;
                            missing -= add1;
                        } else if (p2Req[k] < p1Req[k]) {
                            const add2 = Math.min(missing, p1Req[k] - p2Req[k]);
                            p2Req[k] += add2;
                            missing -= add2;
                        }
                        p1Req[k] = Math.min(999, p1Req[k] + Math.ceil(missing / 2));
                        p2Req[k] = Math.min(999, p2Req[k] + Math.floor(missing / 2));
                    }
                }

                const p1Final = scaleParentPreservingOrder(c1.main, c1.sub, c1.minInfo.stats, p1Req, childOrderIdx);
                const p2Final = scaleParentPreservingOrder(c2.main, c2.sub, c2.minInfo.stats, p2Req, childOrderIdx);

                // Revalidação REAL usando o mesmo motor da Calculadora
                const sim = calc_all_combos(c1.main, c1.sub, p1Final, c2.main, c2.sub, p2Final);
                const childMatch = sim.children.find(ch => ch.main === tgtMain && ch.sub === effTgtSub);
                if (!childMatch) continue;

                // Distância em relação à meta do usuário
                let deficit = 0;
                for (let k = 0; k < 6; k++) {
                    if (childMatch.predicted_stats[k] < cleanTarget[k]) {
                        deficit += (cleanTarget[k] - childMatch.predicted_stats[k]);
                    }
                }

                const p1Base = get_combined_baseline(c1.main, c1.sub);
                const p2Base = get_combined_baseline(c2.main, c2.sub);
                let p1Effort = 0, p2Effort = 0;
                let p1Total = 0, p2Total = 0;
                for (let k = 0; k < 6; k++) {
                    p1Effort += Math.max(0, p1Final[k] - p1Base[k]);
                    p2Effort += Math.max(0, p2Final[k] - p2Base[k]);
                    p1Total += p1Final[k];
                    p2Total += p2Final[k];
                }

                evaluatedPairs.push({
                    p1M: c1.main,
                    p1S: c1.sub,
                    p1Stats: p1Final,
                    p1Effort,
                    p1Total,
                    p1AOrder: sim.parent1.order,
                    m1: childMatch.matches_p1,

                    p2M: c2.main,
                    p2S: c2.sub,
                    p2Stats: p2Final,
                    p2Effort,
                    p2Total,
                    p2AOrder: sim.parent2.order,
                    m2: childMatch.matches_p2,

                    totalEffort: p1Effort + p2Effort,
                    totalPoints: p1Total + p2Total,
                    totalMatches: childMatch.total_matches,
                    predictedChildStats: childMatch.predicted_stats,
                    childLifespan: childMatch.lifespan,
                    childChance: childMatch.chance,
                    deficit
                });
            }
        }

        // Prioriza: 1) Cumprir a meta (menor déficit), 2) Maior Dadge Score real, 3) Menor treino adicional
        evaluatedPairs.sort((a, b) => {
            const aOk = a.deficit <= 30 ? 0 : 1;
            const bOk = b.deficit <= 30 ? 0 : 1;
            if (aOk !== bOk) return aOk - bOk;
            if (b.totalMatches !== a.totalMatches) return b.totalMatches - a.totalMatches;
            if (a.deficit !== b.deficit) return a.deficit - b.deficit;
            return a.totalEffort - b.totalEffort;
        });

        return evaluatedPairs.slice(0, limit);
    }

    /**
     * Gera metas realistas para o Target Breeder respeitando os pontos fortes da raça.
     */
    function generateTargetPreset(tgtMain, tgtSub, profile = 'balanced') {
        const bl = get_baseline_order(tgtMain, tgtSub || tgtMain);
        const mult = profile === 'starter' ? 1.15 : profile === 'competitive' ? 2.1 : 1.55;
        const flat = profile === 'starter' ? 25 : profile === 'competitive' ? 130 : 65;

        return bl.baseline.map(b => Math.min(999, Math.round(b * mult + flat)));
    }

    const TARGET_EXPORTS = {
        findIdealParents,
        generateTargetPreset
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = TARGET_EXPORTS;
    }
    if (root) {
        Object.assign(root, TARGET_EXPORTS);
    }
})(typeof window !== 'undefined' ? window : globalThis);
