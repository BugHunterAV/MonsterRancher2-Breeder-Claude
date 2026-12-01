// ui.js — Camada de Interface, Sprites, Explorador, Catálogo, Gráficos e Modais (Zero Emojis)
(function () {
    'use strict';

    const STAT_IDS = ['life', 'pow', 'int', 'skl', 'spd', 'def'];

    const appState = {
        activeTab: 'calculator',
        breedPool: 'all', // 'all' | 'unlocked' | 'starter'
        guideHidden: false,
        lastResult: null,
        selectedChildIdx: 0,
        comboChart: null,
        savCandidates: [],
        savTargetSlot: '1', // '1' | '2' | 'exp'
        pickerTargetPrefix: 'p1', // 'p1' | 'p2' | 'exp' | 'tgt'
        pickerSlot: 'main', // 'main' | 'sub'
        pickerSelectedMain: '',
        explorer: {
            focusStats: [],
            mode: 'compare',
            purePartnersOnly: true,
            targetChildMain: '',
            sortBy: 'smart',
            lastOutput: null
        },
        dex: {
            view: 'breeds', // 'breeds' | 'variations'
            tier: 'all', // 'all' | 'starter' | 'unlock' | 'mine'
            stat: 'all',
            search: '',
            varCat: 'all', // 'all' | 'pure' | 'hybrid' | 'rare' | 'mine'
            varMain: '',
            varSort: 'baseTotal',
            varLimit: 24,
            modalBreed: 'Tiger',
            modalVarKey: 'Tiger|Tiger',
            modalTab: 'variations', // 'variations' | 'unlock' | 'combos'
            modalVarSort: 'default'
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
        const isRare = Boolean(effMain && isRareSubKey(sub));
        const effSub = (!isRare && sub && MONSTER_DATA[sub] && sub !== effMain) ? sub : '';
        const mainSrc = effMain ? getMonsterSpritePath(effMain) : '';
        const subSrc = effSub ? getMonsterSpritePath(effSub) : '';
        const variation = effMain ? getVariation(effMain, sub || effMain) : null;
        const label = variation
            ? `${variation.name} (${effMain} / ${variation.sub})`
            : (effMain ? (effSub ? `${effMain} / ${effSub}` : effMain) : 'Sem raça');

        return `
            <span class="monster-avatar size-${size}" title="${escapeHTML(label)}">
                ${mainSrc
                    ? `<img class="monster-avatar-img" src="${escapeHTML(mainSrc)}" alt="${escapeHTML(effMain)}" loading="lazy">`
                    : `<span class="monster-avatar-fallback">?</span>`}
                ${isRare
                    ? `<span class="monster-sub-badge rare-badge" title="Variação Secreta (???)">???</span>`
                    : (subSrc
                        ? `<span class="monster-sub-badge" title="Sub-raça: ${escapeHTML(effSub)}"><img src="${escapeHTML(subSrc)}" alt="${escapeHTML(effSub)}" loading="lazy"></span>`
                        : '')}
            </span>
        `;
    }

    function getAllowedBreedsForPool(poolMode = appState.breedPool) {
        if (poolMode === 'starter') return STARTER_BREEDS.slice();
        if (poolMode === 'unlocked') return getUnlockedBreeds();
        return BREED_LIST.slice();
    }

    function formatVariationLabel(main, sub) {
        const v = getVariation(main, sub || main);
        if (v) {
            if (v.isRare) return `${v.name} (${main} / ???)`;
            if (v.isPure) return `${v.name} (Puro)`;
            return `${v.name} (${main} / ${v.sub})`;
        }
        if (!sub || sub === main) return `${main} (Puro)`;
        return `${main} / ${sub}`;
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
            if (b.toLowerCase().includes(q) || data.role.toLowerCase().includes(q)) return true;
            const vars = VARIATIONS_BY_MAIN[b] || [];
            return vars.some(v => v.name.toLowerCase().includes(q));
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

    function populateSubBreedSelect(prefix, mainBreed, desiredSub = '') {
        const subSel = $(`${prefix}-sub`);
        if (!subSel) return;
        const prevVal = desiredSub || subSel.value || mainBreed;

        if (!MONSTER_DATA[mainBreed]) {
            subSel.innerHTML = '<option value="">— Selecione a raça principal —</option>';
            return;
        }

        const vars = VARIATIONS_BY_MAIN[mainBreed] || [];
        const pureVar = vars.find(v => v.isPure);
        const hybrids = vars.filter(v => !v.isPure && !v.isRare);
        const rares = vars.filter(v => v.isRare);
        const allowRares = prefix !== 'tgt';

        subSel.innerHTML = '';

        const pureGroup = document.createElement('optgroup');
        pureGroup.label = 'Raça Pura';
        const pureOpt = document.createElement('option');
        pureOpt.value = mainBreed;
        pureOpt.textContent = pureVar ? `${mainBreed} (Puro) — ${pureVar.name}` : `${mainBreed} (Puro)`;
        pureGroup.appendChild(pureOpt);
        subSel.appendChild(pureGroup);

        if (hybrids.length > 0) {
            const hybGroup = document.createElement('optgroup');
            hybGroup.label = `Híbridos Oficiais (${hybrids.length})`;
            hybrids.forEach(v => {
                const opt = document.createElement('option');
                opt.value = v.subKey;
                opt.textContent = `${v.sub} — ${v.name}`;
                hybGroup.appendChild(opt);
            });
            subSel.appendChild(hybGroup);
        }

        if (allowRares && rares.length > 0) {
            const rareGroup = document.createElement('optgroup');
            rareGroup.label = `Secretos Shrine ??? (${rares.length})`;
            rares.forEach(v => {
                const opt = document.createElement('option');
                opt.value = v.subKey;
                opt.textContent = `??? — ${v.name} (Shrine)`;
                rareGroup.appendChild(opt);
            });
            subSel.appendChild(rareGroup);
        }

        const validValues = new Set(Array.from(subSel.options).map(o => o.value));
        if (validValues.has(prevVal)) {
            subSel.value = prevVal;
        } else {
            subSel.value = mainBreed;
        }
    }

    function renderVarQuickHits(prefix, queryText) {
        const box = $(`${prefix}-var-hits`);
        if (!box) return;
        const q = queryText.trim().toLowerCase();
        if (q.length < 2) {
            box.innerHTML = '';
            return;
        }

        const allowRares = prefix !== 'tgt';
        const matches = VARIATIONS.filter(v => {
            if (!allowRares && v.isRare) return false;
            return v.name.toLowerCase().includes(q) ||
                v.main.toLowerCase().includes(q) ||
                v.sub.toLowerCase().includes(q);
        }).slice(0, 6);

        if (!matches.length) {
            box.innerHTML = '';
            return;
        }

        box.innerHTML = matches.map(v => `
            <button type="button" class="quick-var-chip ${v.isRare ? 'is-rare' : ''}" data-qmain="${escapeHTML(v.main)}" data-qsub="${escapeHTML(v.subKey)}">
                <span>${escapeHTML(v.name)}</span>
                <small>${escapeHTML(v.main)}/${escapeHTML(v.sub)}</small>
            </button>
        `).join('');

        box.querySelectorAll('.quick-var-chip').forEach(btn => {
            btn.addEventListener('click', () => {
                const m = btn.dataset.qmain;
                const s = btn.dataset.qsub;
                const v = getVariation(m, s);
                const payload = { main: m, sub: s };
                if (prefix !== 'tgt' && v) {
                    payload.stats = v.baseline.slice();
                }
                writeMonsterForm(prefix, payload, false);
                if (prefix === 'p1' || prefix === 'p2') {
                    updateLivePreview();
                } else if (prefix === 'tgt') {
                    applyTargetPresetUI('balanced');
                }
                persistCurrentState();
            });
        });
    }

    function setupBreedSearch(prefix) {
        const searchEl = $(`${prefix}-search`);
        const mainSel = $(`${prefix}-main`);
        if (!searchEl || !mainSel) return;

        searchEl.addEventListener('input', () => {
            const q = searchEl.value;
            populateBreedSelect(mainSel, q);
            renderVarQuickHits(prefix, q);
        });
    }

    function updateSeasoningHint() {
        const hintEl = $('seasoning-hint');
        const key = $('secret-seasoning')?.value || '';
        if (!hintEl) return;

        if (!key || !COMBINING_ITEMS[key]) {
            hintEl.innerHTML = '';
            return;
        }

        const item = COMBINING_ITEMS[key];
        const guide = item.howToGet;
        if (!guide) {
            hintEl.innerHTML = '';
            return;
        }

        hintEl.innerHTML = `
            <div class="seasoning-hint-box">
                <div>
                    <strong>${Icons.key(12)} Onde obter ${escapeHTML(item.label)}:</strong>
                    <span>${escapeHTML(guide.where)} — ${escapeHTML(guide.summary)}</span>
                </div>
                ${guide.breed ? `<button type="button" class="btn btn-ghost btn-xs" id="btn-open-item-guide" data-guide-breed="${escapeHTML(guide.breed)}">Ver guia</button>` : ''}
            </div>
        `;

        $('btn-open-item-guide')?.addEventListener('click', () => {
            if (guide.breed) {
                openDexDetailModal(guide.breed, `${guide.breed}|${guide.breed}`, 'unlock');
            }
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
            renderVarQuickHits(prefix, '');
        }

        if (mainEl && MONSTER_DATA[data.main]) mainEl.value = data.main;
        const activeMain = mainEl?.value || data.main;
        if (activeMain) {
            populateSubBreedSelect(prefix, activeMain, data.sub || activeMain);
        } else if (subEl) {
            subEl.innerHTML = '<option value="">— Selecione a raça principal —</option>';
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

        const effSub = p.sub || p.main;
        if (avatarSlot) avatarSlot.innerHTML = renderMonsterAvatar(p.main, effSub, 'md');
        if (breedCaption) {
            breedCaption.textContent = `${formatVariationLabel(p.main, effSub)} · ${MONSTER_DATA[p.main].role}`;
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
                    <span><strong>${escapeHTML(formatVariationLabel(p.main, effSub))}</strong></span>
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

        const effSub = exp.sub || exp.main;
        if (avatarSlot) avatarSlot.innerHTML = renderMonsterAvatar(exp.main, effSub, 'md');
        if (caption) {
            caption.textContent = `${formatVariationLabel(exp.main, effSub)} · ${MONSTER_DATA[exp.main].role}`;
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
            const allowedBreeds = getAllowedBreedsForPool();
            const output = exploreFromMonster(monster, {
                mode: appState.explorer.mode,
                focusStats: appState.explorer.focusStats,
                starterOnly: appState.breedPool === 'starter',
                allowedBreeds,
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
            const allowedBreeds = getAllowedBreedsForPool();
            const results = findIdealParents(tgtMain, tgtSub, tStats, {
                starterOnly: appState.breedPool === 'starter',
                allowedBreeds,
                limit: 5
            });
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
        const unlockedSet = new Set(getUnlockedBreeds());
        const needUnlockNotice = appState.breedPool !== 'all' && (!unlockedSet.has(tgtMain) || !unlockedSet.has(tgtSub))
            ? `<div class="info-banner" style="margin-top:16px;">O filhote escolhido (<strong>${escapeHTML(childName)}</strong>) inclui raça fora do seu filtro atual; mantivemos os demais slots restritos ao pool selecionado.</div>`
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

    // ==================== CATÁLOGO DE RAÇAS, RANKING (415) & MODAL ====================

    function refreshUnlockedCounters() {
        const list = getUnlockedBreeds();
        const count = list.length;
        const badge = $('dex-unlocked-count');
        const mineBadge = $('dex-mine-count');
        if (badge) badge.textContent = `${count}/38`;
        if (mineBadge) mineBadge.textContent = String(count);

        document.querySelectorAll('.breed-pool-select option[value="unlocked"]').forEach(opt => {
            opt.textContent = `Minhas Desbloqueadas (${count}/38)`;
        });
        const pickerOpt = $('picker-pool')?.querySelector('option[value="unlocked"]');
        if (pickerOpt) pickerOpt.textContent = `Minhas Desbloqueadas (${count}/38)`;
    }

    function syncBreedPoolControls() {
        document.querySelectorAll('.breed-pool-select').forEach(sel => {
            sel.value = appState.breedPool;
        });
        const pickerPool = $('picker-pool');
        if (pickerPool) pickerPool.value = appState.breedPool;
        refreshUnlockedCounters();
    }

    function setBreedPool(mode) {
        appState.breedPool = (mode === 'unlocked' || mode === 'starter') ? mode : 'all';
        syncBreedPoolControls();
        persistCurrentState();
    }

    function renderDexActiveView() {
        const isVarView = appState.dex.view === 'variations';
        const breedFilters = $('dex-breed-filters');
        const varFilters = $('dex-var-filters');
        const grid = $('dex-grid');
        const varResults = $('dex-var-results');

        if (breedFilters) breedFilters.style.display = isVarView ? 'none' : '';
        if (varFilters) varFilters.style.display = isVarView ? '' : 'none';
        if (grid) grid.style.display = isVarView ? 'none' : '';
        if (varResults) varResults.style.display = isVarView ? '' : 'none';

        document.querySelectorAll('[data-dex-view]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.dexView === appState.dex.view);
        });

        refreshUnlockedCounters();
        if (isVarView) {
            renderDexVariationsRanking();
        } else {
            renderDexGrid();
        }
    }

    function renderDexGrid() {
        const grid = $('dex-grid');
        const countEl = $('dex-count');
        if (!grid) return;

        const q = appState.dex.search.trim().toLowerCase();
        const tier = appState.dex.tier;
        const statFilter = appState.dex.stat;
        const unlockedSet = new Set(getUnlockedBreeds());

        const list = BREED_LIST.filter(b => {
            const info = MONSTER_DATA[b];
            if (tier === 'starter' && !info.starter) return false;
            if (tier === 'unlock' && info.starter) return false;
            if (tier === 'mine' && !unlockedSet.has(b)) return false;
            if (statFilter !== 'all') {
                const idx = parseInt(statFilter, 10);
                if (info.gains[idx] < 4) return false;
            }
            if (q) {
                const unlockInfo = BREED_UNLOCKS[b];
                const vars = VARIATIONS_BY_MAIN[b] || [];
                const hitBasic = b.toLowerCase().includes(q) || info.role.toLowerCase().includes(q);
                const hitVar = vars.some(v => v.name.toLowerCase().includes(q) || v.sub.toLowerCase().includes(q));
                const hitUnlock = unlockInfo && (
                    (unlockInfo.itemName && unlockInfo.itemName.toLowerCase().includes(q)) ||
                    unlockInfo.where.toLowerCase().includes(q)
                );
                if (!hitBasic && !hitVar && !hitUnlock) return false;
            }
            return true;
        });

        if (countEl) countEl.textContent = `Exibindo: ${list.length}`;

        if (!list.length) {
            grid.innerHTML = '<div class="empty-state-box" style="grid-column:1/-1;">Nenhuma raça encontrada com esses filtros.</div>';
            return;
        }

        grid.innerHTML = list.map(b => {
            const info = MONSTER_DATA[b];
            const vars = VARIATIONS_BY_MAIN[b] || [];
            const rareCount = vars.filter(v => v.isRare).length;
            const isUnlocked = unlockedSet.has(b);
            const gainsHtml = STAT_ABBR.map((abbr, k) => {
                const gr = GAIN_TO_GRADE[info.gains[k]];
                return `
                    <div class="dex-gain-cell grade-${gr}">
                        <span>${abbr}</span>
                        <strong>${gr}</strong>
                    </div>
                `;
            }).join('');

            const unlockToggleHtml = info.starter
                ? `<span class="badge-pill starter">Inicial</span>`
                : `<button type="button" class="dex-unlock-chip ${isUnlocked ? 'is-unlocked' : ''}" data-toggle-unlock="${escapeHTML(b)}" title="Marcar/desmarcar esta raça no seu progresso pessoal">
                        ${isUnlocked ? Icons.check(11) : Icons.lock(11)}
                        <span>${isUnlocked ? 'Desbloqueada' : 'Marcar'}</span>
                   </button>`;

            return `
                <div class="dex-card" role="button" tabindex="0" data-dex-breed="${escapeHTML(b)}">
                    <div class="dex-card-top">
                        ${renderMonsterAvatar(b, b, 'sm')}
                        <div style="min-width:0; flex:1;">
                            <div class="dex-card-name">${escapeHTML(b)}</div>
                            <div class="dex-card-role">${escapeHTML(info.role)}</div>
                            <div class="dex-var-meta">${vars.length} var${rareCount ? ` · ${rareCount} ???` : ''}</div>
                        </div>
                    </div>
                    <div class="dex-gains-row">${gainsHtml}</div>
                    <div class="dex-card-foot">
                        ${unlockToggleHtml}
                        <span>${Icons.clock(12)} ${info.lifespan} sem</span>
                    </div>
                </div>
            `;
        }).join('');

        grid.querySelectorAll('[data-toggle-unlock]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const breed = btn.dataset.toggleUnlock;
                const res = toggleUnlockedBreed(breed);
                refreshUnlockedCounters();
                renderDexGrid();
                showToast(
                    res.unlocked ? `${breed} marcada como desbloqueada!` : `${breed} removida das suas desbloqueadas.`,
                    res.unlocked ? 'success' : 'info'
                );
            });
        });

        grid.querySelectorAll('.dex-card').forEach(card => {
            card.addEventListener('click', () => openDexDetailModal(card.dataset.dexBreed));
            card.addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openDexDetailModal(card.dataset.dexBreed);
                }
            });
        });
    }

    function getSortMetricInfo(v, sortMode) {
        if (sortMode === 'gainTotal') return { label: 'Ganhos', val: `${v.gainTotal} pts`, highlightIdx: -1 };
        if (sortMode === 'lifespan') return { label: 'Vida', val: `${v.lifespan} sem`, highlightIdx: -1 };
        if (sortMode === 'guts') return { label: 'Guts', val: `${v.framesPerGut}f`, highlightIdx: -1 };
        if (sortMode.startsWith('gain_')) {
            const idx = parseInt(sortMode.slice(5), 10);
            return { label: `Ganho ${STAT_ABBR[idx]}`, val: `${GAIN_TO_GRADE[v.gains[idx]]} (${v.baseline[idx]})`, highlightIdx: idx };
        }
        if (sortMode.startsWith('base_')) {
            const idx = parseInt(sortMode.slice(5), 10);
            return { label: `Base ${STAT_ABBR[idx]}`, val: String(v.baseline[idx]), highlightIdx: idx };
        }
        return { label: 'Total Base', val: String(v.baseTotal), highlightIdx: -1 };
    }

    function renderDexVariationsRanking() {
        const container = $('dex-var-results');
        const countEl = $('dex-count');
        if (!container) return;

        const q = appState.dex.search.trim().toLowerCase();
        const cat = appState.dex.varCat;
        const mainFilter = appState.dex.varMain;
        const sortMode = appState.dex.varSort;
        const unlockedSet = new Set(getUnlockedBreeds());

        const filtered = VARIATIONS.filter(v => {
            if (mainFilter && v.main !== mainFilter) return false;
            if (cat === 'pure' && !v.isPure) return false;
            if (cat === 'hybrid' && (v.isPure || v.isRare)) return false;
            if (cat === 'rare' && !v.isRare) return false;
            if (cat === 'mine' && !unlockedSet.has(v.main)) return false;
            if (q) {
                const unlockInfo = BREED_UNLOCKS[v.main];
                const hit = v.name.toLowerCase().includes(q) ||
                    v.main.toLowerCase().includes(q) ||
                    v.sub.toLowerCase().includes(q) ||
                    (MONSTER_DATA[v.main]?.role || '').toLowerCase().includes(q) ||
                    (unlockInfo?.itemName && unlockInfo.itemName.toLowerCase().includes(q));
                if (!hit) return false;
            }
            return true;
        });

        filtered.sort((a, b) => {
            if (sortMode === 'gainTotal') {
                if (b.gainTotal !== a.gainTotal) return b.gainTotal - a.gainTotal;
                return b.baseTotal - a.baseTotal;
            }
            if (sortMode === 'lifespan') {
                if (b.lifespan !== a.lifespan) return b.lifespan - a.lifespan;
                return b.baseTotal - a.baseTotal;
            }
            if (sortMode === 'guts') {
                if (a.framesPerGut !== b.framesPerGut) return a.framesPerGut - b.framesPerGut;
                return b.baseTotal - a.baseTotal;
            }
            if (sortMode.startsWith('gain_')) {
                const idx = parseInt(sortMode.slice(5), 10);
                if (b.gains[idx] !== a.gains[idx]) return b.gains[idx] - a.gains[idx];
                if (b.baseline[idx] !== a.baseline[idx]) return b.baseline[idx] - a.baseline[idx];
                return b.baseTotal - a.baseTotal;
            }
            if (sortMode.startsWith('base_')) {
                const idx = parseInt(sortMode.slice(5), 10);
                if (b.baseline[idx] !== a.baseline[idx]) return b.baseline[idx] - a.baseline[idx];
                return b.gains[idx] - a.gains[idx];
            }
            if (b.baseTotal !== a.baseTotal) return b.baseTotal - a.baseTotal;
            return b.gainTotal - a.gainTotal;
        });

        if (countEl) countEl.textContent = `Exibindo: ${filtered.length}`;

        if (!filtered.length) {
            container.innerHTML = '<div class="empty-state-box">Nenhuma variação encontrada com esses filtros.</div>';
            return;
        }

        const shown = filtered.slice(0, appState.dex.varLimit);
        const rowsHtml = shown.map((v, idx) => {
            const metric = getSortMetricInfo(v, sortMode);
            const originBadge = v.isRare
                ? `<span class="badge-pill rare">Secreto ???</span>`
                : (v.isPure
                    ? `<span class="badge-pill starter">Puro</span>`
                    : `<span class="badge-pill hybrid">${escapeHTML(v.main)}/${escapeHTML(v.sub)}</span>`);

            const statsStrip = STAT_ABBR.map((abbr, k) => {
                const gr = GAIN_TO_GRADE[v.gains[k]];
                const isHi = metric.highlightIdx === k;
                return `
                    <span class="rank-stat-pill grade-${gr} ${isHi ? 'is-highlight' : ''}" title="${STAT_NAMES[k]}: Ganho ${gr} / Base ${v.baseline[k]}">
                        <small>${abbr}</small>
                        <b>${gr}</b>
                        <em>${v.baseline[k]}</em>
                    </span>
                `;
            }).join('');

            return `
                <button type="button" class="var-rank-row ${v.isRare ? 'is-rare' : ''}" data-var-key="${escapeHTML(v.key)}" data-var-main="${escapeHTML(v.main)}">
                    <div class="var-rank-left">
                        <span class="var-rank-pos">#${idx + 1}</span>
                        ${renderMonsterAvatar(v.main, v.subKey, 'xs')}
                        <div class="var-rank-title-wrap">
                            <div class="var-rank-name">${escapeHTML(v.name)} ${originBadge}</div>
                            <div class="var-rank-meta">
                                <span>Espécie: ${escapeHTML(v.main)}</span>
                                <span>·</span>
                                <span>${v.lifespan} sem</span>
                                <span>·</span>
                                <span>Guts ${v.framesPerGut}f</span>
                                <span>·</span>
                                <span>${formatGrowthLabel(v.growthId)}</span>
                            </div>
                        </div>
                    </div>
                    <div class="var-rank-stats">${statsStrip}</div>
                    <div class="var-rank-metric">
                        <small>${escapeHTML(metric.label)}</small>
                        <strong>${escapeHTML(metric.val)}</strong>
                    </div>
                </button>
            `;
        }).join('');

        const moreHtml = filtered.length > shown.length
            ? `<div class="var-rank-more">
                    <button type="button" class="btn btn-ghost btn-sm" id="btn-dex-var-more">
                        Mostrar mais (+${Math.min(24, filtered.length - shown.length)} de ${filtered.length - shown.length} restantes)
                    </button>
               </div>`
            : '';

        container.innerHTML = `<div class="var-rank-list">${rowsHtml}</div>${moreHtml}`;

        container.querySelectorAll('.var-rank-row').forEach(row => {
            row.addEventListener('click', () => {
                openDexDetailModal(row.dataset.varMain, row.dataset.varKey, 'variations');
            });
        });

        $('btn-dex-var-more')?.addEventListener('click', () => {
            appState.dex.varLimit += 24;
            renderDexVariationsRanking();
        });
    }

    function openDexDetailModal(breed, variationKey = '', modalTab = 'variations') {
        const info = MONSTER_DATA[breed];
        if (!info) return;

        appState.dex.modalBreed = breed;
        const vars = VARIATIONS_BY_MAIN[breed] || [];
        const matchedVar = variationKey ? VARIATIONS_BY_KEY[variationKey] : null;
        const activeVar = (matchedVar && matchedVar.main === breed) ? matchedVar : (vars[0] || null);
        appState.dex.modalVarKey = activeVar ? activeVar.key : `${breed}|${breed}`;
        appState.dex.modalTab = modalTab || 'variations';
        appState.dex.modalVarSort = 'default';

        renderDexDetailModal();
        $('dex-detail-modal')?.classList.add('open');
    }

    function renderDexDetailModal() {
        const breed = appState.dex.modalBreed;
        const info = MONSTER_DATA[breed];
        if (!info) return;

        const title = $('dex-detail-title');
        const sub = $('dex-detail-sub');
        const body = $('dex-detail-body');
        const unlockBtn = $('dex-modal-unlock-btn');
        if (!body) return;

        const vars = (VARIATIONS_BY_MAIN[breed] || []).slice();
        const activeVar = VARIATIONS_BY_KEY[appState.dex.modalVarKey] || vars[0];
        if (!activeVar) return;

        const isUnlocked = isBreedUnlocked(breed);
        if (title) title.textContent = `${activeVar.name} (${breed})`;
        if (sub) {
            const originTag = activeVar.isRare
                ? 'Variação Secreta (??? · Shrine)'
                : (activeVar.isPure ? 'Raça Pura' : `Híbrido ${activeVar.main} / ${activeVar.sub}`);
            sub.textContent = `${info.starter ? 'Raça Inicial' : 'Raça Desbloqueável'} · ${originTag} · Card #${activeVar.card}`;
        }

        if (unlockBtn) {
            if (info.starter) {
                unlockBtn.style.display = 'none';
            } else {
                unlockBtn.style.display = '';
                unlockBtn.className = `btn btn-sm ${isUnlocked ? 'btn-accent-ghost' : 'btn-ghost'}`;
                unlockBtn.innerHTML = `${isUnlocked ? Icons.check(14) : Icons.lock(14)} <span>${isUnlocked ? 'Desbloqueada' : 'Marcar Desbloqueada'}</span>`;
                unlockBtn.onclick = () => {
                    const res = toggleUnlockedBreed(breed);
                    renderDexDetailModal();
                    renderDexActiveView();
                    showToast(res.unlocked ? `${breed} marcada como desbloqueada!` : `${breed} desmarcada.`, res.unlocked ? 'success' : 'info');
                };
            }
        }

        document.querySelectorAll('[data-dex-modal-tab]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.dexModalTab === appState.dex.modalTab);
        });

        if (appState.dex.modalTab === 'unlock') {
            renderDexModalUnlockTab(breed, activeVar, body);
        } else if (appState.dex.modalTab === 'combos') {
            renderDexModalCombosTab(breed, activeVar, body);
        } else {
            renderDexModalVariationsTab(breed, activeVar, vars, body);
        }
    }

    function renderDexModalVariationsTab(breed, activeVar, vars, body) {
        const sortMode = appState.dex.modalVarSort;
        const sortedVars = vars.slice().sort((a, b) => {
            if (sortMode === 'baseTotal') return b.baseTotal - a.baseTotal;
            if (sortMode === 'lifespan') return b.lifespan - a.lifespan;
            if (sortMode === 'guts') return a.framesPerGut - b.framesPerGut;
            if (sortMode.startsWith('base_')) {
                const idx = parseInt(sortMode.slice(5), 10);
                return b.baseline[idx] - a.baseline[idx];
            }
            if (sortMode.startsWith('gain_')) {
                const idx = parseInt(sortMode.slice(5), 10);
                if (b.gains[idx] !== a.gains[idx]) return b.gains[idx] - a.gains[idx];
                return b.baseline[idx] - a.baseline[idx];
            }
            return 0;
        });

        const stripHtml = sortedVars.map(v => {
            const isActive = v.key === activeVar.key;
            const subLabel = v.isPure ? 'Puro' : (v.isRare ? '???' : v.sub);
            return `
                <button type="button" class="modal-var-pill ${isActive ? 'active' : ''} ${v.isRare ? 'is-rare' : ''}" data-modal-var-key="${escapeHTML(v.key)}">
                    <strong>${escapeHTML(v.name)}</strong>
                    <small>${escapeHTML(subLabel)}</small>
                </button>
            `;
        }).join('');

        const bl = get_baseline_order(activeVar.main, activeVar.subKey);
        const statsRows = STAT_NAMES.map((name, i) => {
            const gr = GAIN_TO_GRADE[activeVar.gains[i]];
            const mult = GAIN_TO_MULT[activeVar.gains[i]].toFixed(1);
            return `
                <div class="adj-row">
                    <span class="adj-rank">${gr}</span>
                    <span class="adj-name">${Icons.stat(i, 13)} ${name}</span>
                    <span class="adj-math">Ganho x${mult}</span>
                    <span class="adj-val">${activeVar.baseline[i]}</span>
                </div>
            `;
        }).join('');

        body.innerHTML = `
            <div class="modal-var-toolbar">
                <span class="hint-text">Variações de ${escapeHTML(breed)} (${vars.length}):</span>
                <select id="dex-modal-var-sort" class="breed-pool-select">
                    <option value="default">Ordem padrão (Puro · Híbridos · ???)</option>
                    <option value="baseTotal">Maior Total Base</option>
                    <option value="lifespan">Maior Longevidade</option>
                    <option value="guts">Guts Mais Rápido</option>
                    <option value="gain_0">Melhor Life (Ganho)</option>
                    <option value="gain_1">Melhor Power (Ganho)</option>
                    <option value="gain_2">Melhor Intel (Ganho)</option>
                    <option value="gain_3">Melhor Skill (Ganho)</option>
                    <option value="gain_4">Melhor Speed (Ganho)</option>
                    <option value="gain_5">Melhor Defense (Ganho)</option>
                </select>
            </div>
            <div class="modal-var-strip">${stripHtml}</div>

            <div class="dex-detail-layout" style="margin-top:14px;">
                <div class="dex-art-col">
                    <img class="dex-card-art" src="${escapeHTML(getMonsterCardPath(breed))}" alt="Monster Card oficial de ${escapeHTML(breed)}">
                    <div class="dex-var-avatar-box">
                        ${renderMonsterAvatar(activeVar.main, activeVar.subKey, 'md')}
                        <div>
                            <div class="dex-var-box-name">${escapeHTML(activeVar.name)}</div>
                            <div class="dex-var-box-sub">${activeVar.isRare ? `${activeVar.main} / ???` : (activeVar.isPure ? 'Raça Pura' : `${activeVar.main} / ${activeVar.sub}`)}</div>
                        </div>
                    </div>
                </div>
                <div>
                    <div class="dex-meta-pills">
                        <span class="meta-chip">${Icons.clock(12)} ${escapeHTML(format_lifespan(activeVar.lifespan))}</span>
                        <span class="meta-chip">Guts: ${activeVar.framesPerGut}f/pt</span>
                        <span class="meta-chip">Cresc.: ${escapeHTML(formatGrowthLabel(activeVar.growthId))}</span>
                        <span class="meta-chip">Natureza: ${escapeHTML(formatNatureLabel(activeVar.nature))}</span>
                    </div>
                    <div class="order-pills">
                        <span class="order-label">Ordem genética natural:</span>
                        <span class="order-seq">${bl.order_abbr.join(' › ')}</span>
                    </div>
                    <div class="adj-table">${statsRows}</div>
                    ${activeVar.isRare ? `<div class="rare-inline-note">Variação Secreta (???): obtida no Shrine (CDDB) após desbloquear ${escapeHTML(breed)}. Como pai, herda apenas ${escapeHTML(breed)}.</div>` : ''}
                    <div class="dex-detail-actions">
                        <button type="button" class="btn btn-primary btn-sm" id="dex-act-p1">Usar como Pai 1</button>
                        <button type="button" class="btn btn-ghost btn-sm" id="dex-act-p2">Usar como Pai 2</button>
                        <button type="button" class="btn btn-accent-ghost btn-sm" id="dex-act-exp">Explorar Cruzas</button>
                        <button type="button" class="btn btn-ghost btn-sm" id="dex-act-tgt" ${activeVar.isRare ? 'disabled title="Variações ??? só vêm do Shrine"' : ''}>Planejar Filhote</button>
                    </div>
                </div>
            </div>
        `;

        const sortSel = $('dex-modal-var-sort');
        if (sortSel) {
            sortSel.value = sortMode;
            sortSel.addEventListener('change', () => {
                appState.dex.modalVarSort = sortSel.value;
                renderDexDetailModal();
            });
        }

        body.querySelectorAll('[data-modal-var-key]').forEach(btn => {
            btn.addEventListener('click', () => {
                appState.dex.modalVarKey = btn.dataset.modalVarKey;
                renderDexDetailModal();
            });
        });

        $('dex-act-p1')?.addEventListener('click', () => {
            writeParent('1', { name: activeVar.isPure ? '' : activeVar.name, main: activeVar.main, sub: activeVar.subKey, stats: activeVar.baseline.slice() }, false);
            updateLivePreview();
            persistCurrentState();
            closeModal('dex-detail-modal');
            switchTab('calculator');
            showToast(`${activeVar.name} definido como Pai 1!`, 'success');
        });
        $('dex-act-p2')?.addEventListener('click', () => {
            writeParent('2', { name: activeVar.isPure ? '' : activeVar.name, main: activeVar.main, sub: activeVar.subKey, stats: activeVar.baseline.slice() }, false);
            updateLivePreview();
            persistCurrentState();
            closeModal('dex-detail-modal');
            switchTab('calculator');
            showToast(`${activeVar.name} definido como Pai 2!`, 'success');
        });
        $('dex-act-exp')?.addEventListener('click', () => {
            writeMonsterForm('exp', { name: activeVar.isPure ? '' : activeVar.name, main: activeVar.main, sub: activeVar.subKey, stats: activeVar.baseline.slice() }, false);
            persistCurrentState();
            closeModal('dex-detail-modal');
            switchTab('explorer');
            runExplorerUI();
        });
        $('dex-act-tgt')?.addEventListener('click', () => {
            if (activeVar.isRare) return;
            writeMonsterForm('tgt', { main: activeVar.main, sub: activeVar.subKey }, false);
            applyTargetPresetUI('balanced');
            closeModal('dex-detail-modal');
            switchTab('target');
        });
    }

    function renderDexModalUnlockTab(breed, activeVar, body) {
        const guide = BREED_UNLOCKS[breed];
        const catLabel = guide ? (UNLOCK_CATEGORIES[guide.category] || guide.category) : 'Desconhecido';
        const reqsHtml = (guide?.requirements || []).map(r => `<li>${escapeHTML(r)}</li>`).join('');
        const stepsHtml = (guide?.steps || []).map((s, idx) => `<li><span class="unlock-step-num">${idx + 1}</span><span>${escapeHTML(s)}</span></li>`).join('');

        let varBoxHtml = '';
        if (activeVar.isRare) {
            varBoxHtml = `
                <div class="unlock-card subtle">
                    <div class="unlock-card-head">
                        <strong>Sobre a variação secreta: ${escapeHTML(activeVar.name)} (${escapeHTML(breed)} / ???)</strong>
                        <span class="badge-pill rare">Shrine Exclusivo</span>
                    </div>
                    <p>Variações <code>???</code> não podem nascer de combinações comuns no Laboratório. Primeiro desbloqueie a espécie principal <strong>${escapeHTML(breed)}</strong> seguindo o guia abaixo e depois gere esta variação no Shrine (CDDB do MR2 DX).</p>
                    <p class="muted-note" style="margin-top:6px;">Ao cruzar um ${escapeHTML(activeVar.name)} como pai, apenas a raça principal (${escapeHTML(breed)}) pode ser herdada pelo filhote — a sub-raça <code>???</code> nunca é transmitida.</p>
                </div>
            `;
        } else if (!activeVar.isPure) {
            varBoxHtml = `
                <div class="unlock-card subtle">
                    <div class="unlock-card-head">
                        <strong>Como gerar este híbrido: ${escapeHTML(activeVar.name)}</strong>
                        <span class="badge-pill hybrid">${escapeHTML(activeVar.main)} × ${escapeHTML(activeVar.sub)}</span>
                    </div>
                    <p>Combine um pai com sangue <strong>${escapeHTML(activeVar.main)}</strong> e um parceiro com sangue <strong>${escapeHTML(activeVar.sub)}</strong>. Alinhe os dois pais com a ordem genética natural de ${escapeHTML(activeVar.name)} para maximizar os bônus de nascimento.</p>
                    <div style="margin-top:10px;">
                        <button type="button" class="btn btn-primary btn-sm" id="unlock-plan-hybrid">
                            ${Icons.target(14)}
                            <span>Planejar Pais Ideais para ${escapeHTML(activeVar.name)}</span>
                        </button>
                    </div>
                </div>
            `;
        }

        const itemBtnHtml = guide?.itemKey && COMBINING_ITEMS[guide.itemKey]
            ? `<button type="button" class="btn btn-accent-ghost btn-sm" id="unlock-use-item">
                    ${Icons.key(14)}
                    <span>Simular fusão com ${escapeHTML(guide.itemName)}</span>
               </button>`
            : '';

        body.innerHTML = `
            <div class="unlock-guide-wrap">
                ${varBoxHtml}
                <div class="unlock-card">
                    <div class="unlock-card-head">
                        <div>
                            <span class="badge-pill ${guide?.starter ? 'starter' : 'unlock'}">${escapeHTML(catLabel)}</span>
                            <h4 style="margin-top:6px;">Como desbloquear a espécie ${escapeHTML(breed)}</h4>
                        </div>
                        ${guide?.where ? `<span class="meta-chip">${escapeHTML(guide.where)}</span>` : ''}
                    </div>
                    <p class="unlock-summary">${escapeHTML(guide?.summary || '')}</p>

                    <div class="unlock-grid">
                        <div>
                            <h5>Pré-requisitos</h5>
                            <ul class="unlock-req-list">${reqsHtml}</ul>
                        </div>
                        <div>
                            <h5>Passo a passo</h5>
                            <ol class="unlock-step-list">${stepsHtml}</ol>
                        </div>
                    </div>

                    ${guide?.tip ? `<div class="unlock-tip"><strong>Dica:</strong> ${escapeHTML(guide.tip)}</div>` : ''}
                    ${itemBtnHtml ? `<div class="unlock-actions">${itemBtnHtml}</div>` : ''}
                </div>
            </div>
        `;

        $('unlock-plan-hybrid')?.addEventListener('click', () => {
            writeMonsterForm('tgt', { main: activeVar.main, sub: activeVar.subKey }, false);
            applyTargetPresetUI('balanced');
            closeModal('dex-detail-modal');
            switchTab('target');
        });

        $('unlock-use-item')?.addEventListener('click', () => {
            const sel = $('secret-seasoning');
            if (sel && guide?.itemKey) {
                sel.value = guide.itemKey;
                updateSeasoningHint();
                updateLivePreview();
                persistCurrentState();
                closeModal('dex-detail-modal');
                switchTab('calculator');
                showToast(`Item ${guide.itemName} selecionado na Calculadora!`, 'success');
            }
        });
    }

    function renderDexModalCombosTab(breed, activeVar, body) {
        const bl = get_baseline_order(activeVar.main, activeVar.subKey);
        const matches = BREED_LIST.map(partner => {
            const pBl = get_baseline_order(partner, partner);
            const score = count_matches(bl.order_abbr, pBl.order_abbr);
            const info = MONSTER_DATA[partner];
            return { partner, score, order: pBl.order_abbr, info };
        }).sort((a, b) => {
            if (b.score !== a.score) return b.score - a.score;
            return b.info.lifespan - a.info.lifespan;
        }).slice(0, 6);

        const rowsHtml = matches.map(m => `
            <div class="combo-synergy-card">
                <div class="combo-synergy-left">
                    ${renderMonsterAvatar(m.partner, m.partner, 'sm')}
                    <div>
                        <div class="combo-synergy-name">${escapeHTML(m.partner)} <span class="badge-pill ${m.info.starter ? 'starter' : 'unlock'}">${m.info.starter ? 'Inicial' : 'Desbloq.'}</span></div>
                        <div class="combo-synergy-sub">Ordem: ${m.order.join(' › ')} · ${m.info.lifespan} sem</div>
                    </div>
                </div>
                <div class="combo-synergy-right">
                    <span class="scenario-score" style="color:${m.score >= 5 ? 'var(--gold)' : 'var(--teal)'}">${m.score}/6</span>
                    <button type="button" class="btn btn-primary btn-xs combo-sim-btn" data-partner="${escapeHTML(m.partner)}">Simular</button>
                </div>
            </div>
        `).join('');

        body.innerHTML = `
            <div class="unlock-guide-wrap">
                <div class="order-pills">
                    <span class="order-label">Ordem base de ${escapeHTML(activeVar.name)}:</span>
                    <span class="order-seq">${bl.order_abbr.join(' › ')}</span>
                </div>
                <p class="muted-note">Parceiros puros cuja ordem natural já alinha melhor com ${escapeHTML(activeVar.name)} (sem precisar forçar treino inverso):</p>
                <div class="combo-synergy-list">${rowsHtml}</div>
                <div style="margin-top:12px;">
                    <button type="button" class="btn btn-accent-ghost btn-sm" id="combo-tab-open-exp">
                        ${Icons.compass(14)}
                        <span>Abrir ${escapeHTML(activeVar.name)} no Explorador Avançado</span>
                    </button>
                </div>
            </div>
        `;

        body.querySelectorAll('.combo-sim-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const partner = btn.dataset.partner;
                writeParent('1', { name: activeVar.isPure ? '' : activeVar.name, main: activeVar.main, sub: activeVar.subKey, stats: activeVar.baseline.slice() }, false);
                writeParent('2', { name: '', main: partner, sub: partner, stats: MONSTER_DATA[partner].baseline.slice() }, false);
                updateLivePreview();
                persistCurrentState();
                closeModal('dex-detail-modal');
                switchTab('calculator');
                processCombination(true);
            });
        });

        $('combo-tab-open-exp')?.addEventListener('click', () => {
            writeMonsterForm('exp', { name: activeVar.isPure ? '' : activeVar.name, main: activeVar.main, sub: activeVar.subKey, stats: activeVar.baseline.slice() }, false);
            persistCurrentState();
            closeModal('dex-detail-modal');
            switchTab('explorer');
            runExplorerUI();
        });
    }

    // ==================== SELETOR VISUAL DE RAÇAS (MODAL) ====================

    function openBreedPicker(prefix, slot = 'main') {
        appState.pickerTargetPrefix = prefix;
        appState.pickerSlot = slot;
        const currentMain = $(`${prefix}-main`)?.value || '';
        appState.pickerSelectedMain = MONSTER_DATA[currentMain] ? currentMain : '';
        const modal = $('breed-picker-modal');
        if (!modal) return;

        const searchEl = $('picker-search');
        if (searchEl) searchEl.value = '';
        const poolSel = $('picker-pool');
        if (poolSel) poolSel.value = appState.breedPool;
        refreshUnlockedCounters();

        document.querySelectorAll('[data-picker-slot]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.pickerSlot === slot);
        });

        renderBreedPickerVarStrip();
        renderBreedPickerGrid();
        modal.classList.add('open');
        searchEl?.focus();
    }

    function renderBreedPickerVarStrip() {
        const strip = $('picker-var-strip');
        if (!strip) return;
        const main = appState.pickerSelectedMain;
        if (!main || !MONSTER_DATA[main]) {
            strip.innerHTML = '';
            strip.style.display = 'none';
            return;
        }

        const allowRares = appState.pickerTargetPrefix !== 'tgt';
        const vars = (VARIATIONS_BY_MAIN[main] || []).filter(v => allowRares || !v.isRare);
        strip.style.display = '';
        strip.innerHTML = `
            <div class="picker-var-head">
                <span>Variações de <strong>${escapeHTML(main)}</strong> (clique para aplicar direto):</span>
            </div>
            <div class="picker-var-pills">
                ${vars.map(v => `
                    <button type="button" class="quick-var-chip ${v.isRare ? 'is-rare' : ''}" data-pick-var-main="${escapeHTML(v.main)}" data-pick-var-sub="${escapeHTML(v.subKey)}">
                        <span>${escapeHTML(v.name)}</span>
                        <small>${v.isPure ? 'Puro' : (v.isRare ? '???' : v.sub)}</small>
                    </button>
                `).join('')}
            </div>
        `;

        strip.querySelectorAll('[data-pick-var-main]').forEach(btn => {
            btn.addEventListener('click', () => {
                applyPickedVariation(btn.dataset.pickVarMain, btn.dataset.pickVarSub);
            });
        });
    }

    function renderBreedPickerGrid() {
        const grid = $('picker-grid');
        if (!grid) return;
        const q = ($('picker-search')?.value || '').trim().toLowerCase();
        const poolMode = $('picker-pool')?.value || 'all';
        const allowedSet = new Set(getAllowedBreedsForPool(poolMode));
        const currentMain = $(`${appState.pickerTargetPrefix}-main`)?.value || '';
        const currentSub = $(`${appState.pickerTargetPrefix}-sub`)?.value || '';

        if (appState.pickerSlot === 'sub' && MONSTER_DATA[currentMain]) {
            const allowRares = appState.pickerTargetPrefix !== 'tgt';
            const vars = (VARIATIONS_BY_MAIN[currentMain] || []).filter(v => {
                if (!allowRares && v.isRare) return false;
                if (poolMode !== 'all' && !v.isRare && !allowedSet.has(v.sub)) return false;
                if (!q) return true;
                return v.name.toLowerCase().includes(q) || v.sub.toLowerCase().includes(q);
            });

            if (!vars.length) {
                grid.innerHTML = '<div class="empty-state-box" style="grid-column:1/-1;">Nenhuma variação encontrada para esta raça.</div>';
                return;
            }

            grid.innerHTML = vars.map(v => {
                const isSel = v.subKey === currentSub;
                return `
                    <button type="button" class="picker-tile ${isSel ? 'selected' : ''} ${v.isRare ? 'is-rare' : ''}" data-pick-var-main="${escapeHTML(v.main)}" data-pick-var-sub="${escapeHTML(v.subKey)}">
                        ${renderMonsterAvatar(v.main, v.subKey, 'sm')}
                        <div class="picker-tile-name">${escapeHTML(v.name)}</div>
                        <div class="picker-tile-role">${v.isPure ? 'Puro' : (v.isRare ? 'Secreto ???' : `${v.main} / ${v.sub}`)}</div>
                    </button>
                `;
            }).join('');

            grid.querySelectorAll('.picker-tile').forEach(btn => {
                btn.addEventListener('click', () => applyPickedVariation(btn.dataset.pickVarMain, btn.dataset.pickVarSub));
            });
            return;
        }

        const items = BREED_LIST.filter(b => {
            if (poolMode !== 'all' && !allowedSet.has(b)) return false;
            if (!q) return true;
            const info = MONSTER_DATA[b];
            if (b.toLowerCase().includes(q) || info.role.toLowerCase().includes(q)) return true;
            return (VARIATIONS_BY_MAIN[b] || []).some(v => v.name.toLowerCase().includes(q));
        });

        if (!items.length) {
            grid.innerHTML = '<div class="empty-state-box" style="grid-column:1/-1;">Nenhuma raça corresponde à busca.</div>';
            return;
        }

        grid.innerHTML = items.map(b => {
            const info = MONSTER_DATA[b];
            const isSel = b === (appState.pickerSelectedMain || currentMain);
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
                if (appState.pickerSelectedMain === chosen) {
                    applyPickedVariation(chosen, chosen);
                } else {
                    appState.pickerSelectedMain = chosen;
                    renderBreedPickerVarStrip();
                    renderBreedPickerGrid();
                }
            });
        });
    }

    function applyPickedVariation(main, subKey) {
        const prefix = appState.pickerTargetPrefix;
        const searchEl = $(`${prefix}-search`);
        const mainEl = $(`${prefix}-main`);
        const subEl = $(`${prefix}-sub`);

        if (searchEl && searchEl.value) {
            searchEl.value = '';
            populateBreedSelect(mainEl, '');
            renderVarQuickHits(prefix, '');
        }

        if (mainEl && MONSTER_DATA[main]) {
            mainEl.value = main;
        }
        populateSubBreedSelect(prefix, main, subKey || main);
        if (subEl && subKey) {
            subEl.value = subKey;
        }

        const v = getVariation(main, subKey || main);
        const anyDirty = STAT_IDS.some(s => $(`${prefix}-${s}`)?.dataset.dirty === 'true');
        const allEmptyOrZero = STAT_IDS.every(s => !(parseInt($(`${prefix}-${s}`)?.value, 10) > 0));
        if (prefix !== 'tgt' && v && (!anyDirty || allEmptyOrZero)) {
            STAT_IDS.forEach((s, i) => {
                const inp = $(`${prefix}-${s}`);
                if (inp) {
                    inp.value = v.baseline[i];
                    inp.dataset.dirty = 'false';
                }
            });
        }

        if (prefix === 'p1') { updateParentUI('1'); updateLivePreview(); }
        else if (prefix === 'p2') { updateParentUI('2'); updateLivePreview(); }
        else if (prefix === 'exp') { updateExplorerFormUI(); }
        else if (prefix === 'tgt') { applyTargetPresetUI('balanced'); }

        persistCurrentState();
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
            renderDexActiveView();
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
            breedPool: appState.breedPool,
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
                    populateSubBreedSelect(prefix, breed, subSel?.value || breed);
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
                } else {
                    populateSubBreedSelect(prefix, '', '');
                }
                onChangeCb();
            });
        }

        if (subSel) {
            subSel.addEventListener('change', () => {
                const breed = mainSel?.value;
                if (MONSTER_DATA[breed]) {
                    const anyDirty = STAT_IDS.some(s => $(`${prefix}-${s}`)?.dataset.dirty === 'true');
                    const allEmptyOrZero = STAT_IDS.every(s => !(parseInt($(`${prefix}-${s}`)?.value, 10) > 0));
                    if (!anyDirty || allEmptyOrZero) {
                        const base = get_combined_baseline(breed, subSel.value || breed);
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
            populateSubBreedSelect(prefix, '');
            setupBreedSearch(prefix);
        });
        populateBreedSelect($('exp-target-child'), '', false, 'Qualquer raça');
        populateBreedSelect($('dex-var-main'), '', false, 'Todas as 38 espécies');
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
                if (id === 'secret-seasoning') updateSeasoningHint();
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
            const breed = $('tgt-main').value;
            populateSubBreedSelect('tgt', breed, breed);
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

        // Pool de raças sincronizado (Todas / Minhas Desbloqueadas / Iniciais)
        document.querySelectorAll('.breed-pool-select').forEach(sel => {
            sel.addEventListener('change', e => setBreedPool(e.target.value));
        });

        // Aba 4: Catálogo (Dex) & Ranking Global
        document.querySelectorAll('[data-dex-view]').forEach(btn => {
            btn.addEventListener('click', () => {
                appState.dex.view = btn.dataset.dexView;
                renderDexActiveView();
            });
        });
        $('btn-dex-progress')?.addEventListener('click', () => {
            if (appState.dex.view === 'variations') {
                appState.dex.varCat = 'mine';
                document.querySelectorAll('[data-var-cat]').forEach(b => b.classList.toggle('active', b.dataset.varCat === 'mine'));
            } else {
                appState.dex.tier = 'mine';
                document.querySelectorAll('[data-dex-tier]').forEach(b => b.classList.toggle('active', b.dataset.dexTier === 'mine'));
            }
            renderDexActiveView();
        });
        $('dex-search')?.addEventListener('input', e => {
            appState.dex.search = e.target.value;
            appState.dex.varLimit = 24;
            renderDexActiveView();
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
        document.querySelectorAll('[data-var-cat]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-var-cat]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                appState.dex.varCat = btn.dataset.varCat;
                appState.dex.varLimit = 24;
                renderDexVariationsRanking();
            });
        });
        $('dex-var-main')?.addEventListener('change', e => {
            appState.dex.varMain = e.target.value;
            appState.dex.varLimit = 24;
            renderDexVariationsRanking();
        });
        $('dex-var-sort')?.addEventListener('change', e => {
            appState.dex.varSort = e.target.value;
            appState.dex.varLimit = 24;
            renderDexVariationsRanking();
        });

        // Sub-abas do Modal de Detalhes
        document.querySelectorAll('[data-dex-modal-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                appState.dex.modalTab = btn.dataset.dexModalTab;
                renderDexDetailModal();
            });
        });

        // Seletor Visual de Raças
        $('picker-search')?.addEventListener('input', renderBreedPickerGrid);
        $('picker-pool')?.addEventListener('change', renderBreedPickerGrid);
        document.querySelectorAll('[data-picker-slot]').forEach(btn => {
            btn.addEventListener('click', () => {
                appState.pickerSlot = btn.dataset.pickerSlot;
                document.querySelectorAll('[data-picker-slot]').forEach(b => b.classList.toggle('active', b === btn));
                renderBreedPickerGrid();
            });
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
            const poolVal = saved.breedPool || (saved.starterOnly ? 'starter' : 'all');
            setBreedPool(poolVal);
            setGuideVisibility(Boolean(saved.guideHidden));
        } else {
            syncBreedPoolControls();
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
            writeParent('2', { name: 'Rex', main: 'Zuum', sub: 'Suezo', stats: [200, 180, 170, 240, 220, 160] }, false);
        }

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

        if ($('tgt-main') && !$('tgt-main').value) {
            $('tgt-main').value = 'Tiger';
            populateSubBreedSelect('tgt', 'Tiger', 'Suezo');
            applyTargetPresetUI('balanced');
        }

        updateSeasoningHint();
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
        renderDexActiveView();
    });
})();
