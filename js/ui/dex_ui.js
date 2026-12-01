// js/ui/dex_ui.js — Catálogo de 38 Raças, Ranking Global (415), Modal Detalhado (Curva/Natureza) e Comparador Lado a Lado
(function (root) {
    'use strict';

    const UI = root.MR2UI;
    const {
        appState,
        $,
        escapeHTML,
        showToast,
        renderMonsterAvatar,
        renderGrowthCurveSVG,
        renderNatureBar,
        writeParent,
        writeMonsterForm
    } = UI;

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
        UI.persistCurrentState();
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
        const compareSet = new Set(appState.compareKeys);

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
            const isCmp = compareSet.has(v.key);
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
                <div class="var-rank-row ${v.isRare ? 'is-rare' : ''}" role="button" tabindex="0" data-var-key="${escapeHTML(v.key)}" data-var-main="${escapeHTML(v.main)}">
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
                    <button type="button" class="btn ${isCmp ? 'btn-accent-ghost' : 'btn-ghost'} btn-xs var-cmp-btn" data-compare-key="${escapeHTML(v.key)}" title="Comparar lado a lado">
                        ${Icons.scale(13)}
                        <span>${isCmp ? 'Fixado' : 'Comparar'}</span>
                    </button>
                </div>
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
        UI.openModal('dex-detail-modal');
    }

    function renderDexDetailModal() {
        const breed = appState.dex.modalBreed;
        const info = MONSTER_DATA[breed];
        if (!info) return;

        const title = $('dex-detail-title');
        const sub = $('dex-detail-sub');
        const body = $('dex-detail-body');
        const unlockBtn = $('dex-modal-unlock-btn');
        const compareBtn = $('dex-modal-compare-btn');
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

        if (compareBtn) {
            const isCmp = appState.compareKeys.includes(activeVar.key);
            compareBtn.className = `btn btn-sm ${isCmp ? 'btn-accent-ghost' : 'btn-ghost'}`;
            compareBtn.innerHTML = `${Icons.scale(14)} <span>${isCmp ? 'No Comparador' : 'Comparar'}</span>`;
            compareBtn.onclick = () => {
                toggleCompareVariation(activeVar.key);
                renderDexDetailModal();
            };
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
                    <div class="dex-card-art-wrap">
                        <img class="dex-card-art" src="${escapeHTML(getMonsterCardPath(breed))}" alt="Monster Card oficial de ${escapeHTML(breed)}">
                    </div>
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
                        <span class="meta-chip">Arena Vel.: ${activeVar.arenaSpeed}/5</span>
                        <span class="meta-chip">Força Sangue: ${activeVar.bloodStrength}/10</span>
                    </div>
                    <div class="bio-widgets-grid">
                        ${renderGrowthCurveSVG(activeVar.growthId)}
                        ${renderNatureBar(activeVar.nature)}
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
    }

    // ==================== COMPARADOR LADO A LADO ====================

    function toggleCompareVariation(varKey) {
        if (!VARIATIONS_BY_KEY[varKey]) return;
        const idx = appState.compareKeys.indexOf(varKey);
        if (idx >= 0) {
            appState.compareKeys.splice(idx, 1);
        } else {
            if (appState.compareKeys.length >= 2) {
                appState.compareKeys.shift();
            }
            appState.compareKeys.push(varKey);
        }
        renderCompareDock();
        if (appState.dex.view === 'variations') {
            renderDexVariationsRanking();
        }
    }

    function renderCompareDock() {
        const dock = $('compare-dock');
        if (!dock) return;

        if (!appState.compareKeys.length) {
            dock.hidden = true;
            dock.innerHTML = '';
            return;
        }

        dock.hidden = false;
        const chipsHtml = appState.compareKeys.map(key => {
            const v = VARIATIONS_BY_KEY[key];
            if (!v) return '';
            return `
                <span class="compare-slot-chip">
                    ${renderMonsterAvatar(v.main, v.subKey, 'xs')}
                    <span>${escapeHTML(v.name)}</span>
                    <button type="button" data-cmp-remove="${escapeHTML(key)}" aria-label="Remover da comparação">${Icons.close(12)}</button>
                </span>
            `;
        }).join('');

        const ready = appState.compareKeys.length === 2;
        dock.innerHTML = `
            <span class="hint-text">Comparador (${appState.compareKeys.length}/2):</span>
            <div class="compare-dock-slots">${chipsHtml}</div>
            <button type="button" class="btn btn-primary btn-xs" id="btn-open-compare-modal" ${ready ? '' : 'disabled'}>
                ${Icons.scale(13)}
                <span>${ready ? 'Comparar Agora' : 'Escolha +1 variação'}</span>
            </button>
            <button type="button" class="btn btn-ghost btn-xs" id="btn-clear-compare">Limpar</button>
        `;
    }

    function openCompareModal() {
        if (appState.compareKeys.length < 2) {
            showToast('Selecione 2 variações para comparar.', 'warn');
            return;
        }
        renderCompareModal();
        UI.openModal('compare-modal');
    }

    function renderCompareModal() {
        const body = $('compare-modal-body');
        if (!body) return;
        const v1 = VARIATIONS_BY_KEY[appState.compareKeys[0]];
        const v2 = VARIATIONS_BY_KEY[appState.compareKeys[1]];
        if (!v1 || !v2) return;

        const metricRow = (label, valA, valB, fmtA, fmtB, lowerIsBetter = false) => {
            const aWin = lowerIsBetter ? valA < valB : valA > valB;
            const bWin = lowerIsBetter ? valB < valA : valB > valA;
            return `
                <div class="compare-metric-label">${label}</div>
                <div class="compare-val-cell ${aWin ? 'cmp-win' : ''}">${fmtA}</div>
                <div class="compare-val-cell ${bWin ? 'cmp-win' : ''}">${fmtB}</div>
            `;
        };

        const statRows = STAT_NAMES.map((name, i) => {
            const gA = GAIN_TO_GRADE[v1.gains[i]];
            const gB = GAIN_TO_GRADE[v2.gains[i]];
            const scoreA = v1.gains[i] * 1000 + v1.baseline[i];
            const scoreB = v2.gains[i] * 1000 + v2.baseline[i];
            return metricRow(
                `${Icons.stat(i, 12)} ${name}`,
                scoreA,
                scoreB,
                `<span>Ganho <b>${gA}</b></span><span>Base ${v1.baseline[i]}</span>`,
                `<span>Ganho <b>${gB}</b></span><span>Base ${v2.baseline[i]}</span>`
            );
        }).join('');

        body.innerHTML = `
            <div class="compare-grid">
                <div></div>
                <div class="compare-header-cell">
                    ${renderMonsterAvatar(v1.main, v1.subKey, 'sm')}
                    <div>
                        <div class="dex-var-box-name">${escapeHTML(v1.name)}</div>
                        <div class="dex-var-box-sub">${escapeHTML(v1.main)} / ${v1.isRare ? '???' : escapeHTML(v1.sub)}</div>
                    </div>
                </div>
                <div class="compare-header-cell">
                    ${renderMonsterAvatar(v2.main, v2.subKey, 'sm')}
                    <div>
                        <div class="dex-var-box-name">${escapeHTML(v2.name)}</div>
                        <div class="dex-var-box-sub">${escapeHTML(v2.main)} / ${v2.isRare ? '???' : escapeHTML(v2.sub)}</div>
                    </div>
                </div>

                ${statRows}
                ${metricRow('Total Base', v1.baseTotal, v2.baseTotal, `<strong>${v1.baseTotal}</strong>`, `<strong>${v2.baseTotal}</strong>`)}
                ${metricRow('Soma Ganhos', v1.gainTotal, v2.gainTotal, `<strong>${v1.gainTotal} pts</strong>`, `<strong>${v2.gainTotal} pts</strong>`)}
                ${metricRow('Longevidade', v1.lifespan, v2.lifespan, `<strong>${v1.lifespan} sem</strong>`, `<strong>${v2.lifespan} sem</strong>`)}
                ${metricRow('Guts (Frames)', v1.framesPerGut, v2.framesPerGut, `<strong>${v1.framesPerGut}f/pt</strong>`, `<strong>${v2.framesPerGut}f/pt</strong>`, true)}
                ${metricRow('Vel. Arena', v1.arenaSpeed, v2.arenaSpeed, `<strong>${v1.arenaSpeed}/5</strong>`, `<strong>${v2.arenaSpeed}/5</strong>`)}

                <div class="compare-metric-label">Crescimento</div>
                <div>${renderGrowthCurveSVG(v1.growthId)}</div>
                <div>${renderGrowthCurveSVG(v2.growthId)}</div>

                <div class="compare-metric-label">Natureza</div>
                <div>${renderNatureBar(v1.nature)}</div>
                <div>${renderNatureBar(v2.nature)}</div>
            </div>
            <div class="dex-detail-actions" style="justify-content:flex-end; margin-top:16px;">
                <button type="button" class="btn btn-primary btn-sm" id="btn-cmp-simulate-pair">
                    ${Icons.combine(14)}
                    <span>Simular esta dupla na Calculadora</span>
                </button>
            </div>
        `;
    }

    function bindDexDelegation() {
        const grid = $('dex-grid');
        if (grid) {
            grid.addEventListener('click', e => {
                const unlockBtn = e.target.closest('[data-toggle-unlock]');
                if (unlockBtn) {
                    e.stopPropagation();
                    const breed = unlockBtn.dataset.toggleUnlock;
                    const res = toggleUnlockedBreed(breed);
                    refreshUnlockedCounters();
                    renderDexGrid();
                    showToast(
                        res.unlocked ? `${breed} marcada como desbloqueada!` : `${breed} removida das suas desbloqueadas.`,
                        res.unlocked ? 'success' : 'info'
                    );
                    return;
                }
                const card = e.target.closest('.dex-card');
                if (card) openDexDetailModal(card.dataset.dexBreed);
            });

            grid.addEventListener('keydown', e => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                const card = e.target.closest('.dex-card');
                if (card && e.target === card) {
                    e.preventDefault();
                    openDexDetailModal(card.dataset.dexBreed);
                }
            });
        }

        const varResults = $('dex-var-results');
        if (varResults) {
            varResults.addEventListener('click', e => {
                const moreBtn = e.target.closest('#btn-dex-var-more');
                if (moreBtn) {
                    appState.dex.varLimit += 24;
                    renderDexVariationsRanking();
                    return;
                }
                const cmpBtn = e.target.closest('.var-cmp-btn');
                if (cmpBtn) {
                    e.stopPropagation();
                    toggleCompareVariation(cmpBtn.dataset.compareKey);
                    return;
                }
                const row = e.target.closest('.var-rank-row');
                if (row) {
                    openDexDetailModal(row.dataset.varMain, row.dataset.varKey, 'variations');
                }
            });

            varResults.addEventListener('keydown', e => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                const row = e.target.closest('.var-rank-row');
                if (row && e.target === row) {
                    e.preventDefault();
                    openDexDetailModal(row.dataset.varMain, row.dataset.varKey, 'variations');
                }
            });
        }

        const detailBody = $('dex-detail-body');
        if (detailBody) {
            detailBody.addEventListener('click', e => {
                const pill = e.target.closest('[data-modal-var-key]');
                if (pill) {
                    appState.dex.modalVarKey = pill.dataset.modalVarKey;
                    renderDexDetailModal();
                    return;
                }

                const activeVar = VARIATIONS_BY_KEY[appState.dex.modalVarKey];
                const breed = appState.dex.modalBreed;
                if (!activeVar) return;

                if (e.target.closest('#dex-act-p1')) {
                    writeParent('1', { name: activeVar.isPure ? '' : activeVar.name, main: activeVar.main, sub: activeVar.subKey, stats: activeVar.baseline.slice() }, false);
                    UI.updateLivePreview();
                    UI.persistCurrentState();
                    UI.closeModal('dex-detail-modal');
                    UI.switchTab('calculator');
                    showToast(`${activeVar.name} definido como Pai 1!`, 'success');
                    return;
                }
                if (e.target.closest('#dex-act-p2')) {
                    writeParent('2', { name: activeVar.isPure ? '' : activeVar.name, main: activeVar.main, sub: activeVar.subKey, stats: activeVar.baseline.slice() }, false);
                    UI.updateLivePreview();
                    UI.persistCurrentState();
                    UI.closeModal('dex-detail-modal');
                    UI.switchTab('calculator');
                    showToast(`${activeVar.name} definido como Pai 2!`, 'success');
                    return;
                }
                if (e.target.closest('#dex-act-exp') || e.target.closest('#combo-tab-open-exp')) {
                    writeMonsterForm('exp', { name: activeVar.isPure ? '' : activeVar.name, main: activeVar.main, sub: activeVar.subKey, stats: activeVar.baseline.slice() }, false);
                    UI.persistCurrentState();
                    UI.closeModal('dex-detail-modal');
                    UI.switchTab('explorer');
                    UI.runExplorerUI();
                    return;
                }
                if (e.target.closest('#dex-act-tgt') || e.target.closest('#unlock-plan-hybrid')) {
                    if (activeVar.isRare) return;
                    writeMonsterForm('tgt', { main: activeVar.main, sub: activeVar.subKey }, false);
                    UI.applyTargetPresetUI('balanced');
                    UI.closeModal('dex-detail-modal');
                    UI.switchTab('target');
                    return;
                }
                if (e.target.closest('#unlock-use-item')) {
                    const guide = BREED_UNLOCKS[breed];
                    const sel = $('secret-seasoning');
                    if (sel && guide?.itemKey) {
                        sel.value = guide.itemKey;
                        UI.updateSeasoningHint();
                        UI.updateLivePreview();
                        UI.persistCurrentState();
                        UI.closeModal('dex-detail-modal');
                        UI.switchTab('calculator');
                        showToast(`Item ${guide.itemName} selecionado na Calculadora!`, 'success');
                    }
                    return;
                }
                const comboBtn = e.target.closest('.combo-sim-btn');
                if (comboBtn) {
                    const partner = comboBtn.dataset.partner;
                    writeParent('1', { name: activeVar.isPure ? '' : activeVar.name, main: activeVar.main, sub: activeVar.subKey, stats: activeVar.baseline.slice() }, false);
                    writeParent('2', { name: '', main: partner, sub: partner, stats: MONSTER_DATA[partner].baseline.slice() }, false);
                    UI.updateLivePreview();
                    UI.persistCurrentState();
                    UI.closeModal('dex-detail-modal');
                    UI.switchTab('calculator');
                    UI.processCombination(true);
                }
            });
        }

        const dock = $('compare-dock');
        if (dock) {
            dock.addEventListener('click', e => {
                const remBtn = e.target.closest('[data-cmp-remove]');
                if (remBtn) {
                    toggleCompareVariation(remBtn.dataset.cmpRemove);
                    return;
                }
                if (e.target.closest('#btn-open-compare-modal')) {
                    openCompareModal();
                    return;
                }
                if (e.target.closest('#btn-clear-compare')) {
                    appState.compareKeys = [];
                    renderCompareDock();
                    if (appState.dex.view === 'variations') renderDexVariationsRanking();
                }
            });
        }

        const cmpBody = $('compare-modal-body');
        if (cmpBody) {
            cmpBody.addEventListener('click', e => {
                if (e.target.closest('#btn-cmp-simulate-pair')) {
                    const v1 = VARIATIONS_BY_KEY[appState.compareKeys[0]];
                    const v2 = VARIATIONS_BY_KEY[appState.compareKeys[1]];
                    if (!v1 || !v2) return;
                    writeParent('1', { name: v1.isPure ? '' : v1.name, main: v1.main, sub: v1.subKey, stats: v1.baseline.slice() }, false);
                    writeParent('2', { name: v2.isPure ? '' : v2.name, main: v2.main, sub: v2.subKey, stats: v2.baseline.slice() }, false);
                    UI.updateLivePreview();
                    UI.persistCurrentState();
                    UI.closeModal('compare-modal');
                    UI.switchTab('calculator');
                    UI.processCombination(true);
                    showToast(`${v1.name} × ${v2.name} carregados na Calculadora!`, 'success');
                }
            });
        }
    }

    Object.assign(UI, {
        refreshUnlockedCounters,
        syncBreedPoolControls,
        setBreedPool,
        renderDexActiveView,
        renderDexGrid,
        renderDexVariationsRanking,
        openDexDetailModal,
        renderDexDetailModal,
        toggleCompareVariation,
        renderCompareDock,
        openCompareModal,
        bindDexDelegation
    });
})(window);
