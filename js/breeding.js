// breeding.js — Motor Matemático Fiel ao MR2 DX (415 variações oficiais, sem dependência de DOM)
(function (root) {
    'use strict';

    const varRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./variations_data.js')
        : root;
    const dataRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./data.js')
        : root;

    const {
        getVariation,
        hasValidCombo,
        isRareSubKey
    } = varRef;

    const {
        STAT_NAMES,
        STAT_ABBR,
        GAIN_TO_MULT,
        MONSTER_DATA,
        SPECIAL_HYBRIDS,
        COMBINING_ITEMS
    } = dataRef;

    function clampStat(val) {
        const n = Math.floor(Number(val) || 0);
        return Math.max(0, Math.min(999, n));
    }

    function get_breed(name) {
        if (!name || typeof name !== 'string') return null;
        return MONSTER_DATA[name] || null;
    }

    function get_combined_gains(main, sub) {
        const v = getVariation ? getVariation(main, sub) : null;
        if (v && Array.isArray(v.gains)) {
            return v.gains.slice();
        }
        const m = get_breed(main);
        if (!m) return [3, 3, 3, 3, 3, 3];
        const s = get_breed(sub);
        if (!s || main === sub || isRareSubKey(sub)) return m.gains.slice();

        const gains = [];
        for (let i = 0; i < 6; i++) {
            const g = Math.round((m.gains[i] * 2 + s.gains[i]) / 3);
            gains.push(Math.min(5, Math.max(1, g)));
        }
        return gains;
    }

    function get_combined_baseline(main, sub) {
        const v = getVariation ? getVariation(main, sub) : null;
        if (v && Array.isArray(v.baseline)) {
            return v.baseline.slice();
        }
        const m = get_breed(main);
        if (!m) return [100, 100, 100, 100, 100, 100];
        const s = get_breed(sub);
        if (!s || main === sub || isRareSubKey(sub)) return m.baseline.slice();

        const base = [];
        for (let i = 0; i < 6; i++) {
            base.push(Math.round(m.baseline[i] * 0.7 + s.baseline[i] * 0.3));
        }
        return base;
    }

    function calc_lifespan(main, sub) {
        const v = getVariation ? getVariation(main, sub) : null;
        if (v && typeof v.lifespan === 'number') {
            return v.lifespan;
        }
        const m = get_breed(main);
        if (!m) return null;
        const s = isRareSubKey(sub) ? m : (get_breed(sub) || m);
        return Math.round(m.lifespan * 0.6 + s.lifespan * 0.4);
    }

    function format_lifespan(weeks) {
        if (weeks === null || weeks === undefined || isNaN(weeks)) return "--";
        const w = Math.max(0, Math.round(weeks));
        const years = Math.floor(w / 48);
        const remWeeks = w % 48;
        const months = Math.floor(remWeeks / 4);
        if (years > 0 && months > 0) {
            return `${w} sem (~${years} ${years === 1 ? 'ano' : 'anos'} e ${months} ${months === 1 ? 'mês' : 'meses'})`;
        }
        if (years > 0) {
            return `${w} sem (~${years} ${years === 1 ? 'ano' : 'anos'})`;
        }
        return `${w} sem (~${months} ${months === 1 ? 'mês' : 'meses'})`;
    }

    function calc_adjusted(main, sub, stats) {
        const effectiveSub = sub || main;
        const gains = get_combined_gains(main, effectiveSub);
        const baseline = get_combined_baseline(main, effectiveSub);
        const mults = gains.map(g => GAIN_TO_MULT[g] ?? 1.0);
        const adjusted = [];

        for (let i = 0; i < 6; i++) {
            const raw = clampStat(stats ? stats[i] : 0);
            adjusted.push(Math.floor(raw * mults[i]));
        }

        const order_idx = [0, 1, 2, 3, 4, 5].sort((a, b) => {
            if (adjusted[b] !== adjusted[a]) return adjusted[b] - adjusted[a];
            if (baseline[b] !== baseline[a]) return baseline[b] - baseline[a];
            return a - b;
        });

        const order_abbr = order_idx.map(i => STAT_ABBR[i]);
        return { adjusted, gains, mults, baseline, order_idx, order_abbr };
    }

    function get_baseline_order(main, sub) {
        const effectiveSub = sub || main;
        const baseline = get_combined_baseline(main, effectiveSub);
        const order_idx = [0, 1, 2, 3, 4, 5].sort((a, b) => {
            if (baseline[b] !== baseline[a]) return baseline[b] - baseline[a];
            return a - b;
        });
        return {
            baseline,
            order_idx,
            order_abbr: order_idx.map(i => STAT_ABBR[i]),
            order_names: order_idx.map(i => STAT_NAMES[i])
        };
    }

    function count_matches(order1, order2) {
        let m = 0;
        for (let i = 0; i < 6; i++) {
            if (order1[i] === order2[i]) m++;
        }
        return m;
    }

    function dadge_evaluation(minMatches, totalMatches) {
        if (minMatches === 6 || totalMatches >= 12) {
            return {
                tier: 'S',
                label: 'EXCELENTE',
                color: 'var(--gold)',
                quote: 'Ótimo! Essa combinação não pode dar errado, a não ser que algo muito estranho aconteça.'
            };
        }
        if (totalMatches >= 9 || minMatches >= 4) {
            return {
                tier: 'A',
                label: 'MUITO BOM',
                color: 'var(--green)',
                quote: 'Parece uma ótima combinação. O filhote deve nascer bem forte.'
            };
        }
        if (totalMatches >= 5 || minMatches >= 2) {
            return {
                tier: 'B',
                label: 'RAZOÁVEL',
                color: 'var(--teal)',
                quote: 'É uma combinação razoável. Pode sair bom, mas dá para alinhar melhor.'
            };
        }
        return {
            tier: 'C',
            label: 'ARRISCADO',
            color: 'var(--red)',
            quote: 'Essa combinação não parece tão boa. O resultado pode sair fraco e imprevisível.'
        };
    }

    function breed_child_name(main, sub) {
        if (!main) return '';
        const v = getVariation ? getVariation(main, sub) : null;
        if (v) return v.name;
        if (!sub || main === sub) return main;
        return SPECIAL_HYBRIDS[`${main}|${sub}`] || `${main} (${sub})`;
    }

    function normalizeParentSub(main, sub) {
        if (!sub || sub === main) return main;
        if (isRareSubKey && isRareSubKey(sub)) {
            const v = getVariation(main, sub);
            return v ? v.subKey : main;
        }
        return get_breed(sub) ? sub : main;
    }

    function calc_all_combos(main1, sub1, stats1, main2, sub2, stats2, options = {}) {
        const opts = typeof options === 'string'
            ? { seasoning: options, goldenPeach: false, silverPeach: false }
            : (options || {});

        const m1Breed = get_breed(main1) ? main1 : 'Tiger';
        const s1Breed = normalizeParentSub(m1Breed, sub1);
        const m2Breed = get_breed(main2) ? main2 : 'Zuum';
        const s2Breed = normalizeParentSub(m2Breed, sub2);

        const safeStats1 = (stats1 || [0, 0, 0, 0, 0, 0]).map(clampStat);
        const safeStats2 = (stats2 || [0, 0, 0, 0, 0, 0]).map(clampStat);

        const p1Calc = calc_adjusted(m1Breed, s1Breed, safeStats1);
        const p2Calc = calc_adjusted(m2Breed, s2Breed, safeStats2);

        const item = opts.seasoning ? COMBINING_ITEMS[opts.seasoning] : null;

        let extraLifeItem = 0;
        const extraStats = [0, 0, 0, 0, 0, 0];
        let forcedCombo = null;

        if (item) {
            if (item.type === 'force') {
                forcedCombo = `${item.main}|${item.sub}`;
            } else if (item.type === 'life') {
                extraLifeItem += item.bonus;
            } else if (item.type === 'stat') {
                extraStats[item.statIndex] += item.bonus;
            }
        }

        let peachLife = 0;
        if (opts.goldenPeach) peachLife += 50;
        if (opts.silverPeach) peachLife += 25;

        // Variações ??? contribuem apenas com a raça principal para os slots de herança do filhote
        const p1IsRare = isRareSubKey && isRareSubKey(s1Breed);
        const p2IsRare = isRareSubKey && isRareSubKey(s2Breed);
        const p1Slots = p1IsRare ? [m1Breed] : (s1Breed === m1Breed ? [m1Breed] : [m1Breed, s1Breed]);
        const p2Slots = p2IsRare ? [m2Breed] : (s2Breed === m2Breed ? [m2Breed] : [m2Breed, s2Breed]);
        const allSlots = Array.from(new Set([...p1Slots, ...p2Slots]));

        const possibleSet = new Set();
        if (forcedCombo) {
            possibleSet.add(forcedCombo);
        } else {
            p1Slots.forEach(b1 => allSlots.forEach(b2 => {
                if (!hasValidCombo || hasValidCombo(b1, b2)) {
                    possibleSet.add(`${b1}|${b2}`);
                }
            }));
            p2Slots.forEach(b1 => allSlots.forEach(b2 => {
                if (!hasValidCombo || hasValidCombo(b1, b2)) {
                    possibleSet.add(`${b1}|${b2}`);
                }
            }));
            if (possibleSet.size === 0) {
                possibleSet.add(`${m1Breed}|${m1Breed}`);
                possibleSet.add(`${m2Breed}|${m2Breed}`);
            }
        }

        const w1 = (b) => (b === m1Breed ? 3 : 0) + (!p1IsRare && b === s1Breed ? 1 : 0);
        const w2 = (b) => (b === m2Breed ? 3 : 0) + (!p2IsRare && b === s2Breed ? 1 : 0);

        const rawResults = [];
        let totalWeight = 0;

        possibleSet.forEach(combo => {
            const [cm, cs] = combo.split('|');
            const variation = getVariation ? getVariation(cm, cs) : null;
            const display_name = variation ? variation.name : breed_child_name(cm, cs);
            const bl = get_baseline_order(cm, cs);

            const m1 = count_matches(p1Calc.order_abbr, bl.order_abbr);
            const m2 = count_matches(p2Calc.order_abbr, bl.order_abbr);
            const min_matches = Math.min(m1, m2);
            const total_matches = m1 + m2;

            const baseFactor = (total_matches / 24) + 0.10;
            const perfectBonus = (total_matches === 12) ? 0.04 : (total_matches >= 10 ? 0.02 : 0);

            const predicted_stats = [];
            const bonus_stats = [];

            for (let i = 0; i < 6; i++) {
                const p1Pos = p1Calc.order_idx.indexOf(i);
                const p2Pos = p2Calc.order_idx.indexOf(i);
                const cPos = bl.order_idx.indexOf(i);
                const statSync = ((p1Pos === cPos ? 1 : 0) + (p2Pos === cPos ? 1 : 0)) * 0.015;

                const avgParent = (safeStats1[i] + safeStats2[i]) / 2;
                const inherited = Math.floor(avgParent * (baseFactor + perfectBonus + statSync));
                const finalStat = Math.min(999, Math.max(1, bl.baseline[i] + inherited + extraStats[i]));
                predicted_stats.push(finalStat);
                bonus_stats.push(Math.max(0, finalStat - bl.baseline[i]));
            }

            const base_lifespan = calc_lifespan(cm, cs);
            const lifespan = base_lifespan + extraLifeItem + peachLife;
            const predicted_total = predicted_stats.reduce((a, b) => a + b, 0);

            let weight = 1;
            const cmBlood = MONSTER_DATA[cm]?.bloodStrength || 5;
            const csBlood = MONSTER_DATA[cs]?.bloodStrength || 5;
            if (!forcedCombo) {
                const crossWeight = (w1(cm) * w2(cs)) + (w2(cm) * w1(cs));
                const mainBoost = ((cm === m1Breed || cm === m2Breed) ? 1.5 : 0.4);
                const bloodWeight = (0.65 + cmBlood * 0.08) * (0.85 + csBlood * 0.025);
                weight = Math.max(0.25, (crossWeight + mainBoost) * bloodWeight);
            }
            totalWeight += weight;

            rawResults.push({
                main: cm,
                sub: cs,
                display_name,
                variation_name: variation ? variation.name : display_name,
                gains: variation ? variation.gains.slice() : get_combined_gains(cm, cs),
                framesPerGut: variation ? variation.framesPerGut : (MONSTER_DATA[cm]?.framesPerGut || 12),
                growthId: variation ? variation.growthId : (MONSTER_DATA[cm]?.growthId || 1),
                nature: variation ? variation.nature : (MONSTER_DATA[cm]?.nature || 0),
                bloodStrength: variation ? variation.bloodStrength : cmBlood,
                arenaSpeed: variation ? variation.arenaSpeed : (MONSTER_DATA[cm]?.arenaSpeed || 3),
                baseline: bl.baseline,
                baseline_order: bl.order_abbr,
                baseline_order_idx: bl.order_idx,
                matches_p1: m1,
                matches_p2: m2,
                min_matches,
                total_matches,
                predicted_stats,
                bonus_stats,
                predicted_total,
                base_lifespan,
                extra_life: extraLifeItem,
                peach_life: peachLife,
                lifespan,
                weight,
                chance: 100
            });
        });

        rawResults.forEach(r => {
            r.chance = forcedCombo ? 100 : Math.max(1, Math.round((r.weight / totalWeight) * 100));
        });

        rawResults.sort((a, b) => {
            if (b.total_matches !== a.total_matches) return b.total_matches - a.total_matches;
            if (b.predicted_total !== a.predicted_total) return b.predicted_total - a.predicted_total;
            return b.chance - a.chance;
        });

        const bestChild = rawResults[0] || null;
        const dadge = dadge_evaluation(
            bestChild ? bestChild.min_matches : 0,
            bestChild ? bestChild.total_matches : 0
        );

        const parent1Obj = {
            main: m1Breed,
            sub: s1Breed,
            stats: safeStats1,
            adjusted: p1Calc.adjusted,
            gains: p1Calc.gains,
            mults: p1Calc.mults,
            order: p1Calc.order_abbr,
            order_idx: p1Calc.order_idx,
            lifespan: calc_lifespan(m1Breed, s1Breed)
        };

        const parent2Obj = {
            main: m2Breed,
            sub: s2Breed,
            stats: safeStats2,
            adjusted: p2Calc.adjusted,
            gains: p2Calc.gains,
            mults: p2Calc.mults,
            order: p2Calc.order_abbr,
            order_idx: p2Calc.order_idx,
            lifespan: calc_lifespan(m2Breed, s2Breed)
        };

        return {
            parent1: parent1Obj,
            parent2: parent2Obj,
            children: rawResults,
            best_child: bestChild,
            dadge
        };
    }

    function generate_diagnostic(parent1, parent2, child) {
        if (!parent1 || !parent2 || !child) {
            return { summary: '', tips: [] };
        }

        if (child.total_matches === 12) {
            return {
                summary: `Alinhamento genético perfeito (12/12) para gerar ${child.display_name}! Os dois pais estão com a mesma ordem de stats do filhote.`,
                tips: []
            };
        }

        const tips = [];
        const parents = [
            { num: 1, label: 'Pai 1', data: parent1 },
            { num: 2, label: 'Pai 2', data: parent2 }
        ];
        const seenTipKeys = new Set();

        parents.forEach(p => {
            const pOrder = p.data.order_idx;
            const cOrder = child.baseline_order_idx;
            const curMatches = count_matches(pOrder, cOrder);
            let parentTipCount = 0;

            for (let pos = 0; pos < 6; pos++) {
                if (parentTipCount >= 2) break;
                const expectedStatIdx = cOrder[pos];
                const currentPos = pOrder.indexOf(expectedStatIdx);

                if (currentPos !== pos) {
                    const statName = STAT_NAMES[expectedStatIdx];
                    const mult = p.data.mults ? p.data.mults[expectedStatIdx] : 1;
                    const curVal = p.data.stats[expectedStatIdx];
                    let action = '';
                    let targetStatIdx = expectedStatIdx;
                    let suggestedStat = null;
                    let delta = 0;
                    let canApply = false;

                    if (mult === 0) {
                        action = `A raça tem ganho E (x0.0) em ${statName}, então esse atributo sempre fica zerado na conta — prefira outro parceiro ou foque no outro pai.`;
                    } else if (currentPos > pos) {
                        const blockingIdx = pOrder[pos];
                        const blockingStat = STAT_NAMES[blockingIdx];
                        const blockingAdj = p.data.adjusted[blockingIdx];
                        let needed = Math.floor(blockingAdj / mult) + 1;
                        while (needed <= 999 && Math.floor(needed * mult) <= blockingAdj) {
                            needed++;
                        }
                        if (needed <= 999) {
                            const testStats = p.data.stats.slice();
                            testStats[expectedStatIdx] = needed;
                            const testMatches = count_matches(
                                calc_adjusted(p.data.main, p.data.sub, testStats).order_idx,
                                cOrder
                            );
                            if (testMatches > curMatches) {
                                delta = Math.max(0, needed - curVal);
                                suggestedStat = needed;
                                canApply = delta > 0;
                                action = `Suba ${statName} de ${curVal} para ${needed} (+${delta}) para ultrapassar ${blockingStat} na ordem ajustada (${currentPos + 1}º -> ${pos + 1}º).`;
                            } else if (pos > 0 && p.data.adjusted[pOrder[pos - 1]] <= blockingAdj) {
                                const tiedName = STAT_NAMES[pOrder[pos - 1]];
                                action = `${blockingStat} está empatado em ${blockingAdj} pts ajustados com ${tiedName}; diferencie ${tiedName} antes de subir ${statName}.`;
                            } else {
                                action = `Treine ${statName} acima de ${needed} para ganhar posição sem empatar com outros atributos.`;
                            }
                        } else {
                            action = `Para ${statName} ultrapassar ${blockingStat} (${currentPos + 1}º -> ${pos + 1}º), exigiria mais de 999 pts; segure ${blockingStat} ou troque o parceiro.`;
                        }
                    } else {
                        const shouldBeAheadIdx = cOrder[currentPos];
                        const aheadName = STAT_NAMES[shouldBeAheadIdx];
                        const aheadMult = p.data.mults ? p.data.mults[shouldBeAheadIdx] : 1;
                        const aheadCur = p.data.stats[shouldBeAheadIdx];
                        const curAdj = p.data.adjusted[expectedStatIdx];

                        if (aheadMult > 0) {
                            let neededAhead = Math.floor(curAdj / aheadMult) + 1;
                            while (neededAhead <= 999 && Math.floor(neededAhead * aheadMult) <= curAdj) {
                                neededAhead++;
                            }
                            if (neededAhead <= 999 && neededAhead > aheadCur) {
                                const testStats = p.data.stats.slice();
                                testStats[shouldBeAheadIdx] = neededAhead;
                                const testMatches = count_matches(
                                    calc_adjusted(p.data.main, p.data.sub, testStats).order_idx,
                                    cOrder
                                );
                                if (testMatches > curMatches) {
                                    targetStatIdx = shouldBeAheadIdx;
                                    suggestedStat = neededAhead;
                                    delta = neededAhead - aheadCur;
                                    canApply = delta > 0;
                                    action = `${statName} está alto demais (${currentPos + 1}º lugar, alvo: ${pos + 1}º). Suba ${aheadName} de ${aheadCur} para ${neededAhead} (+${delta}) ou segure ${statName}.`;
                                } else {
                                    action = `${statName} está alto demais (${currentPos + 1}º lugar, alvo: ${pos + 1}º). Segure o treino dele ou suba ${aheadName}.`;
                                }
                            } else {
                                action = `${statName} está alto demais (${currentPos + 1}º lugar, alvo: ${pos + 1}º). Segure o treino dele ou suba ${aheadName}.`;
                            }
                        } else {
                            action = `${statName} está alto demais (${currentPos + 1}º lugar, alvo: ${pos + 1}º). Segure o treino dele ou suba os atributos prioritários acima dele (como ${aheadName}).`;
                        }
                    }

                    const dedupKey = `${p.num}|${targetStatIdx}`;
                    if (seenTipKeys.has(dedupKey)) continue;
                    seenTipKeys.add(dedupKey);

                    tips.push({
                        parentNum: p.num,
                        parent: p.label,
                        statIndex: targetStatIdx,
                        stat: STAT_NAMES[targetStatIdx],
                        currentVal: p.data.stats[targetStatIdx],
                        suggestedStat,
                        delta,
                        canApply,
                        currentRank: currentPos + 1,
                        targetRank: pos + 1,
                        priority: Math.abs(currentPos - pos),
                        message: `${p.label}: ${action}`
                    });
                    parentTipCount++;
                }
            }
        });

        const summary = child.total_matches >= 8
            ? `Falta pouco para o alinhamento máximo em ${child.display_name} (${child.total_matches}/12). Pequenos ajustes abaixo aumentam ainda mais a herança:`
            : `A ordem genética dos pais está desalinhada com ${child.display_name} (${child.total_matches}/12). Veja o que ajustar:`;

        return { summary, tips };
    }

    const BREEDING_EXPORTS = {
        clampStat,
        get_breed,
        get_combined_gains,
        get_combined_baseline,
        calc_lifespan,
        format_lifespan,
        calc_adjusted,
        get_baseline_order,
        count_matches,
        dadge_evaluation,
        breed_child_name,
        normalizeParentSub,
        calc_all_combos,
        generate_diagnostic
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = BREEDING_EXPORTS;
    }
    if (root) {
        Object.assign(root, BREEDING_EXPORTS);
    }
})(typeof window !== 'undefined' ? window : globalThis);
