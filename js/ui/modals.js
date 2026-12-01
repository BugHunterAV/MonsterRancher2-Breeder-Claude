// js/ui/modals.js — Seletor Visual de Raças, Geladeira Virtual (Busca/Edição/Notas) e Importador .sav em Lote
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
        populateBreedSelect,
        populateSubBreedSelect,
        renderVarQuickHits,
        updateParentUI,
        writeParent,
        writeMonsterForm
    } = UI;

    // ==================== SELETOR VISUAL DE RAÇAS ====================

    function openBreedPicker(prefix, slot = 'main') {
        appState.pickerTargetPrefix = prefix;
        appState.pickerSlot = slot;
        const currentMain = $(`${prefix}-main`)?.value || '';
        appState.pickerSelectedMain = MONSTER_DATA[currentMain] ? currentMain : '';

        const searchEl = $('picker-search');
        if (searchEl) searchEl.value = '';
        const poolSel = $('picker-pool');
        if (poolSel) poolSel.value = appState.breedPool;
        UI.refreshUnlockedCounters();

        document.querySelectorAll('[data-picker-slot]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.pickerSlot === slot);
        });

        renderBreedPickerVarStrip();
        renderBreedPickerGrid();
        UI.openModal('breed-picker-modal');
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

        if (mainEl && MONSTER_DATA[main]) mainEl.value = main;
        populateSubBreedSelect(prefix, main, subKey || main);
        if (subEl && subKey) subEl.value = subKey;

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
                const slider = $(`${prefix}-${s}-slider`);
                if (slider) slider.value = v.baseline[i];
            });
        }

        if (prefix === 'p1') { updateParentUI('1'); UI.updateLivePreview(); }
        else if (prefix === 'p2') { updateParentUI('2'); UI.updateLivePreview(); }
        else if (prefix === 'exp') { UI.updateExplorerFormUI(); }
        else if (prefix === 'tgt') { UI.applyTargetPresetUI('balanced'); }

        UI.persistCurrentState();
        UI.closeModal('breed-picker-modal');
    }

    // ==================== GELADEIRA VIRTUAL ====================

    function refreshFreezerCount() {
        const badge = $('freezer-count');
        if (badge) badge.textContent = String(getFreezer().length);
    }

    function openFreezerModal(mode = 'browse') {
        appState.freezerMode = mode;
        appState.editingFreezerId = null;
        appState.freezerSearch = '';
        const searchEl = $('freezer-search');
        if (searchEl) searchEl.value = '';
        renderFreezerList();
        UI.openModal('freezer-modal');
    }

    function renderFreezerList() {
        const listEl = $('freezer-list');
        if (!listEl) return;
        const allMonsters = getFreezer();
        refreshFreezerCount();

        const q = appState.freezerSearch.trim().toLowerCase();
        const monsters = q
            ? allMonsters.filter(m =>
                m.name.toLowerCase().includes(q) ||
                m.main.toLowerCase().includes(q) ||
                m.sub.toLowerCase().includes(q) ||
                (m.note && m.note.toLowerCase().includes(q)) ||
                (Array.isArray(m.tags) && m.tags.some(t => t.toLowerCase().includes(q)))
            )
            : allMonsters;

        if (!allMonsters.length) {
            listEl.innerHTML = `
                <div class="empty-state-box">
                    Sua geladeira virtual está vazia.<br>
                    Preencha um monstro na Calculadora (ou importe um <code>.sav</code>) e salve para guardá-lo aqui.
                </div>`;
            return;
        }

        if (!monsters.length) {
            listEl.innerHTML = '<div class="empty-state-box">Nenhum monstro na geladeira corresponde à busca.</div>';
            return;
        }

        const isPickTgt = appState.freezerMode === 'pick-tgt-p1';
        listEl.innerHTML = monsters.map(m => {
            const isEditing = appState.editingFreezerId === m.id;
            const tagsHtml = (m.tags || []).length
                ? `<div class="freezer-tags">${m.tags.map(t => `<span class="freezer-tag-pill">${Icons.tag(10)} ${escapeHTML(t)}</span>`).join('')}</div>`
                : '';
            const noteHtml = m.note ? `<div class="freezer-note">${escapeHTML(m.note)}</div>` : '';

            const editHtml = isEditing ? `
                <form class="freezer-edit-form" data-edit-id="${escapeHTML(m.id)}">
                    <div class="freezer-edit-row">
                        <div>
                            <label>Nome</label>
                            <input type="text" name="name" maxlength="24" value="${escapeHTML(m.name)}">
                        </div>
                        <div>
                            <label>Nota / Observação</label>
                            <input type="text" name="note" maxlength="80" placeholder="Ex: Reserva torneio B" value="${escapeHTML(m.note || '')}">
                        </div>
                        <div>
                            <label>Tags (separadas por vírgula)</label>
                            <input type="text" name="tags" maxlength="60" placeholder="Ex: Speed, Base, S" value="${escapeHTML((m.tags || []).join(', '))}">
                        </div>
                    </div>
                    <div class="freezer-edit-stats">
                        ${STAT_ABBR.map((ab, i) => `
                            <div>
                                <label>${ab}</label>
                                <input type="number" name="stat_${i}" min="1" max="999" value="${m.stats[i]}">
                            </div>
                        `).join('')}
                    </div>
                    <div style="display:flex; gap:8px; justify-content:flex-end;">
                        <button type="button" class="btn btn-ghost btn-xs frz-cancel-edit">Cancelar</button>
                        <button type="submit" class="btn btn-primary btn-xs">Salvar Alterações</button>
                    </div>
                </form>
            ` : '';

            return `
                <div class="freezer-item">
                    <div class="freezer-left">
                        ${renderMonsterAvatar(m.main, m.sub, 'xs')}
                        <div class="freezer-info">
                            <div class="freezer-name">${escapeHTML(m.name)} <span class="freezer-breed">[${escapeHTML(m.main)} / ${escapeHTML(m.sub)}]</span></div>
                            <div class="freezer-stats">${STAT_ABBR.map((ab, i) => `${ab} <b>${m.stats[i]}</b>`).join(' · ')}</div>
                            ${noteHtml}
                            ${tagsHtml}
                        </div>
                    </div>
                    <div class="freezer-actions">
                        ${isPickTgt
                            ? `<button type="button" class="btn btn-primary btn-xs frz-load-tgt" data-id="${escapeHTML(m.id)}">Travar como Pai 1</button>`
                            : `
                                <button type="button" class="btn btn-ghost btn-xs frz-load-1" data-id="${escapeHTML(m.id)}">Pai 1</button>
                                <button type="button" class="btn btn-ghost btn-xs frz-load-2" data-id="${escapeHTML(m.id)}">Pai 2</button>
                                <button type="button" class="btn btn-accent-ghost btn-xs frz-load-exp" data-id="${escapeHTML(m.id)}">Explorar</button>
                                <button type="button" class="btn btn-ghost btn-xs frz-edit" data-id="${escapeHTML(m.id)}" title="Editar">${Icons.edit(14)}</button>
                                <button type="button" class="btn btn-danger-ghost btn-xs frz-del" data-id="${escapeHTML(m.id)}" title="Remover" aria-label="Remover">${Icons.trash(14)}</button>
                            `}
                    </div>
                    ${editHtml}
                </div>
            `;
        }).join('');
    }

    function loadFromFreezer(id, targetSlot) {
        const m = getFreezer().find(item => item.id === id);
        if (!m) return;
        UI.closeModal('freezer-modal');

        if (targetSlot === 'tgt') {
            UI.setTargetLockedParent1(m);
            UI.switchTab('target');
            showToast(`"${m.name}" travado como Pai 1 no Planejador!`, 'success');
            return;
        }

        if (targetSlot === 'exp') {
            writeMonsterForm('exp', m, true);
            UI.persistCurrentState();
            UI.switchTab('explorer');
            UI.runExplorerUI();
            showToast(`"${m.name}" carregado no Explorador!`, 'success');
            return;
        }

        writeParent(targetSlot, m);
        UI.updateLivePreview();
        UI.persistCurrentState();
        UI.switchTab('calculator');
        showToast(`"${m.name}" carregado como Pai ${targetSlot}!`, 'success');
    }

    function saveParentToFreezer(pNum) {
        const p = UI.readParent(pNum);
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

    // ==================== IMPORTADOR DE ARQUIVOS .SAV ====================

    function applySaveMonsterToSlot(monster, slot) {
        if (slot === 'exp') {
            writeMonsterForm('exp', monster, true);
            UI.persistCurrentState();
            UI.runExplorerUI();
            return;
        }
        writeParent(slot, monster);
        UI.updateLivePreview();
        UI.persistCurrentState();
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
            }
            UI.openModal('sav-modal');
        };
        reader.readAsArrayBuffer(file);
    }

    function bindModalDelegations() {
        const pickerStrip = $('picker-var-strip');
        if (pickerStrip) {
            pickerStrip.addEventListener('click', e => {
                const btn = e.target.closest('[data-pick-var-main]');
                if (btn) applyPickedVariation(btn.dataset.pickVarMain, btn.dataset.pickVarSub);
            });
        }

        const pickerGrid = $('picker-grid');
        if (pickerGrid) {
            pickerGrid.addEventListener('click', e => {
                const varBtn = e.target.closest('[data-pick-var-main]');
                if (varBtn) {
                    applyPickedVariation(varBtn.dataset.pickVarMain, varBtn.dataset.pickVarSub);
                    return;
                }
                const breedBtn = e.target.closest('[data-pick-breed]');
                if (breedBtn) {
                    const chosen = breedBtn.dataset.pickBreed;
                    if (appState.pickerSelectedMain === chosen) {
                        applyPickedVariation(chosen, chosen);
                    } else {
                        appState.pickerSelectedMain = chosen;
                        renderBreedPickerVarStrip();
                        renderBreedPickerGrid();
                    }
                }
            });
        }

        const freezerList = $('freezer-list');
        if (freezerList) {
            freezerList.addEventListener('click', e => {
                const load1 = e.target.closest('.frz-load-1');
                if (load1) { loadFromFreezer(load1.dataset.id, '1'); return; }
                const load2 = e.target.closest('.frz-load-2');
                if (load2) { loadFromFreezer(load2.dataset.id, '2'); return; }
                const loadExp = e.target.closest('.frz-load-exp');
                if (loadExp) { loadFromFreezer(loadExp.dataset.id, 'exp'); return; }
                const loadTgt = e.target.closest('.frz-load-tgt');
                if (loadTgt) { loadFromFreezer(loadTgt.dataset.id, 'tgt'); return; }

                const editBtn = e.target.closest('.frz-edit');
                if (editBtn) {
                    const id = editBtn.dataset.id;
                    appState.editingFreezerId = appState.editingFreezerId === id ? null : id;
                    renderFreezerList();
                    return;
                }
                if (e.target.closest('.frz-cancel-edit')) {
                    appState.editingFreezerId = null;
                    renderFreezerList();
                    return;
                }
                const delBtn = e.target.closest('.frz-del');
                if (delBtn) {
                    deleteFromFreezer(delBtn.dataset.id);
                    renderFreezerList();
                    showToast('Monstro removido da geladeira.', 'info');
                }
            });

            freezerList.addEventListener('input', e => {
                const statInp = e.target.closest('input[name^="stat_"]');
                if (!statInp) return;
                const raw = String(statInp.value ?? '').trim();
                if (raw === '') return;
                const n = Math.floor(Number(raw));
                if (!Number.isFinite(n) || n < 0) statInp.value = '1';
                else if (n > 999) statInp.value = '999';
            });

            freezerList.addEventListener('change', e => {
                const statInp = e.target.closest('input[name^="stat_"]');
                if (!statInp) return;
                const n = Math.floor(Number(statInp.value));
                statInp.value = String(Number.isFinite(n) ? Math.max(1, Math.min(999, n)) : 1);
            });

            freezerList.addEventListener('submit', e => {
                const form = e.target.closest('.freezer-edit-form');
                if (!form) return;
                e.preventDefault();
                const id = form.dataset.editId;
                const fd = new FormData(form);
                const stats = [0, 1, 2, 3, 4, 5].map(i => Math.max(1, clampStat(fd.get(`stat_${i}`))));
                const tags = String(fd.get('tags') || '')
                    .split(',')
                    .map(t => t.trim())
                    .filter(Boolean);
                const updated = updateFreezerMonster(id, {
                    name: String(fd.get('name') || ''),
                    note: String(fd.get('note') || ''),
                    tags,
                    stats
                });
                if (updated) {
                    appState.editingFreezerId = null;
                    renderFreezerList();
                    showToast(`"${updated.name}" atualizado na Geladeira!`, 'success');
                }
            });
        }

        const savList = $('sav-monster-list');
        if (savList) {
            savList.addEventListener('click', e => {
                const btn = e.target.closest('.sav-pick-item');
                if (!btn) return;
                const chosen = appState.savCandidates[parseInt(btn.dataset.idx, 10)];
                if (!chosen) return;
                applySaveMonsterToSlot(chosen, appState.savTargetSlot);
                UI.closeModal('sav-modal');
                const slotLabel = appState.savTargetSlot === 'exp' ? 'Explorador' : `Pai ${appState.savTargetSlot}`;
                showToast(`"${chosen.name}" carregado em ${slotLabel}!`, 'success');
            });
        }

        $('btn-sav-import-all')?.addEventListener('click', () => {
            if (!appState.savCandidates.length) return;
            const res = addManyToFreezer(appState.savCandidates);
            refreshFreezerCount();
            showToast(`${res.added} novos monstros importados para a Geladeira (total: ${res.total}).`, 'success');
        });
    }

    Object.assign(UI, {
        openBreedPicker,
        renderBreedPickerVarStrip,
        renderBreedPickerGrid,
        refreshFreezerCount,
        openFreezerModal,
        renderFreezerList,
        saveParentToFreezer,
        handleSaveUpload,
        bindModalDelegations
    });
})(window);
