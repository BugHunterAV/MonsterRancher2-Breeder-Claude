// js/ui/target_ui.js — Aba Planejar Filhote (Target Breeder com Pai 1 Travado e Disc Chips)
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
        getAllowedBreedsForPool,
        formatVariationLabel,
        writeParent,
        updateSeasoningHint
    } = UI;

    let lastTargetRun = null;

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

    function renderLockedParent1UI() {
        const infoEl = $('tgt-locked-info');
        const clearBtn = $('tgt-lock-clear');
        if (!infoEl) return;

        const lp = appState.targetLockedP1;
        if (!lp || !MONSTER_DATA[lp.main]) {
            infoEl.innerHTML = '<span class="muted-note">Opcional: trave um monstro que você já possui como Pai 1 para calcular apenas o Pai 2.</span>';
            if (clearBtn) clearBtn.style.display = 'none';
            return;
        }

        const label = formatVariationLabel(lp.main, lp.sub);
        infoEl.innerHTML = `
            ${renderMonsterAvatar(lp.main, lp.sub, 'xs')}
            <div>
                <div><strong>Pai 1 Travado:</strong> ${escapeHTML(lp.name || lp.main)} <span class="freezer-breed">[${escapeHTML(label)}]</span></div>
                <div class="freezer-stats">${STAT_ABBR.map((ab, i) => `${ab} <b>${lp.stats[i]}</b>`).join(' · ')}</div>
            </div>
        `;
        if (clearBtn) clearBtn.style.display = '';
    }

    function setTargetLockedParent1(monster) {
        if (!monster || !MONSTER_DATA[monster.main]) {
            appState.targetLockedP1 = null;
        } else {
            appState.targetLockedP1 = {
                name: monster.name || monster.main,
                main: monster.main,
                sub: monster.sub || monster.main,
                stats: (monster.stats || [100, 100, 100, 100, 100, 100]).map(clampStat)
            };
        }
        renderLockedParent1UI();
        UI.persistCurrentState();
    }

    function runTargetUI() {
        const tgtMain = $('tgt-main')?.value;
        const tgtSub = $('tgt-sub')?.value || tgtMain;

        if (!MONSTER_DATA[tgtMain]) {
            showToast('Selecione a raça do filhote desejado.', 'warn');
            return;
        }

        const tStats = STAT_IDS.map(s => clampStat($(`tgt-${s}`)?.value));
        const seasoning = $('tgt-disc-chip')?.value || '';
        const resDiv = $('tgt-results');
        if (!resDiv) return;
        resDiv.innerHTML = '<div class="loading-box">Buscando os melhores pares de pais...</div>';

        setTimeout(() => {
            const allowedBreeds = getAllowedBreedsForPool();
            const results = findIdealParents(tgtMain, tgtSub, tStats, {
                starterOnly: appState.breedPool === 'starter',
                allowedBreeds,
                lockedParent1: appState.targetLockedP1,
                seasoning,
                limit: 5
            });
            lastTargetRun = { results, tgtMain, tgtSub, seasoning };
            renderTargetResults(results, tgtMain, tgtSub, seasoning);
        }, 25);
    }

    function renderTargetResults(results, tgtMain, tgtSub, seasoning = '') {
        const resDiv = $('tgt-results');
        if (!resDiv) return;

        if (!results.length) {
            resDiv.innerHTML = `
                <div class="empty-state-box">
                    Não encontramos um par que atinja esses valores mantendo boa compatibilidade.
                    ${appState.targetLockedP1 ? 'O Pai 1 travado pode não possuir o sangue necessário para este filhote — tente destravá-lo ou ampliar as raças permitidas.' : 'Tente usar um perfil como <strong>Equilibrado</strong> ou reduzir metas muito altas.'}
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
                <span class="hint-text">Scores e previsões validados${seasoning && COMBINING_ITEMS[seasoning] ? ` · ${escapeHTML(COMBINING_ITEMS[seasoning].label)}` : ''}</span>
            </div>
            <div class="strategy-grid">
                ${results.map((r, idx) => {
                    const effortCls = r.totalEffort <= 900 ? 'easy' : r.totalEffort <= 2200 ? 'medium' : 'hard';
                    const renderParentMini = (title, main, sub, stats, effort, isLocked) => `
                        <div class="tgt-parent-box ${isLocked ? 'is-locked' : ''}">
                            <div class="tgt-parent-head">
                                <div class="panel-identity" style="gap:8px;">
                                    ${renderMonsterAvatar(main, sub, 'xs')}
                                    <strong>${title}: ${escapeHTML(main)} / ${escapeHTML(sub)}</strong>
                                </div>
                                <span>${isLocked ? 'Travado' : `+${effort} treino`}</span>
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
                                        <div class="strategy-rank">
                                            <span>Estratégia #${idx + 1} · Chance ~${r.childChance}%</span>
                                            ${r.lockedP1 ? '<span class="badge-pill starter">Pai 1 Travado</span>' : ''}
                                        </div>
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
                                ${renderParentMini('Pai 1', r.p1M, r.p1S, r.p1Stats, r.p1Effort, Boolean(r.lockedP1))}
                                ${renderParentMini('Pai 2', r.p2M, r.p2S, r.p2Stats, r.p2Effort, false)}
                            </div>
                            <div class="strategy-foot">
                                <span class="effort-badge ${effortCls}">Esforço necessário: +${r.totalEffort} pts · ${Icons.clock(12)} ${escapeHTML(format_lifespan(r.childLifespan))}</span>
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
    }

    function bindTargetDelegation() {
        const resDiv = $('tgt-results');
        if (!resDiv) return;

        resDiv.addEventListener('click', e => {
            const btn = e.target.closest('.tgt-import-btn');
            if (!btn || !lastTargetRun) return;
            const r = lastTargetRun.results[parseInt(btn.dataset.idx, 10)];
            if (!r) return;

            const p1Name = r.lockedP1 && appState.targetLockedP1?.name
                ? appState.targetLockedP1.name
                : `${r.p1M} (Meta)`;
            writeParent('1', { name: p1Name, main: r.p1M, sub: r.p1S, stats: r.p1Stats });
            writeParent('2', { name: `${r.p2M} (Meta)`, main: r.p2M, sub: r.p2S, stats: r.p2Stats });

            if ($('secret-seasoning')) {
                $('secret-seasoning').value = lastTargetRun.seasoning || '';
                updateSeasoningHint();
            }

            UI.updateLivePreview();
            UI.persistCurrentState();
            UI.switchTab('calculator');
            UI.processCombination(true);
            showToast('Os dois pais foram importados para a Calculadora!', 'success');
        });
    }

    Object.assign(UI, {
        updateTargetAvatarUI,
        applyTargetPresetUI,
        renderLockedParent1UI,
        setTargetLockedParent1,
        runTargetUI,
        renderTargetResults,
        bindTargetDelegation
    });
})(window);
