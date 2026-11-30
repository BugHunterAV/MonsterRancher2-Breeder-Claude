// ui.js — Camada de Interface, Eventos, Gráficos, Modais e Feedback
(function () {
    'use strict';

    const STAT_IDS = ['life', 'pow', 'int', 'skl', 'spd', 'def'];

    const appState = {
        activeTab: 'calculator',
        starterOnly: false,
        guideHidden: false,
        lastResult: null,
        selectedChildIdx: 0,
        comboChart: null,
        savCandidates: [],
        savTargetParent: '1'
    };

    function $(id) {
        return document.getElementById(id);
    }

    function escapeHTML(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function showToast(message, type = 'info') {
        const container = $('toast-container');
        if (!container) return;
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        container.appendChild(toast);

        requestAnimationFrame(() => toast.classList.add('visible'));
        setTimeout(() => {
            toast.classList.remove('visible');
            setTimeout(() => toast.remove(), 260);
        }, 3400);
    }

    // ==================== SELECTS E FILTRO DE RAÇAS ====================

    function populateBreedSelect(selectEl, filterText = '', onlyStarters = false) {
        if (!selectEl) return;
        const currentVal = selectEl.value;
        const q = filterText.trim().toLowerCase();

        const items = BREED_LIST.filter(b => {
            const data = MONSTER_DATA[b];
            if (onlyStarters && !data.starter && b !== currentVal) return false;
            if (!q) return true;
            if (b === currentVal) return true;
            return b.toLowerCase().includes(q) || data.role.toLowerCase().includes(q);
        });

        selectEl.innerHTML = '<option value="">— Selecionar raça —</option>';
        items.forEach(b => {
            const info = MONSTER_DATA[b];
            const opt = document.createElement('option');
            opt.value = b;
            const tag = info.starter ? '★' : '🔒';
            opt.textContent = `${tag} ${b} · ${info.role}`;
            selectEl.appendChild(opt);
        });

        if (currentVal && items.includes(currentVal)) {
            selectEl.value = currentVal;
        }
    }

    function setupBreedSearch(prefix) {
        const searchEl = $(`${prefix}-search`);
        const mainSel = $(`${prefix}-main`);
        const subSel = $(`${prefix}-sub`);
        if (!searchEl || !mainSel || !subSel) return;

        searchEl.addEventListener('input', () => {
            const q = searchEl.value;
            populateBreedSelect(mainSel, q);
            populateBreedSelect(subSel, q);
        });
    }

    function populateCombiningItems() {
        const sel = $('secret-seasoning');
        if (!sel) return;

        const forceGroup = document.createElement('optgroup');
        forceGroup.label = 'Secret Seasonings (Forçam a raça pura)';
        const chipGroup = document.createElement('optgroup');
        chipGroup.label = 'Disc Chips (Somam bônus direto no filhote)';

        Object.entries(COMBINING_ITEMS).forEach(([key, item]) => {
            const opt = document.createElement('option');
            opt.value = key;
            opt.textContent = `${item.label} — ${item.desc}`;
            if (item.type === 'force') forceGroup.appendChild(opt);
            else chipGroup.appendChild(opt);
        });

        sel.innerHTML = '<option value="">— Nenhum item na fusão —</option>';
        sel.appendChild(forceGroup);
        sel.appendChild(chipGroup);
    }

    // ==================== LEITURA / ESCRITA DE PAIS ====================

    function readParent(pNum) {
        const prefix = `p${pNum}`;
        const main = $(`${prefix}-main`)?.value || '';
        const sub = $(`${prefix}-sub`)?.value || main;
        const name = $(`${prefix}-name`)?.value.trim() || '';
        const stats = STAT_IDS.map(s => clampStat($(`${prefix}-${s}`)?.value));
        return { name, main, sub, stats };
    }

    function writeParent(pNum, data, markDirty = true) {
        const prefix = `p${pNum}`;
        if (data.name !== undefined && $(`${prefix}-name`)) {
            $(`${prefix}-name`).value = data.name;
        }
        const mainEl = $(`${prefix}-main`);
        const subEl = $(`${prefix}-sub`);
        const searchEl = $(`${prefix}-search`);

        // Limpa filtro se a raça não estiver visível no select
        if (searchEl && searchEl.value) {
            searchEl.value = '';
            populateBreedSelect(mainEl, '');
            populateBreedSelect(subEl, '');
        }

        if (mainEl && MONSTER_DATA[data.main]) mainEl.value = data.main;
        if (subEl) {
            const effSub = MONSTER_DATA[data.sub] ? data.sub : data.main;
            subEl.value = effSub || '';
        }

        if (Array.isArray(data.stats) && data.stats.length === 6) {
            STAT_IDS.forEach((s, idx) => {
                const input = $(`${prefix}-${s}`);
                if (input) {
                    input.value = clampStat(data.stats[idx]);
                    input.dataset.dirty = markDirty ? 'true' : 'false';
                }
            });
        }
        updateParentUI(pNum);
    }

    function applyParentPreset(pNum, mode) {
        const prefix = `p${pNum}`;
        const main = $(`${prefix}-main`)?.value;
        const sub = $(`${prefix}-sub`)?.value || main;
        if (!MONSTER_DATA[main]) {
            showToast('Selecione a raça principal primeiro.', 'warn');
            return;
        }
        const base = get_combined_baseline(main, sub);

        let stats;
        if (mode === 'base') {
            stats = base;
        } else {
            const targetAvg = mode === 'mid' ? 350 : mode === 'high' ? 650 : 900;
            const baseAvg = base.reduce((a, b) => a + b, 0) / 6;
            const ratio = targetAvg / Math.max(1, baseAvg);
            stats = base.map(b => Math.min(999, Math.max(b, Math.round(b * ratio))));
        }

        STAT_IDS.forEach((s, i) => {
            const el = $(`${prefix}-${s}`);
            if (el) {
                el.value = stats[i];
                el.dataset.dirty = mode === 'base' ? 'false' : 'true';
            }
        });
        updateParentUI(pNum);
        updateLivePreview();
        if (pNum === '1') syncAdvisorSummary();
        persistCurrentState();
    }

    function updateParentUI(pNum) {
        const prefix = `p${pNum}`;
        const p = readParent(pNum);

        // Atualiza barrinhas de progresso de cada stat input
        STAT_IDS.forEach((s, idx) => {
            const bar = $(`${prefix}-${s}-bar`);
            if (bar) {
                const pct = Math.min(100, Math.round((p.stats[idx] / 999) * 100));
                bar.style.width = `${pct}%`;
            }
        });

        const lifeBadge = $(`${prefix}-lifespan-badge`);
        const infoBox = $(`${prefix}-genetic-details`);

        if (!MONSTER_DATA[p.main]) {
            if (lifeBadge) lifeBadge.textContent = '⏳ -- sem';
            if (infoBox) infoBox.innerHTML = '<div class="muted-note">Selecione uma raça principal para ver os multiplicadores e a ordem genética.</div>';
            return;
        }

        const effSub = MONSTER_DATA[p.sub] ? p.sub : p.main;
        const lifespan = calc_lifespan(p.main, effSub);
        if (lifeBadge) {
            lifeBadge.textContent = `⏳ ${format_lifespan(lifespan)}`;
            lifeBadge.title = 'Expectativa de vida útil base desta combinação Main/Sub';
        }

        const calc = calc_adjusted(p.main, effSub, p.stats);
        const bl = get_baseline_order(p.main, effSub);

        const gainChips = calc.gains.map((g, i) => {
            const grade = GAIN_TO_GRADE[g];
            const mult = calc.mults[i].toFixed(1);
            return `<span class="gain-chip grade-${grade}" title="${STAT_NAMES[i]}: ganho ${grade} (x${mult})">${STAT_ICONS[i]} ${STAT_ABBR[i]} <b>${grade}</b> <small>x${mult}</small></span>`;
        }).join('');

        const adjRows = calc.order_idx.map((idx, rank) => `
            <div class="adj-row">
                <span class="adj-rank">#${rank + 1}</span>
                <span class="adj-name">${STAT_ICONS[idx]} ${STAT_NAMES[idx]}</span>
                <span class="adj-math">${p.stats[idx]} × ${calc.mults[idx].toFixed(1)}</span>
                <span class="adj-val">${calc.adjusted[idx]}</span>
            </div>
        `).join('');

        if (infoBox) {
            infoBox.innerHTML = `
                <div class="breed-meta-row">
                    <span><strong>${escapeHTML(p.main)}</strong>${effSub !== p.main ? ` / ${escapeHTML(effSub)}` : ' (Puro)'}</span>
                    <span class="role-pill">${escapeHTML(MONSTER_DATA[p.main].role)}</span>
                </div>
                <div class="gains-strip">${gainChips}</div>
                <div class="order-pills">
                    <span class="order-label">Ordem Ajustada:</span>
                    <span class="order-seq">${calc.order_abbr.join(' › ')}</span>
                </div>
                <div class="order-pills subtle">
                    <span class="order-label">Ordem Base da Raça:</span>
                    <span class="order-seq-dim">${bl.order_abbr.join(' › ')}</span>
                </div>
                <div class="adj-table">${adjRows}</div>
            `;
        }
    }

    // ==================== PRÉVIA AO VIVO & CÁLCULO PRINCIPAL ====================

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
                <div class="preview-empty">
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
                    <span class="tier-badge tier-${sim.dadge.tier}">${sim.dadge.label}</span>
                    <div>
                        <div class="preview-title">Melhor filhote previsto: <strong>${escapeHTML(best.display_name)}</strong> <span class="chance-tag">~${best.chance}%</span></div>
                        <div class="preview-sub">Ordem alvo: ${best.baseline_order.join(' › ')} · ⏳ ${format_lifespan(best.lifespan)}</div>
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

    function renderResults() {
        const container = $('results-inner');
        if (!container || !appState.lastResult) return;

        const { data, p1, p2 } = appState.lastResult;
        const selectedIdx = Math.min(appState.selectedChildIdx, data.children.length - 1);
        const selectedChild = data.children[selectedIdx];
        const diag = generate_diagnostic(data.parent1, data.parent2, selectedChild);
        const childDadge = dadge_evaluation(selectedChild.min_matches, selectedChild.total_matches);

        const starsFor = m => '★'.repeat(m) + '☆'.repeat(6 - m);

        const tipsHtml = diag.tips.length > 0
            ? `<ul class="diag-tips">${diag.tips.map(t => `<li>${escapeHTML(t.message)}</li>`).join('')}</ul>`
            : `<div class="diag-perfect">✅ Os dois pais estão em perfeita sintonia genética para este filhote!</div>`;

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
                            <span>${STAT_ICONS[k]} ${abbr}</span>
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
                <button type="button" class="child-card ${cls} ${isSelected ? 'selected' : ''}" data-child-idx="${idx}">
                    <div class="child-card-head">
                        <div>
                            <div class="child-title">
                                ${idx === 0 ? '🏆 ' : ''}${escapeHTML(c.display_name)}
                                <span class="chance-tag">~${c.chance}%</span>
                            </div>
                            <div class="child-sub">[${escapeHTML(c.main)} / ${escapeHTML(c.sub)}] · ⏳ ${format_lifespan(c.lifespan)}</div>
                            <div class="child-order">Ordem base: ${c.baseline_order.join(' › ')}</div>
                        </div>
                        <div class="child-scores">
                            <div class="score-pill" style="border-color:${c.total_matches >= 10 ? 'var(--gold)' : c.total_matches >= 6 ? 'var(--green)' : 'var(--red)'}">
                                <span class="score-num">${c.total_matches}</span>
                                <span class="score-den">/12</span>
                            </div>
                            <div class="match-breakdown">
                                <span title="Compatibilidade Pai 1">P1: ${c.matches_p1}/6 <small>${starsFor(c.matches_p1)}</small></span>
                                <span title="Compatibilidade Pai 2">P2: ${c.matches_p2}/6 <small>${starsFor(c.matches_p2)}</small></span>
                            </div>
                        </div>
                    </div>
                    <div class="mini-stats-grid">${statsHtml}</div>
                </button>
            `;
        }).join('');

        container.innerHTML = `
            <div class="result-verdict">
                <div class="verdict-main">
                    <div class="verdict-badge tier-${childDadge.tier}">
                        <span class="retro-rank">${childDadge.tier}</span>
                        <span>${childDadge.label}</span>
                    </div>
                    <div>
                        <div class="dadge-quote">🧙 <strong>Dadge diz:</strong> “${escapeHTML(childDadge.quote)}”</div>
                        <div class="verdict-meta">
                            Analisando filhote selecionado: <strong>${escapeHTML(selectedChild.display_name)}</strong>
                            (Score <strong>${selectedChild.total_matches}/12</strong> · ⏳ ${format_lifespan(selectedChild.lifespan)})
                        </div>
                    </div>
                </div>

                <div class="diag-box">
                    <div class="diag-title">💡 Como melhorar esta cruza</div>
                    <p class="diag-summary">${escapeHTML(diag.summary)}</p>
                    ${tipsHtml}
                </div>
            </div>

            <div class="result-layout">
                <div class="children-column">
                    <div class="section-heading">
                        <h3>🥚 Possíveis Filhotes (${data.children.length})</h3>
                        <span class="hint-text">Clique em qualquer card para comparar no gráfico</span>
                    </div>
                    <div class="children-list">${childrenHtml}</div>
                </div>

                <div class="radar-column">
                    <div class="radar-card">
                        <div class="section-heading">
                            <h3>📊 Comparativo Radar</h3>
                            <span class="hint-text">${escapeHTML(selectedChild.display_name)}</span>
                        </div>
                        <div class="chart-wrap">
                            <canvas id="combo-chart"></canvas>
                        </div>
                        <div class="radar-legend-note">
                            <span class="leg-dot p1"></span> ${escapeHTML(p1.name || data.parent1.main)}
                            <span class="leg-dot p2"></span> ${escapeHTML(p2.name || data.parent2.main)}
                            <span class="leg-dot child"></span> ${escapeHTML(selectedChild.display_name)}
                        </div>
                    </div>
                </div>
            </div>
        `;

        container.querySelectorAll('.child-card').forEach(card => {
            card.addEventListener('click', () => {
                const idx = parseInt(card.dataset.childIdx, 10);
                selectChildForDetail(idx);
            });
        });

        renderRadarChart(p1, p2, data.parent1, data.parent2, selectedChild);
    }

    function renderRadarChart(p1Info, p2Info, p1Data, p2Data, child) {
        const canvas = $('combo-chart');
        if (!canvas || typeof Chart === 'undefined') return;

        if (appState.comboChart) {
            appState.comboChart.destroy();
            appState.comboChart = null;
        }

        const ctx = canvas.getContext('2d');
        appState.comboChart = new Chart(ctx, {
            type: 'radar',
            data: {
                labels: ['Life', 'Power', 'Intel', 'Skill', 'Speed', 'Defense'],
                datasets: [
                    {
                        label: p1Info.name || `Pai 1 (${p1Data.main})`,
                        data: p1Data.stats,
                        borderColor: 'rgba(56, 189, 248, 0.8)',
                        backgroundColor: 'rgba(56, 189, 248, 0.12)',
                        borderWidth: 1.5,
                        pointRadius: 2.5
                    },
                    {
                        label: p2Info.name || `Pai 2 (${p2Data.main})`,
                        data: p2Data.stats,
                        borderColor: 'rgba(244, 114, 182, 0.8)',
                        backgroundColor: 'rgba(244, 114, 182, 0.12)',
                        borderWidth: 1.5,
                        pointRadius: 2.5
                    },
                    {
                        label: `Filhote: ${child.display_name}`,
                        data: child.predicted_stats,
                        borderColor: '#34d399',
                        backgroundColor: 'rgba(52, 211, 153, 0.28)',
                        borderWidth: 2.5,
                        pointBackgroundColor: '#ffffff',
                        pointRadius: 3.5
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
                        angleLines: { color: 'rgba(148, 163, 184, 0.18)' },
                        grid: { color: 'rgba(148, 163, 184, 0.16)' },
                        pointLabels: {
                            color: '#e2e8f0',
                            font: { family: "'Plus Jakarta Sans', sans-serif", size: 12, weight: '600' }
                        },
                        ticks: {
                            display: false,
                            stepSize: 250
                        }
                    }
                },
                plugins: {
                    legend: { display: false }
                }
            }
        });
    }

    // ==================== ADVISOR TAB ====================

    function syncAdvisorSummary() {
        const box = $('adv-parent1-summary');
        if (!box) return;
        const p1 = readParent('1');
        if (!MONSTER_DATA[p1.main]) {
            box.innerHTML = `<div class="muted-note">Selecione o Pai 1 na aba <strong>Simular Cruza</strong> para encontrar o parceiro ideal.</div>`;
            return;
        }
        const effSub = MONSTER_DATA[p1.sub] ? p1.sub : p1.main;
        const calc = calc_adjusted(p1.main, effSub, p1.stats);
        box.innerHTML = `
            <div class="adv-p1-card">
                <div>
                    <div class="adv-p1-label">SEU PAI 1 ATUAL</div>
                    <div class="adv-p1-title">${escapeHTML(p1.name || 'Sem nome')} · <strong>${escapeHTML(p1.main)} / ${escapeHTML(effSub)}</strong></div>
                    <div class="adv-p1-order">Ordem genética: <code>${calc.order_abbr.join(' › ')}</code></div>
                </div>
                <button type="button" class="btn btn-ghost btn-sm" id="adv-edit-p1">✏️ Editar Pai 1</button>
            </div>
        `;
        const editBtn = $('adv-edit-p1');
        if (editBtn) editBtn.addEventListener('click', () => switchTab('calculator'));
    }

    function runAdvisorUI() {
        const p1 = readParent('1');
        if (!MONSTER_DATA[p1.main]) {
            showToast('Selecione a raça do Pai 1 na Calculadora primeiro.', 'warn');
            switchTab('calculator');
            return;
        }

        const resDiv = $('adv-results');
        resDiv.innerHTML = '<div class="loading-box">🧭 Analisando combinações para o seu Pai 1...</div>';

        setTimeout(() => {
            const matches = findBestPartners(p1, { starterOnly: appState.starterOnly, limit: 6 });
            renderAdvisorResults(matches);
        }, 30);
    }

    function renderAdvisorResults(matches) {
        const resDiv = $('adv-results');
        if (!resDiv) return;

        if (!matches.length) {
            resDiv.innerHTML = `
                <div class="empty-state-box">
                    Nenhum parceiro atingiu compatibilidade alta (10+/12) com esses stats atuais.
                    ${appState.starterOnly ? 'Tente desmarcar o filtro <strong>Apenas raças iniciais</strong> ou ajustar um pouco os stats do Pai 1.' : 'Tente diversificar um pouco os stats do Pai 1.'}
                </div>`;
            return;
        }

        resDiv.innerHTML = `
            <div class="section-heading" style="margin-top:20px;">
                <h3>🏆 Melhores Parceiros Encontrados (${matches.length})</h3>
                <span class="hint-text">Ordenados por compatibilidade e menor treino</span>
            </div>
            <div class="strategy-grid">
                ${matches.map((m, idx) => {
                    const effortLabel = m.p2Effort <= 250 ? 'Muito Fácil / Quase Base' : m.p2Effort <= 900 ? 'Treino Moderado' : 'Treino Avançado';
                    const effortCls = m.p2Effort <= 250 ? 'easy' : m.p2Effort <= 900 ? 'medium' : 'hard';
                    const starterBadge = m.p2Starter
                        ? '<span class="badge-pill starter">★ Inicial</span>'
                        : '<span class="badge-pill unlock">🔓 Desbloqueável</span>';

                    const statsGrid = STAT_ABBR.map((abbr, k) => {
                        const diff = m.p2Stats[k] - m.p2Baseline[k];
                        return `
                            <div class="target-stat-chip">
                                <span>${STAT_ICONS[k]} ${abbr}</span>
                                <strong>${m.p2Stats[k]}</strong>
                                <small>${diff > 0 ? `+${diff} treino` : 'base'}</small>
                            </div>`;
                    }).join('');

                    return `
                        <div class="strategy-card">
                            <div class="strategy-head">
                                <div>
                                    <div class="strategy-rank">Sugestão #${idx + 1} ${starterBadge}</div>
                                    <div class="strategy-title">${escapeHTML(m.p2Main)} / ${escapeHTML(m.p2Sub)}</div>
                                    <div class="strategy-sub">Gera: <strong>${escapeHTML(m.childName)}</strong> · ⏳ ${format_lifespan(m.childLifespan)}</div>
                                </div>
                                <div class="score-pill" style="border-color:var(--gold)">
                                    <span class="score-num">${m.total_matches}</span>
                                    <span class="score-den">/12</span>
                                </div>
                            </div>
                            <div class="strategy-note">Treine o Pai 2 até atingir estes valores mínimos:</div>
                            <div class="target-stats-6">${statsGrid}</div>
                            <div class="strategy-foot">
                                <span class="effort-badge ${effortCls}">Treino extra: +${m.p2Effort} pts (${effortLabel})</span>
                                <button type="button" class="btn btn-primary btn-sm adv-import-btn" data-idx="${idx}">📥 Usar como Pai 2</button>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;

        resDiv.querySelectorAll('.adv-import-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const m = matches[parseInt(btn.dataset.idx, 10)];
                if (!m) return;
                writeParent('2', {
                    name: `${m.p2Main} (Advisor)`,
                    main: m.p2Main,
                    sub: m.p2Sub,
                    stats: m.p2Stats
                });
                updateLivePreview();
                persistCurrentState();
                switchTab('calculator');
                processCombination(true);
                showToast(`Pai 2 preenchido com ${m.p2Main}/${m.p2Sub}!`, 'success');
            });
        });
    }

    // ==================== TARGET BREEDER TAB ====================

    function applyTargetPresetUI(profile) {
        const main = $('tgt-main')?.value;
        const sub = $('tgt-sub')?.value || main;
        if (!MONSTER_DATA[main]) return;

        const stats = generateTargetPreset(main, sub, profile);
        STAT_IDS.forEach((s, i) => {
            const el = $(`tgt-${s}`);
            if (el) el.value = stats[i];
        });
    }

    function runTargetUI() {
        const tgtMain = $('tgt-main')?.value;
        const tgtSub = $('tgt-sub')?.value || tgtMain;

        if (!MONSTER_DATA[tgtMain]) {
            showToast('Selecione a raça do filhote desejado.', 'warn');
            return;
        }

        const tStats = STAT_IDS.map(s => clampStat($(`tgt-${s}`)?.value));
        const resDiv = $('tgt-results');
        resDiv.innerHTML = '<div class="loading-box">🎯 Buscando os melhores pares de pais...</div>';

        setTimeout(() => {
            const results = findIdealParents(tgtMain, tgtSub, tStats, { starterOnly: appState.starterOnly, limit: 5 });
            renderTargetResults(results, tgtMain, tgtSub);
        }, 30);
    }

    function renderTargetResults(results, tgtMain, tgtSub) {
        const resDiv = $('tgt-results');
        if (!resDiv) return;

        if (!results.length) {
            resDiv.innerHTML = `
                <div class="empty-state-box">
                    Não encontramos um par que atinja esses valores mantendo boa compatibilidade.
                    Tente usar um perfil como <strong>Equilibrado</strong> ou reduzir metas muito altas.
                </div>`;
            return;
        }

        const childName = breed_child_name(tgtMain, tgtSub);
        const needUnlockNotice = appState.starterOnly && (!MONSTER_DATA[tgtMain].starter || !MONSTER_DATA[tgtSub].starter)
            ? `<div class="info-banner" style="margin-top:16px;">ℹ️ O filhote escolhido (<strong>${escapeHTML(childName)}</strong>) inclui raça desbloqueável; mantivemos os demais slots restritos a raças iniciais.</div>`
            : '';

        resDiv.innerHTML = `
            ${needUnlockNotice}
            <div class="section-heading" style="margin-top:20px;">
                <h3>🎯 Melhores Estratégias para gerar ${escapeHTML(childName)}</h3>
                <span class="hint-text">Scores e previsões 100% validados</span>
            </div>
            <div class="strategy-grid">
                ${results.map((r, idx) => {
                    const effortCls = r.totalEffort <= 900 ? 'easy' : r.totalEffort <= 2200 ? 'medium' : 'hard';
                    const renderParentMini = (title, main, sub, stats, effort) => `
                        <div class="tgt-parent-box">
                            <div class="tgt-parent-head">
                                <strong>${title}: ${escapeHTML(main)} / ${escapeHTML(sub)}</strong>
                                <span>+${effort} treino</span>
                            </div>
                            <div class="tgt-mini-grid">
                                ${STAT_ABBR.map((abbr, k) => `<span>${STAT_ICONS[k]} ${abbr}: <b>${stats[k]}</b></span>`).join('')}
                            </div>
                        </div>
                    `;

                    return `
                        <div class="strategy-card">
                            <div class="strategy-head">
                                <div>
                                    <div class="strategy-rank">Estratégia #${idx + 1} · Chance ~${r.childChance}%</div>
                                    <div class="strategy-title">${escapeHTML(r.p1M)}/${escapeHTML(r.p1S)} × ${escapeHTML(r.p2M)}/${escapeHTML(r.p2S)}</div>
                                    <div class="strategy-sub">
                                        Filhote previsto nascerá com: ${STAT_ABBR.map((ab, k) => `${ab} <b>${r.predictedChildStats[k]}</b>`).join(' · ')}
                                    </div>
                                </div>
                                <div class="score-pill" style="border-color:${r.totalMatches >= 10 ? 'var(--gold)' : 'var(--green)'}">
                                    <span class="score-num">${r.totalMatches}</span>
                                    <span class="score-den">/12</span>
                                </div>
                            </div>
                            <div class="tgt-parents-pair">
                                ${renderParentMini('Pai 1', r.p1M, r.p1S, r.p1Stats, r.p1Effort)}
                                ${renderParentMini('Pai 2', r.p2M, r.p2S, r.p2Stats, r.p2Effort)}
                            </div>
                            <div class="strategy-foot">
                                <span class="effort-badge ${effortCls}">Esforço combinado: +${r.totalEffort} pts · ⏳ ${format_lifespan(r.childLifespan)}</span>
                                <button type="button" class="btn btn-primary btn-sm tgt-import-btn" data-idx="${idx}">📥 Importar os 2 Pais</button>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;

        resDiv.querySelectorAll('.tgt-import-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const r = results[parseInt(btn.dataset.idx, 10)];
                if (!r) return;
                writeParent('1', { name: `${r.p1M} (Meta)`, main: r.p1M, sub: r.p1S, stats: r.p1Stats });
                writeParent('2', { name: `${r.p2M} (Meta)`, main: r.p2M, sub: r.p2S, stats: r.p2Stats });
                updateLivePreview();
                syncAdvisorSummary();
                persistCurrentState();
                switchTab('calculator');
                processCombination(true);
                showToast('Os dois pais foram importados para a Calculadora!', 'success');
            });
        });
    }

    // ==================== GELADEIRA & SAVE (.sav) ====================

    function refreshFreezerCount() {
        const badge = $('freezer-count');
        if (badge) badge.textContent = String(getFreezer().length);
    }

    function openFreezerModal() {
        const modal = $('freezer-modal');
        if (!modal) return;
        renderFreezerList();
        modal.classList.add('open');
    }

    function closeModal(id) {
        const modal = $(id);
        if (modal) modal.classList.remove('open');
    }

    function renderFreezerList() {
        const listEl = $('freezer-list');
        if (!listEl) return;
        const monsters = getFreezer();
        refreshFreezerCount();

        if (!monsters.length) {
            listEl.innerHTML = `
                <div class="empty-state-box">
                    Sua geladeira virtual está vazia.<br>
                    Preencha um monstro na Calculadora e clique em <strong>❄️ Salvar</strong> para guardá-lo aqui.
                </div>`;
            return;
        }

        listEl.innerHTML = monsters.map(m => `
            <div class="freezer-item">
                <div class="freezer-info">
                    <div class="freezer-name">${escapeHTML(m.name)} <span class="freezer-breed">[${escapeHTML(m.main)} / ${escapeHTML(m.sub)}]</span></div>
                    <div class="freezer-stats">${STAT_ABBR.map((ab, i) => `${STAT_ICONS[i]} ${ab} <b>${m.stats[i]}</b>`).join(' · ')}</div>
                </div>
                <div class="freezer-actions">
                    <button type="button" class="btn btn-ghost btn-sm frz-load-1" data-id="${escapeHTML(m.id)}">Pai 1</button>
                    <button type="button" class="btn btn-ghost btn-sm frz-load-2" data-id="${escapeHTML(m.id)}">Pai 2</button>
                    <button type="button" class="btn btn-danger-ghost btn-sm frz-del" data-id="${escapeHTML(m.id)}" title="Remover">🗑</button>
                </div>
            </div>
        `).join('');

        listEl.querySelectorAll('.frz-load-1').forEach(btn => {
            btn.addEventListener('click', () => loadFromFreezer(btn.dataset.id, '1'));
        });
        listEl.querySelectorAll('.frz-load-2').forEach(btn => {
            btn.addEventListener('click', () => loadFromFreezer(btn.dataset.id, '2'));
        });
        listEl.querySelectorAll('.frz-del').forEach(btn => {
            btn.addEventListener('click', () => {
                deleteFromFreezer(btn.dataset.id);
                renderFreezerList();
                showToast('Monstro removido da geladeira.', 'info');
            });
        });
    }

    function loadFromFreezer(id, pNum) {
        const m = getFreezer().find(item => item.id === id);
        if (!m) return;
        writeParent(pNum, m);
        updateLivePreview();
        if (pNum === '1') syncAdvisorSummary();
        persistCurrentState();
        closeModal('freezer-modal');
        switchTab('calculator');
        showToast(`"${m.name}" carregado como Pai ${pNum}!`, 'success');
    }

    function saveParentToFreezer(pNum) {
        const p = readParent(pNum);
        if (!MONSTER_DATA[p.main]) {
            showToast('Selecione uma raça antes de salvar na geladeira.', 'warn');
            return;
        }
        const saved = saveToFreezer({
            name: p.name || `${p.main}`,
            main: p.main,
            sub: p.sub,
            stats: p.stats
        });
        if (saved) {
            refreshFreezerCount();
            showToast(`"${saved.name}" guardado na Geladeira Virtual!`, 'success');
        }
    }

    function handleSaveUpload(file, pNum) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function (e) {
            const monsters = parseSaveBuffer(e.target.result);
            if (!monsters.length) {
                showToast('Nenhum monstro compatível encontrado neste arquivo .sav.', 'error');
                return;
            }
            if (monsters.length === 1) {
                writeParent(pNum, monsters[0]);
                updateLivePreview();
                if (pNum === '1') syncAdvisorSummary();
                persistCurrentState();
                showToast(`"${monsters[0].name}" (${monsters[0].main}/${monsters[0].sub}) carregado do save!`, 'success');
                return;
            }

            // Vários monstros detectados: abre modal de seleção
            appState.savCandidates = monsters;
            appState.savTargetParent = pNum;
            const listEl = $('sav-monster-list');
            if (listEl) {
                listEl.innerHTML = monsters.map((m, idx) => `
                    <button type="button" class="sav-pick-item" data-idx="${idx}">
                        <div>
                            <strong>${escapeHTML(m.name)}</strong>
                            <span>[${escapeHTML(m.main)} / ${escapeHTML(m.sub)}]</span>
                        </div>
                        <small>${STAT_ABBR.map((ab, i) => `${ab} ${m.stats[i]}`).join(' · ')}</small>
                    </button>
                `).join('');

                listEl.querySelectorAll('.sav-pick-item').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const chosen = appState.savCandidates[parseInt(btn.dataset.idx, 10)];
                        if (!chosen) return;
                        writeParent(appState.savTargetParent, chosen);
                        updateLivePreview();
                        if (appState.savTargetParent === '1') syncAdvisorSummary();
                        persistCurrentState();
                        closeModal('sav-modal');
                        showToast(`"${chosen.name}" carregado como Pai ${appState.savTargetParent}!`, 'success');
                    });
                });
            }
            $('sav-modal')?.classList.add('open');
        };
        reader.readAsArrayBuffer(file);
    }

    // ==================== NAVEGAÇÃO, ESTADO E COMPARTILHAMENTO ====================

    function switchTab(tabId) {
        appState.activeTab = tabId;
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === tabId);
        });
        document.querySelectorAll('.tab-content').forEach(sec => {
            sec.classList.toggle('active', sec.id === `tab-${tabId}`);
        });

        if (tabId === 'advisor') {
            syncAdvisorSummary();
        }
    }

    function persistCurrentState() {
        const opts = getCurrentComboOptions();
        saveAppState({
            p1: readParent('1'),
            p2: readParent('2'),
            seasoning: opts.seasoning,
            goldenPeach: opts.goldenPeach,
            silverPeach: opts.silverPeach,
            starterOnly: appState.starterOnly,
            guideHidden: appState.guideHidden
        });
    }

    function swapParents() {
        const p1 = readParent('1');
        const p2 = readParent('2');
        writeParent('1', p2);
        writeParent('2', p1);
        updateLivePreview();
        syncAdvisorSummary();
        persistCurrentState();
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
        persistCurrentState();
        processCombination(true);
        showToast(`Pai 2 otimizado para alinhar com ${opt.childName} (${opt.matchesP2}/6)!`, 'success');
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

    function setGuideVisibility(hidden) {
        appState.guideHidden = hidden;
        const guide = $('quick-guide');
        if (guide) guide.classList.toggle('collapsed', hidden);
        persistCurrentState();
    }

    function syncStarterToggles(val) {
        appState.starterOnly = Boolean(val);
        document.querySelectorAll('.starter-only-toggle').forEach(el => {
            el.checked = appState.starterOnly;
        });
        persistCurrentState();
    }

    // ==================== INICIALIZAÇÃO ====================

    function bindEvents() {
        // Tabs
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => switchTab(btn.dataset.tab));
        });

        // Selects e busca
        ['p1', 'p2', 'tgt'].forEach(prefix => {
            populateBreedSelect($(`${prefix}-main`));
            populateBreedSelect($(`${prefix}-sub`));
            setupBreedSearch(prefix);
        });
        populateCombiningItems();

        // Listeners dos pais
        ['1', '2'].forEach(pNum => {
            const prefix = `p${pNum}`;
            const mainSel = $(`${prefix}-main`);
            const subSel = $(`${prefix}-sub`);
            const nameInput = $(`${prefix}-name`);

            if (mainSel) {
                mainSel.addEventListener('change', () => {
                    const breed = mainSel.value;
                    if (MONSTER_DATA[breed]) {
                        // Se sub ainda estiver vazio, preenche com raça pura
                        if (subSel && !subSel.value) subSel.value = breed;
                        // Só auto-preenche stats se o usuário não editou manualmente
                        const anyDirty = STAT_IDS.some(s => $(`${prefix}-${s}`)?.dataset.dirty === 'true');
                        const allEmptyOrZero = STAT_IDS.every(s => !(parseInt($(`${prefix}-${s}`)?.value, 10) > 0));
                        if (!anyDirty || allEmptyOrZero) {
                            const base = get_combined_baseline(breed, subSel?.value || breed);
                            STAT_IDS.forEach((s, i) => {
                                const inp = $(`${prefix}-${s}`);
                                if (inp) {
                                    inp.value = base[i];
                                    inp.dataset.dirty = 'false';
                                }
                            });
                        }
                    }
                    updateParentUI(pNum);
                    updateLivePreview();
                    if (pNum === '1') syncAdvisorSummary();
                    persistCurrentState();
                });
            }

            if (subSel) {
                subSel.addEventListener('change', () => {
                    updateParentUI(pNum);
                    updateLivePreview();
                    if (pNum === '1') syncAdvisorSummary();
                    persistCurrentState();
                });
            }

            if (nameInput) {
                nameInput.addEventListener('input', () => persistCurrentState());
            }

            STAT_IDS.forEach(s => {
                const inp = $(`${prefix}-${s}`);
                if (inp) {
                    inp.addEventListener('input', () => {
                        inp.dataset.dirty = 'true';
                        updateParentUI(pNum);
                        updateLivePreview();
                        if (pNum === '1') syncAdvisorSummary();
                        persistCurrentState();
                    });
                }
            });

            // Presets
            document.querySelectorAll(`[data-preset-parent="${pNum}"]`).forEach(btn => {
                btn.addEventListener('click', () => applyParentPreset(pNum, btn.dataset.presetMode));
            });

            // Salvar na geladeira
            const saveFrzBtn = $(`${prefix}-save-freezer`);
            if (saveFrzBtn) saveFrzBtn.addEventListener('click', () => saveParentToFreezer(pNum));

            // Upload .sav + drag & drop
            const savInp = $(`save-input${pNum}`);
            if (savInp) {
                savInp.addEventListener('change', e => {
                    if (e.target.files.length) handleSaveUpload(e.target.files[0], pNum);
                    savInp.value = '';
                });
            }
            const dropZone = $(`drop-zone-${pNum}`);
            if (dropZone) {
                dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('dragover'); });
                dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
                dropZone.addEventListener('drop', e => {
                    e.preventDefault();
                    dropZone.classList.remove('dragover');
                    if (e.dataTransfer.files.length) handleSaveUpload(e.dataTransfer.files[0], pNum);
                });
            }
        });

        // Aditivos e Peaches
        ['secret-seasoning', 'opt-golden-peach', 'opt-silver-peach'].forEach(id => {
            const el = $(id);
            if (el) {
                el.addEventListener('change', () => {
                    updateLivePreview();
                    persistCurrentState();
                    if (appState.lastResult) processCombination(false);
                });
            }
        });

        // Ações Calculadora
        $('btn-combine')?.addEventListener('click', () => processCombination(true));
        $('btn-swap-parents')?.addEventListener('click', swapParents);
        $('btn-optimize-p2')?.addEventListener('click', optimizeParent2Quick);
        $('btn-share-combo')?.addEventListener('click', copyShareLink);

        // Advisor
        $('btn-run-advisor')?.addEventListener('click', runAdvisorUI);

        // Target Breeder
        $('tgt-main')?.addEventListener('change', () => {
            if ($('tgt-main').value && !$('tgt-sub').value) {
                $('tgt-sub').value = $('tgt-main').value;
            }
            applyTargetPresetUI('balanced');
        });
        $('tgt-sub')?.addEventListener('change', () => applyTargetPresetUI('balanced'));
        document.querySelectorAll('[data-target-preset]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-target-preset]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                applyTargetPresetUI(btn.dataset.targetPreset);
            });
        });
        $('btn-run-target')?.addEventListener('click', runTargetUI);

        // Starter toggles sincronizados
        document.querySelectorAll('.starter-only-toggle').forEach(el => {
            el.addEventListener('change', e => syncStarterToggles(e.target.checked));
        });

        // Guia rápido
        $('btn-toggle-guide')?.addEventListener('click', () => setGuideVisibility(!appState.guideHidden));
        $('btn-hide-guide')?.addEventListener('click', () => setGuideVisibility(true));

        // Modais
        $('btn-open-freezer')?.addEventListener('click', openFreezerModal);
        document.querySelectorAll('[data-close-modal]').forEach(btn => {
            btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
        });
        document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
            backdrop.addEventListener('click', e => {
                if (e.target === backdrop) backdrop.classList.remove('open');
            });
        });

        // Export / Import JSON da Geladeira
        $('btn-export-freezer')?.addEventListener('click', () => {
            const json = exportFreezerJSON();
            const blob = new Blob([json], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'mr2-geladeira.json';
            a.click();
            URL.revokeObjectURL(url);
            showToast('Backup da geladeira exportado!', 'success');
        });

        $('freezer-import-input')?.addEventListener('change', e => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = ev => {
                try {
                    const res = importFreezerJSON(ev.target.result);
                    renderFreezerList();
                    showToast(`Importação concluída: ${res.added} novos monstros adicionados.`, 'success');
                } catch (err) {
                    showToast('Arquivo JSON inválido para geladeira.', 'error');
                }
            };
            reader.readAsText(file);
            e.target.value = '';
        });
    }

    function restoreInitialState() {
        const fromHash = decodeComboFromHash(window.location.hash);
        const saved = loadAppState();

        if (saved) {
            syncStarterToggles(Boolean(saved.starterOnly));
            setGuideVisibility(Boolean(saved.guideHidden));
        }

        if (fromHash) {
            writeParent('1', fromHash.p1, true);
            writeParent('2', fromHash.p2, true);
            if ($('secret-seasoning')) $('secret-seasoning').value = fromHash.seasoning || '';
            if ($('opt-golden-peach')) $('opt-golden-peach').checked = fromHash.goldenPeach;
            if ($('opt-silver-peach')) $('opt-silver-peach').checked = fromHash.silverPeach;
            updateLivePreview();
            syncAdvisorSummary();
            processCombination(false);
            showToast('Combinação compartilhada carregada do link!', 'success');
        } else if (saved && saved.p1 && saved.p2 && MONSTER_DATA[saved.p1.main] && MONSTER_DATA[saved.p2.main]) {
            writeParent('1', saved.p1, true);
            writeParent('2', saved.p2, true);
            if ($('secret-seasoning')) $('secret-seasoning').value = saved.seasoning || '';
            if ($('opt-golden-peach')) $('opt-golden-peach').checked = Boolean(saved.goldenPeach);
            if ($('opt-silver-peach')) $('opt-silver-peach').checked = Boolean(saved.silverPeach);
        } else {
            // Exemplo inicial clássico e amigável para o iniciante entender na hora
            writeParent('1', { name: 'Collie', main: 'Tiger', sub: 'Suezo', stats: [150, 140, 220, 310, 260, 110] }, false);
            writeParent('2', { name: 'Rex', main: 'Zuum', sub: 'Mocchi', stats: [200, 180, 170, 240, 220, 160] }, false);
        }

        // Default no Target Breeder
        if ($('tgt-main') && !$('tgt-main').value) {
            $('tgt-main').value = 'Tiger';
            if ($('tgt-sub')) $('tgt-sub').value = 'Suezo';
            applyTargetPresetUI('balanced');
        }

        updateParentUI('1');
        updateParentUI('2');
        updateLivePreview();
        syncAdvisorSummary();
        refreshFreezerCount();
    }

    window.addEventListener('DOMContentLoaded', () => {
        bindEvents();
        restoreInitialState();
    });
})();
