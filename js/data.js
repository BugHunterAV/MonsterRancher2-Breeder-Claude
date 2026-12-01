// data.js — Base oficial das 38 raças, 415 variações e itens de Monster Rancher 2 / MR2 DX
(function (root) {
    'use strict';

    const varRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./variations_data.js')
        : root;
    const unlockRef = (typeof module !== 'undefined' && module.exports && typeof require === 'function')
        ? require('./unlocks_data.js')
        : root;

    const { PURE_BREED_STATS } = varRef;
    const { BREED_UNLOCKS, ITEM_OBTAIN_GUIDES } = unlockRef;

    const STAT_NAMES  = ["Life", "Power", "Intelligence", "Skill", "Speed", "Defense"];
    const STAT_ABBR   = ["LIF", "POW", "INT", "SKI", "SPD", "DEF"];
    const STAT_KEYS   = ["life", "pow", "int", "skl", "spd", "def"];
    const STAT_COLORS = ["#f43f5e", "#f59e0b", "#10b981", "#0ea5e9", "#c084fc", "#818cf8"];
    const STAT_ICONS  = ["", "", "", "", "", ""];

    // Escala oficial MR2: 1=E (0.0x), 2=D (0.5x), 3=C (1.0x), 4=B (1.5x), 5=A (2.0x)
    const GAIN_TO_MULT = {
        0: 0.0,
        1: 0.0,
        2: 0.5,
        3: 1.0,
        4: 1.5,
        5: 2.0
    };

    const GAIN_TO_GRADE = {
        0: "E",
        1: "E",
        2: "D",
        3: "C",
        4: "B",
        5: "A"
    };

    // Papéis descritivos para busca e exibição; stats/ganhos/lifespan e starter vêm dos dados oficiais MR2 DX
    const BREED_ROLES = {
        "Ape":          "Tanque Físico",
        "Arrow Head":   "Defesa / Tanque",
        "ColorPandora": "Vida / Utilitário",
        "Gaboo":        "Vida / Força / Vel.",
        "Golem":        "Força / Defesa",
        "Hare":         "Veloz / Físico",
        "Hopper":       "Ágil / Velocidade",
        "Jell":         "Equilibrado / Int",
        "Kato":         "Velocidade / Skill",
        "Mocchi":       "Versátil / Iniciante",
        "Monol":        "Físico / Defesa",
        "Naga":         "Atacante Físico",
        "Pixie":        "Mago Ágil",
        "Plant":        "Longevidade / Vida",
        "Suezo":        "Int / Precisão",
        "Tiger":        "Veloz / Precisão",
        "Worm":         "Int / Evolui Beaclon",
        "Zuum":         "Equilibrado",
        "Bajarl":       "Mágico Equilibrado",
        "Baku":         "Vida / Força",
        "Beaclon":      "Tanque / Força",
        "Centaur":      "Precisão / Físico",
        "Dragon":       "Bruto Força + Int",
        "Ducken":       "Velocidade / Skill",
        "Durahan":      "Cavaleiro / Defesa",
        "Gali":         "Mago / Int",
        "Ghost":        "Mago Evasivo",
        "Henger":       "Skill / Velocidade",
        "Jill":         "Força / Int",
        "Joker":        "Int / Skill Extremo",
        "Metalner":     "Skill / Defesa",
        "Mew":          "Veloz / Int",
        "Mock":         "Longevidade / Int",
        "Niton":        "Defesa Pura",
        "Phoenix":      "Mágico Versátil",
        "Undine":       "Skill / Int / Vel.",
        "Wracky":       "Maior Longevidade",
        "Zilla":        "Vida / Força / Def"
    };

    function breedToSlug(name) {
        return String(name || '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');
    }

    function getMonsterSpritePath(name) {
        const slug = breedToSlug(name);
        return slug ? `assets/sprites/${slug}.png` : '';
    }

    function getMonsterCardPath(name) {
        const slug = breedToSlug(name);
        return slug ? `assets/cards/${slug}.png` : '';
    }

    const MONSTER_DATA = {};
    Object.keys(BREED_ROLES).forEach(breed => {
        const pure = PURE_BREED_STATS && PURE_BREED_STATS[breed];
        const unlockInfo = BREED_UNLOCKS && BREED_UNLOCKS[breed];
        const isStarter = unlockInfo ? Boolean(unlockInfo.starter) : false;

        MONSTER_DATA[breed] = {
            gains: pure ? pure.gains.slice() : [3, 3, 3, 3, 3, 3],
            baseline: pure ? pure.baseline.slice() : [100, 100, 100, 100, 100, 100],
            lifespan: pure ? pure.lifespan : 350,
            lifespan_base: pure ? pure.lifespan : 350,
            nature: pure ? pure.nature : 0,
            growthId: pure ? pure.growthId : 1,
            arenaSpeed: pure ? pure.arenaSpeed : 3,
            framesPerGut: pure ? pure.framesPerGut : 12,
            bloodStrength: pure ? pure.bloodStrength : 1,
            starter: isStarter,
            role: BREED_ROLES[breed],
            slug: breedToSlug(breed),
            sprite: getMonsterSpritePath(breed),
            card: getMonsterCardPath(breed)
        };
    });

    const BREED_LIST = Object.keys(MONSTER_DATA).sort();
    const STARTER_BREEDS = BREED_LIST.filter(b => MONSTER_DATA[b].starter);
    const UNLOCKABLE_BREEDS = BREED_LIST.filter(b => !MONSTER_DATA[b].starter);

    // Mantido apenas como fallback legado caso alguma combinação não exista no catálogo oficial
    const SPECIAL_HYBRIDS = {
        "Tiger|Suezo": "Mono Eyed",
        "Zuum|Suezo": "Mustardy",
        "Pixie|Dragon": "Daina",
        "Gali|Suezo": "Furred Gali",
        "Hare|Suezo": "Sledges",
        "Golem|Monol": "Black Golem",
        "Pixie|Golem": "Granity"
    };

    // Itens oficiais reais usados durante a combinação no MR2 / MR2 DX (12 Secret Seasonings + 8 Disc Chips)
    const COMBINING_ITEMS = {
        // Secret Seasonings (forçam a espécie pura resultante)
        "DragonTusk":  { type: "force", main: "Dragon",  sub: "Dragon",  label: "Dragon Tusk",  desc: "Força nascimento de Dragon" },
        "DoubleEdged": { type: "force", main: "Durahan", sub: "Durahan", label: "Double Edged", desc: "Força nascimento de Durahan" },
        "Mask":        { type: "force", main: "Joker",   sub: "Joker",   label: "Joker Mask",   desc: "Força nascimento de Joker" },
        "Stick":       { type: "force", main: "Ghost",   sub: "Ghost",   label: "Stick",        desc: "Força nascimento de Ghost" },
        "Spear":       { type: "force", main: "Centaur", sub: "Centaur", label: "Spear",        desc: "Força nascimento de Centaur" },
        "DuckenDoll":  { type: "force", main: "Ducken",  sub: "Ducken",  label: "Ducken Doll",  desc: "Força nascimento de Ducken" },
        "UndineSlate": { type: "force", main: "Undine",  sub: "Undine",  label: "Undine Slate", desc: "Força nascimento de Undine" },
        "ZillaBeard":  { type: "force", main: "Zilla",   sub: "Zilla",   label: "Zilla Beard",  desc: "Força nascimento de Zilla" },
        "FireFeather": { type: "force", main: "Phoenix", sub: "Phoenix", label: "Fire Feather", desc: "Força nascimento de Phoenix" },
        "MagicPot":    { type: "force", main: "Bajarl",  sub: "Bajarl",  label: "Magic Pot",    desc: "Força nascimento de Bajarl" },
        "BigBoots":    { type: "force", main: "Jill",    sub: "Jill",    label: "Big Boots",    desc: "Força nascimento de Jill" },
        "WrackyDoll":  { type: "force", main: "Wracky",  sub: "Wracky",  label: "Wracky Doll",  desc: "Força nascimento de Wracky" },

        // Disc Chips (somam bônus na combinação)
        "MockChip":    { type: "life", bonus: 10, label: "Mock Chip",   desc: "+10 Semanas de Vida" },
        "PlantChip":   { type: "life", bonus: 10, label: "Plant Chip",  desc: "+10 Semanas de Vida" },
        "TigerChip":   { type: "stat", statIndex: 0, bonus: 50, label: "Tiger Chip",  desc: "+50 LIFE no filhote" },
        "GolemChip":   { type: "stat", statIndex: 1, bonus: 50, label: "Golem Chip",  desc: "+50 POWER no filhote" },
        "PixieChip":   { type: "stat", statIndex: 2, bonus: 50, label: "Pixie Chip",  desc: "+50 INTEL no filhote" },
        "NagaChip":    { type: "stat", statIndex: 3, bonus: 50, label: "Naga Chip",   desc: "+50 SKILL no filhote" },
        "DuckenChip":  { type: "stat", statIndex: 4, bonus: 50, label: "Ducken Chip", desc: "+50 SPEED no filhote" },
        "MonolChip":   { type: "stat", statIndex: 5, bonus: 50, label: "Monol Chip",  desc: "+50 DEFENSE no filhote" }
    };

    if (ITEM_OBTAIN_GUIDES) {
        for (const key in COMBINING_ITEMS) {
            if (ITEM_OBTAIN_GUIDES[key]) {
                COMBINING_ITEMS[key].howToGet = ITEM_OBTAIN_GUIDES[key];
            }
        }
    }

    const DATA_EXPORTS = {
        STAT_NAMES,
        STAT_ABBR,
        STAT_KEYS,
        STAT_COLORS,
        STAT_ICONS,
        GAIN_TO_MULT,
        GAIN_TO_GRADE,
        MONSTER_DATA,
        BREED_LIST,
        STARTER_BREEDS,
        UNLOCKABLE_BREEDS,
        SPECIAL_HYBRIDS,
        COMBINING_ITEMS,
        breedToSlug,
        getMonsterSpritePath,
        getMonsterCardPath
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = DATA_EXPORTS;
    }
    if (root) {
        Object.assign(root, DATA_EXPORTS);
    }
})(typeof window !== 'undefined' ? window : globalThis);
