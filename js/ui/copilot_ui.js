// js/ui/copilot_ui.js — Interface redesenhada da aba Copiloto Live, Modo Segunda Tela e Save Folder Watcher
(function (root) {
    'use strict';

    const UI = root.MR2UI;
    const {
        appState,
        $,
        escapeHTML,
        showToast,
        renderMonsterAvatar,
        formatVariationLabel,
        populateBreedSelect,
        populateSubBreedSelect
    } = UI;

    let wsClient = null;
    let reconnectTimer = null;
    let reconnectAttempts = 0;
    let manualDisconnect = false;

    let watchDirHandle = null;
    let watchPollTimer = null;
    let watchFileTimestamps = new Map();

    // Para detectar delta ao vivo dos 6 stats e da condicao entre leituras do mesmo monstro
    let prevMonsterSig = '';
    let prevStats = null;
    let lastStatDeltas = [0, 0, 0, 0, 0, 0];
    let prevBioSig = '';
    let prevBio = null;
    let lastBioDeltas = { loyalty: 0, spoil: 0, fear: 0, form: 0, fatigue: 0, stress: 0 };
    let selectedProfileStat = null;

    function persistCopilotPrefs() {
        if (typeof saveCopilotPrefs !== 'function') return;
        const c = appState.copilot;
        saveCopilotPrefs({
            wsUrl: c.wsUrl,
            spoilerMode: c.spoilerMode,
            goalMode: c.buildFocus === 'breeding' ? 'breeding' : 'competitive',
            routineMode: c.routineMode,
            buildFocus: c.buildFocus,
            focusStats: Array.isArray(c.focusStats) ? c.focusStats.slice(0, 2) : [],
            secondScreen: c.secondScreen,
            mockScenario: c.mockScenario,
            breedingTarget: c.breedingTarget
        });
    }

    function restoreCopilotPrefs() {
        if (typeof loadCopilotPrefs !== 'function') return;
        const saved = loadCopilotPrefs();
        if (!saved) return;
        const c = appState.copilot;
        if (typeof saved.wsUrl === 'string' && saved.wsUrl.trim()) c.wsUrl = saved.wsUrl.trim();
        if (saved.spoilerMode === 'minmax' || saved.spoilerMode === 'trainer') c.spoilerMode = saved.spoilerMode;
        if (saved.routineMode === 'rest') c.routineMode = 'economy';
        else if (saved.routineMode === 'economy' || saved.routineMode === 'hybrid' || saved.routineMode === 'no_rest') c.routineMode = saved.routineMode;

        const validFocuses = typeof BUILD_FOCUSES !== 'undefined'
            ? Object.keys(BUILD_FOCUSES)
            : ['auto', 'early_farm', 'physical', 'magic', 'speed', 'tank', 'custom', 'breeding'];
        if (typeof saved.buildFocus === 'string' && validFocuses.includes(saved.buildFocus)) {
            c.buildFocus = saved.buildFocus;
        } else if (saved.goalMode === 'breeding') {
            c.buildFocus = 'breeding';
        }
        c.goalMode = c.buildFocus === 'breeding' ? 'breeding' : 'competitive';

        if (Array.isArray(saved.focusStats)) {
            const seen = new Set();
            c.focusStats = saved.focusStats
                .map(n => Number(n))
                .filter(n => Number.isInteger(n) && n >= 0 && n <= 5 && !seen.has(n) && seen.add(n))
                .slice(0, 2);
        }

        c.secondScreen = Boolean(saved.secondScreen);
        if (typeof saved.mockScenario === 'string') c.mockScenario = saved.mockScenario;
        if (saved.breedingTarget && MONSTER_DATA[saved.breedingTarget.childMain]) {
            c.breedingTarget = {
                childMain: saved.breedingTarget.childMain,
                childSub: saved.breedingTarget.childSub || saved.breedingTarget.childMain
            };
        }
    }

    function applySecondScreenMode(enabled) {
        appState.copilot.secondScreen = Boolean(enabled);
        document.body.classList.toggle('second-screen-mode', appState.copilot.secondScreen);
        document.body.classList.toggle('on-copilot-tab', appState.activeTab === 'copilot');
        const btn = $('cop-btn-second-screen');
        if (btn) {
            btn.classList.toggle('active', appState.copilot.secondScreen);
            const lbl = btn.querySelector('span:last-child');
            if (lbl) lbl.textContent = appState.copilot.secondScreen ? 'Sair Segunda Tela' : 'Segunda Tela';
        }
        persistCopilotPrefs();
    }

    function updateGlobalLiveIndicators(state, shortLabel) {
        const isIdle = state === 'idle';
        const topBtn = $('btn-topbar-live');
        const topDot = $('topbar-live-dot');
        const topLbl = $('topbar-live-label');
        if (topBtn) {
            topBtn.style.display = isIdle ? 'none' : '';
            topBtn.className = `btn btn-live-pill is-${state}`;
        }
        if (topDot) topDot.className = `live-pulse-dot is-${state}`;
        if (topLbl) topLbl.textContent = shortLabel || 'LIVE';

        const tabBadge = $('tab-copilot-live-badge');
        const tabDot = $('tab-live-dot');
        if (tabBadge) {
            tabBadge.className = isIdle
                ? 'tab-live-badge'
                : `tab-live-badge is-active is-${state}`;
        }
        if (tabDot) {
            tabDot.className = isIdle ? 'live-pulse-dot' : `live-pulse-dot is-${state}`;
        }
    }

    function setViewShell(connected, waitTitle = '', waitDesc = '') {
        const setupEl = $('cop-setup-view');
        const liveShell = $('cop-live-shell');
        const waitEl = $('cop-waiting-card');
        const dashEl = $('cop-dashboard');

        if (setupEl) setupEl.style.display = connected ? 'none' : '';
        if (liveShell) liveShell.style.display = connected ? '' : 'none';

        if (!connected) {
            if (waitEl) waitEl.style.display = 'none';
            if (dashEl) dashEl.style.display = 'none';
            return;
        }

        if (waitTitle) {
            if (waitEl) waitEl.style.display = '';
            if (dashEl) dashEl.style.display = 'none';
            if ($('cop-waiting-title')) $('cop-waiting-title').textContent = waitTitle;
            if ($('cop-waiting-desc')) $('cop-waiting-desc').textContent = waitDesc;
        } else {
            if (waitEl) waitEl.style.display = 'none';
        }
    }

    function updateConnectionBadge(state, label, shortLabel = 'LIVE') {
        appState.copilot.connectionType = state;
        const dot = $('cop-status-dot');
        const txt = $('cop-status-text');
        if (dot) dot.className = `live-pulse-dot is-${state}`;
        if (txt) txt.textContent = label;

        const setupDot = $('cop-setup-dot');
        const setupTxt = $('cop-setup-status-text');
        if (setupDot) setupDot.className = `live-pulse-dot is-${state}`;
        if (setupTxt && state === 'idle') {
            setupTxt.textContent = 'Pronto para conectar ao Monster Rancher 2 DX';
        } else if (setupTxt) {
            setupTxt.textContent = label;
        }

        const mockStepBtn = $('cop-btn-mock-step');
        if (mockStepBtn) {
            mockStepBtn.style.display = (state === 'mock') ? '' : 'none';
        }
        const mockStep4Btn = $('cop-btn-mock-step-4');
        if (mockStep4Btn) {
            mockStep4Btn.style.display = (state === 'mock') ? '' : 'none';
        }

        updateGlobalLiveIndicators(state, shortLabel);
    }

    function stopSaveWatcher() {
        if (watchPollTimer) {
            clearInterval(watchPollTimer);
            watchPollTimer = null;
        }
        watchDirHandle = null;
        watchFileTimestamps.clear();
    }

    function disconnectAll(silent = false) {
        manualDisconnect = true;
        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }
        if (wsClient) {
            try { wsClient.close(); } catch (_) {}
            wsClient = null;
        }
        stopSaveWatcher();
        appState.copilot.snapshot = null;
        appState.copilot.lastEvaluation = null;
        appState.copilot.saveWatchMonsters = [];
        prevMonsterSig = '';
        prevStats = null;
        lastStatDeltas = [0, 0, 0, 0, 0, 0];
        prevBioSig = '';
        prevBio = null;
        lastBioDeltas = { loyalty: 0, spoil: 0, fear: 0, form: 0, fatigue: 0, stress: 0 };
        selectedProfileStat = null;

        if (!silent) {
            setViewShell(false);
            updateConnectionBadge('idle', 'Pronto para conectar ao Monster Rancher 2 DX');
        }
    }

    function scheduleReconnect() {
        if (manualDisconnect || reconnectTimer) return;
        const delay = Math.min(8000, 1200 * Math.pow(1.5, reconnectAttempts));
        reconnectAttempts += 1;
        reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            if (!manualDisconnect) connectWebSocket(true);
        }, delay);
    }

    function connectWebSocket(isRetry = false) {
        stopSaveWatcher();
        const urlInput = $('cop-ws-url');
        const wsUrl = (urlInput?.value || appState.copilot.wsUrl || 'ws://127.0.0.1:8765/ws').trim();
        appState.copilot.wsUrl = wsUrl;
        persistCopilotPrefs();

        if (wsClient) {
            try { wsClient.close(); } catch (_) {}
            wsClient = null;
        }

        manualDisconnect = false;
        setViewShell(
            true,
            isRetry ? 'Reconectando a ponte local...' : 'Conectando a ponte local...',
            'Procurando bridge/copiloto.bat em ' + wsUrl
        );
        updateConnectionBadge('connecting', 'Conectando...', 'CONECTANDO');

        try {
            wsClient = new WebSocket(wsUrl);
        } catch (_) {
            setViewShell(false);
            updateConnectionBadge('idle', 'Endereco WebSocket invalido');
            return;
        }

        wsClient.onopen = () => {
            reconnectAttempts = 0;
            updateConnectionBadge('live', 'Ponte conectada — aguardando MF2.exe', 'LIVE');
        };

        wsClient.onmessage = ev => {
            let msg;
            try { msg = JSON.parse(ev.data); } catch (_) { return; }
            if (!msg || typeof msg !== 'object') return;

            if (msg.status === 'waiting_game') {
                setViewShell(
                    true,
                    'Ponte pronta — aguardando abrir o jogo',
                    'Abra o Monster Rancher 2 DX (MF2.exe) na Steam. A conexao e automatica.'
                );
                updateConnectionBadge('live', 'Ponte pronta — abra o MF2.exe', 'AGUARDANDO');
                return;
            }
            if (msg.status === 'waiting_monster') {
                setViewShell(
                    true,
                    'MF2.exe detectado — aguardando monstro ativo',
                    'Carregue um save no rancho para exibir as dicas ao vivo.'
                );
                updateConnectionBadge('live', 'MF2.exe detectado — carregue um rancho', 'JOGO ABERTO');
                return;
            }
            if (msg.status === 'ok' && msg.monster) {
                const isMock = msg.source === 'mock';
                const shortLbl = isMock ? 'DEMO' : 'AO VIVO';
                const statusText = isMock
                    ? `DEMO · ${msg.monster.name} (Sem ${msg.game?.week ?? '-'})`
                    : `AO VIVO (${msg.region || 'US'}) · ${msg.monster.name}`;
                setViewShell(true);
                updateConnectionBadge(isMock ? 'mock' : 'live', statusText, shortLbl);
                appState.copilot.snapshot = msg;
                renderCopilotDashboard();
            }
        };

        wsClient.onerror = () => {};

        wsClient.onclose = () => {
            wsClient = null;
            if (manualDisconnect) return;
            setViewShell(
                true,
                'Ponte local offline — tentando reconectar...',
                'Execute bridge/copiloto.bat no PC com o jogo ou clique em Sair para escolher Save/Demo.'
            );
            updateConnectionBadge('connecting', 'Reconectando a ponte local...', 'OFFLINE');
            scheduleReconnect();
        };
    }

    // ==================== SAVE FOLDER AUTO-WATCHER ====================

    async function readNewestSaveInDirectory(dirHandle, isInitial = false) {
        const candidates = [];
        for await (const entry of dirHandle.values()) {
            if (entry.kind !== 'file') continue;
            const upper = entry.name.toUpperCase();
            if (
                upper.startsWith('BISLPS-')
                || upper.endsWith('.SAV')
                || upper.endsWith('.MCR')
                || upper.endsWith('.MCD')
                || upper.endsWith('.SRM')
            ) {
                const file = await entry.getFile();
                candidates.push({ entry, file });
            }
        }

        if (!candidates.length) {
            if (isInitial) {
                showToast('Nenhum arquivo BISLPS-* ou .sav encontrado nesta pasta.', 'warn');
            }
            return;
        }

        candidates.sort((a, b) => b.file.lastModified - a.file.lastModified);
        const newest = candidates[0];
        const prevTs = watchFileTimestamps.get(newest.file.name);
        if (!isInitial && prevTs === newest.file.lastModified) {
            return;
        }
        watchFileTimestamps.set(newest.file.name, newest.file.lastModified);

        const buf = await newest.file.arrayBuffer();
        const monsters = parseSaveBuffer(buf);
        if (!monsters.length) {
            if (isInitial) {
                showToast(`Arquivo ${newest.file.name} lido, mas nenhum monstro foi reconhecido ainda.`, 'warn');
            }
            return;
        }

        appState.copilot.saveWatchFolderName = dirHandle.name;
        appState.copilot.saveWatchFileName = newest.file.name;
        appState.copilot.saveWatchMonsters = monsters;

        const chosen = monsters[0];
        appState.copilot.snapshot = {
            source: 'save_watch',
            game: { money: 5000, inventory: [], unlockedBreeds: [] },
            monster: chosen
        };
        setViewShell(true);
        updateConnectionBadge('save_watch', `SAVE · ${dirHandle.name}/${newest.file.name}`, 'SAVE');
        renderCopilotDashboard();

        if (isInitial) {
            showToast(`Save "${newest.file.name}" carregado (${monsters.length} monstro(s)).`, 'success');
        } else {
            showToast(`Save atualizado automaticamente: ${chosen.name}!`, 'info');
        }
    }

    async function startSaveFolderWatch() {
        disconnectAll(true);
        manualDisconnect = true;
        if (typeof window.showDirectoryPicker !== 'function') {
            showToast('Seu navegador nao suporta vigiar pasta direto; selecione o arquivo manualmente.', 'info');
            $('cop-save-file-input')?.click();
            return;
        }

        try {
            const handle = await window.showDirectoryPicker({ mode: 'read' });
            stopSaveWatcher();
            watchDirHandle = handle;
            await readNewestSaveInDirectory(handle, true);
            watchPollTimer = setInterval(() => {
                if (watchDirHandle) {
                    readNewestSaveInDirectory(watchDirHandle, false).catch(() => {});
                }
            }, 2200);
        } catch (err) {
            if (err && err.name !== 'AbortError') {
                showToast('Nao foi possivel abrir a pasta de saves.', 'error');
            }
        }
    }

    function handleSingleSaveFileForCopilot(file) {
        if (!file) return;
        disconnectAll(true);
        manualDisconnect = true;
        const reader = new FileReader();
        reader.onload = ev => {
            const monsters = parseSaveBuffer(ev.target.result);
            if (!monsters.length) {
                showToast('Nenhum monstro reconhecido neste arquivo de save.', 'error');
                return;
            }
            appState.copilot.saveWatchFileName = file.name;
            appState.copilot.saveWatchMonsters = monsters;
            appState.copilot.snapshot = {
                source: 'save_file',
                game: { money: 5000, inventory: [], unlockedBreeds: [] },
                monster: monsters[0]
            };
            setViewShell(true);
            updateConnectionBadge('save_watch', `ARQUIVO · ${file.name}`, 'SAVE');
            renderCopilotDashboard();
            showToast(`${monsters.length} monstro(s) carregado(s) do save!`, 'success');
        };
        reader.readAsArrayBuffer(file);
    }

    // ==================== MODO DEMO ====================

    function loadDemoScenario(scenarioId) {
        disconnectAll(true);
        manualDisconnect = true;
        const id = scenarioId || appState.copilot.mockScenario || 'prime_healthy';
        appState.copilot.mockScenario = id;
        appState.copilot.snapshot = buildMockSnapshot(id);
        persistCopilotPrefs();
        setViewShell(true);
        updateConnectionBadge('mock', `DEMO · ${appState.copilot.snapshot.monster.name}`, 'DEMO');
        renderCopilotDashboard();
    }

    function advanceDemoStep(weeks = 1) {
        const steps = Math.max(1, Math.min(24, Math.floor(Number(weeks) || 1)));
        if (wsClient && wsClient.readyState === WebSocket.OPEN) {
            wsClient.send(JSON.stringify({ cmd: 'mock_step', weeks: steps }));
            return;
        }
        const snap = appState.copilot.snapshot;
        if (!snap || !snap.monster) return;
        const c = appState.copilot;
        advanceMockSnapshot(snap, {
            spoilerMode: c.spoilerMode,
            goalMode: c.buildFocus === 'breeding' ? 'breeding' : 'competitive',
            routineMode: c.routineMode,
            buildFocus: c.buildFocus,
            focusStats: c.focusStats,
            breedingTarget: c.breedingTarget
        }, steps);
        updateConnectionBadge('mock', `DEMO · ${snap.monster.name} (Sem ${snap.game?.week ?? '-'})`, 'DEMO');
        renderCopilotDashboard();
    }

    // ==================== RENDERIZACAO DO PALCO LIVE ====================

    function trackStatDeltas(m) {
        const sig = `${m.name}|${m.main}|${m.sub}`;
        if (sig !== prevMonsterSig || !prevStats) {
            prevMonsterSig = sig;
            prevStats = m.stats.slice();
            lastStatDeltas = [0, 0, 0, 0, 0, 0];
            selectedProfileStat = null;
            return;
        }
        const changed = m.stats.some((val, i) => val !== prevStats[i]);
        if (changed) {
            lastStatDeltas = m.stats.map((val, i) => val - prevStats[i]);
            prevStats = m.stats.slice();
        }
    }

    function trackBioDeltas(m) {
        const sig = `${m.name}|${m.main}|${m.sub}`;
        const spoil = Math.floor(Number(m.loyalSpoil) || 0);
        const fear = Math.floor(Number(m.loyalFear) || 0);
        const loyalty = Math.floor((spoil + fear) / 2);
        const form = Math.floor(Number(m.form) || 0);
        const fatigue = Math.max(0, Math.floor(Number(m.fatigue) || 0));
        const stress = Math.max(0, Math.floor(Number(m.stress) || 0));

        if (sig !== prevBioSig || !prevBio) {
            prevBioSig = sig;
            prevBio = { loyalty, spoil, fear, form, fatigue, stress };
            lastBioDeltas = { loyalty: 0, spoil: 0, fear: 0, form: 0, fatigue: 0, stress: 0 };
            return;
        }
        const changed = loyalty !== prevBio.loyalty
            || spoil !== prevBio.spoil
            || fear !== prevBio.fear
            || form !== prevBio.form
            || fatigue !== prevBio.fatigue
            || stress !== prevBio.stress;
        if (changed) {
            lastBioDeltas = {
                loyalty: loyalty - prevBio.loyalty,
                spoil: spoil - prevBio.spoil,
                fear: fear - prevBio.fear,
                form: form - prevBio.form,
                fatigue: fatigue - prevBio.fatigue,
                stress: stress - prevBio.stress
            };
            prevBio = { loyalty, spoil, fear, form, fatigue, stress };
        }
    }

    function renderDeltaBadge(val, neutral = false) {
        if (!val) return '';
        const cls = neutral ? 'is-neutral' : (val > 0 ? 'is-up' : 'is-down');
        return `<span class="cop-stat-delta ${cls}">${val > 0 ? `+${val}` : val}</span>`;
    }

    function syncCopilotControlsUI() {
        const c = appState.copilot;
        if ($('cop-ws-url')) $('cop-ws-url').value = c.wsUrl;
        if ($('cop-mock-select')) $('cop-mock-select').value = c.mockScenario;

        document.querySelectorAll('[data-cop-spoiler]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.copSpoiler === c.spoilerMode);
        });
        document.querySelectorAll('[data-cop-routine]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.copRoutine === c.routineMode);
        });

        const focusSel = $('cop-build-focus');
        if (focusSel) focusSel.value = c.buildFocus || 'auto';

        const customBox = $('cop-custom-focus-box');
        if (customBox) customBox.style.display = c.buildFocus === 'custom' ? '' : 'none';
        const activeStats = Array.isArray(c.focusStats) ? c.focusStats : [];
        document.querySelectorAll('[data-cop-focus-stat]').forEach(btn => {
            btn.classList.toggle('active', activeStats.includes(Number(btn.dataset.copFocusStat)));
        });

        const box = $('cop-breeding-box');
        if (box) box.style.display = c.buildFocus === 'breeding' ? '' : 'none';

        if ($('cop-tgt-main') && c.breedingTarget?.childMain) {
            $('cop-tgt-main').value = c.breedingTarget.childMain;
            populateSubBreedSelect('cop-tgt', c.breedingTarget.childMain, c.breedingTarget.childSub || c.breedingTarget.childMain);
        }
        applySecondScreenMode(c.secondScreen);
    }

    function renderCopilotDashboard() {
        const dashEl = $('cop-dashboard');
        const c = appState.copilot;

        const ev = evaluateCopilot(c.snapshot, {
            spoilerMode: c.spoilerMode,
            goalMode: c.buildFocus === 'breeding' ? 'breeding' : 'competitive',
            routineMode: c.routineMode,
            buildFocus: c.buildFocus,
            focusStats: c.focusStats,
            breedingTarget: c.breedingTarget
        });
        c.lastEvaluation = ev;

        if (!ev.ready) {
            if (dashEl) dashEl.style.display = 'none';
            return;
        }

        if (dashEl) dashEl.style.display = '';
        trackStatDeltas(ev.monster);
        trackBioDeltas(ev.monster);

        renderHeroCommand(ev);
        renderMonsterCard(ev);
        renderAlignmentCard(ev);
        renderProjectionList(ev.projection, ev.spoilerMode);
        renderBagCard(ev.monster);
        renderTrainingProfileCard(ev);
        renderDetailsDrawer(ev);
        renderBioGuide(ev);
        renderSaveWatchPicker();
    }

    function renderHeroCommand(ev) {
        const hero = $('cop-hero-card');
        if (hero) hero.className = `cop-hero-card severity-${ev.severity}`;

        const badge = $('cop-hero-badge');
        if (badge) {
            const modeLabels = {
                recovery: 'RECUPERACAO URGENTE',
                freeze_ready: 'PRONTO PARA CONGELAR',
                maxed_out: 'ATRIBUTOS NO MAXIMO (999)',
                prime_push: 'MODO PRIME — MAXIMIZAR',
                train_hard: 'TREINO INTENSO SEGURO',
                train_light: 'TREINO LIMPO SEGURO',
                economy: 'ROTA ECONOMICA',
                errantry_window: 'JANELA DE ERRANTRY',
                decline: 'FASE DE DECLINIO'
            };
            const dotClass = ev.mode === 'recovery'
                ? 'is-critical'
                : ((ev.mode === 'prime_push' || ev.mode === 'maxed_out') ? 'is-prime' : (ev.mode === 'freeze_ready' ? 'is-freeze' : 'is-live'));
            badge.innerHTML = `<span class="live-pulse-dot ${dotClass}"></span><span>${escapeHTML(modeLabels[ev.mode] || 'RECOMENDACAO')}</span>`;
        }

        if ($('cop-hero-headline')) $('cop-hero-headline').textContent = ev.headline;
        if ($('cop-hero-reason')) $('cop-hero-reason').textContent = ev.reason;

        // Comando Unificado 1: Item
        const itemCard = $('cop-hero-item-card');
        if (itemCard) itemCard.classList.toggle('is-empty', ev.recommendation.itemId === 0);

        const itemIcoEl = $('cop-hero-item-ico');
        if (itemIcoEl && typeof GameIcons !== 'undefined') {
            itemIcoEl.innerHTML = GameIcons.item(ev.recommendation.itemId, 40);
        }
        if ($('cop-hero-item')) $('cop-hero-item').textContent = ev.recommendation.itemLabel;
        if ($('cop-hero-cost')) {
            const costEl = $('cop-hero-cost');
            if (ev.recommendation.itemId === 0) {
                costEl.textContent = ev.monster.itemUsed ? 'Ja usado (0G)' : 'Sem gasto (0G)';
                costEl.className = 'cop-duo-sub';
            } else if (ev.recommendation.itemOwned) {
                costEl.textContent = 'Na bolsa (0G)';
                costEl.className = 'cop-duo-sub is-owned';
            } else {
                costEl.textContent = `Comprar: ${ev.recommendation.itemCost || 0}G`;
                costEl.className = 'cop-duo-sub is-cost';
            }
        }

        // Comando Unificado 2: Drill / Acao
        const d = ev.recommendation.drill;
        const actKey = (ev.recommendation.actionType === 'rest' || ev.recommendation.actionType === 'freeze' || ev.recommendation.actionType === 'tournament')
            ? ev.recommendation.actionType
            : (d ? d.id : 'Shoot');

        const actIcoEl = $('cop-hero-action-ico');
        if (actIcoEl && typeof GameIcons !== 'undefined') {
            actIcoEl.innerHTML = GameIcons.action(actKey, 40);
        }
        if ($('cop-hero-action')) {
            if (ev.recommendation.actionType === 'rest') $('cop-hero-action').textContent = 'Rest (Descansar)';
            else if (ev.recommendation.actionType === 'freeze') $('cop-hero-action').textContent = 'Congelar (Freeze)';
            else if (ev.recommendation.actionType === 'tournament') $('cop-hero-action').textContent = 'Torneios / Hall of Fame';
            else if (d) $('cop-hero-action').textContent = `${d.name} (${d.type === 'hard' ? 'Hard' : 'Light'})`;
            else $('cop-hero-action').textContent = 'Treino Leve';
        }
        const tagsEl = $('cop-hero-action-tags');
        if (tagsEl) {
            if (d && (ev.recommendation.actionType === 'hard' || ev.recommendation.actionType === 'light')) {
                tagsEl.innerHTML = `
                    <span class="cop-tag-pos">+${escapeHTML(d.primaryAbbr)} (${escapeHTML(d.primaryGrade)})</span>
                    ${d.secondaryAbbr ? `<span class="cop-tag-sec">+${escapeHTML(d.secondaryAbbr)}</span>` : ''}
                    ${d.penaltyAbbr ? `<span class="cop-tag-neg">-${escapeHTML(d.penaltyAbbr)}</span>` : ''}
                `;
            } else if (ev.recommendation.actionType === 'rest') {
                tagsEl.innerHTML = '<span class="cop-tag-sec">Recupera Fadiga e Estresse</span>';
            } else if (ev.recommendation.actionType === 'freeze') {
                tagsEl.innerHTML = '<span class="cop-tag-sec">Preserva alinhamento 6/6</span>';
            } else if (ev.recommendation.actionType === 'tournament') {
                tagsEl.innerHTML = '<span class="cop-tag-sec">Todos os stats no teto 999!</span>';
            } else {
                tagsEl.innerHTML = '';
            }
        }

        const forecastEl = $('cop-hero-forecast');
        const forecastBoxEl = $('cop-hero-forecast-box');
        const f = ev.recommendation.forecast;
        if (forecastEl) {
            if (f && !f.isRecovery) {
                const pg = f.primaryGain;
                const gainTxt = pg.isCapped
                    ? `MAX 999 (${pg.statAbbr})`
                    : (pg.effectiveMin === pg.effectiveMax
                        ? `+${pg.effectiveMin} ${pg.statAbbr}`
                        : `+${pg.effectiveMin} a +${pg.effectiveMax} ${pg.statAbbr}`);
                const secTxt = f.secondaryGain && !f.secondaryGain.isCapped
                    ? ` · +${f.secondaryGain.effectiveMin}-${f.secondaryGain.effectiveMax} ${f.secondaryGain.statAbbr}`
                    : '';
                const penTxt = f.penaltyDrop
                    ? ` · -${f.penaltyDrop.min}-${f.penaltyDrop.max} ${f.penaltyDrop.statAbbr}`
                    : '';
                forecastEl.innerHTML = `
                    <span class="cop-gain-est-pill">Est.: ${escapeHTML(gainTxt)}${escapeHTML(secTxt)}${escapeHTML(penTxt)}</span>
                    <span class="cop-risk-pill is-${escapeHTML(f.riskLevel)}">Falha ~${f.failPct}%</span>
                    ${f.cheatPct > 0 ? `<span class="cop-risk-pill is-medium">Trapaca ~${f.cheatPct}%</span>` : ''}
                    <span class="cop-great-pill">Great ~${f.greatPct}%</span>
                    ${f.itemFailDelta <= -3 ? `<span class="cop-item-save-pill">Item reduz falha em ${Math.abs(f.itemFailDelta)}%</span>` : ''}
                `;
            } else if (f && f.isRecovery) {
                forecastEl.innerHTML = `
                    <span class="cop-gain-est-pill">Recuperacao segura</span>
                    <span class="cop-risk-pill is-low">Falha prox. treino: ${f.beforeFailPct}% -> ~${f.afterFailPct}%</span>
                `;
            } else {
                forecastEl.innerHTML = '';
            }
        }

        const coachBarEl = $('cop-coaching-bar');
        if (coachBarEl && ev.coaching) {
            const cal = ev.coaching.calendar;
            const food = ev.coaching.monthlyFood;
            const disc = ev.coaching.discipline;
            const formAct = ev.coaching.formAction;
            const foodBadge = food.isFeedWeek
                ? '<span class="cop-coach-today">HOJE</span>'
                : '';
            const foodCost = food.cost > 0 ? ` (${food.cost}G)` : ' (0G)';
            coachBarEl.style.display = '';
            coachBarEl.innerHTML = `
                <div class="cop-coach-pill ${food.isFeedWeek ? 'is-today' : 'is-info'}" title="Semana 1 de cada mes e dia de escolher comida mensal no rancho">
                    <span class="cop-coach-k">Mes / Comida</span>
                    <div class="cop-coach-v">
                        <strong>${escapeHTML(cal.label)}</strong> ${foodBadge}
                        <span>${escapeHTML(food.name)}${escapeHTML(foodCost)} · ${escapeHTML(food.reason)}</span>
                    </div>
                </div>
                <div class="cop-coach-pill is-${escapeHTML(disc.zone)}" title="Como reagir caso o monstro tente enganar, falhar ou fizer Great no treino">
                    <span class="cop-coach-k">Disciplina</span>
                    <div class="cop-coach-v">
                        <strong>${escapeHTML(disc.action)}</strong>
                        <span>${escapeHTML(disc.shortTag)}</span>
                    </div>
                </div>
                <div class="cop-coach-pill is-${escapeHTML(formAct.zone)}" title="Ajuste de peso (Forma) para manter o equilibrio em treino e arena">
                    <span class="cop-coach-k">Peso / Forma</span>
                    <div class="cop-coach-v">
                        <strong>${escapeHTML(formAct.action)}</strong>
                        <span>${escapeHTML(formAct.shortTag)}</span>
                    </div>
                </div>
            `;
        } else if (coachBarEl) {
            coachBarEl.style.display = 'none';
            coachBarEl.innerHTML = '';
        }

        if (forecastBoxEl) {
            const wasForecastOpen = forecastBoxEl.open;
            if (f && !f.isRecovery) {
                const reasonsHtml = (f.reasons || []).map(r => `
                    <span class="cop-factor-chip is-${escapeHTML(r.impact)}">
                        <strong>${escapeHTML(r.label)}:</strong> ${escapeHTML(r.detail)}
                    </span>
                `).join('');
                const tips = (f.tips || []).slice(0, 3);
                const tipsHtml = tips.length
                    ? tips.map(t => `<li>${escapeHTML(t)}</li>`).join('')
                    : '<li>Rotina atual ja esta otimizada para este estagio de vida.</li>';
                forecastBoxEl.style.display = '';
                forecastBoxEl.innerHTML = `
                    <summary>Detalhes da estimativa: por que e como melhorar (Great: +${f.primaryGain.greatMin} a +${f.primaryGain.greatMax} ${escapeHTML(f.primaryGain.statAbbr)})</summary>
                    <div class="cop-forecast-body">
                        <div class="cop-forecast-cols">
                            <div>
                                <div class="cop-forecast-col-title">Por que esta estimativa?</div>
                                <div class="cop-factor-chips">${reasonsHtml}</div>
                            </div>
                            <div>
                                <div class="cop-forecast-col-title">Como melhorar ainda mais:</div>
                                <ul class="cop-tips-list">${tipsHtml}</ul>
                            </div>
                        </div>
                    </div>
                `;
                forecastBoxEl.open = wasForecastOpen;
            } else if (f && f.isRecovery) {
                forecastBoxEl.style.display = '';
                forecastBoxEl.innerHTML = `
                    <summary>Por que descansar agora? (Falha cai de ${f.beforeFailPct}% para ~${f.afterFailPct}%)</summary>
                    <div class="cop-forecast-body">
                        <div class="cop-forecast-cols">
                            <div>
                                <div class="cop-forecast-col-title">Impacto do Rest</div>
                                <div class="cop-factor-chips">
                                    <span class="cop-factor-chip is-pos"><strong>Queda de risco:</strong> Em ${escapeHTML(f.drillName)}, a chance de falha cai de ${f.beforeFailPct}% para ~${f.afterFailPct}% na proxima semana.</span>
                                    <span class="cop-factor-chip is-neutral"><strong>Protecao de vida:</strong> Evita perda extra de semanas por fadiga e tensao acumuladas.</span>
                                </div>
                            </div>
                            <div>
                                <div class="cop-forecast-col-title">Proximo passo:</div>
                                <ul class="cop-tips-list">
                                    <li>Apos o Rest, retome treinos leves ou use Nuts Oil / Mint Leaf antes de voltar ao Hard Drill.</li>
                                </ul>
                            </div>
                        </div>
                    </div>
                `;
                forecastBoxEl.open = wasForecastOpen;
            } else {
                forecastBoxEl.style.display = 'none';
                forecastBoxEl.innerHTML = '';
                forecastBoxEl.open = false;
            }
        }

        // Faixa de Alertas Criticos (somente critical)
        const critBox = $('cop-critical-alerts');
        if (critBox) {
            const crits = (ev.alerts || []).filter(a => a.priority === 'critical');
            if (!crits.length) {
                critBox.style.display = 'none';
                critBox.innerHTML = '';
            } else {
                critBox.style.display = '';
                critBox.innerHTML = crits.map(a => `
                    <div class="cop-crit-pill level-${escapeHTML(a.level)}">
                        ${typeof GameIcons !== 'undefined' && a.itemId ? GameIcons.item(a.itemId, 24) : Icons.alertTriangle(16)}
                        <div><strong>${escapeHTML(a.title)}:</strong> <span>${escapeHTML(a.message)}</span></div>
                    </div>
                `).join('');
            }
        }
    }

    function renderLifeTimeline(m, showExact) {
        const phases = [
            { id: 'early', label: 'Inicio', active: m.lifeStage <= 2, passed: m.lifeStage > 2 },
            { id: 'pre', label: 'Pre-Prime', active: m.lifeStage === 3, passed: m.lifeStage > 3 },
            { id: 'prime', label: 'PRIME', active: m.lifeStage === 4, passed: m.lifeStage > 4, isPrime: true },
            { id: 'sub', label: 'Sub-Prime', active: m.lifeStage === 5, passed: m.lifeStage > 5 },
            { id: 'end', label: 'Declinio', active: m.lifeStage >= 6, passed: false }
        ];

        const stageMeta = calcLifeStageFromLifespan(m.lifespan, m.initialLifespan, m.lifeType);
        const lifeText = showExact
            ? `<span>${m.lifespan} / ${m.initialLifespan} sem · ${escapeHTML(m.lifeStageInfo.label)}${stageMeta.stage < 9 ? ` (~${stageMeta.weeksToNextStage}s p/ prox.)` : ''}</span>`
            : `<span>Idade: ${Math.floor(m.age / 48)}a ${Math.floor((m.age % 48) / 4)}m ${m.age % 4}s</span>`;

        return `
            <div class="cop-timeline-box">
                <div class="cop-timeline-head">
                    <span>Ciclo de Vida</span>
                    ${lifeText}
                </div>
                <div class="cop-timeline-steps">
                    ${phases.map(p => `
                        <div class="cop-tl-step ${p.active ? 'is-active' : ''} ${p.passed ? 'is-passed' : ''} ${p.isPrime ? 'is-prime' : ''}">
                            <span class="cop-tl-dot"></span>
                            <span class="cop-tl-lbl">${p.label}</span>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    function renderEnergyMeter(ev) {
        const met = ev.metrics;
        const vit = ev.vitality;
        const currLI = calcLifespanIndex(ev.monster.fatigue, ev.monster.stress).li;
        const nextLI = ev.afterOutcome ? ev.afterOutcome.li : currLI;
        const toPct = v => Math.max(2, Math.min(98, Math.round((v / 100) * 100)));
        const currPct = toPct(currLI);
        const nextPct = toPct(nextLI);

        const nextSafeText = nextLI < 70
            ? 'Continua na zona segura apos a acao'
            : 'Risco de queimar vida se nao descansar';

        const dFat = renderDeltaBadge(lastBioDeltas.fatigue, true);
        const dStr = renderDeltaBadge(lastBioDeltas.stress, true);

        const fatigueValText = met.visible && vit?.fatigue?.value !== null
            ? `${dFat}<strong>${vit.fatigue.value} -> ${vit.fatigue.afterValue}</strong>`
            : `${escapeHTML(vit?.fatigue?.label || 'Leve')}`;

        const stressValText = met.visible && vit?.stress?.value !== null
            ? `${dStr}<strong>${vit.stress.value} -> ${vit.stress.afterValue}</strong>`
            : `${escapeHTML(vit?.stress?.label || 'Calmo')}`;

        return `
            <div class="cop-vitality-box is-${escapeHTML(met.zone)}">
                <div class="cop-vitality-head">
                    <strong>${met.visible ? `Indice de Vida: ${currLI} -> ${nextLI} / 70` : escapeHTML(met.statusText)}</strong>
                    <span class="cop-vit-sub">${escapeHTML(met.visible ? met.zoneLabel : nextSafeText)}</span>
                </div>

                <div class="cop-zone-meter" title="Verde: seguro (<45) | Ambar: atencao (45-69) | Vermelho: perda de vida (70+)">
                    <div class="cop-zone-seg is-green" style="width:45%"></div>
                    <div class="cop-zone-seg is-amber" style="width:25%"></div>
                    <div class="cop-zone-seg is-red" style="width:30%"></div>
                    <div class="cop-marker-ghost" style="left:${nextPct}%" title="Previsao apos a acao recomendada"></div>
                    <div class="cop-marker-now is-${escapeHTML(met.zone)}" style="left:${currPct}%" title="Posicao atual"></div>
                </div>

                <div class="cop-zone-legend">
                    <span class="is-green">Seguro (&lt;45)</span>
                    <span class="is-amber">Atencao (45-69)</span>
                    <span class="is-red">Perde Vida (70+)</span>
                    <span class="cop-legend-dots"><i class="dot-now"></i>Atual <i class="dot-ghost"></i>Apos</span>
                </div>

                ${vit ? `
                    <div class="cop-submeters-grid">
                        <div class="cop-submeter-card is-${escapeHTML(vit.fatigue.zone)}" title="Fadiga acumulada por treinos e torneios (aliviada com Nuts Oil e Rest)">
                            <div class="cop-submeter-head">
                                <span class="cop-submeter-title">Fadiga</span>
                                <span class="cop-submeter-val">${fatigueValText}</span>
                            </div>
                            <div class="cop-submeter-bar">
                                <div class="cop-submeter-fill is-${escapeHTML(vit.fatigue.zone)}" style="width:${vit.fatigue.pct}%"></div>
                                <div class="cop-submeter-ghost" style="left:${vit.fatigue.afterPct}%" title="Previsao de fadiga apos a acao"></div>
                            </div>
                        </div>

                        <div class="cop-submeter-card is-${escapeHTML(vit.stress.zone)}" title="Estresse pesa 2x no Indice de Vida! Aliviado com Mint Leaf (-50%), Tablets e Gemini's Pot">
                            <div class="cop-submeter-head">
                                <span class="cop-submeter-title">Estresse <em class="cop-stress-weight-pill">2x vida</em></span>
                                <span class="cop-submeter-val">${stressValText}</span>
                            </div>
                            <div class="cop-submeter-bar">
                                <div class="cop-submeter-fill is-${escapeHTML(vit.stress.zone)}" style="width:${vit.stress.pct}%"></div>
                                <div class="cop-submeter-warn-mark" style="left:${vit.stress.warnMarkPct}%" title="Zona critica de estresse"></div>
                                <div class="cop-submeter-ghost" style="left:${vit.stress.afterPct}%" title="Previsao de estresse apos a acao"></div>
                            </div>
                        </div>
                    </div>
                ` : ''}

                ${met.visible ? `
                    <div class="cop-minmax-strip">
                        <span>Vida restante: <b>${met.lifespan} / ${met.initialLifespan} sem</b></span>
                        <span>Curva: <b>${escapeHTML(met.lifeType)}</b></span>
                    </div>
                ` : ''}
            </div>
        `;
    }

    function renderTrainingProfileCard(ev) {
        const container = $('cop-training-profile');
        if (!container) return;
        const prof = ev?.trainingProfile;
        if (!prof) {
            container.style.display = 'none';
            container.innerHTML = '';
            return;
        }
        container.style.display = '';
        const showExact = ev.spoilerMode === 'minmax';

        const activeStatView = (selectedProfileStat !== null && prof.statStageViews && prof.statStageViews[selectedProfileStat])
            ? prof.statStageViews[selectedProfileStat]
            : null;
        const lightColDrill = activeStatView ? activeStatView.lightDrill : prof.defaultPair?.lightDrill;
        const hardColDrill = activeStatView ? activeStatView.hardDrill : prof.defaultPair?.hardDrill;
        const stageRows = activeStatView ? activeStatView.rows : (prof.stageExamples || []);

        const skillsHtml = (prof.bestSkills || []).map((sk, idx) => {
            const isSelected = selectedProfileStat === sk.primaryIndex;
            const swimBadge = sk.swimBug ? '<span class="cop-tp-swim-tag">LIF->DEF</span>' : '';
            const penTxt = sk.penaltyAbbr ? `<span class="cop-tag-neg">-${escapeHTML(sk.penaltyAbbr)}</span>` : '';
            return `
                <button type="button" class="cop-tp-skill-chip ${idx === 0 ? 'is-top' : ''} ${isSelected ? 'is-selected' : ''} ${sk.isCapped ? 'is-capped' : ''}" data-cop-tp-stat="${sk.primaryIndex}" title="Clique para ver exemplos de ganho de ${escapeHTML(sk.primaryAbbr)} em cada estagio">
                    <div class="cop-tp-skill-left">
                        ${typeof GameIcons !== 'undefined' ? GameIcons.action(sk.drillId, 28) : ''}
                        <div class="cop-tp-skill-meta">
                            <div class="cop-tp-skill-name">
                                <strong>${escapeHTML(sk.name)}</strong>
                                <span class="cop-drill-type ${sk.type === 'hard' ? 'is-hard' : 'is-light'}">${sk.type === 'hard' ? 'Hard' : 'Light'}</span>
                            </div>
                            <div class="cop-tp-skill-sub">
                                <span>${escapeHTML(sk.primaryAbbr)} ${escapeHTML(sk.primaryGrade)} · ${escapeHTML(sk.primaryMultLabel)}</span>
                                ${penTxt}
                                ${swimBadge}
                            </div>
                        </div>
                    </div>
                    <div class="cop-tp-skill-gain">
                        <strong>${sk.isCapped ? '999' : escapeHTML(sk.currentRange)}</strong>
                        <span>Prime ${escapeHTML(sk.primeRange)}</span>
                    </div>
                </button>
            `;
        }).join('');

        const multsHtml = (prof.statMultipliers || []).map(st => {
            const tierCls = st.growthRate >= 4 ? 'is-high' : (st.growthRate <= 2 ? 'is-low' : 'is-mid');
            const isSelected = selectedProfileStat === st.statIndex;
            return `
                <button type="button" class="cop-tp-mult-chip ${tierCls} ${st.isCapped ? 'is-capped' : ''} ${isSelected ? 'is-selected' : ''}" data-cop-tp-stat="${st.statIndex}" title="Clique para ver os ganhos por estagio em ${escapeHTML(st.name)}">
                    <div class="cop-tp-mult-top">
                        <span class="cop-tp-mult-stat">${Icons.stat(st.statIndex, 14)} ${escapeHTML(st.abbr)}</span>
                        ${st.isCapped ? '<span class="cop-stat-max-pill">MAX</span>' : `<span class="cop-grade-tag ${tierCls}">${escapeHTML(st.grade)}</span>`}
                    </div>
                    <div class="cop-tp-mult-val">${escapeHTML(st.multLabel)}</div>
                </button>
            `;
        }).join('');

        const lightHeader = lightColDrill
            ? `Light: ${escapeHTML(lightColDrill.name)} (${escapeHTML(lightColDrill.primaryAbbr)} ${escapeHTML(lightColDrill.grade)})`
            : 'Light (-)';
        const hardHeader = hardColDrill
            ? `Hard: ${escapeHTML(hardColDrill.name)} (${hardColDrill.swimBug ? 'LIF->DEF' : escapeHTML(hardColDrill.primaryAbbr)} ${escapeHTML(hardColDrill.grade)})`
            : 'Hard (sem primario)';

        const rowsHtml = stageRows.map(r => {
            const rowCls = [
                r.isCurrent ? 'is-current' : '',
                r.isPassed ? 'is-passed' : '',
                r.isPrime ? 'is-prime-row' : ''
            ].filter(Boolean).join(' ');
            const weekRange = showExact ? `<span class="cop-stage-weeks">Sem ${r.startWeek}-${r.endWeek}</span>` : '';
            const nowPill = r.isCurrent ? '<span class="cop-stage-now-pill">ATUAL</span>' : '';
            return `
                <tr class="${rowCls}">
                    <td class="cop-st-col-name">
                        <div class="cop-stage-name-cell">
                            <strong>${escapeHTML(r.shortLabel)}</strong>
                            ${nowPill}
                            ${weekRange}
                        </div>
                    </td>
                    <td class="cop-st-col-mult">
                        <div class="cop-stage-mult-cell">
                            <span>${escapeHTML(r.multLabel)}</span>
                            <div class="cop-stage-mult-track"><div class="cop-stage-mult-fill" style="width:${r.efficiencyPct}%"></div></div>
                        </div>
                    </td>
                    <td class="cop-st-col-gain"><span class="cop-stage-gain-pill is-light">${escapeHTML(r.lightRange)}</span></td>
                    <td class="cop-st-col-gain"><span class="cop-stage-gain-pill ${r.hardRange === '-' ? 'is-none' : 'is-hard'}">${escapeHTML(r.hardRange)}</span></td>
                    <td class="cop-st-col-focus"><span class="cop-stage-focus-pill is-${escapeHTML(r.phase)}">${escapeHTML(r.focus)}</span></td>
                </tr>
            `;
        }).join('');

        const focusBadgeHtml = prof.focusId && prof.focusId !== 'auto'
            ? `<span class="cop-tp-badge">Foco: <strong>${escapeHTML(prof.focusLabel)}</strong></span>`
            : '';

        container.innerHTML = `
            <div class="cop-tp-head">
                <div class="cop-tp-title-wrap">
                    <span class="btn-icon">${Icons.zap(16)}</span>
                    <h3>Treino do Mob · ${escapeHTML(prof.variationName)}</h3>
                </div>
                <div class="cop-tp-badges">
                    ${focusBadgeHtml}
                    <span class="cop-tp-badge">Curva: <strong>${escapeHTML(prof.lifeTypeInfo.label)}</strong></span>
                    <span class="cop-tp-badge is-stage">Estagio: <strong>${escapeHTML(prof.currentStageLabel)} (${escapeHTML(prof.currentMultLabel)})</strong></span>
                </div>
            </div>

            <div class="cop-tp-top-grid">
                <div class="cop-tp-block">
                    <div class="cop-tp-subhead">
                        <span>Melhores Skills para Treinar</span>
                        <span class="cop-tp-hint">Clique p/ filtrar tabela</span>
                    </div>
                    <div class="cop-tp-skills-grid">${skillsHtml}</div>
                </div>

                <div class="cop-tp-block">
                    <div class="cop-tp-subhead">
                        <span>Multiplicadores (A = 2.0x .. E = 0.0x)</span>
                        <span class="cop-tp-hint">${selectedProfileStat !== null ? `<button type="button" class="cop-tp-reset-btn" data-cop-tp-reset="1">Voltar Auto</button>` : 'Base genetica'}</span>
                    </div>
                    <div class="cop-tp-mults-grid">${multsHtml}</div>
                </div>
            </div>

            <div class="cop-tp-table-block">
                <div class="cop-tp-subhead">
                    <span>Exemplos de Ganho por Estagio da Vida</span>
                    <span class="cop-tp-pair-tags">
                        <span class="cop-tp-pair-tag is-light">${lightHeader}</span>
                        <span class="cop-tp-pair-tag is-hard">${hardHeader}</span>
                    </span>
                </div>
                <div class="cop-stage-table-wrap">
                    <table class="cop-stage-table">
                        <thead>
                            <tr>
                                <th>Estagio</th>
                                <th>Mult.</th>
                                <th>Light</th>
                                <th>Hard</th>
                                <th>Foco</th>
                            </tr>
                        </thead>
                        <tbody>${rowsHtml}</tbody>
                    </table>
                </div>
            </div>
        `;
    }

    function renderConditionPanel(ev) {
        const cond = ev.condition;
        if (!cond) return '';
        const showExact = ev.spoilerMode === 'minmax';
        const dLoy = renderDeltaBadge(lastBioDeltas.loyalty);
        const dSpoil = renderDeltaBadge(lastBioDeltas.spoil, true);
        const dFear = renderDeltaBadge(lastBioDeltas.fear, true);
        const dForm = renderDeltaBadge(lastBioDeltas.form, true);

        const loyalFoot = cond.loyalty >= 90 ? '90+ OK (0% trapaca)' : `Meta 90+ (-${cond.toZeroCheat})`;
        const splitMain = showExact
            ? `${dSpoil}${cond.spoil} / ${cond.fear}${dFear}`
            : `${escapeHTML(cond.spoilLevel)} / ${escapeHTML(cond.fearLevel)}`;
        const formShort = cond.form.label.split(' (')[0];
        const formValTxt = showExact && cond.form.value !== null
            ? `${cond.form.value > 0 ? `+${cond.form.value}` : cond.form.value}`
            : '';

        const cal = ev.coaching?.calendar;
        const disc = ev.coaching?.discipline;
        const food = ev.coaching?.monthlyFood;
        const formAct = ev.coaching?.formAction;
        const weekSub = food?.isFeedWeek
            ? `Dia de Comida: ${food.name}`
            : (formAct ? formAct.shortTag : '');

        return `
            <div class="cop-bio-section">
                <div class="cop-bio-head">
                    <span>Status Fixo (Disciplina &amp; Peso)</span>
                    <button type="button" class="cop-bio-help-btn" id="cop-open-bio-guide">? Guia de impactos</button>
                </div>
                <div class="cop-hud-grid">
                    <div class="cop-hud-tile is-${escapeHTML(cond.loyaltyInfo.zone)}" title="${escapeHTML(cond.loyaltyInfo.impact)}">
                        <div class="cop-hud-top">
                            <span class="cop-hud-k">Lealdade</span>
                            <span class="cop-hud-v">${dLoy}<strong>${cond.loyalty}/100</strong></span>
                        </div>
                        <div class="cop-loyal-track">
                            <div class="cop-loyal-fill is-${escapeHTML(cond.loyaltyInfo.zone)}" style="width:${cond.loyalty}%"></div>
                            <div class="cop-loyal-mark" style="left:90%" title="Meta 90+"></div>
                        </div>
                        <div class="cop-hud-foot">
                            <span>${escapeHTML(cond.loyaltyInfo.label)}</span>
                            <span>${escapeHTML(loyalFoot)}</span>
                        </div>
                    </div>

                    <div class="cop-hud-tile is-${escapeHTML(cond.style.zone)}" title="${escapeHTML(cond.balanceHint)}">
                        <div class="cop-hud-top">
                            <span class="cop-hud-k">Spoil / Fear</span>
                            <span class="cop-hud-v"><strong>${splitMain}</strong></span>
                        </div>
                        <div class="cop-split-bar">
                            <div class="cop-split-spoil" style="width:${cond.spoilSharePct}%"></div>
                            <div class="cop-split-fear" style="width:${100 - cond.spoilSharePct}%"></div>
                        </div>
                        <div class="cop-hud-foot">
                            <span class="cop-hud-dots"><i class="dot-spoil"></i>Spoil <i class="dot-fear"></i>Fear</span>
                            <span class="cop-bio-pill is-${escapeHTML(cond.style.zone)}">${escapeHTML(cond.style.label.split(' (')[0])}</span>
                        </div>
                    </div>

                    <div class="cop-hud-tile is-${escapeHTML(cond.form.zone)}" title="${escapeHTML(cond.form.impact)}">
                        <div class="cop-hud-top">
                            <span class="cop-hud-k">Peso (Forma)</span>
                            <span class="cop-hud-v">${dForm}<strong>${escapeHTML(formShort)}${formValTxt ? ` (${formValTxt})` : ''}</strong></span>
                        </div>
                        <div class="cop-form-meter">
                            <div class="cop-form-zone-ideal"></div>
                            <div class="cop-form-marker is-${escapeHTML(cond.form.zone)}" style="left:${cond.form.pct}%"></div>
                        </div>
                        <div class="cop-hud-foot">
                            <span>Magro</span>
                            <span>Ideal</span>
                            <span>Pesado</span>
                        </div>
                    </div>

                    <div class="cop-hud-tile is-${escapeHTML(disc ? disc.zone : 'info')}" title="${escapeHTML(disc ? disc.action : '')}">
                        <div class="cop-hud-top">
                            <span class="cop-hud-k">Mes / Foco</span>
                            <span class="cop-hud-v"><strong>${escapeHTML(cal ? cal.label : '-')}</strong></span>
                        </div>
                        <div class="cop-hud-focus-line">
                            <span class="cop-bio-pill is-${escapeHTML(disc ? disc.zone : 'good')}">${escapeHTML(disc ? disc.shortTag : '-')}</span>
                            ${food?.isFeedWeek ? '<span class="cop-coach-today">COMIDA</span>' : ''}
                        </div>
                        <div class="cop-hud-foot">
                            <span>${escapeHTML(weekSub)}</span>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    function renderMonsterCard(ev) {
        const container = $('cop-monster-card');
        if (!container) return;
        const m = ev.monster;
        const isPrime = m.lifeStage === 4 || m.lifeStage === 5;
        const modeClass = ev.mode === 'recovery'
            ? 'is-recovery-mode'
            : (ev.mode === 'freeze_ready' ? 'is-freeze-mode' : (isPrime ? 'is-prime-mode' : ''));

        const cardImg = getMonsterCardPath(m.main);
        const subBadge = m.isRareSub
            ? '<span class="cop-card-sub rare">???</span>'
            : (m.sub && m.sub !== m.main && MONSTER_DATA[m.sub]
                ? `<img class="cop-card-sub-img" src="${escapeHTML(getMonsterSpritePath(m.sub))}" alt="${escapeHTML(m.sub)}" title="Sub-raca: ${escapeHTML(m.sub)}">`
                : '');

        const modePill = ev.mode === 'recovery'
            ? '<span class="cop-mode-badge is-crit"><span class="live-pulse-dot is-critical"></span>FADIGA CRITICA</span>'
            : (m.lifeStage === 4
                ? '<span class="cop-mode-badge is-prime"><span class="live-pulse-dot is-prime"></span>PRIME ATIVO</span>'
                : (m.lifeStage === 5
                    ? '<span class="cop-mode-badge is-prime"><span class="live-pulse-dot is-prime"></span>SUB-PRIME</span>'
                    : (ev.mode === 'freeze_ready'
                        ? '<span class="cop-mode-badge is-freeze"><span class="live-pulse-dot is-freeze"></span>CONGELAR 6/6</span>'
                        : `<span class="cop-mode-badge">${escapeHTML(m.lifeStageInfo.label.toUpperCase())}</span>`)));

        const recDrill = ev.recommendation.drill;
        const statsHtml = STAT_ABBR.map((ab, i) => {
            const val = m.stats[i];
            const isCapped = val >= 999;
            const pct = Math.min(100, Math.round((val / 999) * 100));
            const gr = m.growthRates[i];
            const grade = GAIN_TO_GRADE[gr] || 'C';
            const gradeTier = gr >= 4 ? 'is-high' : (gr <= 2 ? 'is-low' : 'is-mid');
            const delta = lastStatDeltas[i] || 0;
            const deltaHtml = delta !== 0
                ? `<span class="cop-stat-delta ${delta > 0 ? 'is-up' : 'is-down'}">${delta > 0 ? `+${delta}` : delta}</span>`
                : '';

            let impactClass = isCapped ? 'is-capped' : '';
            let impactTag = isCapped ? '<span class="cop-stat-max-pill">MAX</span>' : '';
            if (!isCapped && recDrill && (ev.recommendation.actionType === 'hard' || ev.recommendation.actionType === 'light')) {
                if (recDrill.primary === i) { impactClass = 'is-boost'; impactTag = '<span class="cop-stat-impact is-pos">+</span>'; }
                else if (recDrill.secondary === i) { impactClass = 'is-sec-boost'; impactTag = '<span class="cop-stat-impact is-sec">+</span>'; }
                else if (recDrill.penalty === i) { impactClass = 'is-drop'; impactTag = '<span class="cop-stat-impact is-neg">-</span>'; }
            }

            return `
                <div class="cop-stat-bar-card ${impactClass}">
                    <div class="cop-stat-bar-head">
                        <span class="cop-stat-name">${Icons.stat(i, 14)} ${ab} <em class="cop-grade-tag ${gradeTier}">${grade}</em>${impactTag}</span>
                        <span class="cop-stat-num">${deltaHtml}<strong>${val}</strong></span>
                    </div>
                    <div class="cop-stat-track">
                        <div class="cop-stat-fill" style="width:${pct}%; background:${STAT_COLORS[i]};"></div>
                    </div>
                </div>
            `;
        }).join('');

        const unlockSyncBtn = m.unlockedBreeds && m.unlockedBreeds.length
            ? `<button type="button" class="btn btn-accent-ghost btn-xs" id="cop-sync-unlocks">${Icons.unlock(13)}<span>Sincronizar ${m.unlockedBreeds.length} Raças</span></button>`
            : '';

        container.className = `panel cop-monster-panel ${modeClass}`;
        container.innerHTML = `
            <div class="cop-mon-banner">
                <div class="cop-card-frame ${isPrime ? 'is-prime' : ''}">
                    <img class="cop-official-card" src="${escapeHTML(cardImg)}" alt="${escapeHTML(m.main)}">
                    ${subBadge}
                </div>
                <div class="cop-mon-head-info">
                    <div class="cop-mon-title-row">
                        <h3>${escapeHTML(m.name)}</h3>
                        ${modePill}
                        <span class="cop-rank-pill">Rank ${escapeHTML(m.rankLabel)}</span>
                    </div>
                    <div class="cop-mon-var">${escapeHTML(formatVariationLabel(m.main, m.sub))}</div>
                    <div class="cop-mon-gold">Ouro: <strong>${m.money.toLocaleString('pt-BR')}G</strong></div>
                    ${renderLifeTimeline(m, ev.metrics.visible)}
                </div>
            </div>

            ${renderEnergyMeter(ev)}

            ${renderConditionPanel(ev)}

            <div class="cop-stats-bars-grid">${statsHtml}</div>

            <div class="cop-mon-actions">
                <button type="button" class="btn btn-ghost btn-xs" id="cop-send-p1">${Icons.arrowRight(13)}<span>Pai 1</span></button>
                <button type="button" class="btn btn-ghost btn-xs" id="cop-send-exp">${Icons.compass(13)}<span>Explorar</span></button>
                <button type="button" class="btn btn-ghost btn-xs" id="cop-save-freezer">${Icons.snowflake(13)}<span>Geladeira</span></button>
                ${unlockSyncBtn}
            </div>
        `;
    }

    function renderProjectionList(projection, spoilerMode) {
        const el = $('cop-projection-list');
        if (!el) return;
        const zoneLabels = {
            safe: 'Seguro',
            caution: 'Atencao',
            danger: 'No Limite',
            critical: 'Perde Vida'
        };
        el.innerHTML = (projection || []).map(step => {
            const itemIco = typeof GameIcons !== 'undefined' ? GameIcons.item(step.itemId, 24) : '';
            const actIco = typeof GameIcons !== 'undefined' ? GameIcons.action(step.drillId, 24) : '';
            const estPart = step.gainSummary
                ? `<span class="cop-proj-est">${escapeHTML(step.gainSummary)}${step.failPct !== null && step.failPct !== undefined ? ` · Falha ~${step.failPct}%` : ''}</span>`
                : '';
            const zoneText = spoilerMode === 'minmax' && step.afterLI !== null
                ? `LI ${step.afterLI}`
                : (zoneLabels[step.afterZone] || 'Atencao');
            return `
                <div class="cop-proj-row">
                    <div class="cop-proj-week">${escapeHTML(step.title)}</div>
                    <div class="cop-proj-icons">${itemIco}<span class="cop-proj-arrow">${Icons.arrowRight(12)}</span>${actIco}</div>
                    <div class="cop-proj-body">
                        <strong>${escapeHTML(step.actionLabel)}</strong>
                        <span>${escapeHTML(step.itemLabel)}</span>
                        ${estPart}
                    </div>
                    <div class="cop-proj-zone is-${escapeHTML(step.afterZone)}">
                        ${escapeHTML(zoneText)}
                    </div>
                </div>
            `;
        }).join('');
    }

    function renderBagCard(m) {
        const card = $('cop-bag-card');
        if (!card) return;

        const goldStatus = m.usedPeachGold ? 'Ja usado' : (m.invIds.has(26) ? 'Na bolsa!' : 'Disponivel');
        const silverStatus = m.usedPeachSilver ? 'Ja usado' : (m.invIds.has(27) ? 'Na bolsa!' : 'Disponivel');

        const keyIds = [23, 18, 7, 8, 9];
        const ownedCounts = new Map();
        (m.inventory || []).forEach(it => {
            const id = Number(it?.id ?? it);
            if (keyIds.includes(id)) ownedCounts.set(id, (ownedCounts.get(id) || 0) + 1);
        });

        const bagChips = Array.from(ownedCounts.entries()).map(([id, qty]) => {
            const name = ITEM_CATALOG[id]?.label || `Item #${id}`;
            return `
                <div class="cop-bag-chip">
                    ${typeof GameIcons !== 'undefined' ? GameIcons.item(id, 24) : ''}
                    <span>${escapeHTML(name)}${qty > 1 ? ` x${qty}` : ''}</span>
                </div>
            `;
        }).join('');

        const emptyBagText = m.inventoryKnown === false
            ? 'Bolsa nao disponivel no modo Save (use Ao Vivo para ler itens).'
            : 'Nenhum item semanal (Nuts Oil ou Mint Leaf) na bolsa.';

        card.innerHTML = `
            <div class="cop-section-title">
                <span class="btn-icon">${Icons.sparkles(15)}</span>
                <span>Pessegos &amp; Itens-Chave na Bolsa</span>
            </div>
            <div class="cop-peaches-row">
                <div class="cop-peach-pill ${m.usedPeachGold ? 'is-used' : (m.invIds.has(26) ? 'is-ready' : '')}">
                    ${typeof GameIcons !== 'undefined' ? GameIcons.item(26, 26) : ''}
                    <div><strong>Golden Peach</strong><span>${goldStatus}</span></div>
                </div>
                <div class="cop-peach-pill ${m.usedPeachSilver ? 'is-used' : (m.invIds.has(27) ? 'is-ready' : '')}">
                    ${typeof GameIcons !== 'undefined' ? GameIcons.item(27, 26) : ''}
                    <div><strong>Silver Peach</strong><span>${silverStatus}</span></div>
                </div>
            </div>
            <div class="cop-bag-chips">
                ${bagChips || `<span class="cop-bag-empty">${escapeHTML(emptyBagText)}</span>`}
            </div>
        `;
    }

    function renderAlignmentCard(ev) {
        const card = $('cop-alignment-card');
        if (!card) return;
        if (ev.goalMode !== 'breeding' || !ev.alignment) {
            card.style.display = 'none';
            return;
        }
        card.style.display = '';
        const al = ev.alignment;
        const pct = Math.round((al.matches / 6) * 100);
        const neededTxt = al.neededStats.length
            ? `Subir agora: ${al.neededStats.slice(0, 2).map(n => `${n.abbr} (#${n.currentRank} -> #${n.targetRank})`).join(', ')}`
            : 'Alinhamento 6/6 completo — pode congelar!';

        card.innerHTML = `
            <div class="cop-card-subhead">
                <div class="cop-align-head">
                    ${renderMonsterAvatar(al.childMain, al.childSub, 'xs')}
                    <div>
                        <strong>Alvo: ${escapeHTML(formatVariationLabel(al.childMain, al.childSub))}</strong>
                        <div class="cop-align-tip">${escapeHTML(neededTxt)}</div>
                    </div>
                </div>
                <span class="cop-match-pill">${al.matches}/6</span>
            </div>
            <div class="cop-li-track"><div class="cop-li-fill" style="width:${pct}%"></div></div>
            <div class="cop-order-compare">
                <div><span>Atual:</span> <code>${al.currentOrder.join(' > ')}</code></div>
                <div><span>Alvo:</span> <code>${al.targetOrder.join(' > ')}</code></div>
            </div>
        `;
    }

    function renderDetailsDrawer(ev) {
        const secondaryAlerts = (ev.alerts || []).filter(a => a.priority !== 'critical');
        const sumEl = $('cop-details-summary');
        if (sumEl) {
            const countTxt = secondaryAlerts.length ? ` (${secondaryAlerts.length} nota${secondaryAlerts.length > 1 ? 's' : ''})` : '';
            sumEl.textContent = `Comparar todos os 10 treinos: Ganhos estimados, % de falha, Gostos e Notas${countTxt}`;
        }

        const drillsEl = $('cop-drills-list');
        if (drillsEl) {
            const openDrillIds = new Set(
                Array.from(drillsEl.querySelectorAll('.cop-drill-card[open]'))
                    .map(el => el.dataset.drillId)
                    .filter(Boolean)
            );
            drillsEl.innerHTML = (ev.rankedDrills || []).map((d, idx) => {
                const f = d.forecast;
                const gainTxt = f
                    ? (f.primaryGain.isCapped
                        ? `MAX 999 ${d.primaryAbbr}`
                        : (f.primaryGain.effectiveMin === f.primaryGain.effectiveMax
                            ? `+${f.primaryGain.effectiveMin} ${d.primaryAbbr} (${d.primaryGrade})`
                            : `+${f.primaryGain.effectiveMin}-${f.primaryGain.effectiveMax} ${d.primaryAbbr} (${d.primaryGrade})`))
                    : `+${d.primaryAbbr} (${d.primaryGrade})`;
                const secTxt = f?.secondaryGain && !f.secondaryGain.isCapped
                    ? `<span class="cop-gain-sec">+${f.secondaryGain.effectiveMin}-${f.secondaryGain.effectiveMax} ${f.secondaryGain.statAbbr}</span>`
                    : (d.secondaryAbbr ? `<span class="cop-gain-sec">+${escapeHTML(d.secondaryAbbr)}</span>` : '');
                const penTxt = f?.penaltyDrop
                    ? `<span class="cop-gain-neg">-${f.penaltyDrop.min}-${f.penaltyDrop.max} ${f.penaltyDrop.statAbbr}</span>`
                    : (d.penaltyAbbr ? `<span class="cop-gain-neg">-${escapeHTML(d.penaltyAbbr)}</span>` : '');
                const riskHtml = f
                    ? `<span class="cop-risk-pill is-${escapeHTML(f.riskLevel)}">Falha ${f.failPct}%</span>${f.cheatPct > 0 ? `<span class="cop-risk-pill is-medium">+${f.cheatPct}% trap.</span>` : ''}<span class="cop-great-pill">Great ${f.greatPct}%</span>`
                    : '';
                const reasonsHtml = f
                    ? (f.reasons || []).map(r => `<span class="cop-factor-chip is-${escapeHTML(r.impact)}"><strong>${escapeHTML(r.label)}:</strong> ${escapeHTML(r.detail)}</span>`).join('')
                    : '';
                const tipsHtml = f && f.tips && f.tips.length
                    ? f.tips.map(t => `<li>${escapeHTML(t)}</li>`).join('')
                    : '<li>Treino equilibrado para o estado atual.</li>';
                const openAttr = openDrillIds.has(d.id) ? ' open' : '';

                return `
                    <details class="cop-drill-card ${idx === 0 && !d.isCapped ? 'is-top' : ''} ${d.isCapped ? 'is-capped' : ''}" data-drill-id="${escapeHTML(d.id)}"${openAttr}>
                        <summary class="cop-drill-summary">
                            <div class="cop-drill-name">
                                ${typeof GameIcons !== 'undefined' ? GameIcons.action(d.id, 24) : ''}
                                <strong>${escapeHTML(d.name)}</strong>
                                <span class="cop-drill-type ${d.type === 'hard' ? 'is-hard' : 'is-light'}">${d.type === 'hard' ? 'Hard' : 'Light'}</span>
                                ${d.isCapped ? '<span class="cop-stat-max-pill">999 MAX</span>' : ''}
                            </div>
                            <div class="cop-drill-right">
                                <div class="cop-drill-gains">
                                    <span class="cop-gain-pos">${escapeHTML(gainTxt)}</span>
                                    ${secTxt}
                                    ${penTxt}
                                </div>
                                <div class="cop-drill-risks">${riskHtml}</div>
                            </div>
                        </summary>
                        ${f ? `
                            <div class="cop-drill-body">
                                <div class="cop-drill-great-line">
                                    Great Success: <strong>+${f.primaryGain.greatMin}-${f.primaryGain.greatMax} ${escapeHTML(f.primaryGain.statAbbr)}</strong>
                                    ${f.itemFailDelta <= -3 ? ` · <span class="cop-item-save-pill">Item reduz falha em ${Math.abs(f.itemFailDelta)}%</span>` : ''}
                                </div>
                                <div class="cop-factor-chips">${reasonsHtml}</div>
                                <ul class="cop-tips-list">${tipsHtml}</ul>
                            </div>
                        ` : ''}
                    </details>
                `;
            }).join('');
        }

        const alertsEl = $('cop-alerts-list');
        if (alertsEl) {
            if (!secondaryAlerts.length) {
                alertsEl.innerHTML = '<div class="cop-alert-empty">Nenhuma nota secundaria pendente.</div>';
            } else {
                alertsEl.innerHTML = secondaryAlerts.map(a => `
                    <div class="cop-alert-item level-${escapeHTML(a.level)}">
                        <span class="cop-alert-ico">${Icons.info(15)}</span>
                        <div>
                            <strong>${escapeHTML(a.title)}</strong>
                            <p>${escapeHTML(a.message)}</p>
                        </div>
                    </div>
                `).join('');
            }
        }

        const metaEl = $('cop-extra-meta');
        if (metaEl) {
            const met = ev.metrics;
            if (met.visible) {
                metaEl.innerHTML = `
                    <div class="cop-minmax-grid">
                        <span>Estagio: <b>${escapeHTML(met.lifeStage)}</b></span>
                        <span>Curva: <b>${escapeHTML(met.lifeType)}</b></span>
                        <span>Progresso vida: <b>${met.lifeProgressPct}%</b></span>
                        <span>Natureza: <b>${ev.monster.natureMod}</b></span>
                        <span>Gosta: <b>${escapeHTML(met.itemLike)}</b></span>
                        <span>Odeia: <b>${escapeHTML(met.itemDislike)}</b></span>
                    </div>
                `;
            } else {
                metaEl.innerHTML = '<div class="cop-alert-empty">Ative o modo Min-Max na barra superior para ver valores internos exatos de Spoil, Fear, Forma e Gostos.</div>';
            }
        }
    }

    function renderBioGuide(ev) {
        const body = $('cop-bio-guide-body');
        if (!body || !ev?.condition) return;
        const currentStyleKey = ev.condition.style?.key || 'even';
        const styles = [
            { key: 'spartan', name: 'Espartano', range: 'Fear muito maior' },
            { key: 'strict', name: 'Rigido', range: 'Mais Fear' },
            { key: 'even', name: 'Equilibrado', range: 'Centro ideal' },
            { key: 'soft', name: 'Brando', range: 'Mais Spoil' },
            { key: 'doting', name: 'Mimado', range: 'Spoil muito maior' }
        ];

        body.innerHTML = `
            <div class="cop-style-strip">
                ${styles.map(st => `
                    <div class="cop-style-step ${st.key === currentStyleKey ? 'is-current' : ''}">
                        <strong>${escapeHTML(st.name)}</strong>
                        <span>${escapeHTML(st.range)}</span>
                    </div>
                `).join('')}
            </div>
            <div class="cop-bio-guide-grid">
                <div class="cop-bio-guide-card">
                    <h4>Lealdade (0 a 100)</h4>
                    <p><strong>De onde vem:</strong> media inteira entre Spoil e Fear — <code>floor((Spoil + Fear) / 2)</code>.</p>
                    <p><strong>Impacto:</strong> em <strong>75+</strong> da bonus no ganho de treino e mais Great Success; em <strong>90+</strong> zera completamente a chance de trapaca; Lealdade baixa aumenta falhas e confusao na arena.</p>
                </div>
                <div class="cop-bio-guide-card">
                    <h4>Spoil / Mimo (0 a 100)</h4>
                    <p><strong>De onde vem:</strong> dar itens semanais, descansar (Rest), elogiar (Praise) e comidas favoritas.</p>
                    <p><strong>Impacto:</strong> compoe metade da Lealdade e alivia estresse/risco de fuga; porem, se ficar muito acima do Fear, puxa o estilo para <em>Brando/Mimado</em> e aumenta trapacas no treino.</p>
                </div>
                <div class="cop-bio-guide-card">
                    <h4>Fear / Respeito (0 a 100)</h4>
                    <p><strong>De onde vem:</strong> dar bronca (Scold) quando falha ou engana, Hard Drills e Errantries.</p>
                    <p><strong>Impacto:</strong> compoe a outra metade da Lealdade e corta tentativas de trapaca; porem, acima de <strong>80</strong> cria risco de o monstro fugir do rancho.</p>
                </div>
                <div class="cop-bio-guide-card">
                    <h4>Forma / Peso (-100 a +100)</h4>
                    <p><strong>De onde vem:</strong> treinos pesados/leves emagrecem (<code>-</code>); Rest, comida mensal e doces/Cup Jelly engordam (<code>+</code>).</p>
                    <p><strong>Impacto:</strong> <strong>Magro</strong> da mais Evasao e menos Defesa; <strong>Normal (-19 a +19)</strong> e o equilibrio ideal; <strong>Pesado</strong> da mais Defesa e menos Evasao; extremos (<code>&lt;= -30</code> ou <code>&gt;= +35</code>) adicionam <strong>+4% de falha</strong> no treino.</p>
                </div>
            </div>
        `;
    }

    function renderSaveWatchPicker() {
        const box = $('cop-save-watch-monsters');
        if (!box) return;
        const list = appState.copilot.saveWatchMonsters || [];
        if (list.length <= 1) {
            box.style.display = 'none';
            box.innerHTML = '';
            return;
        }
        box.style.display = '';
        box.innerHTML = `
            <div class="cop-card-subhead">
                <strong>Monstros no Save (${list.length})</strong>
                <button type="button" class="btn btn-accent-ghost btn-xs" id="cop-import-save-freezer">${Icons.layers(13)}<span>Importar Todos p/ Geladeira</span></button>
            </div>
            <div class="cop-save-pills">
                ${list.map((m, idx) => `
                    <button type="button" class="chip-btn ${appState.copilot.snapshot?.monster?.name === m.name ? 'active' : ''}" data-cop-pick-save="${idx}">
                        ${escapeHTML(m.name)} (${escapeHTML(m.main)})
                    </button>
                `).join('')}
            </div>
        `;
    }

    function bindCopilotEvents() {
        $('cop-btn-connect-ws')?.addEventListener('click', () => connectWebSocket(false));
        $('cop-btn-disconnect')?.addEventListener('click', () => disconnectAll(false));
        $('cop-btn-watch-folder')?.addEventListener('click', startSaveFolderWatch);

        $('cop-save-file-input')?.addEventListener('change', e => {
            if (e.target.files.length) handleSingleSaveFileForCopilot(e.target.files[0]);
            e.target.value = '';
        });

        $('cop-btn-second-screen')?.addEventListener('click', () => {
            applySecondScreenMode(!appState.copilot.secondScreen);
        });

        $('cop-btn-load-mock')?.addEventListener('click', () => {
            const sel = $('cop-mock-select')?.value || 'prime_healthy';
            loadDemoScenario(sel);
        });

        $('cop-mock-select')?.addEventListener('change', e => {
            appState.copilot.mockScenario = e.target.value;
            persistCopilotPrefs();
        });

        $('cop-btn-mock-step')?.addEventListener('click', () => advanceDemoStep(1));
        $('cop-btn-mock-step-4')?.addEventListener('click', () => advanceDemoStep(4));

        $('cop-spoiler-control')?.addEventListener('click', e => {
            const btn = e.target.closest('[data-cop-spoiler]');
            if (!btn) return;
            appState.copilot.spoilerMode = btn.dataset.copSpoiler;
            persistCopilotPrefs();
            syncCopilotControlsUI();
            renderCopilotDashboard();
        });

        $('cop-routine-control')?.addEventListener('click', e => {
            const btn = e.target.closest('[data-cop-routine]');
            if (!btn) return;
            appState.copilot.routineMode = btn.dataset.copRoutine;
            persistCopilotPrefs();
            syncCopilotControlsUI();
            renderCopilotDashboard();
        });

        $('cop-build-focus')?.addEventListener('change', e => {
            const focus = e.target.value || 'auto';
            appState.copilot.buildFocus = focus;
            appState.copilot.goalMode = focus === 'breeding' ? 'breeding' : 'competitive';
            persistCopilotPrefs();
            syncCopilotControlsUI();
            renderCopilotDashboard();
        });

        $('cop-custom-focus-box')?.addEventListener('click', e => {
            const btn = e.target.closest('[data-cop-focus-stat]');
            if (!btn) return;
            const idx = Number(btn.dataset.copFocusStat);
            if (!Number.isInteger(idx) || idx < 0 || idx > 5) return;
            const current = Array.isArray(appState.copilot.focusStats) ? appState.copilot.focusStats.slice() : [];
            const pos = current.indexOf(idx);
            if (pos >= 0) {
                current.splice(pos, 1);
            } else {
                current.push(idx);
                if (current.length > 2) current.shift();
            }
            appState.copilot.focusStats = current;
            persistCopilotPrefs();
            syncCopilotControlsUI();
            renderCopilotDashboard();
        });

        $('cop-tgt-main')?.addEventListener('change', e => {
            const main = e.target.value;
            populateSubBreedSelect('cop-tgt', main, main);
            appState.copilot.breedingTarget = {
                childMain: main,
                childSub: $('cop-tgt-sub')?.value || main
            };
            persistCopilotPrefs();
            renderCopilotDashboard();
        });

        $('cop-tgt-sub')?.addEventListener('change', e => {
            appState.copilot.breedingTarget = {
                childMain: $('cop-tgt-main')?.value || 'Tiger',
                childSub: e.target.value || $('cop-tgt-main')?.value || 'Tiger'
            };
            persistCopilotPrefs();
            renderCopilotDashboard();
        });

        $('cop-live-shell')?.addEventListener('click', e => {
            if (e.target.closest('#cop-open-bio-guide')) {
                const guide = $('cop-bio-guide');
                if (guide) {
                    guide.open = true;
                    guide.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
                return;
            }

            const tpStatBtn = e.target.closest('[data-cop-tp-stat]');
            if (tpStatBtn) {
                const idx = parseInt(tpStatBtn.dataset.copTpStat, 10);
                if (Number.isInteger(idx) && idx >= 0 && idx <= 5) {
                    selectedProfileStat = (selectedProfileStat === idx) ? null : idx;
                    if (appState.copilot.lastEvaluation) {
                        renderTrainingProfileCard(appState.copilot.lastEvaluation);
                    }
                }
                return;
            }

            if (e.target.closest('[data-cop-tp-reset]')) {
                selectedProfileStat = null;
                if (appState.copilot.lastEvaluation) {
                    renderTrainingProfileCard(appState.copilot.lastEvaluation);
                }
                return;
            }

            const m = appState.copilot.lastEvaluation?.monster;
            if (!m) return;

            if (e.target.closest('#cop-send-p1')) {
                UI.writeParent('1', { name: m.name, main: m.main, sub: m.sub, stats: m.stats }, true);
                UI.updateLivePreview();
                UI.persistCurrentState();
                UI.switchTab('calculator');
                showToast(`"${m.name}" carregado como Pai 1!`, 'success');
                return;
            }
            if (e.target.closest('#cop-send-exp')) {
                UI.writeMonsterForm('exp', { name: m.name, main: m.main, sub: m.sub, stats: m.stats }, true);
                UI.persistCurrentState();
                UI.switchTab('explorer');
                UI.runExplorerUI();
                showToast(`"${m.name}" aberto no Explorador!`, 'success');
                return;
            }
            if (e.target.closest('#cop-save-freezer')) {
                const saved = saveToFreezer({ name: m.name, main: m.main, sub: m.sub, stats: m.stats });
                if (saved) {
                    UI.refreshFreezerCount();
                    showToast(`"${saved.name}" guardado na Geladeira Virtual!`, 'success');
                }
                return;
            }
            if (e.target.closest('#cop-sync-unlocks')) {
                const current = getUnlockedBreeds();
                const merged = saveUnlockedBreeds([...current, ...(m.unlockedBreeds || [])]);
                UI.refreshUnlockedCounters();
                UI.renderDexActiveView();
                showToast(`Catalogo sincronizado (${merged.length}/38 racas desbloqueadas).`, 'success');
                return;
            }
            if (e.target.closest('#cop-import-save-freezer')) {
                const list = appState.copilot.saveWatchMonsters || [];
                if (list.length) {
                    const res = addManyToFreezer(list);
                    UI.refreshFreezerCount();
                    showToast(`${res.added} novos monstros importados para a Geladeira!`, 'success');
                }
                return;
            }
            const pickSaveBtn = e.target.closest('[data-cop-pick-save]');
            if (pickSaveBtn) {
                const idx = parseInt(pickSaveBtn.dataset.copPickSave, 10);
                const picked = appState.copilot.saveWatchMonsters[idx];
                if (picked) {
                    appState.copilot.snapshot = {
                        source: 'save_watch',
                        game: { money: 5000, inventory: [], unlockedBreeds: [] },
                        monster: picked
                    };
                    renderCopilotDashboard();
                }
            }
        });
    }

    function initCopilotUI() {
        restoreCopilotPrefs();
        if ($('cop-tgt-main')) {
            populateBreedSelect($('cop-tgt-main'));
        }
        const mockSelect = $('cop-mock-select');
        if (mockSelect && typeof getMockScenarios === 'function') {
            mockSelect.innerHTML = getMockScenarios()
                .map(s => `<option value="${escapeHTML(s.id)}">${escapeHTML(s.label)}</option>`)
                .join('');
        }
        syncCopilotControlsUI();
        setViewShell(false);
        updateConnectionBadge('idle', 'Pronto para conectar ao Monster Rancher 2 DX');
    }

    Object.assign(UI, {
        bindCopilotEvents,
        initCopilotUI,
        connectCopilotWebSocket: connectWebSocket,
        loadCopilotDemoScenario: loadDemoScenario
    });
})(window);
