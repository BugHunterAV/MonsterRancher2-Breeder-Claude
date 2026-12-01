// js/ui/copilot_ui.js — Interface da aba Copiloto Live, Modo Segunda Tela e Save Folder Watcher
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

    function persistCopilotPrefs() {
        if (typeof saveCopilotPrefs !== 'function') return;
        const c = appState.copilot;
        saveCopilotPrefs({
            wsUrl: c.wsUrl,
            spoilerMode: c.spoilerMode,
            goalMode: c.goalMode,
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
        if (saved.goalMode === 'breeding' || saved.goalMode === 'competitive') c.goalMode = saved.goalMode;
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
        const btn = $('cop-btn-second-screen');
        if (btn) {
            btn.classList.toggle('active', appState.copilot.secondScreen);
            const lbl = btn.querySelector('span:last-child');
            if (lbl) lbl.textContent = appState.copilot.secondScreen ? 'Sair Segunda Tela' : 'Modo Segunda Tela';
        }
        persistCopilotPrefs();
    }

    function updateConnectionBadge(state, label) {
        appState.copilot.connectionType = state;
        const dot = $('cop-status-dot');
        const txt = $('cop-status-text');
        if (dot) {
            dot.className = `cop-status-dot is-${state}`;
        }
        if (txt) {
            txt.textContent = label;
        }
        const connectBtn = $('cop-btn-connect-ws');
        if (connectBtn) {
            const isConnected = state === 'live' || state === 'connecting';
            const span = connectBtn.querySelector('span:last-child');
            if (span) span.textContent = isConnected ? 'Desconectar Live' : 'Conectar Live';
        }
        const mockStepBtn = $('cop-btn-mock-step');
        if (mockStepBtn) {
            mockStepBtn.style.display = (state === 'mock') ? '' : 'none';
        }
    }

    function stopSaveWatcher() {
        if (watchPollTimer) {
            clearInterval(watchPollTimer);
            watchPollTimer = null;
        }
        watchDirHandle = null;
        watchFileTimestamps.clear();
    }

    function disconnectWebSocket(silent = false) {
        manualDisconnect = true;
        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }
        if (wsClient) {
            try { wsClient.close(); } catch (_) {}
            wsClient = null;
        }
        if (!silent) {
            updateConnectionBadge('idle', 'Desconectado (escolha Ao Vivo, Pasta de Save ou Demo)');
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
        updateConnectionBadge('connecting', isRetry ? 'Reconectando a ponte local...' : 'Conectando a ponte local...');

        try {
            wsClient = new WebSocket(wsUrl);
        } catch (_) {
            updateConnectionBadge('idle', 'Endereco WebSocket invalido');
            return;
        }

        wsClient.onopen = () => {
            reconnectAttempts = 0;
            updateConnectionBadge('live', 'Ponte conectada — aguardando MF2.exe...');
        };

        wsClient.onmessage = ev => {
            let msg;
            try { msg = JSON.parse(ev.data); } catch (_) { return; }
            if (!msg || typeof msg !== 'object') return;

            if (msg.status === 'waiting_game') {
                updateConnectionBadge('live', 'Ponte ativa — abra o MR2 DX (MF2.exe) no PC');
                return;
            }
            if (msg.status === 'waiting_monster') {
                updateConnectionBadge('live', 'MF2.exe detectado — carregue um save com monstro ativo');
                return;
            }
            if (msg.status === 'ok' && msg.monster) {
                const isMock = msg.source === 'mock';
                const badgeText = isMock
                    ? `Simulacao Ponte (${msg.monster.name}) — Semana ${msg.game?.week ?? '-'}`
                    : `Ao Vivo (${msg.region || 'US'}) — ${msg.monster.name}`;
                updateConnectionBadge(isMock ? 'mock' : 'live', badgeText);
                appState.copilot.snapshot = msg;
                renderCopilotDashboard();
            }
        };

        wsClient.onerror = () => {
            // Tratado no onclose
        };

        wsClient.onclose = () => {
            wsClient = null;
            if (manualDisconnect) return;
            updateConnectionBadge('connecting', 'Ponte offline (rode bridge/copiloto.bat) — tentando reconectar...');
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
        updateConnectionBadge('save_watch', `Vigiando pasta "${dirHandle.name}" (${newest.file.name})`);
        renderCopilotDashboard();

        if (isInitial) {
            showToast(`Save "${newest.file.name}" carregado (${monsters.length} monstro(s)).`, 'success');
        } else {
            showToast(`Save atualizado automaticamente: ${chosen.name}!`, 'info');
        }
    }

    async function startSaveFolderWatch() {
        disconnectWebSocket(true);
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
        disconnectWebSocket(true);
        stopSaveWatcher();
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
            updateConnectionBadge('save_watch', `Save carregado: ${file.name}`);
            renderCopilotDashboard();
            showToast(`${monsters.length} monstro(s) carregado(s) do save!`, 'success');
        };
        reader.readAsArrayBuffer(file);
    }

    // ==================== MODO DEMO ====================

    function loadDemoScenario(scenarioId) {
        disconnectWebSocket(true);
        stopSaveWatcher();
        const id = scenarioId || appState.copilot.mockScenario || 'prime_healthy';
        appState.copilot.mockScenario = id;
        appState.copilot.saveWatchMonsters = [];
        appState.copilot.snapshot = buildMockSnapshot(id);
        persistCopilotPrefs();
        updateConnectionBadge('mock', `Modo Demo: ${appState.copilot.snapshot.monster.name}`);
        renderCopilotDashboard();
    }

    function advanceDemoStep() {
        if (wsClient && wsClient.readyState === WebSocket.OPEN) {
            wsClient.send(JSON.stringify({ cmd: 'mock_step' }));
            return;
        }
        const snap = appState.copilot.snapshot;
        if (!snap || !snap.monster) return;
        const m = snap.monster;
        m.age = (m.age || 0) + 1;
        m.lifespan = Math.max(1, (m.lifespan || 100) - 1);
        const evalNow = appState.copilot.lastEvaluation;
        const simAct = evalNow?.recommendation?.actionType || 'light';
        const simItem = evalNow?.recommendation?.itemId || 0;
        const next = simulateActionOutcome(normalizeSnapshot(snap), simItem, simAct === 'freeze' ? 'rest' : simAct);
        m.fatigue = next.fatigue;
        m.stress = next.stress;
        if (simAct === 'hard' || simAct === 'light') {
            const pIdx = evalNow?.recommendation?.drill?.primary ?? 3;
            m.stats[pIdx] = Math.min(999, (m.stats[pIdx] || 100) + (simAct === 'hard' ? 14 : 8));
        }
        if (snap.game) snap.game.week = (snap.game.week || 0) + 1;
        renderCopilotDashboard();
    }

    // ==================== RENDERIZAÇÃO DA INTERFACE ====================

    function syncCopilotControlsUI() {
        const c = appState.copilot;
        if ($('cop-ws-url')) $('cop-ws-url').value = c.wsUrl;
        if ($('cop-mock-select')) $('cop-mock-select').value = c.mockScenario;

        document.querySelectorAll('[data-cop-spoiler]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.copSpoiler === c.spoilerMode);
        });
        document.querySelectorAll('[data-cop-goal]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.copGoal === c.goalMode);
        });

        const box = $('cop-breeding-box');
        if (box) box.style.display = c.goalMode === 'breeding' ? '' : 'none';

        if ($('cop-tgt-main') && c.breedingTarget?.childMain) {
            $('cop-tgt-main').value = c.breedingTarget.childMain;
            populateSubBreedSelect('cop-tgt', c.breedingTarget.childMain, c.breedingTarget.childSub || c.breedingTarget.childMain);
        }
        applySecondScreenMode(c.secondScreen);
    }

    function renderCopilotDashboard() {
        const emptyEl = $('cop-empty-state');
        const dashEl = $('cop-dashboard');
        const c = appState.copilot;

        const ev = evaluateCopilot(c.snapshot, {
            spoilerMode: c.spoilerMode,
            goalMode: c.goalMode,
            breedingTarget: c.breedingTarget
        });
        c.lastEvaluation = ev;

        if (!ev.ready) {
            if (emptyEl) emptyEl.style.display = '';
            if (dashEl) dashEl.style.display = 'none';
            return;
        }

        if (emptyEl) emptyEl.style.display = 'none';
        if (dashEl) dashEl.style.display = '';

        // 1. Hero Card (Ação Recomendada Agora)
        const hero = $('cop-hero-card');
        if (hero) {
            hero.className = `cop-hero-card severity-${ev.severity}`;
        }
        if ($('cop-hero-badge')) {
            const modeLabels = {
                recovery: 'RECUPERACAO URGENTE',
                freeze_ready: 'PONTO DE CONGELAR',
                prime_push: 'AUGE (PRIME) — MAXIMIZAR',
                train_hard: 'TREINO INTENSO SEGURO',
                train_light: 'TREINO LIMPO SEGURO',
                economy: 'ROTA ECONOMICA',
                errantry_window: 'JANELA DE ERRANTRY',
                decline: 'FASE DE DECLINIO'
            };
            $('cop-hero-badge').textContent = modeLabels[ev.mode] || 'RECOMENDACAO';
        }
        if ($('cop-hero-headline')) $('cop-hero-headline').textContent = ev.headline;
        if ($('cop-hero-reason')) $('cop-hero-reason').textContent = ev.reason;
        if ($('cop-hero-item')) $('cop-hero-item').textContent = ev.recommendation.itemLabel;
        if ($('cop-hero-action')) {
            const d = ev.recommendation.drill;
            if (ev.recommendation.actionType === 'rest') $('cop-hero-action').textContent = 'Rest (Descansar)';
            else if (ev.recommendation.actionType === 'freeze') $('cop-hero-action').textContent = 'Congelar (Freeze)';
            else if (d) $('cop-hero-action').textContent = `${d.name} (${d.type === 'hard' ? 'Hard' : 'Light'} · +${d.primaryAbbr})`;
            else $('cop-hero-action').textContent = 'Treino Leve';
        }
        if ($('cop-hero-cost')) {
            const cost = ev.recommendation.itemCost || 0;
            $('cop-hero-cost').textContent = cost > 0 ? `${cost}G` : '0G (Gratis / Bolsa)';
        }

        // 2. Card do Monstro Ativo
        renderMonsterCard(ev);

        // 3. Alertas Inteligentes
        renderAlertsList(ev.alerts);

        // 4. Projeção 3 Semanas
        renderProjectionList(ev.projection, ev.spoilerMode);

        // 5. Ranking de Drills
        renderDrillsList(ev.rankedDrills);

        // 6. Alinhamento de Cruza (se goalMode === 'breeding')
        renderAlignmentCard(ev);

        // 7. Seletor de múltiplos monstros quando vem de arquivo de save
        renderSaveWatchPicker();
    }

    function renderMonsterCard(ev) {
        const container = $('cop-monster-card');
        if (!container) return;
        const m = ev.monster;
        const met = ev.metrics;

        const statsHtml = STAT_ABBR.map((ab, i) => `
            <div class="cop-stat-cell">
                <span class="cop-stat-lbl">${ab} <small>(${GAIN_TO_GRADE[m.growthRates[i]] || 'C'})</small></span>
                <strong class="cop-stat-val">${m.stats[i]}</strong>
            </div>
        `).join('');

        let vitalityHtml = '';
        if (met.visible) {
            const pct = Math.min(100, Math.round((met.li / 70) * 100));
            vitalityHtml = `
                <div class="cop-vitality-box is-${met.zone}">
                    <div class="cop-vitality-head">
                        <strong>Raio-X (Min-Max): LI ${met.li} / 70</strong>
                        <span>${escapeHTML(met.zoneLabel)}${met.extraWeeksLost > 0 ? ` (-${met.extraWeeksLost} sem/turn)` : ''}</span>
                    </div>
                    <div class="cop-li-track"><div class="cop-li-fill is-${met.zone}" style="width:${pct}%"></div></div>
                    <div class="cop-minmax-grid">
                        <span>Fadiga: <b>${met.fatigue}</b></span>
                        <span>Estresse: <b>${met.stress}</b></span>
                        <span>Vida restante: <b>${met.lifespan} sem</b></span>
                        <span>Estagio: <b>${escapeHTML(met.lifeStage)}</b></span>
                        <span>Curva: <b>${escapeHTML(met.lifeType)}</b></span>
                        <span>Forma: <b>${met.form}</b></span>
                        <span>Gosta: <b>${escapeHTML(met.itemLike)}</b></span>
                        <span>Odeia: <b>${escapeHTML(met.itemDislike)}</b></span>
                    </div>
                </div>
            `;
        } else {
            vitalityHtml = `
                <div class="cop-vitality-box is-${met.zone}">
                    <div class="cop-vitality-head">
                        <strong>Modo Treinador (Sem Spoilers)</strong>
                        <span>${escapeHTML(met.statusText)}</span>
                    </div>
                    <div class="cop-trainer-chips">
                        <span class="cop-pill">${escapeHTML(met.phaseText)}</span>
                        <span class="cop-pill">Idade: ${Math.floor(m.age / 48)}a ${Math.floor((m.age % 48) / 4)}m</span>
                        <span class="cop-pill">Rank ${escapeHTML(m.rankLabel)}</span>
                    </div>
                </div>
            `;
        }

        const unlockSyncBtn = m.unlockedBreeds && m.unlockedBreeds.length
            ? `<button type="button" class="btn btn-accent-ghost btn-xs" id="cop-sync-unlocks">${Icons.unlock(13)}<span>Sincronizar ${m.unlockedBreeds.length} Raças</span></button>`
            : '';

        container.innerHTML = `
            <div class="cop-mon-head">
                <div class="cop-mon-ident">
                    ${renderMonsterAvatar(m.main, m.sub, 'md')}
                    <div>
                        <div class="cop-mon-name">${escapeHTML(m.name)} <span class="cop-rank-pill">Rank ${escapeHTML(m.rankLabel)}</span></div>
                        <div class="cop-mon-var">${escapeHTML(formatVariationLabel(m.main, m.sub))}</div>
                        <div class="cop-mon-meta">Dinheiro: <b>${m.money.toLocaleString('pt-BR')}G</b> · Golden Peach: <b>${m.usedPeachGold ? 'Usado' : 'Disponivel'}</b> · Silver: <b>${m.usedPeachSilver ? 'Usado' : 'Disponivel'}</b></div>
                    </div>
                </div>
            </div>

            ${vitalityHtml}

            <div class="cop-stats-grid">${statsHtml}</div>

            <div class="cop-mon-actions">
                <button type="button" class="btn btn-ghost btn-xs" id="cop-send-p1">${Icons.arrowRight(13)}<span>Usar como Pai 1</span></button>
                <button type="button" class="btn btn-ghost btn-xs" id="cop-send-exp">${Icons.compass(13)}<span>Abrir no Explorador</span></button>
                <button type="button" class="btn btn-ghost btn-xs" id="cop-save-freezer">${Icons.snowflake(13)}<span>Guardar na Geladeira</span></button>
                ${unlockSyncBtn}
            </div>
        `;
    }

    function renderAlertsList(alerts) {
        const el = $('cop-alerts-list');
        if (!el) return;
        if (!alerts || !alerts.length) {
            el.innerHTML = '<div class="cop-alert-empty">Nenhum alerta critico no momento. Rotina estavel!</div>';
            return;
        }
        el.innerHTML = alerts.map(a => `
            <div class="cop-alert-item level-${escapeHTML(a.level)}">
                <span class="cop-alert-ico">${a.level === 'warn' || a.level === 'critical' ? Icons.alertTriangle(15) : Icons.info(15)}</span>
                <div>
                    <strong>${escapeHTML(a.title)}</strong>
                    <p>${escapeHTML(a.message)}</p>
                </div>
            </div>
        `).join('');
    }

    function renderProjectionList(projection, spoilerMode) {
        const el = $('cop-projection-list');
        if (!el) return;
        el.innerHTML = (projection || []).map(step => `
            <div class="cop-proj-row">
                <div class="cop-proj-week">${escapeHTML(step.title)}</div>
                <div class="cop-proj-body">
                    <strong>${escapeHTML(step.actionLabel)}</strong>
                    <span>Item: ${escapeHTML(step.itemLabel)}</span>
                </div>
                <div class="cop-proj-zone is-${escapeHTML(step.afterZone)}">
                    ${spoilerMode === 'minmax' && step.afterLI !== null ? `LI ${step.afterLI}` : (step.afterZone === 'safe' ? 'Seguro' : 'Atencao')}
                </div>
            </div>
        `).join('');
    }

    function renderDrillsList(drills) {
        const el = $('cop-drills-list');
        if (!el) return;
        el.innerHTML = (drills || []).map((d, idx) => `
            <div class="cop-drill-row ${idx === 0 ? 'is-top' : ''}">
                <div class="cop-drill-name">
                    <strong>${escapeHTML(d.name)}</strong>
                    <span class="cop-drill-type ${d.type === 'hard' ? 'is-hard' : 'is-light'}">${d.type === 'hard' ? 'Hard' : 'Light'}</span>
                </div>
                <div class="cop-drill-gains">
                    <span class="cop-gain-pos">+${escapeHTML(d.primaryAbbr)} (${escapeHTML(d.primaryGrade)})</span>
                    ${d.secondaryAbbr ? `<span class="cop-gain-sec">+${escapeHTML(d.secondaryAbbr)}</span>` : ''}
                    ${d.penaltyAbbr ? `<span class="cop-gain-neg">-${escapeHTML(d.penaltyAbbr)}</span>` : ''}
                </div>
            </div>
        `).join('');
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
        const neededTxt = al.neededStats.length
            ? `Priorizar agora: ${al.neededStats.slice(0, 2).map(n => `${n.abbr} (#${n.currentRank} -> #${n.targetRank})`).join(', ')}`
            : 'Alinhamento 6/6 completo!';

        card.innerHTML = `
            <div class="cop-card-subhead">
                <strong>Alinhamento para Cruza: ${escapeHTML(formatVariationLabel(al.childMain, al.childSub))}</strong>
                <span class="cop-match-pill">${al.matches}/6 matches</span>
            </div>
            <div class="cop-order-compare">
                <div><span>Atual:</span> <code>${al.currentOrder.join(' > ')}</code></div>
                <div><span>Alvo:</span> <code>${al.targetOrder.join(' > ')}</code></div>
            </div>
            <p class="cop-align-tip">${escapeHTML(neededTxt)}</p>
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
                <strong>Monstros encontrados no Save (${list.length})</strong>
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
        $('cop-btn-connect-ws')?.addEventListener('click', () => {
            if (wsClient && (wsClient.readyState === WebSocket.OPEN || wsClient.readyState === WebSocket.CONNECTING)) {
                disconnectWebSocket();
            } else {
                connectWebSocket(false);
            }
        });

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
            if (appState.copilot.connectionType === 'mock' || !appState.copilot.snapshot) {
                loadDemoScenario(e.target.value);
            } else {
                appState.copilot.mockScenario = e.target.value;
                persistCopilotPrefs();
            }
        });

        $('cop-btn-mock-step')?.addEventListener('click', advanceDemoStep);

        $('cop-spoiler-control')?.addEventListener('click', e => {
            const btn = e.target.closest('[data-cop-spoiler]');
            if (!btn) return;
            appState.copilot.spoilerMode = btn.dataset.copSpoiler;
            persistCopilotPrefs();
            syncCopilotControlsUI();
            renderCopilotDashboard();
        });

        $('cop-goal-control')?.addEventListener('click', e => {
            const btn = e.target.closest('[data-cop-goal]');
            if (!btn) return;
            appState.copilot.goalMode = btn.dataset.copGoal;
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

        $('cop-dashboard')?.addEventListener('click', e => {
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
        renderCopilotDashboard();
    }

    Object.assign(UI, {
        bindCopilotEvents,
        initCopilotUI,
        connectCopilotWebSocket: connectWebSocket,
        loadCopilotDemoScenario: loadDemoScenario
    });
})(window);
