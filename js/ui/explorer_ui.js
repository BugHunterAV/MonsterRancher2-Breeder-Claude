// js/ui/explorer_ui.js — Aba Explorar com 1 Monstro (com suporte a Disc Chips e event delegation)
(function (root) {
    'use strict';

    const UI = root.MR2UI;
    const {
        appState,
        $,
        escapeHTML,
        showToast,
        renderMonsterAvatar,
        getAllowedBreedsForPool,
        formatVariationLabel,
        readMonsterForm,
        writeParent,
        updateStatBars,
        updateSeasoningHint
    } = UI;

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

        const chipSel = $('exp-disc-chip');
        if (chipSel) chipSel.value = appState.explorer.seasoning || '';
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
        UI.persistCurrentState();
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
                seasoning: appState.explorer.seasoning,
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
                    <span class="hint-text">Clique em uma raça para inspecionar guia e variações</span>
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
                    ${appState.explorer.targetChildMain ? 'Tente limpar o filtro de filhote gerado ou ajustar as raças permitidas.' : 'Tente liberar parceiros híbridos ou ampliar as raças permitidas.'}
                </div>
            `;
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
                <span class="hint-text">Foco atual: ${escapeHTML(focusNames)}${output.seasoning && COMBINING_ITEMS[output.seasoning] ? ` · Item: ${escapeHTML(COMBINING_ITEMS[output.seasoning].label)}` : ''}</span>
            </div>
            <div class="exp-cards-list">${cardsHtml}</div>
        `;
    }

    function bindExplorerDelegation() {
        const resDiv = $('exp-results');
        if (!resDiv) return;

        resDiv.addEventListener('click', e => {
            const recBtn = e.target.closest('.rec-card');
            if (recBtn) {
                const breed = recBtn.dataset.recBreed;
                if (breed) UI.openDexDetailModal(breed);
                return;
            }

            const useBtn = e.target.closest('.exp-use-btn');
            if (useBtn && appState.explorer.lastOutput) {
                const { monster, output } = appState.explorer.lastOutput;
                const idx = parseInt(useBtn.dataset.idx, 10);
                const kind = useBtn.dataset.kind;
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
                if ($('secret-seasoning')) {
                    $('secret-seasoning').value = output.seasoning || '';
                    updateSeasoningHint();
                }
                UI.updateLivePreview();
                UI.persistCurrentState();
                UI.switchTab('calculator');
                UI.processCombination(true);
                showToast(`Cruza carregada na Calculadora: ${monster.main} × ${item.p2Main}!`, 'success');
            }
        });
    }

    Object.assign(UI, {
        updateExplorerFormUI,
        syncExplorerControlsUI,
        toggleExplorerFocusStat,
        runExplorerUI,
        renderExplorerResults,
        bindExplorerDelegation
    });
})(window);
