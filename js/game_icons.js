// js/game_icons.js — Biblioteca de icones SVG coloridos estilo MR2 para itens, drills e acoes (zero emojis)
(function (root) {
    'use strict';

    function wrapSvg(inner, size = 36, cls = '') {
        const classAttr = cls ? `game-icon ${cls}` : 'game-icon';
        return `<svg class="${classAttr}" width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true">${inner}</svg>`;
    }

    const ITEM_SVGS = {
        // 23: Nuts Oil — Frasco ambar com gota e rolha
        23: `
            <rect x="6" y="6" width="28" height="28" rx="9" fill="rgba(245, 185, 66, 0.14)" stroke="rgba(245, 185, 66, 0.45)" stroke-width="1.2"/>
            <rect x="16" y="8" width="8" height="4" rx="1.5" fill="#b45309"/>
            <path d="M16 12h8l1.2 3.2c2.8 1.6 4.3 4.2 4.3 7.6 0 4.8-3.4 8.2-9.5 8.2s-9.5-3.4-9.5-8.2c0-3.4 1.5-6 4.3-7.6L16 12z" fill="#f59e0b" stroke="#fde68a" stroke-width="1.4"/>
            <path d="M13.5 22.5c0 3 2.3 5 6.5 5s6.5-2 6.5-5c-3 1.2-9.5-1.2-13 0z" fill="#d97706" opacity="0.85"/>
            <circle cx="16.5" cy="18.5" r="1.4" fill="#fef3c7"/>
        `,
        // 18: Mint Leaf — Folha verde vibrante
        18: `
            <rect x="6" y="6" width="28" height="28" rx="9" fill="rgba(52, 211, 153, 0.14)" stroke="rgba(52, 211, 153, 0.45)" stroke-width="1.2"/>
            <path d="M29.5 10.5C20 10.5 12 15.5 11.5 26.5c6.5 1 14-1.5 17-9 1-2.5 1.3-5 1-7z" fill="#10b981" stroke="#a7f3d0" stroke-width="1.4" stroke-linejoin="round"/>
            <path d="M10 30c3-4.5 7.5-9 15-14" stroke="#ecfdf5" stroke-width="1.6" stroke-linecap="round"/>
            <path d="M17.5 21.5l3.5.5M21 18l3 .5" stroke="#a7f3d0" stroke-width="1.2" stroke-linecap="round"/>
        `,
        // 5: Tablets — Capsulas azuis/indigo
        5: `
            <rect x="6" y="6" width="28" height="28" rx="9" fill="rgba(99, 102, 241, 0.16)" stroke="rgba(129, 140, 248, 0.45)" stroke-width="1.2"/>
            <g transform="rotate(-32 20 20)">
                <rect x="11" y="15" width="18" height="9" rx="4.5" fill="#e0e7ff" stroke="#818cf8" stroke-width="1.4"/>
                <path d="M20 15h4.5a4.5 4.5 0 0 1 0 9H20V15z" fill="#6366f1"/>
            </g>
            <circle cx="27" cy="26" r="3" fill="#38bdf8" stroke="#bae6fd" stroke-width="1.1"/>
        `,
        // 8: Lump of Ice — Cristal/bloco de gelo ciano
        8: `
            <rect x="6" y="6" width="28" height="28" rx="9" fill="rgba(45, 212, 191, 0.14)" stroke="rgba(45, 212, 191, 0.45)" stroke-width="1.2"/>
            <polygon points="20,9 29,14 29,25 20,30 11,25 11,14" fill="#0ea5e9" fill-opacity="0.35" stroke="#67e8f9" stroke-width="1.5" stroke-linejoin="round"/>
            <polyline points="11,14 20,19 29,14" stroke="#cffafe" stroke-width="1.3" fill="none"/>
            <line x1="20" y1="19" x2="20" y2="30" stroke="#cffafe" stroke-width="1.3"/>
        `,
        // 9: Fire Stone — Cristal/pedra de fogo ambar-rubro
        9: `
            <rect x="6" y="6" width="28" height="28" rx="9" fill="rgba(249, 115, 22, 0.16)" stroke="rgba(251, 146, 60, 0.5)" stroke-width="1.2"/>
            <polygon points="20,9 29,15 26,28 14,28 11,15" fill="#f97316" fill-opacity="0.4" stroke="#fdba74" stroke-width="1.5" stroke-linejoin="round"/>
            <path d="M20 13c2.4 2.8 3.6 5.2 3.6 7.5a3.6 3.6 0 1 1-7.2 0c0-2.3 1.2-4.7 3.6-7.5z" fill="#fb923c" stroke="#ffedd5" stroke-width="1.1"/>
        `,
        // 4: Cup Jelly — Copinho rosa
        4: `
            <rect x="6" y="6" width="28" height="28" rx="9" fill="rgba(244, 114, 182, 0.15)" stroke="rgba(244, 114, 182, 0.45)" stroke-width="1.2"/>
            <path d="M12 16h16l-2.2 12H14.2L12 16z" fill="#ec4899" stroke="#fbcfe8" stroke-width="1.4" stroke-linejoin="round"/>
            <ellipse cx="20" cy="15.5" rx="8.5" ry="2.5" fill="#f9a8d4" stroke="#fdf2f8" stroke-width="1.2"/>
            <circle cx="20" cy="13" r="2.2" fill="#f43f5e"/>
        `,
        // 26: Golden Peach — Pessego dourado reluzente
        26: `
            <rect x="5" y="5" width="30" height="30" rx="10" fill="rgba(245, 185, 66, 0.2)" stroke="rgba(245, 185, 66, 0.7)" stroke-width="1.4"/>
            <path d="M20 13c-4.5-1.5-9 1.8-9 7.2 0 5.4 4.8 9.3 9 11.3 4.2-2 9-5.9 9-11.3 0-5.4-4.5-8.7-9-7.2z" fill="#fbbf24" stroke="#fef3c7" stroke-width="1.4"/>
            <path d="M20 13c1.8 3.2 1.8 8 0 13" stroke="#d97706" stroke-width="1.2" stroke-linecap="round"/>
            <path d="M20 12.5c1-3.5 4.2-5 7-4-1 3-3.5 4.5-7 4z" fill="#34d399" stroke="#a7f3d0" stroke-width="1"/>
            <circle cx="15.5" cy="18" r="1.5" fill="#fffbeb"/>
        `,
        // 27: Silver Peach — Pessego prateado
        27: `
            <rect x="5" y="5" width="30" height="30" rx="10" fill="rgba(148, 163, 184, 0.18)" stroke="rgba(203, 213, 225, 0.6)" stroke-width="1.4"/>
            <path d="M20 13c-4.5-1.5-9 1.8-9 7.2 0 5.4 4.8 9.3 9 11.3 4.2-2 9-5.9 9-11.3 0-5.4-4.5-8.7-9-7.2z" fill="#cbd5e1" stroke="#f8fafc" stroke-width="1.4"/>
            <path d="M20 13c1.8 3.2 1.8 8 0 13" stroke="#64748b" stroke-width="1.2" stroke-linecap="round"/>
            <path d="M20 12.5c1-3.5 4.2-5 7-4-1 3-3.5 4.5-7 4z" fill="#2dd4bf" stroke="#ccfbf1" stroke-width="1"/>
        `,
        // 7: Gemini's Pot — Vaso passivo ornamental
        7: `
            <rect x="6" y="6" width="28" height="28" rx="9" fill="rgba(168, 85, 247, 0.16)" stroke="rgba(192, 132, 252, 0.48)" stroke-width="1.2"/>
            <path d="M14 13h12l-1.5 3c3 2 3.5 6.5 1.5 10.5-.7 1.4-2 2.5-3.5 2.5h-5c-1.5 0-2.8-1.1-3.5-2.5-2-4-1.5-8.5 1.5-10.5L14 13z" fill="#8b5cf6" stroke="#e9d5ff" stroke-width="1.4" stroke-linejoin="round"/>
            <ellipse cx="20" cy="12.5" rx="6.5" ry="2" fill="#f5b942" stroke="#fef3c7" stroke-width="1.1"/>
        `,
        // Food generic (0,1,2,3)
        food: `
            <rect x="6" y="6" width="28" height="28" rx="9" fill="rgba(251, 113, 133, 0.14)" stroke="rgba(251, 113, 133, 0.45)" stroke-width="1.2"/>
            <path d="M12 22c0-4.5 3.6-8 8-8s8 3.5 8 8-3.6 7-8 7-8-2.5-8-7z" fill="#f97316" stroke="#fed7aa" stroke-width="1.4"/>
            <circle cx="17" cy="20" r="1.5" fill="#fff7ed"/>
        `,
        // 0 / none — Selo neutro
        0: `
            <rect x="6" y="6" width="28" height="28" rx="9" fill="rgba(148, 163, 184, 0.1)" stroke="rgba(148, 163, 184, 0.32)" stroke-width="1.2"/>
            <circle cx="20" cy="20" r="7.5" stroke="#94a3b8" stroke-width="1.6" stroke-dasharray="3 2.5"/>
            <path d="M16.5 20l2.3 2.3 4.8-4.8" stroke="#34d399" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        `
    };

    const ACTION_SVGS = {
        // Hard Drills
        Pull: `
            <rect x="5" y="5" width="30" height="30" rx="10" fill="rgba(245, 158, 11, 0.18)" stroke="rgba(245, 185, 66, 0.55)" stroke-width="1.3"/>
            <path d="M11 25h12l-2-9h-8l-2 9z" fill="#f59e0b" stroke="#fde68a" stroke-width="1.4" stroke-linejoin="round"/>
            <circle cx="17" cy="13.5" r="2.5" stroke="#fde68a" stroke-width="1.5"/>
            <path d="M24 21h6M27 18l3 3-3 3" stroke="#fef3c7" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        `,
        Meditate: `
            <rect x="5" y="5" width="30" height="30" rx="10" fill="rgba(16, 185, 129, 0.18)" stroke="rgba(52, 211, 153, 0.55)" stroke-width="1.3"/>
            <polygon points="20,9 29,20 20,31 11,20" fill="#10b981" fill-opacity="0.35" stroke="#6ee7b7" stroke-width="1.5" stroke-linejoin="round"/>
            <circle cx="20" cy="20" r="3.5" fill="#34d399" stroke="#ecfdf5" stroke-width="1.2"/>
        `,
        Leap: `
            <rect x="5" y="5" width="30" height="30" rx="10" fill="rgba(168, 85, 247, 0.18)" stroke="rgba(192, 132, 252, 0.55)" stroke-width="1.3"/>
            <path d="M10 27c2-9 7.5-14 15-14" stroke="#c084fc" stroke-width="2.2" stroke-linecap="round"/>
            <path d="M21 10l6 3-3 6" stroke="#f3e8ff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M11 28h18" stroke="rgba(233, 213, 255, 0.45)" stroke-width="1.4" stroke-linecap="round"/>
        `,
        Swim: `
            <rect x="5" y="5" width="30" height="30" rx="10" fill="rgba(14, 165, 233, 0.18)" stroke="rgba(56, 189, 248, 0.55)" stroke-width="1.3"/>
            <path d="M10 17c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/>
            <path d="M10 24c2.5-2 5-2 7.5 0s5 2 7.5 0 3.5-1.5 5 0" stroke="#7dd3fc" stroke-width="2" stroke-linecap="round"/>
            <circle cx="20" cy="12" r="2.2" fill="#bae6fd"/>
        `,
        // Light Drills
        Run: `
            <rect x="5" y="5" width="30" height="30" rx="10" fill="rgba(244, 63, 94, 0.16)" stroke="rgba(251, 113, 133, 0.5)" stroke-width="1.3"/>
            <path d="M10 21h5l2.5-6 4 10 2.5-4h6" stroke="#fb7185" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
        `,
        Domino: `
            <rect x="5" y="5" width="30" height="30" rx="10" fill="rgba(245, 158, 11, 0.14)" stroke="rgba(245, 185, 66, 0.45)" stroke-width="1.3"/>
            <rect x="11" y="13" width="7" height="14" rx="1.5" fill="#fbbf24" stroke="#fef3c7" stroke-width="1.2"/>
            <rect x="21" y="12" width="7" height="14" rx="1.5" transform="rotate(14 24 19)" fill="#f59e0b" stroke="#fef3c7" stroke-width="1.2"/>
        `,
        Study: `
            <rect x="5" y="5" width="30" height="30" rx="10" fill="rgba(16, 185, 129, 0.14)" stroke="rgba(52, 211, 153, 0.45)" stroke-width="1.3"/>
            <path d="M11 13.5c3-1 6-.5 9 1.5 3-2 6-2.5 9-1.5v13c-3-1-6-.5-9 1.5-3-2-6-2.5-9-1.5v-13z" fill="rgba(52, 211, 153, 0.28)" stroke="#6ee7b7" stroke-width="1.4" stroke-linejoin="round"/>
            <line x1="20" y1="15" x2="20" y2="28" stroke="#a7f3d0" stroke-width="1.3"/>
        `,
        Shoot: `
            <rect x="5" y="5" width="30" height="30" rx="10" fill="rgba(14, 165, 233, 0.15)" stroke="rgba(56, 189, 248, 0.48)" stroke-width="1.3"/>
            <circle cx="20" cy="20" r="9" stroke="#38bdf8" stroke-width="1.6"/>
            <circle cx="20" cy="20" r="4.5" stroke="#7dd3fc" stroke-width="1.5"/>
            <circle cx="20" cy="20" r="1.8" fill="#e0f2fe"/>
        `,
        Dodge: `
            <rect x="5" y="5" width="30" height="30" rx="10" fill="rgba(192, 132, 252, 0.15)" stroke="rgba(192, 132, 252, 0.48)" stroke-width="1.3"/>
            <path d="M11 15h14M14 20h15M10 25h12" stroke="#c084fc" stroke-width="2" stroke-linecap="round"/>
            <polyline points="24 12 28 15 24 18" stroke="#f3e8ff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        `,
        Endure: `
            <rect x="5" y="5" width="30" height="30" rx="10" fill="rgba(129, 140, 248, 0.16)" stroke="rgba(129, 140, 248, 0.48)" stroke-width="1.3"/>
            <path d="M20 9l9 3.8v6.2c0 5.4-3.8 9.6-9 11.2-5.2-1.6-9-5.8-9-11.2v-6.2L20 9z" fill="rgba(129, 140, 248, 0.35)" stroke="#a5b4fc" stroke-width="1.5"/>
        `,
        // Acoes especiais
        rest: `
            <rect x="5" y="5" width="30" height="30" rx="10" fill="rgba(45, 212, 191, 0.16)" stroke="rgba(45, 212, 191, 0.5)" stroke-width="1.3"/>
            <path d="M24.5 23.2A7.8 7.8 0 0 1 15.8 11.5a8 8 0 1 0 10.7 10.7c-.6.4-1.3.8-2 1z" fill="#2dd4bf" stroke="#ccfbf1" stroke-width="1.3"/>
            <circle cx="26.5" cy="13.5" r="1.3" fill="#fef3c7"/>
            <circle cx="29" cy="17.5" r="0.9" fill="#fef3c7"/>
        `,
        freeze: `
            <rect x="5" y="5" width="30" height="30" rx="10" fill="rgba(45, 212, 191, 0.2)" stroke="rgba(103, 232, 249, 0.7)" stroke-width="1.4"/>
            <path d="M20 9v22M10.5 14.5l19 11M29.5 14.5l-19 11" stroke="#67e8f9" stroke-width="1.8" stroke-linecap="round"/>
            <circle cx="20" cy="20" r="3" fill="#cffafe"/>
        `,
        errantry: `
            <rect x="5" y="5" width="30" height="30" rx="10" fill="rgba(245, 185, 66, 0.16)" stroke="rgba(245, 185, 66, 0.5)" stroke-width="1.3"/>
            <circle cx="20" cy="20" r="9.5" stroke="#f5b942" stroke-width="1.6"/>
            <polygon points="24,16 21.5,21.5 16,24 18.5,18.5" fill="#2dd4bf" stroke="#fef3c7" stroke-width="1"/>
        `,
        tournament: `
            <rect x="5" y="5" width="30" height="30" rx="10" fill="rgba(245, 185, 66, 0.18)" stroke="rgba(245, 185, 66, 0.55)" stroke-width="1.3"/>
            <path d="M14 12h12v6a6 6 0 0 1-12 0v-6z" fill="#f5b942" stroke="#fef3c7" stroke-width="1.3"/>
            <path d="M20 24v5M16 29h8" stroke="#fde68a" stroke-width="1.6" stroke-linecap="round"/>
        `
    };

    const GameIcons = {
        item(itemId, size = 36) {
            const id = Number(itemId) || 0;
            let inner = ITEM_SVGS[id];
            if (!inner) {
                inner = (id >= 1 && id <= 3) ? ITEM_SVGS.food : ITEM_SVGS[0];
            }
            return wrapSvg(inner, size, `game-item-ico item-${id}`);
        },

        action(actionKey, size = 36) {
            const raw = String(actionKey || 'light');
            const norm = ACTION_SVGS[raw]
                ? raw
                : (ACTION_SVGS[raw.toLowerCase()] ? raw.toLowerCase() : 'Shoot');
            return wrapSvg(ACTION_SVGS[norm], size, `game-action-ico act-${norm.toLowerCase()}`);
        }
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = GameIcons;
    }
    if (root) {
        root.GameIcons = GameIcons;
    }
})(typeof window !== 'undefined' ? window : globalThis);
