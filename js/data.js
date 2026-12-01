// data.js — Base oficial das 38 raças e itens de Monster Rancher 2 / MR2 DX
(function (root) {
    'use strict';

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

    // As 38 raças oficiais de Monster Rancher 2 / MR2 DX
    // gains: [Life, Power, Intelligence, Skill, Speed, Defense] (1..5)
    // baseline: [Life, Power, Intelligence, Skill, Speed, Defense]
    // lifespan: semanas base de vida útil (raça pura)
    const MONSTER_DATA = {
        // --- 18 RAÇAS INICIAIS (Starters) ---
        "Ape":          { gains: [4,4,1,3,3,4], baseline: [150,160, 20,120,100,140], lifespan: 500, starter: true,  role: "Tanque Físico" },
        "Arrow Head":   { gains: [3,3,2,2,1,5], baseline: [120, 80, 70, 30, 40,170], lifespan: 500, starter: true,  role: "Defesa / Tanque" },
        "ColorPandora": { gains: [4,1,3,4,3,3], baseline: [130, 80,110, 90,100, 90], lifespan: 500, starter: true,  role: "Vida / Utilitário" },
        "Gaboo":        { gains: [5,4,1,1,4,1], baseline: [190,120, 30, 40,150, 70], lifespan: 450, starter: true,  role: "Vida / Força / Vel." },
        "Golem":        { gains: [4,5,2,2,1,5], baseline: [160,170, 80, 70, 40,180], lifespan: 450, starter: true,  role: "Força / Defesa" },
        "Hare":         { gains: [3,4,1,3,5,1], baseline: [100,110, 60,110,150,120], lifespan: 400, starter: true,  role: "Veloz / Físico" },
        "Hopper":       { gains: [2,3,2,3,5,1], baseline: [ 90,120, 70,120,140, 80], lifespan: 400, starter: true,  role: "Ágil / Velocidade" },
        "Jell":         { gains: [3,2,4,4,2,4], baseline: [100, 90,130,120,110,140], lifespan: 450, starter: true,  role: "Equilibrado / Int" },
        "Kato":         { gains: [2,2,2,4,5,1], baseline: [100,100,100,130,150, 80], lifespan: 450, starter: true,  role: "Velocidade / Skill" },
        "Mocchi":       { gains: [3,3,3,4,4,4], baseline: [110,100,120,140,150,130], lifespan: 450, starter: true,  role: "Versátil / Iniciante" },
        "Monol":        { gains: [2,4,3,4,1,4], baseline: [ 80,170,130,150, 65, 80], lifespan: 350, starter: true,  role: "Físico / Defesa" },
        "Naga":         { gains: [3,4,1,4,2,3], baseline: [120,160,100,150,110,130], lifespan: 350, starter: true,  role: "Atacante Físico" },
        "Pixie":        { gains: [1,2,5,4,4,1], baseline: [ 70, 70,160,120,110, 60], lifespan: 400, starter: true,  role: "Mago Ágil" },
        "Plant":        { gains: [5,1,3,3,2,1], baseline: [160, 40,120,110,100, 70], lifespan: 550, starter: true,  role: "Longevidade / Vida" },
        "Suezo":        { gains: [2,2,4,4,2,2], baseline: [ 95,120,150,130, 95, 90], lifespan: 450, starter: true,  role: "Int / Precisão" },
        "Tiger":        { gains: [2,3,2,4,4,2], baseline: [110,110, 90,130,130, 90], lifespan: 400, starter: true,  role: "Veloz / Precisão" },
        "Worm":         { gains: [3,3,4,3,1,2], baseline: [100,110,140,120, 80, 90], lifespan: 400, starter: true,  role: "Int / Evolui Beaclon" },
        "Zuum":         { gains: [3,3,3,3,3,3], baseline: [110,110,100,110,110,110], lifespan: 450, starter: true,  role: "Equilibrado" },

        // --- 20 RAÇAS DESBLOQUEÁVEIS ---
        "Bajarl":       { gains: [3,2,4,3,2,3], baseline: [110,100,130,110, 90,100], lifespan: 450, starter: false, role: "Mágico Equilibrado" },
        "Baku":         { gains: [4,4,1,3,1,3], baseline: [150,140, 80,100, 80,110], lifespan: 500, starter: false, role: "Vida / Força" },
        "Beaclon":      { gains: [4,5,1,3,2,4], baseline: [140,160, 70,100, 60,150], lifespan: 400, starter: false, role: "Tanque / Força" },
        "Centaur":      { gains: [2,4,3,5,4,2], baseline: [110,150, 90,130,120,110], lifespan: 400, starter: false, role: "Precisão / Físico" },
        "Dragon":       { gains: [3,5,5,3,2,3], baseline: [180,180,130,110, 90,140], lifespan: 250, starter: false, role: "Bruto Força + Int" },
        "Ducken":       { gains: [3,3,3,4,5,1], baseline: [ 70, 80,130,140,100, 50], lifespan: 400, starter: false, role: "Velocidade / Skill" },
        "Durahan":      { gains: [3,4,1,4,2,5], baseline: [120,150, 70,120, 80,160], lifespan: 500, starter: false, role: "Cavaleiro / Defesa" },
        "Gali":         { gains: [1,2,5,4,3,2], baseline: [ 80, 90,150,140,110, 90], lifespan: 450, starter: false, role: "Mago / Int" },
        "Ghost":        { gains: [1,1,5,4,4,1], baseline: [ 70, 80,140,130,140, 70], lifespan: 400, starter: false, role: "Mago Evasivo" },
        "Henger":       { gains: [2,3,4,5,5,2], baseline: [ 90,120,130,140,140, 90], lifespan: 400, starter: false, role: "Skill / Velocidade" },
        "Jill":         { gains: [3,4,4,2,2,3], baseline: [140,160,150,110,100,130], lifespan: 450, starter: false, role: "Força / Int" },
        "Joker":        { gains: [3,3,5,5,2,2], baseline: [120,110,200,190,100, 90], lifespan: 350, starter: false, role: "Int / Skill Extremo" },
        "Metalner":     { gains: [3,2,1,5,1,5], baseline: [ 50, 20, 10,160, 30,170], lifespan: 450, starter: false, role: "Skill / Defesa" },
        "Mew":          { gains: [1,2,4,3,5,1], baseline: [ 90, 90,130,120,140, 80], lifespan: 500, starter: false, role: "Veloz / Int" },
        "Mock":         { gains: [1,2,5,2,2,2], baseline: [200, 70,140, 50, 60, 40], lifespan: 550, starter: false, role: "Longevidade / Int" },
        "Niton":        { gains: [3,2,2,2,2,5], baseline: [ 90, 40, 30, 70, 50,160], lifespan: 450, starter: false, role: "Defesa Pura" },
        "Phoenix":      { gains: [3,3,4,3,3,3], baseline: [110,120,130,120,110, 90], lifespan: 450, starter: false, role: "Mágico Versátil" },
        "Undine":       { gains: [3,1,4,5,4,2], baseline: [ 50, 10,150,110,100, 60], lifespan: 400, starter: false, role: "Skill / Int / Vel." },
        "Wracky":       { gains: [1,2,4,4,5,1], baseline: [ 60, 90,110,110,130, 50], lifespan: 600, starter: false, role: "Maior Longevidade" },
        "Zilla":        { gains: [5,4,1,2,1,4], baseline: [170,150, 50, 90, 60,130], lifespan: 450, starter: false, role: "Vida / Força / Def" }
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

    // Mantém compatibilidade com propriedades legadas (lifespan_base) e adiciona caminhos de sprites/cards
    for (const key in MONSTER_DATA) {
        MONSTER_DATA[key].lifespan_base = MONSTER_DATA[key].lifespan;
        MONSTER_DATA[key].slug = breedToSlug(key);
        MONSTER_DATA[key].sprite = getMonsterSpritePath(key);
        MONSTER_DATA[key].card = getMonsterCardPath(key);
    }

    const BREED_LIST = Object.keys(MONSTER_DATA).sort();
    const STARTER_BREEDS = BREED_LIST.filter(b => MONSTER_DATA[b].starter);

    // Nomes clássicos especiais de alguns híbridos
    const SPECIAL_HYBRIDS = {
        "Tiger|Suezo": "Mono Eye",
        "Zuum|Suezo": "Mustardy",
        "Pixie|Dragon": "Granity",
        "Gali|Suezo": "Furred Gali",
        "Hare|Suezo": "Sledges",
        "Golem|Monol": "Titan",
        "Pixie|Golem": "Jihad"
    };

    // Itens oficiais usados durante a combinação (Secret Seasonings & Disc Chips)
    const COMBINING_ITEMS = {
        // Secret Seasonings (forçam a espécie pura resultante)
        "DragonTusk":  { type: "force", main: "Dragon",   sub: "Dragon",   label: "Dragon Tusk",   desc: "Força nascimento de Dragon" },
        "DoubleEdged": { type: "force", main: "Durahan",  sub: "Durahan",  label: "Double Edged",  desc: "Força nascimento de Durahan" },
        "Mask":        { type: "force", main: "Joker",    sub: "Joker",    label: "Joker Mask",    desc: "Força nascimento de Joker" },
        "Stick":       { type: "force", main: "Ghost",    sub: "Ghost",    label: "Stick",         desc: "Força nascimento de Ghost" },
        "Spear":       { type: "force", main: "Centaur",  sub: "Centaur",  label: "Spear",         desc: "Força nascimento de Centaur" },
        "DuckenDoll":  { type: "force", main: "Ducken",   sub: "Ducken",   label: "Ducken Doll",   desc: "Força nascimento de Ducken" },
        "UndineSlate": { type: "force", main: "Undine",   sub: "Undine",   label: "Undine Slate",  desc: "Força nascimento de Undine" },
        "ZillaBeard":  { type: "force", main: "Zilla",    sub: "Zilla",    label: "Zilla Beard",   desc: "Força nascimento de Zilla" },
        "FireFeather": { type: "force", main: "Phoenix",  sub: "Phoenix",  label: "Fire Feather",  desc: "Força nascimento de Phoenix" },
        "MagicPot":    { type: "force", main: "Bajarl",   sub: "Bajarl",   label: "Magic Pot",     desc: "Força nascimento de Bajarl" },
        "BigBoots":    { type: "force", main: "Jill",     sub: "Jill",     label: "Big Boots",     desc: "Força nascimento de Jill" },
        "WrackyDoll":  { type: "force", main: "Wracky",   sub: "Wracky",   label: "Wracky Doll",   desc: "Força nascimento de Wracky" },
        "HengerDoll":  { type: "force", main: "Henger",   sub: "Henger",   label: "Henger Doll",   desc: "Força nascimento de Henger" },
        "NitonShell":  { type: "force", main: "Niton",    sub: "Niton",    label: "Niton Shell",   desc: "Força nascimento de Niton" },

        // Disc Chips (somam bônus na combinação)
        "MockChip":    { type: "life",  bonus: 10, label: "Mock Chip",   desc: "+10 Semanas de Vida" },
        "PlantChip":   { type: "life",  bonus: 10, label: "Plant Chip",  desc: "+10 Semanas de Vida" },
        "TigerChip":   { type: "stat",  statIndex: 0, bonus: 50, label: "Tiger Chip",  desc: "+50 LIFE no filhote" },
        "GolemChip":   { type: "stat",  statIndex: 1, bonus: 50, label: "Golem Chip",  desc: "+50 POWER no filhote" },
        "PixieChip":   { type: "stat",  statIndex: 2, bonus: 50, label: "Pixie Chip",  desc: "+50 INTEL no filhote" },
        "NagaChip":    { type: "stat",  statIndex: 3, bonus: 50, label: "Naga Chip",   desc: "+50 SKILL no filhote" },
        "DuckenChip":  { type: "stat",  statIndex: 4, bonus: 50, label: "Ducken Chip", desc: "+50 SPEED no filhote" },
        "MonolChip":   { type: "stat",  statIndex: 5, bonus: 50, label: "Monol Chip",  desc: "+50 DEFENSE no filhote" }
    };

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
