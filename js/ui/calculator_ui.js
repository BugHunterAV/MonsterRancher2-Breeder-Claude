// js/ui/calculator_ui.js — Prévia ao vivo, Alinhamento Genético Visual, Diagnóstico acionável, Promoção Multi-Geração e Radar/Tabela
(function (root) {
    'use strict';

    const UI = root.MR2UI;
    const {
        STAT_IDS,
        appState,
        $,
        escapeHTML,
        showToast,
        renderMonsterAvatar,
        readParent,
        writeParent,
        updateParentUI
    } = UI;

    function getCurrentComboOptions() {
        return {
            seasoning: $('secret-seasoning')?.value || '',
            goldenPeach: Boolean($('opt-golden-peach')?.checked),
            silverPeach: Boolean($('opt-silver-peach')?.checked)
        };
    }

    function updateLivePreview() {
        const previewEl = $('live-preview');
        if (!previewEl) return;

        const p1 = readParent('1');
        const p2 = readParent('2');

        if (!MONSTER_DATA[p1.main] || !MONSTER_DATA[p2.main]) {
            previewEl.innerHTML = `
                <div class="preview-empty muted-note">
                    Selecione as raças do <strong>Pai 1</strong> e do <strong>Pai 2</strong> para ver a prévia instantânea.
                </div>`;
            return;
        }

        const sim = calc_all_combos(p1.main, p1.sub, p1.stats, p2.main, p2.sub, p2.stats, getCurrentComboOptions());
        const best = sim.best_child;
        if (!best) return;

        previewEl.innerHTML = `
            <div class="preview-content">
                <div class="preview-left">
                    <div class="preview-flow">
                        ${renderMonsterAvatar(p1.main, p1.sub, 'xs')}
                        <span class="preview-arrow">×</span>
                        ${renderMonsterAvatar(p2.main, p2.sub, 'xs')}
                        <span class="preview-arrow">${Icons.arrowRight(14)}</span>
                        ${renderMonsterAvatar(best.main, best.sub, 'sm')}
                    </div>
                    <span class="tier-badge tier-${sim.dadge.tier}">${sim.dadge.label}</span>
                    <div>
                        <div class="preview-title">Melhor filhote previsto: <strong>${escapeHTML(best.display_name)}</strong> <span class="chance-tag">~${best.chance}%</span></div>
                        <div class="preview-sub">
                            <span>Ordem alvo: ${best.baseline_order.join(' › ')}</span>
                            <span>·</span>
                            <span>${Icons.clock(12)} ${escapeHTML(format_lifespan(best.lifespan))}</span>
                        </div>
                    </div>
                </div>
                <div class="preview-score">
                    <span class="score-big" style="color:${sim.dadge.color}">${best.total_matches}<small>/12</small></span>
                    <span class="score-caption">Compatibilidade</span>
                </div>
            </div>
        `;
    }

    function processCombination(scrollToResults = true) {
        const p1 = readParent('1');
        const p2 = readParent('2');

        if (!MONSTER_DATA[p1.main] || !MONSTER_DATA[p2.main]) {
            showToast('Selecione as raças principais dos dois monstros antes de calcular.', 'warn');
            return;
        }

        const data = calc_all_combos(p1.main, p1.sub, p1.stats, p2.main, p2.sub, p2.stats, getCurrentComboOptions());
        appState.lastResult = { data, p1, p2 };
        appState.selectedChildIdx = 0;

        const resultsSection = $('results');
        if (resultsSection) resultsSection.classList.add('visible');

        renderResults();

        if (scrollToResults && resultsSection) {
            resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    function selectChildForDetail(idx) {
        if (!appState.lastResult || !appState.lastResult.data.children[idx]) return;
        appState.selectedChildIdx = idx;
        renderResults();
    }

    function renderGeneticOrderDiff(parent1, parent2, child) {
        const cOrder = child.baseline_order;
        const p1Order = parent1.order;
        const p2Order = parent2.order;

        const targetRow = cOrder.map((ab, i) => `
            <span class="order-pill-item is-target" title="Posição #${i + 1} natural de ${escapeHTML(child.display_name)}">
                <small>#${i + 1}</small> ${ab}
            </span>
        `).join('');

        const buildParentRow = (order) => order.map((ab, i) => {
            const isMatch = ab === cOrder[i];
            const tip = isMatch
                ? `Posição #${i + 1} alinha com ${cOrder[i]}`
                : `Posição #${i + 1} está ${ab}, mas o filhote espera ${cOrder[i]}`;
            return `<span class="order-pill-item ${isMatch ? 'match' : 'mismatch'}" title="${escapeHTML(tip)}">${ab}</span>`;
        }).join('');

        return `
            <div class="order-diff-wrap">
                <div class="order-diff-head">
                    <strong>Alinhamento Genético (#1 a #6)</strong>
                    <span>Verde = coincide com o filhote · Vermelho = fora de posição</span>
                </div>
                <div class="order-diff-grid">
                    <div class="order-diff-row">
                        <span class="order-diff-label">Filhote</span>
                        ${targetRow}
                    </div>
                    <div class="order-diff-row">
                        <span class="order-diff-label">Pai 1 (${child.matches_p1}/6)</span>
                        ${buildParentRow(p1Order)}
                    </div>
                    <div class="order-diff-row">
                        <span class="order-diff-label">Pai 2 (${child.matches_p2}/6)</span>
                        ${buildParentRow(p2Order)}
                    </div>
                </div>
            </div>
        `;
    }

    function renderDeltaTableHtml(p1Info, p2Info, p1Data, p2Data, child) {
        const rows = STAT_NAMES.map((name, i) => `
            <tr>
                <td>${Icons.stat(i, 12)} ${escapeHTML(name)}</td>
                <td>${p1Data.stats[i]}</td>
                <td>${p2Data.stats[i]}</td>
                <td>${child.baseline[i]}</td>
                <td class="delta-bonus-cell">+${child.bonus_stats[i]}</td>
                <td><strong>${child.predicted_stats[i]}</strong></td>
            </tr>
        `).join('');

        return `
            <table class="delta-table">
                <thead>
                    <tr>
                        <th>Status</th>
                        <th>${escapeHTML(p1Info.name || 'P1')}</th>
                        <th>${escapeHTML(p2Info.name || 'P2')}</th>
                        <th>Base</th>
                        <th>Bônus</th>
                        <th>Final</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `;
    }

    function renderResults() {
        const container = $('results-inner');
        if (!container || !appState.lastResult) return;

        const { data, p1, p2 } = appState.lastResult;
        const selectedIdx = Math.min(appState.selectedChildIdx, data.children.length - 1);
        const selectedChild = data.children[selectedIdx];
        const diag = generate_diagnostic(data.parent1, data.parent2, selectedChild);
        const childDadge = dadge_evaluation(selectedChild.min_matches, selectedChild.total_matches);

        const tipsHtml = diag.tips.length > 0
            ? `<ul class="diag-tips-list">${diag.tips.map(t => `
                <li class="diag-tip-item">
                    <span>${escapeHTML(t.message)}</span>
                    ${t.canApply && t.suggestedStat !== null ? `
                        <button type="button" class="btn btn-accent-ghost btn-xs diag-apply-btn"
                            data-apply-parent="${t.parentNum}"
                            data-apply-stat="${t.statIndex}"
                            data-apply-val="${t.suggestedStat}">
                            Aplicar (${t.suggestedStat})
                        </button>
                    ` : ''}
                </li>
            `).join('')}</ul>`
            : `<div class="diag-perfect">${Icons.check(15)} Os dois pais estão em perfeita sintonia genética para este filhote.</div>`;

        const childrenHtml = data.children.map((c, idx) => {
            const isSelected = idx === selectedIdx;
            const cls = c.total_matches >= 10 ? 'best' : (c.total_matches >= 6 ? 'good' : 'bad');

            const statsHtml = STAT_ABBR.map((abbr, k) => {
                const total = c.predicted_stats[k];
                const base = c.baseline[k];
                const bonus = c.bonus_stats[k];
                const basePct = Math.min(100, (base / 999) * 100);
                const bonusPct = Math.min(100 - basePct, (bonus / 999) * 100);
                return `
                    <div class="mini-stat">
                        <div class="mini-stat-top">
                            <span class="mini-stat-label">${Icons.stat(k, 11)} ${abbr}</span>
                            <strong>${total}</strong>
                        </div>
                        <div class="mini-bar-track" title="Base ${base} + Bônus herdado ${bonus}">
                            <div class="mini-bar-base" style="width:${basePct.toFixed(1)}%"></div>
                            <div class="mini-bar-bonus" style="width:${bonusPct.toFixed(1)}%"></div>
                        </div>
                    </div>
                `;
            }).join('');

            return `
                <div class="child-card ${cls} ${isSelected ? 'selected' : ''}" role="button" tabindex="0" data-child-idx="${idx}">
                    <div class="child-card-head">
                        <div class="child-card-left">
                            ${renderMonsterAvatar(c.main, c.sub, 'sm')}
                            <div>
                                <div class="child-title">
                                    ${idx === 0 ? `<span class="badge-pill starter">${Icons.trophy(11)} Melhor</span>` : ''}
                                    <span>${escapeHTML(c.display_name)}</span>
                                    <span class="chance-tag">~${c.chance}%</span>
                                </div>
                                <div class="child-sub">
                                    <span>[${escapeHTML(c.main)} / ${escapeHTML(c.sub)}]</span>
                                    <span>·</span>
                                    <span>${Icons.clock(12)} ${escapeHTML(format_lifespan(c.lifespan))}</span>
                                </div>
                                <div class="child-order">Ordem base: ${c.baseline_order.join(' › ')}</div>
                            </div>
                        </div>
                        <div class="child-scores">
                            <div class="score-pill" style="border-color:${c.total_matches >= 10 ? 'var(--gold)' : c.total_matches >= 6 ? 'var(--green)' : 'var(--red)'}">
                                <span class="score-num">${c.total_matches}</span>
                                <span class="score-den">/12</span>
                            </div>
                            <div class="match-breakdown">
                                <span title="Compatibilidade Pai 1">P1: ${c.matches_p1}/6</span>
                                <span title="Compatibilidade Pai 2">P2: ${c.matches_p2}/6</span>
                            </div>
                        </div>
                    </div>
                    <div class="mini-stats-grid">${statsHtml}</div>
                    <div class="child-promote-bar">
                        <span class="hint-text">Próxima geração:</span>
                        <div class="child-promote-actions">
                            <button type="button" class="btn btn-ghost btn-xs child-promote-btn" data-promote-idx="${idx}" data-promote-target="1">
                                ${Icons.arrowUp(12)} Usar Pai 1
                            </button>
                            <button type="button" class="btn btn-ghost btn-xs child-promote-btn" data-promote-idx="${idx}" data-promote-target="2">
                                ${Icons.arrowUp(12)} Usar Pai 2
                            </button>
                            <button type="button" class="btn btn-accent-ghost btn-xs child-promote-btn" data-promote-idx="${idx}" data-promote-target="freezer">
                                ${Icons.snowflake(12)} Geladeira
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        const isTable = appState.resultViewMode === 'table';
        const rightContentHtml = isTable
            ? renderDeltaTableHtml(p1, p2, data.parent1, data.parent2, selectedChild)
            : `
                <div class="chart-wrap">
                    <canvas id="combo-chart"></canvas>
                </div>
                <div class="radar-legend-note">
                    <button type="button" class="radar-legend-btn ${appState.radarHiddenSets.has(0) ? 'is-off' : ''}" data-radar-ds="0">
                        <span class="leg-dot p1"></span>${escapeHTML(p1.name || data.parent1.main)}
                    </button>
                    <button type="button" class="radar-legend-btn ${appState.radarHiddenSets.has(1) ? 'is-off' : ''}" data-radar-ds="1">
                        <span class="leg-dot p2"></span>${escapeHTML(p2.name || data.parent2.main)}
                    </button>
                    <button type="button" class="radar-legend-btn ${appState.radarHiddenSets.has(2) ? 'is-off' : ''}" data-radar-ds="2">
                        <span class="leg-dot child"></span>${escapeHTML(selectedChild.display_name)}
                    </button>
                    <button type="button" class="radar-legend-btn ${appState.radarHiddenSets.has(3) ? 'is-off' : ''}" data-radar-ds="3">
                        <span class="leg-dot base"></span>Base Natural
                    </button>
                </div>
            `;

        container.innerHTML = `
            <div class="result-verdict">
                <div>
                    <div class="verdict-main">
                        <div class="verdict-badge tier-${childDadge.tier}">
                            <span class="verdict-rank">${childDadge.tier}</span>
                            <span>${childDadge.label}</span>
                        </div>
                        <div>
                            <div class="dadge-quote">
                                ${Icons.dadgeEmblem(42)}
                                <div><strong>Dadge diz:</strong> “${escapeHTML(childDadge.quote)}”</div>
                            </div>
                            <div class="verdict-meta">
                                <span>Filhote selecionado: <strong>${escapeHTML(selectedChild.display_name)}</strong></span>
                                <span>·</span>
                                <span>Score <strong>${selectedChild.total_matches}/12</strong></span>
                                <span>·</span>
                                <span>${Icons.clock(12)} ${escapeHTML(format_lifespan(selectedChild.lifespan))}</span>
                            </div>
                        </div>
                    </div>
                    ${renderGeneticOrderDiff(data.parent1, data.parent2, selectedChild)}
                </div>

                <div class="diag-box">
                    <div class="diag-title">${Icons.info(14)} Como melhorar esta cruza</div>
                    <p class="diag-summary">${escapeHTML(diag.summary)}</p>
                    ${tipsHtml}
                </div>
            </div>

            <div class="result-layout">
                <div class="children-column">
                    <div class="section-heading">
                        <h3>Possíveis Filhotes (${data.children.length})</h3>
                        <span class="hint-text">Clique em qualquer card para comparar ou promover à próxima geração</span>
                    </div>
                    <div class="children-list">${childrenHtml}</div>
                </div>

                <div class="radar-column">
                    <div class="radar-card">
                        <div class="section-heading">
                            <div>
                                <h3>Comparativo Visual</h3>
                                <span class="hint-text">${escapeHTML(selectedChild.display_name)}</span>
                            </div>
                            <div class="segmented-control radar-view-toggle">
                                <button type="button" class="seg-btn ${!isTable ? 'active' : ''}" data-result-view="radar">
                                    ${Icons.radar(13)} Radar
                                </button>
                                <button type="button" class="seg-btn ${isTable ? 'active' : ''}" data-result-view="table">
                                    ${Icons.table(13)} Tabela
                                </button>
                            </div>
                        </div>
                        ${rightContentHtml}
                    </div>
                </div>
            </div>
        `;

        if (!isTable) {
            renderRadarChart(p1, p2, data.parent1, data.parent2, selectedChild);
        } else if (appState.comboChart) {
            appState.comboChart.destroy();
            appState.comboChart = null;
        }
    }

    function renderRadarChart(p1Info, p2Info, p1Data, p2Data, child) {
        const canvas = $('combo-chart');
        if (!canvas || typeof Chart === 'undefined') return;

        if (appState.comboChart) {
            appState.comboChart.destroy();
            appState.comboChart = null;
        }

        const styles = getComputedStyle(document.documentElement);
        const gridColor = styles.getPropertyValue('--chart-grid').trim() || 'rgba(148, 163, 184, 0.18)';
        const labelColor = styles.getPropertyValue('--chart-label').trim() || '#e2e8f0';

        const ctx = canvas.getContext('2d');
        appState.comboChart = new Chart(ctx, {
            type: 'radar',
            data: {
                labels: ['Life', 'Power', 'Intel', 'Skill', 'Speed', 'Defense'],
                datasets: [
                    {
                        label: p1Info.name || `Pai 1 (${p1Data.main})`,
                        data: p1Data.stats,
                        borderColor: 'rgba(45, 212, 191, 0.88)',
                        backgroundColor: 'rgba(45, 212, 191, 0.14)',
                        borderWidth: 1.8,
                        pointRadius: 2.5,
                        hidden: appState.radarHiddenSets.has(0)
                    },
                    {
                        label: p2Info.name || `Pai 2 (${p2Data.main})`,
                        data: p2Data.stats,
                        borderColor: 'rgba(244, 114, 182, 0.88)',
                        backgroundColor: 'rgba(244, 114, 182, 0.14)',
                        borderWidth: 1.8,
                        pointRadius: 2.5,
                        hidden: appState.radarHiddenSets.has(1)
                    },
                    {
                        label: `Filhote: ${child.display_name}`,
                        data: child.predicted_stats,
                        borderColor: '#f5b942',
                        backgroundColor: 'rgba(245, 185, 66, 0.28)',
                        borderWidth: 2.5,
                        pointBackgroundColor: '#ffffff',
                        pointRadius: 3.5,
                        hidden: appState.radarHiddenSets.has(2)
                    },
                    {
                        label: `Base Natural: ${child.display_name}`,
                        data: child.baseline,
                        borderColor: 'rgba(148, 163, 184, 0.8)',
                        backgroundColor: 'rgba(148, 163, 184, 0.08)',
                        borderDash: [4, 4],
                        borderWidth: 1.5,
                        pointRadius: 2,
                        hidden: appState.radarHiddenSets.has(3)
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                scales: {
                    r: {
                        min: 0,
                        max: 999,
                        angleLines: { color: gridColor },
                        grid: { color: gridColor },
                        pointLabels: {
                            color: labelColor,
                            font: { family: "'Plus Jakarta Sans', sans-serif", size: 12, weight: '600' }
                        },
                        ticks: { display: false, stepSize: 250 }
                    }
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label(context) {
                                const dsIdx = context.datasetIndex;
                                const statIdx = context.dataIndex;
                                const val = context.raw;
                                if (dsIdx === 2) {
                                    return `${context.dataset.label}: ${val} (Base ${child.baseline[statIdx]} + Bônus ${child.bonus_stats[statIdx]})`;
                                }
                                return `${context.dataset.label}: ${val}`;
                            }
                        }
                    }
                }
            }
        });
    }

    function bindResultsDelegation() {
        const container = $('results-inner');
        if (!container) return;

        container.addEventListener('click', e => {
            const applyBtn = e.target.closest('.diag-apply-btn');
            if (applyBtn) {
                const pNum = applyBtn.dataset.applyParent;
                const statIdx = parseInt(applyBtn.dataset.applyStat, 10);
                const val = clampStat(applyBtn.dataset.applyVal);
                const statKey = STAT_IDS[statIdx];
                const inp = $(`p${pNum}-${statKey}`);
                const slider = $(`p${pNum}-${statKey}-slider`);
                if (inp) {
                    inp.value = val;
                    inp.dataset.dirty = 'true';
                }
                if (slider) slider.value = val;
                updateParentUI(pNum);
                updateLivePreview();
                UI.persistCurrentState();
                processCombination(false);
                showToast(`Pai ${pNum}: ${STAT_NAMES[statIdx]} ajustado para ${val}!`, 'success');
                return;
            }

            const promoteBtn = e.target.closest('.child-promote-btn');
            if (promoteBtn) {
                e.stopPropagation();
                const idx = parseInt(promoteBtn.dataset.promoteIdx, 10);
                const target = promoteBtn.dataset.promoteTarget;
                const child = appState.lastResult?.data?.children?.[idx];
                if (!child) return;

                const monsterObj = {
                    name: child.display_name.slice(0, 24),
                    main: child.main,
                    sub: child.sub,
                    stats: child.predicted_stats.slice()
                };

                if (target === 'freezer') {
                    const saved = saveToFreezer(monsterObj);
                    if (saved) {
                        UI.refreshFreezerCount();
                        showToast(`"${saved.name}" salvo na Geladeira Virtual!`, 'success');
                    }
                } else {
                    writeParent(target, monsterObj, true);
                    updateLivePreview();
                    UI.persistCurrentState();
                    processCombination(false);
                    showToast(`${child.display_name} promovido para Pai ${target}!`, 'success');
                }
                return;
            }

            const viewBtn = e.target.closest('[data-result-view]');
            if (viewBtn) {
                appState.resultViewMode = viewBtn.dataset.resultView;
                renderResults();
                return;
            }

            const legendBtn = e.target.closest('[data-radar-ds]');
            if (legendBtn) {
                const dsIdx = parseInt(legendBtn.dataset.radarDs, 10);
                if (appState.radarHiddenSets.has(dsIdx)) appState.radarHiddenSets.delete(dsIdx);
                else appState.radarHiddenSets.add(dsIdx);
                renderResults();
                return;
            }

            const card = e.target.closest('.child-card');
            if (card) {
                selectChildForDetail(parseInt(card.dataset.childIdx, 10));
            }
        });

        container.addEventListener('keydown', e => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            const card = e.target.closest('.child-card');
            if (card && e.target === card) {
                e.preventDefault();
                selectChildForDetail(parseInt(card.dataset.childIdx, 10));
            }
        });
    }

    function swapParents() {
        const p1 = readParent('1');
        const p2 = readParent('2');
        writeParent('1', p2);
        writeParent('2', p1);
        updateLivePreview();
        UI.persistCurrentState();
        if (appState.lastResult) processCombination(false);
        showToast('Pai 1 e Pai 2 invertidos!', 'info');
    }

    function optimizeParent2Quick() {
        const p1 = readParent('1');
        const p2 = readParent('2');
        if (!MONSTER_DATA[p1.main] || !MONSTER_DATA[p2.main]) {
            showToast('Selecione as raças do Pai 1 e Pai 2 primeiro.', 'warn');
            return;
        }
        const opt = optimizeParent2ForChild(p1, p2.main, p2.sub);
        if (!opt) return;

        writeParent('2', {
            name: p2.name || `${p2.main} (Otimizado)`,
            main: p2.main,
            sub: p2.sub || p2.main,
            stats: opt.p2Stats
        });
        updateLivePreview();
        UI.persistCurrentState();
        processCombination(true);
        showToast(`Pai 2 otimizado para alinhar com ${opt.childName} (${opt.matchesP2}/6)!`, 'success');
    }

    function sendParent1ToExplorer() {
        const p1 = readParent('1');
        if (!MONSTER_DATA[p1.main]) {
            showToast('Selecione a raça do Pai 1 primeiro.', 'warn');
            return;
        }
        UI.writeMonsterForm('exp', p1, true);
        UI.persistCurrentState();
        UI.switchTab('explorer');
        UI.runExplorerUI();
        showToast('Pai 1 copiado para o Explorador!', 'success');
    }

    async function copyShareLink() {
        const opts = getCurrentComboOptions();
        const hash = encodeComboToHash({
            p1: readParent('1'),
            p2: readParent('2'),
            seasoning: opts.seasoning,
            goldenPeach: opts.goldenPeach,
            silverPeach: opts.silverPeach
        });
        const shareUrl = `${window.location.origin}${window.location.pathname}${hash}`;
        try {
            window.history.replaceState(null, '', hash);
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(shareUrl);
                showToast('Link desta cruza copiado para a área de transferência!', 'success');
                return;
            }
        } catch (_) {}
        showToast('Link atualizado na barra de endereço do navegador!', 'info');
    }

    Object.assign(UI, {
        getCurrentComboOptions,
        updateLivePreview,
        processCombination,
        selectChildForDetail,
        renderResults,
        bindResultsDelegation,
        swapParents,
        optimizeParent2Quick,
        sendParent1ToExplorer,
        copyShareLink
    });
})(window);
