// js/ui/forms.js — Formulários de monstros, busca de variações, sliders, steppers e detalhes genéticos
(function (root) {
    'use strict';

    const UI = root.MR2UI;
    const {
        STAT_IDS,
        $,
        escapeHTML,
        renderMonsterAvatar,
        formatVariationLabel
    } = UI;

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
        subSel.value = validValues.has(prevVal) ? prevVal : mainBreed;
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
                    UI.updateLivePreview();
                } else if (prefix === 'tgt') {
                    UI.applyTargetPresetUI('balanced');
                }
                UI.persistCurrentState();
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
                UI.openDexDetailModal(guide.breed, `${guide.breed}|${guide.breed}`, 'unlock');
            }
        });
    }

    function populateCombiningItems() {
        const sel = $('secret-seasoning');
        if (sel) {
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

        document.querySelectorAll('.disc-chip-select').forEach(chipSel => {
            const cur = chipSel.value;
            chipSel.innerHTML = '<option value="">— Sem Disc Chip —</option>';
            Object.entries(COMBINING_ITEMS).forEach(([key, item]) => {
                if (item.type === 'force') return;
                const opt = document.createElement('option');
                opt.value = key;
                opt.textContent = `${item.label} (${item.desc})`;
                chipSel.appendChild(opt);
            });
            if (cur) chipSel.value = cur;
        });
    }

    function clampStatInRange(val, minVal = 1, maxVal = 999) {
        const n = Math.floor(Number(val));
        if (!Number.isFinite(n)) return minVal;
        return Math.max(minVal, Math.min(maxVal, n));
    }

    function bindNumericStatClamp(inputEl, minVal = 1, maxVal = 999, onNormalized) {
        if (!inputEl) return;

        inputEl.addEventListener('input', () => {
            const raw = String(inputEl.value ?? '').trim();
            if (raw === '') {
                if (typeof onNormalized === 'function') onNormalized(minVal);
                return;
            }
            const n = Math.floor(Number(raw));
            if (!Number.isFinite(n) || n < 0) {
                inputEl.value = String(minVal);
                if (typeof onNormalized === 'function') onNormalized(minVal);
                return;
            }
            if (n > maxVal) {
                inputEl.value = String(maxVal);
                if (typeof onNormalized === 'function') onNormalized(maxVal);
                return;
            }
            if (typeof onNormalized === 'function') onNormalized(Math.max(minVal, n));
        });

        const normalizeOnCommit = () => {
            const clamped = clampStatInRange(inputEl.value, minVal, maxVal);
            inputEl.value = String(clamped);
            if (typeof onNormalized === 'function') onNormalized(clamped);
        };

        inputEl.addEventListener('change', normalizeOnCommit);
        inputEl.addEventListener('blur', normalizeOnCommit);
    }

    function readMonsterForm(prefix) {
        const main = $(`${prefix}-main`)?.value || '';
        const sub = $(`${prefix}-sub`)?.value || main;
        const name = $(`${prefix}-name`)?.value.trim() || '';
        const stats = STAT_IDS.map(s => clampStatInRange($(`${prefix}-${s}`)?.value, 1, 999));
        return { name, main, sub, stats };
    }

    function updateStatBars(prefix, stats) {
        STAT_IDS.forEach((s, idx) => {
            const val = clampStat(stats[idx]);
            const slider = $(`${prefix}-${s}-slider`);
            if (slider && Number(slider.value) !== val) {
                slider.value = val;
            }
            const bar = $(`${prefix}-${s}-bar`);
            if (bar) {
                const pct = Math.min(100, Math.round((val / 999) * 100));
                bar.style.width = `${pct}%`;
            }
        });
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
                const val = clampStat(data.stats[idx]);
                const input = $(`${prefix}-${s}`);
                if (input) {
                    input.value = val;
                    input.dataset.dirty = markDirty ? 'true' : 'false';
                }
                const slider = $(`${prefix}-${s}-slider`);
                if (slider) slider.value = val;
            });
        }

        if (prefix === 'p1') updateParentUI('1');
        else if (prefix === 'p2') updateParentUI('2');
        else if (prefix === 'exp' && typeof UI.updateExplorerFormUI === 'function') UI.updateExplorerFormUI();
        else if (prefix === 'tgt' && typeof UI.updateTargetAvatarUI === 'function') UI.updateTargetAvatarUI();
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
            UI.showToast('Selecione a raça principal primeiro.', 'warn');
            return;
        }
        const stats = computePresetStats(main, sub, mode);
        STAT_IDS.forEach((s, i) => {
            const el = $(`${prefix}-${s}`);
            if (el) {
                el.value = stats[i];
                el.dataset.dirty = mode === 'base' ? 'false' : 'true';
            }
            const slider = $(`${prefix}-${s}-slider`);
            if (slider) slider.value = stats[i];
        });

        if (prefix === 'p1' || prefix === 'p2') {
            updateParentUI(prefix === 'p1' ? '1' : '2');
            UI.updateLivePreview();
        } else if (prefix === 'exp') {
            UI.updateExplorerFormUI();
        }
        UI.persistCurrentState();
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
                            const slider = $(`${prefix}-${s}-slider`);
                            if (slider) slider.value = base[i];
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
                            const slider = $(`${prefix}-${s}-slider`);
                            if (slider) slider.value = base[i];
                        });
                    }
                }
                onChangeCb();
            });
        }

        if (nameInput) nameInput.addEventListener('input', () => UI.schedulePersist());

        STAT_IDS.forEach(s => {
            const inp = $(`${prefix}-${s}`);
            const slider = $(`${prefix}-${s}-slider`);
            if (inp) {
                bindNumericStatClamp(inp, 1, 999, clamped => {
                    inp.dataset.dirty = 'true';
                    if (slider) slider.value = clamped;
                    onChangeCb();
                });
            }
            if (slider && inp) {
                slider.addEventListener('input', () => {
                    const clamped = clampStatInRange(slider.value, 1, 999);
                    inp.value = clamped;
                    inp.dataset.dirty = 'true';
                    onChangeCb();
                });
            }
        });

        document.querySelectorAll(`[data-step-target^="${prefix}-"]`).forEach(btn => {
            btn.addEventListener('click', () => {
                const targetId = btn.dataset.stepTarget;
                const delta = parseInt(btn.dataset.step, 10) || 0;
                const inp = $(targetId);
                if (!inp) return;
                const next = clampStatInRange(clampStatInRange(inp.value, 1, 999) + delta, 1, 999);
                inp.value = next;
                inp.dataset.dirty = 'true';
                const slider = $(`${targetId}-slider`);
                if (slider) slider.value = next;
                onChangeCb();
            });
        });
    }

    Object.assign(UI, {
        populateBreedSelect,
        populateSubBreedSelect,
        renderVarQuickHits,
        setupBreedSearch,
        updateSeasoningHint,
        populateCombiningItems,
        bindNumericStatClamp,
        readMonsterForm,
        writeMonsterForm,
        readParent,
        writeParent,
        applyFormPreset,
        updateStatBars,
        updateParentUI,
        bindMonsterFormEvents
    });
})(window);
