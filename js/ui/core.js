// js/ui/core.js — Estado compartilhado, tema, modais acessíveis, avatares e micro-widgets SVG
(function (root) {
    'use strict';

    const UI = (root.MR2UI = root.MR2UI || {});

    const STAT_IDS = ['life', 'pow', 'int', 'skl', 'spd', 'def'];

    const appState = {
        activeTab: 'calculator',
        breedPool: 'all', // 'all' | 'unlocked' | 'starter'
        theme: 'dark',
        guideHidden: false,
        lastResult: null,
        selectedChildIdx: 0,
        resultViewMode: 'radar', // 'radar' | 'table'
        radarHiddenSets: new Set([3]), // Baseline oculto por padrão até o usuário ativar
        comboChart: null,
        savCandidates: [],
        savTargetSlot: '1', // '1' | '2' | 'exp'
        pickerTargetPrefix: 'p1',
        pickerSlot: 'main',
        pickerSelectedMain: '',
        freezerMode: 'browse', // 'browse' | 'pick-tgt-p1'
        freezerSearch: '',
        editingFreezerId: null,
        targetLockedP1: null,
        compareKeys: [],
        lastFocusedEl: null,
        explorer: {
            focusStats: [],
            mode: 'compare',
            purePartnersOnly: true,
            targetChildMain: '',
            sortBy: 'smart',
            seasoning: '',
            lastOutput: null
        },
        dex: {
            view: 'breeds',
            tier: 'all',
            stat: 'all',
            search: '',
            varCat: 'all',
            varMain: '',
            varSort: 'baseTotal',
            varLimit: 24,
            modalBreed: 'Tiger',
            modalVarKey: 'Tiger|Tiger',
            modalTab: 'variations',
            modalVarSort: 'default'
        },
        copilot: {
            connectionType: 'idle', // 'idle' | 'connecting' | 'live' | 'save_watch' | 'mock'
            wsUrl: 'ws://127.0.0.1:8765/ws',
            spoilerMode: 'trainer', // 'trainer' | 'minmax'
            goalMode: 'competitive', // 'competitive' | 'breeding'
            routineMode: 'hybrid', // 'economy' | 'hybrid' | 'no_rest'
            buildFocus: 'auto', // 'auto' | 'early_farm' | 'physical' | 'magic' | 'speed' | 'tank' | 'custom' | 'breeding'
            focusStats: [], // 1-2 indices quando buildFocus === 'custom'
            secondScreen: false,
            mockScenario: 'prime_healthy',
            breedingTarget: { childMain: 'Tiger', childSub: 'Suezo' },
            snapshot: null,
            lastEvaluation: null,
            saveWatchFolderName: '',
            saveWatchFileName: '',
            saveWatchMonsters: []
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

    function debounce(fn, wait = 180) {
        let timer = null;
        return function (...args) {
            clearTimeout(timer);
            timer = setTimeout(() => fn.apply(this, args), wait);
        };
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

    // ==================== TEMA CLARO / ESCURO ====================

    function applyTheme(theme) {
        const clean = theme === 'light' ? 'light' : 'dark';
        appState.theme = clean;
        document.documentElement.setAttribute('data-theme', clean);

        const metaTheme = document.querySelector('meta[name="theme-color"]');
        if (metaTheme) {
            metaTheme.setAttribute('content', clean === 'light' ? '#f3f5fa' : '#090d16');
        }

        const iconSlot = $('theme-icon-slot');
        if (iconSlot && Icons) {
            iconSlot.innerHTML = clean === 'light' ? Icons.moon(15) : Icons.sun(15);
        }

        const btn = $('btn-toggle-theme');
        if (btn) {
            btn.title = clean === 'light' ? 'Mudar para tema escuro' : 'Mudar para tema claro';
            btn.setAttribute('aria-label', btn.title);
        }

        if (appState.lastResult && appState.resultViewMode === 'radar' && typeof UI.renderResults === 'function') {
            UI.renderResults();
        }
    }

    function toggleTheme() {
        const next = appState.theme === 'light' ? 'dark' : 'light';
        setTheme(next);
        applyTheme(next);
    }

    // ==================== GERENCIAMENTO ACESSÍVEL DE MODAIS ====================

    function openModal(id) {
        const modal = $(id);
        if (!modal) return;
        appState.lastFocusedEl = document.activeElement;
        modal.classList.add('open');
        document.body.classList.add('modal-open');

        const focusTarget = modal.querySelector('input[type="search"], button[data-close-modal]');
        if (focusTarget) {
            setTimeout(() => focusTarget.focus(), 20);
        }
    }

    function closeModal(id) {
        const modal = $(id);
        if (!modal) return;
        modal.classList.remove('open');

        const stillOpen = document.querySelector('.modal-backdrop.open');
        if (!stillOpen) {
            document.body.classList.remove('modal-open');
            if (appState.lastFocusedEl && typeof appState.lastFocusedEl.focus === 'function') {
                appState.lastFocusedEl.focus();
                appState.lastFocusedEl = null;
            }
        }
    }

    function closeTopModal() {
        const openModals = Array.from(document.querySelectorAll('.modal-backdrop.open'));
        if (!openModals.length) return false;
        const top = openModals[openModals.length - 1];
        closeModal(top.id);
        return true;
    }

    // ==================== MICRO-WIDGETS BIO (CRESCIMENTO & NATUREZA) ====================

    function renderGrowthCurveSVG(growthId) {
        const id = Number(growthId) || 1;
        const configs = {
            1: {
                label: 'Normal',
                peak: 'Prime equilibrado (meio da vida)',
                path: 'M 4 44 C 38 42, 62 12, 96 10 C 128 10, 152 36, 176 44',
                primeX: 96
            },
            2: {
                label: 'Precoce',
                peak: 'Prime rápido (ótimo para Golden Peach cedo)',
                path: 'M 4 44 C 24 22, 42 8, 66 10 C 100 14, 136 36, 176 45',
                primeX: 62
            },
            3: {
                label: 'Tardio',
                peak: 'Prime demorado (rende muito na segunda metade)',
                path: 'M 4 45 C 52 44, 96 34, 126 10 C 146 10, 162 28, 176 42',
                primeX: 128
            },
            4: {
                label: 'Sustentado',
                peak: 'Platô longo (estável por muitas semanas)',
                path: 'M 4 44 C 34 32, 54 14, 78 14 L 128 14 C 148 16, 162 30, 176 42',
                primeX: 103
            }
        };
        const cfg = configs[id] || configs[1];

        return `
            <div class="growth-curve-card">
                <div class="bio-card-head">
                    <strong>Curva de Crescimento</strong>
                    <span>${escapeHTML(cfg.label)}</span>
                </div>
                <svg class="growth-svg" viewBox="0 0 180 50" fill="none" aria-hidden="true">
                    <line x1="4" y1="45" x2="176" y2="45" stroke="var(--border-hi)" stroke-width="1"/>
                    <rect x="${cfg.primeX - 18}" y="6" width="36" height="39" rx="4" fill="var(--teal-dim)"/>
                    <path d="${cfg.path}" stroke="var(--teal)" stroke-width="2.4" stroke-linecap="round"/>
                    <circle cx="${cfg.primeX}" cy="12" r="3.5" fill="var(--gold)"/>
                </svg>
                <div class="bio-card-note">${escapeHTML(cfg.peak)}</div>
            </div>
        `;
    }

    function renderNatureBar(nature) {
        const val = Math.max(-100, Math.min(100, Number(nature) || 0));
        const pct = ((val + 100) / 200) * 100;
        const label = formatNatureLabel(val);
        const sign = val > 0 ? `+${val}` : String(val);

        return `
            <div class="nature-bar-card">
                <div class="bio-card-head">
                    <strong>Natureza Base</strong>
                    <span>${escapeHTML(label)} (${sign})</span>
                </div>
                <div class="nature-bar-track" title="Natureza ${val} (-100 Mau até +100 Bom)">
                    <div class="nature-bar-dot" style="left:${pct.toFixed(1)}%"></div>
                </div>
                <div class="nature-scale-labels">
                    <span>-100 Mau</span>
                    <span>0 Neutro</span>
                    <span>+100 Bom</span>
                </div>
            </div>
        `;
    }

    Object.assign(UI, {
        STAT_IDS,
        appState,
        $,
        escapeHTML,
        debounce,
        showToast,
        renderMonsterAvatar,
        getAllowedBreedsForPool,
        formatVariationLabel,
        hydrateStaticIcons,
        applyTheme,
        toggleTheme,
        openModal,
        closeModal,
        closeTopModal,
        renderGrowthCurveSVG,
        renderNatureBar,
        persistCurrentState: () => {
            if (typeof UI._persistImpl === 'function') UI._persistImpl();
        },
        schedulePersist: debounce(() => {
            if (typeof UI._persistImpl === 'function') UI._persistImpl();
        }, 250)
    });
})(window);
