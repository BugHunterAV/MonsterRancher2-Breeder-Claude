// ui.js — Camada de Interface, Sprites, Explorador, Catálogo, Gráficos e Modais (Zero Emojis)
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
        savTargetSlot: '1', // '1' | '2' | 'exp'
        pickerTargetPrefix: 'p1', // 'p1' | 'p2' | 'exp' | 'tgt'
        pickerSlot: 'main', // 'main' | 'sub'
        explorer: {
            focusStats: [],
            mode: 'compare',
            purePartnersOnly: true,
            targetChildMain: '',
            sortBy: 'smart',
            lastOutput: null
        },
        dex: {
            tier: 'all',
            stat: 'all',
            search: ''
        }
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

    // ==================== AVATAR & ÍCONES SVG ====================

    function renderMonsterAvatar(main, sub, size = 'md') {
        const effMain = MONSTER_DATA[main] ? main : '';
        const effSub = (sub && MONSTER_DATA[sub] && sub !== effMain) ? sub : '';
        const mainSrc = effMain ? getMonsterSpritePath(effMain) : '';
        const subSrc = effSub ? getMonsterSpritePath(effSub) : '';
        const label = effMain ? (effSub ? `${effMain} / ${effSub}` : effMain) : 'Sem raça';

        return `
            <span class="monster-avatar size-${size}" title="${escapeHTML(label)}">
                ${mainSrc
                    ? `<img class="monster-avatar-img" src="${escapeHTML(mainSrc)}" alt="${escapeHTML(effMain)}" loading="lazy">`
                    : `<span class="monster-avatar-fallback">?</span>`}
                ${subSrc
                    ? `<span class="monster-sub-badge" title="Sub-raça: ${escapeHTML(effSub)}"><img src="${escapeHTML(subSrc)}" alt="${escapeHTML(effSub)}" loading="lazy"></span>`
                    : ''}
            </span>
        `;
    }

    function hydrateStaticIcons() {
        const brandSlot = $('brand-icon-slot');
        if (brandSlot && Icons?.brandDisc) {
            brandSlot.innerHTML = Icons.brandDisc(36);
        }

        document.querySelectorAll('[data-ui-icon]').forEach(el => {
            const name = el.dataset.uiIcon;
            if (Icons && typeof Icons[name] === 'function') {
                el.innerHTML = Icons[name](15);
            }
        });

        document.querySelectorAll('[data-stat-icon]').forEach(el => {
            const idx = parseInt(el.dataset.statIcon, 10);
            if (Icons && typeof Icons.stat === 'function') {
                el.innerHTML = Icons.stat(idx, 14);
            }
        });
    }

    // ==================== SELECTS & FILTRO DE RAÇAS ====================

    function populateBreedSelect(selectEl, filterText = '', onlyStarters = false, placeholder = '— Selecionar raça —') {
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

        selectEl.innerHTML = `<option value="">${escapeHTML(placeholder)}</option>`;
        items.forEach(b => {
            const info = MONSTER_DATA[b];
            const opt = document.createElement('option');
            opt.value = b;
            const tag = info.starter ? '[Inicial]' : '[Desbloq.]';
            opt.textContent = `${b} ${tag} · ${info.role}`;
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

    // ==================== LEITURA / ESCRITA GENÉRICA DE MONSTRO ====================

    function readMonsterForm(prefix) {
        const main = $(`${prefix}-main`)?.value || '';
        const sub = $(`${prefix}-sub`)?.value || main;
        const name = $(`${prefix}-name`)?.value.trim() || '';
        const stats = STAT_IDS.map(s => clampStat($(`${prefix}-${s}`)?.value));
        return { name, main, sub, stats };
    }

    function writeMonsterForm(prefix, data, markDirty = true) {
        if (data.name !== undefined && $(`${prefix}-name`)) {
            $(`${prefix}-name`).value = data.name;
        }
        const mainEl = $(`${prefix}-main`);
        const subEl = $(`${prefix}-sub`);
        const searchEl = $(`${prefix}-search`);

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

        if (prefix === 'p1') updateParentUI('1');
        else if (prefix === 'p2') updateParentUI('2');
        else if (prefix === 'exp') updateExplorerFormUI();
        else if (prefix === 'tgt') updateTargetAvatarUI();
    }

    function readParent(pNum) {
        return readMonsterForm(`p${pNum}`);
    }

    function writeParent(pNum, data, markDirty = true) {
        writeMonsterForm(`p${pNum}`, data, markDirty);
    }

    function computePresetStats(main, sub, mode) {
        const base = get_combined_baseline(main, sub);
        if (mode === 'base') return base;
        const targetAvg = mode === 'mid' ? 350 : mode === 'high' ? 650 : 900;
        const baseAvg = base.reduce((a, b) => a + b, 0) / 6;
        const ratio = targetAvg / Math.max(1, baseAvg);
        return base.map(b => Math.min(999, Math.max(b, Math.round(b * ratio))));
    }

    function applyFormPreset(prefix, mode) {
        const main = $(`${prefix}-main`)?.value;
        const sub = $(`${prefix}-sub`)?.value || main;
        if (!MONSTER_DATA[main]) {
            showToast('Selecione a raça principal primeiro.', 'warn');
            return;
        }
        const stats = computePresetStats(main, sub, mode);
        STAT_IDS.forEach((s, i) => {
            const el = $(`${prefix}-${s}`);
            if (el) {
                el.value = stats[i];
                el.dataset.dirty = mode === 'base' ? 'false' : 'true';
            }
        });

        if (prefix === 'p1' || prefix === 'p2') {
            updateParentUI(prefix === 'p1' ? '1' : '2');
            updateLivePreview();
        } else if (prefix === 'exp') {
            updateExplorerFormUI();
        }
        persistCurrentState();
    }

    function updateStatBars(prefix, stats) {
        STAT_IDS.forEach((s, idx) => {
            const bar = $(`${prefix}-${s}-bar`);
            if (bar) {
                const pct = Math.min(100, Math.round((stats[idx] / 999) * 100));
                bar.style.width = `${pct}%`;
            }
        });
    }

    function updateParentUI(pNum) {
        const prefix = `p${pNum}`;
        const p = readParent(pNum);
        updateStatBars(prefix, p.stats);

        const avatarSlot = $(`${prefix}-avatar-slot`);
        const breedCaption = $(`${prefix}-breed-caption`);
        const lifeBadge = $(`${prefix}-lifespan-badge`);
        const infoBox = $(`${prefix}-genetic-details`);

        if (!MONSTER_DATA[p.main]) {
            if (avatarSlot) avatarSlot.innerHTML = renderMonsterAvatar('', '', 'md');
            if (breedCaption) breedCaption.textContent = 'Selecione uma raça';
            if (lifeBadge) lifeBadge.textContent = '-- sem';
            if (infoBox) infoBox.innerHTML = '<div class="muted-note">Selecione uma raça principal para ver os multiplicadores e a ordem genética.</div>';
            return;
        }

        const effSub = MONSTER_DATA[p.sub] ? p.sub : p.main;
        if (avatarSlot) avatarSlot.innerHTML = renderMonsterAvatar(p.main, effSub, 'md');
        if (breedCaption) {
            const label = effSub !== p.main ? `${p.main} / ${effSub}` : `${p.main} (Puro)`;
            breedCaption.textContent = `${label} · ${MONSTER_DATA[p.main].role}`;
        }

        const lifespan = calc_lifespan(p.main, effSub);
        if (lifeBadge) {
            lifeBadge.innerHTML = `${Icons.clock(12)} ${escapeHTML(format_lifespan(lifespan))}`;
            lifeBadge.title = 'Expectativa de vida útil base desta combinação Main/Sub';
        }

        const calc = calc_adjusted(p.main, effSub, p.stats);
        const bl = get_baseline_order(p.main, effSub);

        const gainChips = calc.gains.map((g, i) => {
            const grade = GAIN_TO_GRADE[g];
            const mult = calc.mults[i].toFixed(1);
            return `
                <span class="gain-chip grade-${grade}" title="${STAT_NAMES[i]}: ganho ${grade} (x${mult})">
                    <span class="gain-chip-label">${Icons.stat(i, 12)} ${STAT_ABBR[i]}</span>
                    <span><b>${grade}</b> <small>x${mult}</small></span>
                </span>`;
        }).join('');

        const adjRows = calc.order_idx.map((idx, rank) => `
            <div class="adj-row">
                <span class="adj-rank">#${rank + 1}</span>
                <span class="adj-name">${Icons.stat(idx, 13)} ${STAT_NAMES[idx]}</span>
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

    function renderResults() {
        const container = $('results-inner');
        if (!container || !appState.lastResult) return;

        const { data, p1, p2 } = appState.lastResult;
        const selectedIdx = Math.min(appState.selectedChildIdx, data.children.length - 1);
        const selectedChild = data.children[selectedIdx];
        const diag = generate_diagnostic(data.parent1, data.parent2, selectedChild);
        const childDadge = dadge_evaluation(selectedChild.min_matches, selectedChild.total_matches);

        const tipsHtml = diag.tips.length > 0
            ? `<ul class="diag-tips">${diag.tips.map(t => `<li>${escapeHTML(t.message)}</li>`).join('')}</ul>`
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
                <button type="button" class="child-card ${cls} ${isSelected ? 'selected' : ''}" data-child-idx="${idx}">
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
                </button>
            `;
        }).join('');

        container.innerHTML = `
            <div class="result-verdict">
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
                        <span class="hint-text">Clique em qualquer card para comparar no gráfico</span>
                    </div>
                    <div class="children-list">${childrenHtml}</div>
                </div>

                <div class="radar-column">
                    <div class="radar-card">
                        <div class="section-heading">
                            <h3>Comparativo Radar</h3>
                            <span class="hint-text">${escapeHTML(selectedChild.display_name)}</span>
                        </div>
                        <div class="chart-wrap">
                            <canvas id="combo-chart"></canvas>
                        </div>
                        <div class="radar-legend-note">
                            <span><span class="leg-dot p1"></span>${escapeHTML(p1.name || data.parent1.main)}</span>
                            <span><span class="leg-dot p2"></span>${escapeHTML(p2.name || data.parent2.main)}</span>
                            <span><span class="leg-dot child"></span>${escapeHTML(selectedChild.display_name)}</span>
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
                        borderColor: 'rgba(45, 212, 191, 0.85)',
                        backgroundColor: 'rgba(45, 212, 191, 0.14)',
                        borderWidth: 1.8,
                        pointRadius: 2.5
                    },
                    {
                        label: p2Info.name || `Pai 2 (${p2Data.main})`,
                        data: p2Data.stats,
                        borderColor: 'rgba(244, 114, 182, 0.85)',
                        backgroundColor: 'rgba(244, 114, 182, 0.14)',
                        borderWidth: 1.8,
                        pointRadius: 2.5
                    },
                    {
                        label: `Filhote: ${child.display_name}`,
                        data: child.predicted_stats,
                        borderColor: '#f5b942',
                        backgroundColor: 'rgba(245, 185, 66, 0.28)',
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
                        ticks: { display: false, stepSize: 250 }
                    }
                },
                plugins: { legend: { display: false } }
            }
        });
    }

    // ==================== ABA 2: EXPLORAR COM 1 MONSTRO ====================

    function updateExplorerFormUI() {
        const exp = readMonsterForm('exp');
        updateStatBars('exp', exp.stats);

        const avatarSlot = $('exp-avatar-slot');
        const caption = $('exp-breed-caption');
        const summary = $('exp-monster-summary');

        if (!MONSTER_DATA[exp.main]) {
            if (avatarSlot) avatarSlot.innerHTML = renderMonsterAvatar('', '', 'md');
            if (caption) caption.textContent = 'Selecione uma raça para explorar';
            if (summary) summary.innerHTML = '<span class="muted-note">Escolha a raça e os status do seu monstro acima.</span>';
            return;
        }

        const effSub = MONSTER_DATA[exp.sub] ? exp.sub : exp.main;
        if (avatarSlot) avatarSlot.innerHTML = renderMonsterAvatar(exp.main, effSub, 'md');
        if (caption) {
            caption.textContent = `${effSub !== exp.main ? `${exp.main} / ${effSub}` : `${exp.main} (Puro)`} · ${MONSTER_DATA[exp.main].role}`;
        }

        const calc = calc_adjusted(exp.main, effSub, exp.stats);
        const lifespan = calc_lifespan(exp.main, effSub);

        if (summary) {
            summary.innerHTML = `
                <span>Ordem genética atual: <code class="order-seq">${calc.order_abbr.join(' › ')}</code></span>
                <span>${Icons.clock(12)} ${escapeHTML(format_lifespan(lifespan))}</span>
            `;
        }
    }

    function syncExplorerControlsUI() {
        const focus = appState.explorer.focusStats;
        const allBtn = $('exp-focus-all');
        if (allBtn) allBtn.classList.toggle('active', focus.length === 0);

        document.querySelectorAll('[data-exp-focus]').forEach(btn => {
            const idx = parseInt(btn.dataset.expFocus, 10);
            btn.classList.toggle('active', focus.includes(idx));
        });

        document.querySelectorAll('[data-exp-mode]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.expMode === appState.explorer.mode);
        });

        const pureChk = $('exp-pure-only');
        if (pureChk) pureChk.checked = appState.explorer.purePartnersOnly;

        const tgtChildSel = $('exp-target-child');
        if (tgtChildSel && tgtChildSel.value !== appState.explorer.targetChildMain) {
            tgtChildSel.value = appState.explorer.targetChildMain || '';
        }

        const sortSel = $('exp-sort');
        if (sortSel) sortSel.value = appState.explorer.sortBy;
    }

    function toggleExplorerFocusStat(idx) {
        const pos = appState.explorer.focusStats.indexOf(idx);
        if (pos >= 0) {
            appState.explorer.focusStats.splice(pos, 1);
        } else {
            appState.explorer.focusStats.push(idx);
            appState.explorer.focusStats.sort((a, b) => a - b);
        }
        syncExplorerControlsUI();
        persistCurrentState();
    }

    function runExplorerUI() {
        const monster = readMonsterForm('exp');
        if (!MONSTER_DATA[monster.main]) {
            showToast('Selecione a raça do seu monstro no Passo 1 primeiro.', 'warn');
            return;
        }

        const resDiv = $('exp-results');
        if (!resDiv) return;
        resDiv.innerHTML = '<div class="loading-box">Analisando combinações para o seu monstro...</div>';

        setTimeout(() => {
            const output = exploreFromMonster(monster, {
                mode: appState.explorer.mode,
                focusStats: appState.explorer.focusStats,
                starterOnly: appState.starterOnly,
                purePartnersOnly: appState.explorer.purePartnersOnly,
                targetChildMain: appState.explorer.targetChildMain,
                sortBy: appState.explorer.sortBy,
                limit: 12
            });
            appState.explorer.lastOutput = { monster, output };
            renderExplorerResults(monster, output);
        }, 20);
    }

    function renderScenarioColumn(scenario, isRaw, focusStats, resultIdx) {
        const focusSet = new Set(focusStats);
        const title = isRaw ? 'Se cruzar CRU (0 treino)' : 'Com Treino no Pai 2';
        const subtitle = isRaw
            ? 'Compre/use o 2º monstro direto sem treinar'
            : `${scenario.strategyLabel} (+${scenario.effort} pts no total)`;
        const btnLabel = isRaw ? 'Simular Cru na Calculadora' : 'Simular Otimizado na Calculadora';
        const btnCls = isRaw ? 'btn-ghost' : 'btn-primary';
        const boxCls = isRaw ? 'raw-box' : 'trained-box';
        const scoreColor = scenario.totalMatches >= 10 ? 'var(--gold)' : scenario.totalMatches >= 6 ? 'var(--teal)' : 'var(--red)';

        const statsHtml = STAT_ABBR.map((abbr, k) => {
            const isFocused = focusSet.has(k);
            const val = scenario.predictedStats[k];
            const bonus = scenario.bonusStats[k];
            return `
                <div class="sc-stat ${isFocused ? 'focused' : ''}">
                    <div class="sc-stat-abbr">${Icons.stat(k, 11)} ${abbr}</div>
                    <div class="sc-stat-val">${val}</div>
                    <div class="sc-stat-delta">+${bonus}</div>
                </div>
            `;
        }).join('');

        let trainHtml = '';
        if (!isRaw) {
            if (scenario.trainedStatsList.length === 0) {
                trainHtml = `
                    <div class="train-req-box">
                        <div class="train-req-label">Nenhum treino extra necessário — o parceiro cru já está alinhado.</div>
                    </div>
                `;
            } else {
                trainHtml = `
                    <div class="train-req-box">
                        <div class="train-req-label">Treinar apenas estes status no Pai 2 (demais ficam na base):</div>
                        <div class="train-req-chips">
                            ${scenario.trainedStatsList.map(st => `
                                <span class="train-req-chip">${st.abbr} ${st.from} → <strong>${st.to}</strong> (+${st.delta})</span>
                            `).join('')}
                        </div>
                    </div>
                `;
            }
        }

        return `
            <div class="scenario-box ${boxCls}">
                <div>
                    <div class="scenario-head">
                        <div>
                            <div class="scenario-title">${title}</div>
                            <div class="scenario-subtitle">${escapeHTML(subtitle)}</div>
                        </div>
                        <div class="scenario-score" style="color:${scoreColor}">
                            ${scenario.totalMatches}/12
                        </div>
                    </div>
                    <div class="scenario-stats-6" style="margin-top:10px;">${statsHtml}</div>
                    ${trainHtml ? `<div style="margin-top:10px;">${trainHtml}</div>` : ''}
                </div>
                <div class="scenario-foot">
                    <span class="hint-text">P1: ${scenario.m1}/6 · P2: ${scenario.m2}/6 · ${scenario.dadge.label}</span>
                    <button type="button" class="btn ${btnCls} btn-sm exp-use-btn" data-idx="${resultIdx}" data-kind="${isRaw ? 'raw' : 'trained'}">
                        ${Icons.combine(14)}
                        <span>${btnLabel}</span>
                    </button>
                </div>
            </div>
        `;
    }

    function renderExplorerResults(monster, output) {
        const resDiv = $('exp-results');
        if (!resDiv) return;

        const recs = output.breedRecommendations || [];
        const focusNames = output.focusStats.length
            ? output.focusStats.map(i => STAT_NAMES[i]).join(' + ')
            : 'Equilibrado (Todos os status)';

        const recsHtml = recs.length ? `
            <section class="rec-strip">
                <div class="section-heading" style="margin-bottom:0;">
                    <h3>Raças Sugeridas para ${escapeHTML(focusNames)}</h3>
                    <span class="hint-text">Clique em uma raça para usá-la como filtro ou inspecionar</span>
                </div>
                <div class="rec-grid">
                    ${recs.map(rec => `
                        <button type="button" class="rec-card" data-rec-breed="${escapeHTML(rec.breed)}">
                            ${renderMonsterAvatar(rec.breed, rec.breed, 'sm')}
                            <div>
                                <div class="rec-name">
                                    <span>${escapeHTML(rec.breed)}</span>
                                    <span class="badge-pill ${rec.starter ? 'starter' : 'unlock'}">${rec.starter ? 'Inicial' : 'Desbloq.'}</span>
                                </div>
                                <div class="rec-reason">${escapeHTML(rec.reason)}</div>
                            </div>
                        </button>
                    `).join('')}
                </div>
            </section>
        ` : '';

        if (!output.results.length) {
            resDiv.innerHTML = `
                ${recsHtml}
                <div class="empty-state-box">
                    Nenhuma combinação encontrada com os filtros atuais.
                    ${appState.explorer.targetChildMain ? 'Tente limpar o filtro de filhote gerado ou desmarcar "Apenas raças iniciais".' : 'Tente desmarcar "Apenas raças iniciais" ou liberar parceiros híbridos.'}
                </div>
            `;
            bindExplorerResultEvents(monster, output);
            return;
        }

        const mode = output.mode;
        const cardsHtml = output.results.map((item, idx) => {
            const partnerTitle = item.p2Pure ? `${item.p2Main} (Puro)` : `${item.p2Main} / ${item.p2Sub}`;
            const tagsHtml = item.tags.map(t => `<span class="exp-tag tag-${t.id}">${escapeHTML(t.label)}</span>`).join('');
            const focusGainsHtml = output.focusStats.length
                ? output.focusStats.map(k => {
                    const gr = GAIN_TO_GRADE[item.childGains[k]];
                    return `<span class="gain-chip grade-${gr}" style="padding:2px 7px;">${STAT_ABBR[k]} <b>${gr}</b></span>`;
                }).join('')
                : '';

            let columnsHtml = '';
            if (mode === 'compare') {
                columnsHtml = `
                    <div class="exp-compare-grid">
                        ${renderScenarioColumn(item.raw, true, output.focusStats, idx)}
                        ${renderScenarioColumn(item.trained, false, output.focusStats, idx)}
                    </div>
                `;
            } else if (mode === 'raw') {
                columnsHtml = `
                    <div class="exp-compare-grid single-col">
                        ${renderScenarioColumn(item.raw, true, output.focusStats, idx)}
                    </div>
                `;
            } else {
                columnsHtml = `
                    <div class="exp-compare-grid single-col">
                        ${renderScenarioColumn(item.trained, false, output.focusStats, idx)}
                    </div>
                `;
            }

            return `
                <article class="exp-card">
                    <div class="exp-card-head">
                        <div class="exp-matchup">
                            <div class="exp-breed-pair">
                                ${renderMonsterAvatar(item.p2Main, item.p2Sub, 'md')}
                                <span class="preview-arrow">${Icons.arrowRight(16)}</span>
                                ${renderMonsterAvatar(item.childMain, item.childSub, 'md')}
                            </div>
                            <div>
                                <div class="exp-title">Parceiro #${idx + 1}: ${escapeHTML(partnerTitle)}</div>
                                <div class="exp-sub">
                                    <span>Gera <strong>${escapeHTML(item.childName)}</strong> (~${item.chance}%)</span>
                                    <span>·</span>
                                    <span>${Icons.clock(12)} ${escapeHTML(format_lifespan(item.lifespan))}</span>
                                    <span class="badge-pill ${item.p2Starter ? 'starter' : 'unlock'}">${item.p2Starter ? 'Inicial' : 'Desbloq.'}</span>
                                    ${focusGainsHtml}
                                </div>
                            </div>
                        </div>
                        <div class="exp-tags">${tagsHtml}</div>
                    </div>
                    ${columnsHtml}
                </article>
            `;
        }).join('');

        resDiv.innerHTML = `
            ${recsHtml}
            <div class="section-heading" style="margin-top:20px;">
                <h3>Melhores Combinações Encontradas (${output.results.length})</h3>
                <span class="hint-text">Foco atual: ${escapeHTML(focusNames)}</span>
            </div>
            <div class="exp-cards-list">${cardsHtml}</div>
        `;

        bindExplorerResultEvents(monster, output);
    }

    function bindExplorerResultEvents(monster, output) {
        const resDiv = $('exp-results');
        if (!resDiv) return;

        resDiv.querySelectorAll('.rec-card').forEach(btn => {
            btn.addEventListener('click', () => {
                const breed = btn.dataset.recBreed;
                if (!breed) return;
                openDexDetailModal(breed);
            });
        });

        resDiv.querySelectorAll('.exp-use-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.idx, 10);
                const kind = btn.dataset.kind;
                const item = output.results[idx];
                if (!item) return;

                const scenario = kind === 'raw' ? item.raw : item.trained;
                writeParent('1', {
                    name: monster.name || monster.main,
                    main: monster.main,
                    sub: monster.sub || monster.main,
                    stats: monster.stats
                });
                writeParent('2', {
                    name: kind === 'raw' ? `${item.p2Main} (Cru)` : `${item.p2Main} (Otimizado)`,
                    main: item.p2Main,
                    sub: item.p2Sub,
                    stats: scenario.p2Stats
                });
                updateLivePreview();
                persistCurrentState();
                switchTab('calculator');
                processCombination(true);
                showToast(`Cruza carregada na Calculadora: ${monster.main} × ${item.p2Main}!`, 'success');
            });
        });
    }

    // ==================== TARGET BREEDER TAB ====================

    function updateTargetAvatarUI() {
        const slot = $('tgt-avatar-slot');
        const main = $('tgt-main')?.value || '';
        const sub = $('tgt-sub')?.value || main;
        if (slot) slot.innerHTML = renderMonsterAvatar(main, sub, 'md');
    }

    function applyTargetPresetUI(profile) {
        const main = $('tgt-main')?.value;
        const sub = $('tgt-sub')?.value || main;
        updateTargetAvatarUI();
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
        resDiv.innerHTML = '<div class="loading-box">Buscando os melhores pares de pais...</div>';

        setTimeout(() => {
            const results = findIdealParents(tgtMain, tgtSub, tStats, { starterOnly: appState.starterOnly, limit: 5 });
            renderTargetResults(results, tgtMain, tgtSub);
        }, 25);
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
            ? `<div class="info-banner" style="margin-top:16px;">O filhote escolhido (<strong>${escapeHTML(childName)}</strong>) inclui raça desbloqueável; mantivemos os demais slots restritos a raças iniciais.</div>`
            : '';

        resDiv.innerHTML = `
            ${needUnlockNotice}
            <div class="section-heading" style="margin-top:20px;">
                <h3>Melhores Estratégias para gerar ${escapeHTML(childName)}</h3>
                <span class="hint-text">Scores e previsões validados</span>
            </div>
            <div class="strategy-grid">
                ${results.map((r, idx) => {
                    const effortCls = r.totalEffort <= 900 ? 'easy' : r.totalEffort <= 2200 ? 'medium' : 'hard';
                    const renderParentMini = (title, main, sub, stats, effort) => `
                        <div class="tgt-parent-box">
                            <div class="tgt-parent-head">
                                <div class="panel-identity" style="gap:8px;">
                                    ${renderMonsterAvatar(main, sub, 'xs')}
                                    <strong>${title}: ${escapeHTML(main)} / ${escapeHTML(sub)}</strong>
                                </div>
                                <span>+${effort} treino</span>
                            </div>
                            <div class="tgt-mini-grid">
                                ${STAT_ABBR.map((abbr, k) => `<span>${Icons.stat(k, 11)} ${abbr}: <b>${stats[k]}</b></span>`).join('')}
                            </div>
                        </div>
                    `;

                    return `
                        <div class="strategy-card">
                            <div class="strategy-head">
                                <div class="exp-matchup">
                                    <div class="exp-breed-pair">
                                        ${renderMonsterAvatar(r.p1M, r.p1S, 'sm')}
                                        <span class="preview-arrow">×</span>
                                        ${renderMonsterAvatar(r.p2M, r.p2S, 'sm')}
                                        <span class="preview-arrow">${Icons.arrowRight(14)}</span>
                                        ${renderMonsterAvatar(tgtMain, tgtSub, 'sm')}
                                    </div>
                                    <div>
                                        <div class="strategy-rank">Estratégia #${idx + 1} · Chance ~${r.childChance}%</div>
                                        <div class="strategy-title">${escapeHTML(r.p1M)}/${escapeHTML(r.p1S)} × ${escapeHTML(r.p2M)}/${escapeHTML(r.p2S)}</div>
                                        <div class="strategy-sub">
                                            Filhote previsto: ${STAT_ABBR.map((ab, k) => `${ab} <b>${r.predictedChildStats[k]}</b>`).join(' · ')}
                                        </div>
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
                                <span class="effort-badge ${effortCls}">Esforço combinado: +${r.totalEffort} pts · ${Icons.clock(12)} ${escapeHTML(format_lifespan(r.childLifespan))}</span>
                                <button type="button" class="btn btn-primary btn-sm tgt-import-btn" data-idx="${idx}">
                                    ${Icons.download(14)}
                                    <span>Importar os 2 Pais</span>
                                </button>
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
                persistCurrentState();
                switchTab('calculator');
                processCombination(true);
                showToast('Os dois pais foram importados para a Calculadora!', 'success');
            });
        });
    }

    // ==================== CATÁLOGO DE RAÇAS (DEX) ====================

    function renderDexGrid() {
        const grid = $('dex-grid');
        const countEl = $('dex-count');
        if (!grid) return;

        const q = appState.dex.search.trim().toLowerCase();
        const tier = appState.dex.tier;
        const statFilter = appState.dex.stat;

        const list = BREED_LIST.filter(b => {
            const info = MONSTER_DATA[b];
            if (tier === 'starter' && !info.starter) return false;
            if (tier === 'unlock' && info.starter) return false;
            if (statFilter !== 'all') {
                const idx = parseInt(statFilter, 10);
                if (info.gains[idx] < 4) return false;
            }
            if (q && !b.toLowerCase().includes(q) && !info.role.toLowerCase().includes(q)) {
                return false;
            }
            return true;
        });

        if (countEl) countEl.textContent = String(list.length);

        if (!list.length) {
            grid.innerHTML = '<div class="empty-state-box" style="grid-column:1/-1;">Nenhuma raça encontrada com esses filtros.</div>';
            return;
        }

        grid.innerHTML = list.map(b => {
            const info = MONSTER_DATA[b];
            const gainsHtml = STAT_ABBR.map((abbr, k) => {
                const gr = GAIN_TO_GRADE[info.gains[k]];
                return `
                    <div class="dex-gain-cell grade-${gr}">
                        <span>${abbr}</span>
                        <strong>${gr}</strong>
                    </div>
                `;
            }).join('');

            return `
                <button type="button" class="dex-card" data-dex-breed="${escapeHTML(b)}">
                    <div class="dex-card-top">
                        ${renderMonsterAvatar(b, b, 'sm')}
                        <div>
                            <div class="dex-card-name">${escapeHTML(b)}</div>
                            <div class="dex-card-role">${escapeHTML(info.role)}</div>
                        </div>
                    </div>
                    <div class="dex-gains-row">${gainsHtml}</div>
                    <div class="dex-card-foot">
                        <span class="badge-pill ${info.starter ? 'starter' : 'unlock'}">${info.starter ? 'Inicial' : 'Desbloqueável'}</span>
                        <span>${Icons.clock(12)} ${info.lifespan} sem</span>
                    </div>
                </button>
            `;
        }).join('');

        grid.querySelectorAll('.dex-card').forEach(card => {
            card.addEventListener('click', () => openDexDetailModal(card.dataset.dexBreed));
        });
    }

    function openDexDetailModal(breed) {
        const info = MONSTER_DATA[breed];
        if (!info) return;

        const modal = $('dex-detail-modal');
        const title = $('dex-detail-title');
        const sub = $('dex-detail-sub');
        const body = $('dex-detail-body');
        if (!modal || !body) return;

        const bl = get_baseline_order(breed, breed);
        if (title) title.textContent = breed;
        if (sub) sub.textContent = `${info.starter ? 'Raça Inicial' : 'Raça Desbloqueável'} · ${info.role} · ${format_lifespan(info.lifespan)}`;

        const statsRows = STAT_NAMES.map((name, i) => {
            const gr = GAIN_TO_GRADE[info.gains[i]];
            const mult = GAIN_TO_MULT[info.gains[i]].toFixed(1);
            return `
                <div class="adj-row">
                    <span class="adj-rank">${gr}</span>
                    <span class="adj-name">${Icons.stat(i, 13)} ${name}</span>
                    <span class="adj-math">Ganho x${mult}</span>
                    <span class="adj-val">${info.baseline[i]}</span>
                </div>
            `;
        }).join('');

        body.innerHTML = `
            <div class="dex-detail-layout">
                <div>
                    <img class="dex-card-art" src="${escapeHTML(getMonsterCardPath(breed))}" alt="Monster Card oficial de ${escapeHTML(breed)}">
                </div>
                <div>
                    <div class="order-pills">
                        <span class="order-label">Ordem genética natural:</span>
                        <span class="order-seq">${bl.order_abbr.join(' › ')}</span>
                    </div>
                    <div class="adj-table">${statsRows}</div>
                    <div class="dex-detail-actions">
                        <button type="button" class="btn btn-primary btn-sm" id="dex-act-p1">Usar como Pai 1</button>
                        <button type="button" class="btn btn-ghost btn-sm" id="dex-act-p2">Usar como Pai 2</button>
                        <button type="button" class="btn btn-accent-ghost btn-sm" id="dex-act-exp">Explorar Cruzas</button>
                        <button type="button" class="btn btn-ghost btn-sm" id="dex-act-tgt">Planejar Filhote</button>
                    </div>
                </div>
            </div>
        `;

        $('dex-act-p1')?.addEventListener('click', () => {
            writeParent('1', { name: '', main: breed, sub: breed, stats: info.baseline.slice() }, false);
            updateLivePreview();
            persistCurrentState();
            closeModal('dex-detail-modal');
            switchTab('calculator');
            showToast(`${breed} definido como Pai 1!`, 'success');
        });
        $('dex-act-p2')?.addEventListener('click', () => {
            writeParent('2', { name: '', main: breed, sub: breed, stats: info.baseline.slice() }, false);
            updateLivePreview();
            persistCurrentState();
            closeModal('dex-detail-modal');
            switchTab('calculator');
            showToast(`${breed} definido como Pai 2!`, 'success');
        });
        $('dex-act-exp')?.addEventListener('click', () => {
            writeMonsterForm('exp', { name: '', main: breed, sub: breed, stats: info.baseline.slice() }, false);
            persistCurrentState();
            closeModal('dex-detail-modal');
            switchTab('explorer');
            runExplorerUI();
        });
        $('dex-act-tgt')?.addEventListener('click', () => {
            writeMonsterForm('tgt', { main: breed, sub: breed }, false);
            applyTargetPresetUI('balanced');
            closeModal('dex-detail-modal');
            switchTab('target');
        });

        modal.classList.add('open');
    }

    // ==================== SELETOR VISUAL DE RAÇAS (MODAL) ====================

    function openBreedPicker(prefix, slot = 'main') {
        appState.pickerTargetPrefix = prefix;
        appState.pickerSlot = slot;
        const modal = $('breed-picker-modal');
        if (!modal) return;

        const searchEl = $('picker-search');
        if (searchEl) searchEl.value = '';
        const starterChk = $('picker-starter-only');
        if (starterChk) starterChk.checked = appState.starterOnly;

        document.querySelectorAll('[data-picker-slot]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.pickerSlot === slot);
        });

        renderBreedPickerGrid();
        modal.classList.add('open');
        searchEl?.focus();
    }

    function renderBreedPickerGrid() {
        const grid = $('picker-grid');
        if (!grid) return;
        const q = ($('picker-search')?.value || '').trim().toLowerCase();
        const onlyStarters = Boolean($('picker-starter-only')?.checked);
        const currentMain = $(`${appState.pickerTargetPrefix}-main`)?.value || '';
        const currentSub = $(`${appState.pickerTargetPrefix}-sub`)?.value || '';
        const activeVal = appState.pickerSlot === 'sub' ? currentSub : currentMain;

        const items = BREED_LIST.filter(b => {
            const info = MONSTER_DATA[b];
            if (onlyStarters && !info.starter) return false;
            if (!q) return true;
            return b.toLowerCase().includes(q) || info.role.toLowerCase().includes(q);
        });

        if (!items.length) {
            grid.innerHTML = '<div class="empty-state-box" style="grid-column:1/-1;">Nenhuma raça corresponde à busca.</div>';
            return;
        }

        grid.innerHTML = items.map(b => {
            const info = MONSTER_DATA[b];
            const isSel = b === activeVal;
            return `
                <button type="button" class="picker-tile ${isSel ? 'selected' : ''}" data-pick-breed="${escapeHTML(b)}">
                    ${renderMonsterAvatar(b, b, 'sm')}
                    <div class="picker-tile-name">${escapeHTML(b)}</div>
                    <div class="picker-tile-role">${info.starter ? 'Inicial' : 'Desbloq.'} · ${escapeHTML(info.role)}</div>
                </button>
            `;
        }).join('');

        grid.querySelectorAll('.picker-tile').forEach(btn => {
            btn.addEventListener('click', () => {
                const chosen = btn.dataset.pickBreed;
                applyPickedBreed(chosen);
            });
        });
    }

    function applyPickedBreed(breed) {
        const prefix = appState.pickerTargetPrefix;
        const slot = appState.pickerSlot;
        const searchEl = $(`${prefix}-search`);
        const mainEl = $(`${prefix}-main`);
        const subEl = $(`${prefix}-sub`);

        if (searchEl && searchEl.value) {
            searchEl.value = '';
            populateBreedSelect(mainEl, '');
            populateBreedSelect(subEl, '');
        }

        if (slot === 'main') {
            if (mainEl) {
                mainEl.value = breed;
                mainEl.dispatchEvent(new Event('change'));
            }
        } else {
            if (subEl) {
                subEl.value = breed;
                subEl.dispatchEvent(new Event('change'));
            }
        }
        closeModal('breed-picker-modal');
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
                    Preencha um monstro na Calculadora e clique em <strong>Salvar</strong> para guardá-lo aqui.
                </div>`;
            return;
        }

        listEl.innerHTML = monsters.map(m => `
            <div class="freezer-item">
                <div class="freezer-left">
                    ${renderMonsterAvatar(m.main, m.sub, 'xs')}
                    <div class="freezer-info">
                        <div class="freezer-name">${escapeHTML(m.name)} <span class="freezer-breed">[${escapeHTML(m.main)} / ${escapeHTML(m.sub)}]</span></div>
                        <div class="freezer-stats">${STAT_ABBR.map((ab, i) => `${ab} <b>${m.stats[i]}</b>`).join(' · ')}</div>
                    </div>
                </div>
                <div class="freezer-actions">
                    <button type="button" class="btn btn-ghost btn-xs frz-load-1" data-id="${escapeHTML(m.id)}">Pai 1</button>
                    <button type="button" class="btn btn-ghost btn-xs frz-load-2" data-id="${escapeHTML(m.id)}">Pai 2</button>
                    <button type="button" class="btn btn-accent-ghost btn-xs frz-load-exp" data-id="${escapeHTML(m.id)}">Explorar</button>
                    <button type="button" class="btn btn-danger-ghost btn-xs frz-del" data-id="${escapeHTML(m.id)}" title="Remover" aria-label="Remover">${Icons.trash(14)}</button>
                </div>
            </div>
        `).join('');

        listEl.querySelectorAll('.frz-load-1').forEach(btn => {
            btn.addEventListener('click', () => loadFromFreezer(btn.dataset.id, '1'));
        });
        listEl.querySelectorAll('.frz-load-2').forEach(btn => {
            btn.addEventListener('click', () => loadFromFreezer(btn.dataset.id, '2'));
        });
        listEl.querySelectorAll('.frz-load-exp').forEach(btn => {
            btn.addEventListener('click', () => loadFromFreezer(btn.dataset.id, 'exp'));
        });
        listEl.querySelectorAll('.frz-del').forEach(btn => {
            btn.addEventListener('click', () => {
                deleteFromFreezer(btn.dataset.id);
                renderFreezerList();
                showToast('Monstro removido da geladeira.', 'info');
            });
        });
    }

    function loadFromFreezer(id, targetSlot) {
        const m = getFreezer().find(item => item.id === id);
        if (!m) return;
        closeModal('freezer-modal');

        if (targetSlot === 'exp') {
            writeMonsterForm('exp', m, true);
            persistCurrentState();
            switchTab('explorer');
            runExplorerUI();
            showToast(`"${m.name}" carregado no Explorador!`, 'success');
            return;
        }

        writeParent(targetSlot, m);
        updateLivePreview();
        persistCurrentState();
        switchTab('calculator');
        showToast(`"${m.name}" carregado como Pai ${targetSlot}!`, 'success');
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

    function handleSaveUpload(file, targetSlot) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function (e) {
            const monsters = parseSaveBuffer(e.target.result);
            if (!monsters.length) {
                showToast('Nenhum monstro compatível encontrado neste arquivo .sav.', 'error');
                return;
            }
            if (monsters.length === 1) {
                applySaveMonsterToSlot(monsters[0], targetSlot);
                showToast(`"${monsters[0].name}" (${monsters[0].main}/${monsters[0].sub}) carregado do save!`, 'success');
                return;
            }

            appState.savCandidates = monsters;
            appState.savTargetSlot = targetSlot;
            const listEl = $('sav-monster-list');
            if (listEl) {
                listEl.innerHTML = monsters.map((m, idx) => `
                    <button type="button" class="sav-pick-item" data-idx="${idx}">
                        <div class="sav-pick-left">
                            ${renderMonsterAvatar(m.main, m.sub, 'xs')}
                            <div>
                                <strong>${escapeHTML(m.name)}</strong>
                                <div class="freezer-breed">[${escapeHTML(m.main)} / ${escapeHTML(m.sub)}]</div>
                            </div>
                        </div>
                        <small>${STAT_ABBR.map((ab, i) => `${ab} ${m.stats[i]}`).join(' · ')}</small>
                    </button>
                `).join('');

                listEl.querySelectorAll('.sav-pick-item').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const chosen = appState.savCandidates[parseInt(btn.dataset.idx, 10)];
                        if (!chosen) return;
                        applySaveMonsterToSlot(chosen, appState.savTargetSlot);
                        closeModal('sav-modal');
                        const slotLabel = appState.savTargetSlot === 'exp' ? 'Explorador' : `Pai ${appState.savTargetSlot}`;
                        showToast(`"${chosen.name}" carregado em ${slotLabel}!`, 'success');
                    });
                });
            }
            $('sav-modal')?.classList.add('open');
        };
        reader.readAsArrayBuffer(file);
    }

    function applySaveMonsterToSlot(monster, slot) {
        if (slot === 'exp') {
            writeMonsterForm('exp', monster, true);
            persistCurrentState();
            runExplorerUI();
            return;
        }
        writeParent(slot, monster);
        updateLivePreview();
        persistCurrentState();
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

        if (tabId === 'dex') {
            renderDexGrid();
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
            guideHidden: appState.guideHidden,
            explorer: {
                monster: readMonsterForm('exp'),
                focusStats: appState.explorer.focusStats,
                mode: appState.explorer.mode,
                purePartnersOnly: appState.explorer.purePartnersOnly,
                targetChildMain: appState.explorer.targetChildMain,
                sortBy: appState.explorer.sortBy
            }
        });
    }

    function swapParents() {
        const p1 = readParent('1');
        const p2 = readParent('2');
        writeParent('1', p2);
        writeParent('2', p1);
        updateLivePreview();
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

    function sendParent1ToExplorer() {
        const p1 = readParent('1');
        if (!MONSTER_DATA[p1.main]) {
            showToast('Selecione a raça do Pai 1 primeiro.', 'warn');
            return;
        }
        writeMonsterForm('exp', p1, true);
        persistCurrentState();
        switchTab('explorer');
        runExplorerUI();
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

    function bindMonsterFormEvents(prefix, onChangeCb) {
        const mainSel = $(`${prefix}-main`);
        const subSel = $(`${prefix}-sub`);
        const nameInput = $(`${prefix}-name`);

        if (mainSel) {
            mainSel.addEventListener('change', () => {
                const breed = mainSel.value;
                if (MONSTER_DATA[breed]) {
                    if (subSel && !subSel.value) subSel.value = breed;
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
                onChangeCb();
            });
        }

        if (subSel) subSel.addEventListener('change', onChangeCb);
        if (nameInput) nameInput.addEventListener('input', () => persistCurrentState());

        STAT_IDS.forEach(s => {
            const inp = $(`${prefix}-${s}`);
            if (inp) {
                inp.addEventListener('input', () => {
                    inp.dataset.dirty = 'true';
                    onChangeCb();
                });
            }
        });
    }

    function bindEvents() {
        // Tabs
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => switchTab(btn.dataset.tab));
        });

        // Selects e busca
        ['p1', 'p2', 'exp', 'tgt'].forEach(prefix => {
            populateBreedSelect($(`${prefix}-main`));
            populateBreedSelect($(`${prefix}-sub`));
            setupBreedSearch(prefix);
        });
        populateBreedSelect($('exp-target-child'), '', false, 'Qualquer raça');
        populateCombiningItems();

        // Pai 1 & Pai 2
        ['1', '2'].forEach(pNum => {
            const prefix = `p${pNum}`;
            bindMonsterFormEvents(prefix, () => {
                updateParentUI(pNum);
                updateLivePreview();
                persistCurrentState();
            });

            document.querySelectorAll(`[data-preset-parent="${pNum}"]`).forEach(btn => {
                btn.addEventListener('click', () => applyFormPreset(prefix, btn.dataset.presetMode));
            });

            $(`${prefix}-save-freezer`)?.addEventListener('click', () => saveParentToFreezer(pNum));
            $(`${prefix}-avatar-btn`)?.addEventListener('click', () => openBreedPicker(prefix, 'main'));
            $(`${prefix}-open-picker`)?.addEventListener('click', () => openBreedPicker(prefix, 'main'));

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
            $(id)?.addEventListener('change', () => {
                updateLivePreview();
                persistCurrentState();
                if (appState.lastResult) processCombination(false);
            });
        });

        // Ações Calculadora
        $('btn-combine')?.addEventListener('click', () => processCombination(true));
        $('btn-swap-parents')?.addEventListener('click', swapParents);
        $('btn-optimize-p2')?.addEventListener('click', optimizeParent2Quick);
        $('btn-send-p1-explorer')?.addEventListener('click', sendParent1ToExplorer);
        $('btn-share-combo')?.addEventListener('click', copyShareLink);

        // Aba 2: Explorador
        bindMonsterFormEvents('exp', () => {
            updateExplorerFormUI();
            persistCurrentState();
        });
        document.querySelectorAll('[data-preset-exp]').forEach(btn => {
            btn.addEventListener('click', () => applyFormPreset('exp', btn.dataset.presetExp));
        });
        $('exp-avatar-btn')?.addEventListener('click', () => openBreedPicker('exp', 'main'));
        $('exp-open-picker')?.addEventListener('click', () => openBreedPicker('exp', 'main'));
        $('exp-pull-p1')?.addEventListener('click', () => {
            const p1 = readParent('1');
            if (!MONSTER_DATA[p1.main]) {
                showToast('O Pai 1 está sem raça selecionada.', 'warn');
                return;
            }
            writeMonsterForm('exp', p1, true);
            persistCurrentState();
            runExplorerUI();
            showToast('Dados copiados do Pai 1!', 'info');
        });
        $('exp-open-freezer')?.addEventListener('click', openFreezerModal);
        $('exp-save-input')?.addEventListener('change', e => {
            if (e.target.files.length) handleSaveUpload(e.target.files[0], 'exp');
            e.target.value = '';
        });

        $('exp-focus-all')?.addEventListener('click', () => {
            appState.explorer.focusStats = [];
            syncExplorerControlsUI();
            persistCurrentState();
        });
        document.querySelectorAll('[data-exp-focus]').forEach(btn => {
            btn.addEventListener('click', () => toggleExplorerFocusStat(parseInt(btn.dataset.expFocus, 10)));
        });
        document.querySelectorAll('[data-exp-mode]').forEach(btn => {
            btn.addEventListener('click', () => {
                appState.explorer.mode = btn.dataset.expMode;
                syncExplorerControlsUI();
                persistCurrentState();
                if (appState.explorer.lastOutput) runExplorerUI();
            });
        });
        $('exp-pure-only')?.addEventListener('change', e => {
            appState.explorer.purePartnersOnly = e.target.checked;
            persistCurrentState();
        });
        $('exp-target-child')?.addEventListener('change', e => {
            appState.explorer.targetChildMain = e.target.value;
            persistCurrentState();
        });
        $('exp-sort')?.addEventListener('change', e => {
            appState.explorer.sortBy = e.target.value;
            persistCurrentState();
            if (appState.explorer.lastOutput) runExplorerUI();
        });
        $('btn-run-explorer')?.addEventListener('click', runExplorerUI);

        // Aba 3: Target Breeder
        $('tgt-avatar-btn')?.addEventListener('click', () => openBreedPicker('tgt', 'main'));
        $('tgt-open-picker')?.addEventListener('click', () => openBreedPicker('tgt', 'main'));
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

        // Aba 4: Catálogo (Dex)
        $('dex-search')?.addEventListener('input', e => {
            appState.dex.search = e.target.value;
            renderDexGrid();
        });
        document.querySelectorAll('[data-dex-tier]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-dex-tier]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                appState.dex.tier = btn.dataset.dexTier;
                renderDexGrid();
            });
        });
        document.querySelectorAll('[data-dex-stat]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-dex-stat]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                appState.dex.stat = btn.dataset.dexStat;
                renderDexGrid();
            });
        });

        // Seletor Visual de Raças
        $('picker-search')?.addEventListener('input', renderBreedPickerGrid);
        $('picker-starter-only')?.addEventListener('change', renderBreedPickerGrid);
        document.querySelectorAll('[data-picker-slot]').forEach(btn => {
            btn.addEventListener('click', () => {
                appState.pickerSlot = btn.dataset.pickerSlot;
                document.querySelectorAll('[data-picker-slot]').forEach(b => b.classList.toggle('active', b === btn));
                renderBreedPickerGrid();
            });
        });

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
                } catch (_) {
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
            processCombination(false);
            showToast('Combinação compartilhada carregada do link!', 'success');
        } else if (saved && saved.p1 && saved.p2 && MONSTER_DATA[saved.p1.main] && MONSTER_DATA[saved.p2.main]) {
            writeParent('1', saved.p1, true);
            writeParent('2', saved.p2, true);
            if ($('secret-seasoning')) $('secret-seasoning').value = saved.seasoning || '';
            if ($('opt-golden-peach')) $('opt-golden-peach').checked = Boolean(saved.goldenPeach);
            if ($('opt-silver-peach')) $('opt-silver-peach').checked = Boolean(saved.silverPeach);
        } else {
            writeParent('1', { name: 'Collie', main: 'Tiger', sub: 'Suezo', stats: [150, 140, 220, 310, 260, 110] }, false);
            writeParent('2', { name: 'Rex', main: 'Zuum', sub: 'Mocchi', stats: [200, 180, 170, 240, 220, 160] }, false);
        }

        // Restaurar estado do Explorador
        if (saved && saved.explorer && saved.explorer.monster && MONSTER_DATA[saved.explorer.monster.main]) {
            writeMonsterForm('exp', saved.explorer.monster, true);
            appState.explorer.focusStats = Array.isArray(saved.explorer.focusStats) ? saved.explorer.focusStats : [];
            appState.explorer.mode = saved.explorer.mode || 'compare';
            appState.explorer.purePartnersOnly = saved.explorer.purePartnersOnly !== undefined ? Boolean(saved.explorer.purePartnersOnly) : true;
            appState.explorer.targetChildMain = saved.explorer.targetChildMain || '';
            appState.explorer.sortBy = saved.explorer.sortBy || 'smart';
        } else {
            writeMonsterForm('exp', { name: 'Meu Tiger', main: 'Tiger', sub: 'Suezo', stats: [220, 260, 180, 420, 510, 150] }, false);
        }

        // Default no Target Breeder
        if ($('tgt-main') && !$('tgt-main').value) {
            $('tgt-main').value = 'Tiger';
            if ($('tgt-sub')) $('tgt-sub').value = 'Suezo';
            applyTargetPresetUI('balanced');
        }

        syncExplorerControlsUI();
        updateParentUI('1');
        updateParentUI('2');
        updateExplorerFormUI();
        updateTargetAvatarUI();
        updateLivePreview();
        refreshFreezerCount();
    }

    window.addEventListener('DOMContentLoaded', () => {
        hydrateStaticIcons();
        bindEvents();
        restoreInitialState();
        renderDexGrid();
    });
})();
