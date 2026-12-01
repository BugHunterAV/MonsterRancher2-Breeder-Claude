// js/ui/app.js — Inicialização, navegação, persistência de estado, eventos globais e Service Worker
(function (root) {
    'use strict';

    const UI = root.MR2UI;
    const {
        appState,
        $,
        debounce,
        showToast
    } = UI;

    function switchTab(tabId) {
        appState.activeTab = tabId;
        document.body.classList.toggle('on-copilot-tab', tabId === 'copilot');
        document.querySelectorAll('.tab-btn').forEach(btn => {
            const isActive = btn.dataset.tab === tabId;
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        });
        document.querySelectorAll('.tab-content').forEach(sec => {
            sec.classList.toggle('active', sec.id === `tab-${tabId}`);
        });

        if (tabId === 'dex') {
            UI.renderDexActiveView();
        }
    }

    function persistCurrentState() {
        const opts = UI.getCurrentComboOptions();
        saveAppState({
            p1: UI.readParent('1'),
            p2: UI.readParent('2'),
            seasoning: opts.seasoning,
            goldenPeach: opts.goldenPeach,
            silverPeach: opts.silverPeach,
            breedPool: appState.breedPool,
            guideHidden: appState.guideHidden,
            targetLockedP1: appState.targetLockedP1,
            explorer: {
                monster: UI.readMonsterForm('exp'),
                focusStats: appState.explorer.focusStats,
                mode: appState.explorer.mode,
                purePartnersOnly: appState.explorer.purePartnersOnly,
                targetChildMain: appState.explorer.targetChildMain,
                sortBy: appState.explorer.sortBy,
                seasoning: appState.explorer.seasoning
            }
        });
    }

    UI._persistImpl = persistCurrentState;

    function setGuideVisibility(hidden) {
        appState.guideHidden = hidden;
        const guide = $('quick-guide');
        if (guide) guide.classList.toggle('collapsed', hidden);
        persistCurrentState();
    }

    function bindEvents() {
        // Tabs
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => switchTab(btn.dataset.tab));
        });

        // Tema claro / escuro
        $('btn-toggle-theme')?.addEventListener('click', UI.toggleTheme);

        // Selects e busca
        ['p1', 'p2', 'exp', 'tgt'].forEach(prefix => {
            UI.populateBreedSelect($(`${prefix}-main`));
            UI.populateSubBreedSelect(prefix, '');
            UI.setupBreedSearch(prefix);
        });
        UI.populateBreedSelect($('exp-target-child'), '', false, 'Qualquer raça');
        UI.populateBreedSelect($('dex-var-main'), '', false, 'Todas as 38 espécies');
        UI.populateCombiningItems();

        // Pai 1 & Pai 2
        ['1', '2'].forEach(pNum => {
            const prefix = `p${pNum}`;
            UI.bindMonsterFormEvents(prefix, () => {
                UI.updateParentUI(pNum);
                UI.updateLivePreview();
                UI.schedulePersist();
            });

            document.querySelectorAll(`[data-preset-parent="${pNum}"]`).forEach(btn => {
                btn.addEventListener('click', () => UI.applyFormPreset(prefix, btn.dataset.presetMode));
            });

            $(`${prefix}-save-freezer`)?.addEventListener('click', () => UI.saveParentToFreezer(pNum));
            $(`${prefix}-avatar-btn`)?.addEventListener('click', () => UI.openBreedPicker(prefix, 'main'));
            $(`${prefix}-open-picker`)?.addEventListener('click', () => UI.openBreedPicker(prefix, 'main'));

            const savInp = $(`save-input${pNum}`);
            if (savInp) {
                savInp.addEventListener('change', e => {
                    if (e.target.files.length) UI.handleSaveUpload(e.target.files[0], pNum);
                    savInp.value = '';
                });
            }

            const panel = $(`parent-panel-${pNum}`);
            if (panel) {
                panel.addEventListener('dragover', e => { e.preventDefault(); panel.classList.add('dragover'); });
                panel.addEventListener('dragleave', e => {
                    if (!panel.contains(e.relatedTarget)) panel.classList.remove('dragover');
                });
                panel.addEventListener('drop', e => {
                    e.preventDefault();
                    panel.classList.remove('dragover');
                    if (e.dataTransfer.files.length) UI.handleSaveUpload(e.dataTransfer.files[0], pNum);
                });
            }
        });

        // Aditivos e Peaches
        ['secret-seasoning', 'opt-golden-peach', 'opt-silver-peach'].forEach(id => {
            $(id)?.addEventListener('change', () => {
                if (id === 'secret-seasoning') UI.updateSeasoningHint();
                UI.updateLivePreview();
                persistCurrentState();
                if (appState.lastResult) UI.processCombination(false);
            });
        });

        // Ações Calculadora
        $('btn-combine')?.addEventListener('click', () => UI.processCombination(true));
        $('btn-swap-parents')?.addEventListener('click', UI.swapParents);
        $('btn-optimize-p2')?.addEventListener('click', UI.optimizeParent2Quick);
        $('btn-send-p1-explorer')?.addEventListener('click', UI.sendParent1ToExplorer);
        $('btn-share-combo')?.addEventListener('click', UI.copyShareLink);

        // Aba 2: Explorador
        UI.bindMonsterFormEvents('exp', () => {
            UI.updateExplorerFormUI();
            UI.schedulePersist();
        });
        document.querySelectorAll('[data-preset-exp]').forEach(btn => {
            btn.addEventListener('click', () => UI.applyFormPreset('exp', btn.dataset.presetExp));
        });
        $('exp-avatar-btn')?.addEventListener('click', () => UI.openBreedPicker('exp', 'main'));
        $('exp-open-picker')?.addEventListener('click', () => UI.openBreedPicker('exp', 'main'));
        $('exp-pull-p1')?.addEventListener('click', () => {
            const p1 = UI.readParent('1');
            if (!MONSTER_DATA[p1.main]) {
                showToast('O Pai 1 está sem raça selecionada.', 'warn');
                return;
            }
            UI.writeMonsterForm('exp', p1, true);
            persistCurrentState();
            UI.runExplorerUI();
            showToast('Dados copiados do Pai 1!', 'info');
        });
        $('exp-open-freezer')?.addEventListener('click', () => UI.openFreezerModal('browse'));
        $('exp-save-input')?.addEventListener('change', e => {
            if (e.target.files.length) UI.handleSaveUpload(e.target.files[0], 'exp');
            e.target.value = '';
        });

        $('exp-focus-all')?.addEventListener('click', () => {
            appState.explorer.focusStats = [];
            UI.syncExplorerControlsUI();
            persistCurrentState();
        });
        document.querySelectorAll('[data-exp-focus]').forEach(btn => {
            btn.addEventListener('click', () => UI.toggleExplorerFocusStat(parseInt(btn.dataset.expFocus, 10)));
        });
        document.querySelectorAll('[data-exp-mode]').forEach(btn => {
            btn.addEventListener('click', () => {
                appState.explorer.mode = btn.dataset.expMode;
                UI.syncExplorerControlsUI();
                persistCurrentState();
                if (appState.explorer.lastOutput) UI.runExplorerUI();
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
            if (appState.explorer.lastOutput) UI.runExplorerUI();
        });
        $('exp-disc-chip')?.addEventListener('change', e => {
            appState.explorer.seasoning = e.target.value;
            persistCurrentState();
            if (appState.explorer.lastOutput) UI.runExplorerUI();
        });
        $('btn-run-explorer')?.addEventListener('click', UI.runExplorerUI);

        // Aba 3: Target Breeder
        $('tgt-avatar-btn')?.addEventListener('click', () => UI.openBreedPicker('tgt', 'main'));
        $('tgt-open-picker')?.addEventListener('click', () => UI.openBreedPicker('tgt', 'main'));
        $('tgt-main')?.addEventListener('change', () => {
            const breed = $('tgt-main').value;
            UI.populateSubBreedSelect('tgt', breed, breed);
            UI.applyTargetPresetUI('balanced');
        });
        $('tgt-sub')?.addEventListener('change', () => UI.applyTargetPresetUI('balanced'));
        document.querySelectorAll('[data-target-preset]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-target-preset]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                UI.applyTargetPresetUI(btn.dataset.targetPreset);
            });
        });
        $('tgt-lock-from-p1')?.addEventListener('click', () => {
            const p1 = UI.readParent('1');
            if (!MONSTER_DATA[p1.main]) {
                showToast('Selecione a raça do Pai 1 na Calculadora primeiro.', 'warn');
                return;
            }
            UI.setTargetLockedParent1(p1);
            showToast('Pai 1 travado para planejamento do Pai 2!', 'success');
        });
        $('tgt-lock-from-freezer')?.addEventListener('click', () => UI.openFreezerModal('pick-tgt-p1'));
        $('tgt-lock-clear')?.addEventListener('click', () => {
            UI.setTargetLockedParent1(null);
            showToast('Pai 1 destravado.', 'info');
        });
        $('btn-run-target')?.addEventListener('click', UI.runTargetUI);
        UI.STAT_IDS.forEach(s => {
            UI.bindNumericStatClamp($(`tgt-${s}`), 1, 999);
        });

        // Pool de raças sincronizado
        document.querySelectorAll('.breed-pool-select').forEach(sel => {
            sel.addEventListener('change', e => UI.setBreedPool(e.target.value));
        });

        // Aba 4: Catálogo (Dex) & Ranking Global
        document.querySelectorAll('[data-dex-view]').forEach(btn => {
            btn.addEventListener('click', () => {
                appState.dex.view = btn.dataset.dexView;
                UI.renderDexActiveView();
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
            UI.renderDexActiveView();
        });
        $('dex-search')?.addEventListener('input', debounce(e => {
            appState.dex.search = e.target.value;
            appState.dex.varLimit = 24;
            UI.renderDexActiveView();
        }, 120));
        document.querySelectorAll('[data-dex-tier]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-dex-tier]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                appState.dex.tier = btn.dataset.dexTier;
                UI.renderDexGrid();
            });
        });
        document.querySelectorAll('[data-dex-stat]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-dex-stat]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                appState.dex.stat = btn.dataset.dexStat;
                UI.renderDexGrid();
            });
        });
        document.querySelectorAll('[data-var-cat]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('[data-var-cat]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                appState.dex.varCat = btn.dataset.varCat;
                appState.dex.varLimit = 24;
                UI.renderDexVariationsRanking();
            });
        });
        $('dex-var-main')?.addEventListener('change', e => {
            appState.dex.varMain = e.target.value;
            appState.dex.varLimit = 24;
            UI.renderDexVariationsRanking();
        });
        $('dex-var-sort')?.addEventListener('change', e => {
            appState.dex.varSort = e.target.value;
            appState.dex.varLimit = 24;
            UI.renderDexVariationsRanking();
        });

        // Sub-abas do Modal de Detalhes
        document.querySelectorAll('[data-dex-modal-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                appState.dex.modalTab = btn.dataset.dexModalTab;
                UI.renderDexDetailModal();
            });
        });

        // Seletor Visual de Raças
        $('picker-search')?.addEventListener('input', UI.renderBreedPickerGrid);
        $('picker-pool')?.addEventListener('change', UI.renderBreedPickerGrid);
        document.querySelectorAll('[data-picker-slot]').forEach(btn => {
            btn.addEventListener('click', () => {
                appState.pickerSlot = btn.dataset.pickerSlot;
                document.querySelectorAll('[data-picker-slot]').forEach(b => b.classList.toggle('active', b === btn));
                UI.renderBreedPickerGrid();
            });
        });

        // Busca na Geladeira
        $('freezer-search')?.addEventListener('input', debounce(e => {
            appState.freezerSearch = e.target.value;
            UI.renderFreezerList();
        }, 120));

        // Guia rápido
        $('btn-toggle-guide')?.addEventListener('click', () => setGuideVisibility(!appState.guideHidden));
        $('btn-hide-guide')?.addEventListener('click', () => setGuideVisibility(true));

        $('btn-topbar-live')?.addEventListener('click', () => switchTab('copilot'));

        // Modais + Escape
        $('btn-open-freezer')?.addEventListener('click', () => UI.openFreezerModal('browse'));
        document.querySelectorAll('[data-close-modal]').forEach(btn => {
            btn.addEventListener('click', () => UI.closeModal(btn.dataset.closeModal));
        });
        document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
            backdrop.addEventListener('click', e => {
                if (e.target === backdrop) UI.closeModal(backdrop.id);
            });
        });
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape') {
                UI.closeTopModal();
            }
        });

        // Export / Import JSON da Geladeira + Desbloqueios
        $('btn-export-freezer')?.addEventListener('click', () => {
            const json = exportFreezerJSON();
            const blob = new Blob([json], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'mr2-breeder-backup.json';
            a.click();
            URL.revokeObjectURL(url);
            showToast('Backup completo (Geladeira + Desbloqueios) exportado!', 'success');
        });

        $('freezer-import-input')?.addEventListener('change', e => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = ev => {
                try {
                    const res = importFreezerJSON(ev.target.result);
                    UI.renderFreezerList();
                    UI.refreshUnlockedCounters();
                    UI.renderDexActiveView();
                    const unlockMsg = res.unlockedAdded ? ` e ${res.unlockedAdded} desbloqueios` : '';
                    showToast(`Importação concluída: ${res.added} monstros${unlockMsg} adicionados.`, 'success');
                } catch (_) {
                    showToast('Arquivo JSON inválido para backup.', 'error');
                }
            };
            reader.readAsText(file);
            e.target.value = '';
        });

        // Event delegations únicos
        UI.bindResultsDelegation();
        UI.bindExplorerDelegation();
        UI.bindTargetDelegation();
        UI.bindDexDelegation();
        UI.bindCopilotEvents();
        UI.bindModalDelegations();
    }

    function restoreInitialState() {
        UI.applyTheme(getTheme());

        const fromHash = decodeComboFromHash(window.location.hash);
        const saved = loadAppState();

        if (saved) {
            const poolVal = saved.breedPool || (saved.starterOnly ? 'starter' : 'all');
            UI.setBreedPool(poolVal);
            setGuideVisibility(Boolean(saved.guideHidden));
            if (saved.targetLockedP1 && MONSTER_DATA[saved.targetLockedP1.main]) {
                appState.targetLockedP1 = saved.targetLockedP1;
            }
        } else {
            UI.syncBreedPoolControls();
        }

        if (fromHash) {
            UI.writeParent('1', fromHash.p1, true);
            UI.writeParent('2', fromHash.p2, true);
            if ($('secret-seasoning')) $('secret-seasoning').value = fromHash.seasoning || '';
            if ($('opt-golden-peach')) $('opt-golden-peach').checked = fromHash.goldenPeach;
            if ($('opt-silver-peach')) $('opt-silver-peach').checked = fromHash.silverPeach;
            UI.updateLivePreview();
            UI.processCombination(false);
            showToast('Combinação compartilhada carregada do link!', 'success');
        } else if (saved && saved.p1 && saved.p2 && MONSTER_DATA[saved.p1.main] && MONSTER_DATA[saved.p2.main]) {
            UI.writeParent('1', saved.p1, true);
            UI.writeParent('2', saved.p2, true);
            if ($('secret-seasoning')) $('secret-seasoning').value = saved.seasoning || '';
            if ($('opt-golden-peach')) $('opt-golden-peach').checked = Boolean(saved.goldenPeach);
            if ($('opt-silver-peach')) $('opt-silver-peach').checked = Boolean(saved.silverPeach);
        } else {
            UI.writeParent('1', { name: 'Collie', main: 'Tiger', sub: 'Suezo', stats: [150, 140, 220, 310, 260, 110] }, false);
            UI.writeParent('2', { name: 'Rex', main: 'Zuum', sub: 'Suezo', stats: [200, 180, 170, 240, 220, 160] }, false);
        }

        if (saved && saved.explorer && saved.explorer.monster && MONSTER_DATA[saved.explorer.monster.main]) {
            UI.writeMonsterForm('exp', saved.explorer.monster, true);
            appState.explorer.focusStats = Array.isArray(saved.explorer.focusStats) ? saved.explorer.focusStats : [];
            appState.explorer.mode = saved.explorer.mode || 'compare';
            appState.explorer.purePartnersOnly = saved.explorer.purePartnersOnly !== undefined ? Boolean(saved.explorer.purePartnersOnly) : true;
            appState.explorer.targetChildMain = saved.explorer.targetChildMain || '';
            appState.explorer.sortBy = saved.explorer.sortBy || 'smart';
            appState.explorer.seasoning = saved.explorer.seasoning || '';
        } else {
            UI.writeMonsterForm('exp', { name: 'Meu Tiger', main: 'Tiger', sub: 'Suezo', stats: [220, 260, 180, 420, 510, 150] }, false);
        }

        if ($('tgt-main') && !$('tgt-main').value) {
            $('tgt-main').value = 'Tiger';
            UI.populateSubBreedSelect('tgt', 'Tiger', 'Suezo');
            UI.applyTargetPresetUI('balanced');
        }

        UI.updateSeasoningHint();
        UI.syncExplorerControlsUI();
        UI.renderLockedParent1UI();
        UI.updateParentUI('1');
        UI.updateParentUI('2');
        UI.updateExplorerFormUI();
        UI.updateTargetAvatarUI();
        UI.updateLivePreview();
        UI.refreshFreezerCount();
        UI.renderCompareDock();
    }

    function registerServiceWorker() {
        if ('serviceWorker' in navigator && root.location.protocol !== 'file:') {
            navigator.serviceWorker.register('./sw.js').catch(() => {});
        }
    }

    Object.assign(UI, {
        switchTab,
        persistCurrentState
    });

    root.addEventListener('DOMContentLoaded', () => {
        UI.hydrateStaticIcons();
        bindEvents();
        restoreInitialState();
        UI.initCopilotUI();
        UI.renderDexActiveView();
        registerServiceWorker();

        const params = new URLSearchParams(root.location.search || '');
        if (params.get('tab') === 'copilot') {
            switchTab('copilot');
        }
        if (params.get('autoconnect') === '1') {
            UI.connectCopilotWebSocket(false);
        }
    });
})(window);
