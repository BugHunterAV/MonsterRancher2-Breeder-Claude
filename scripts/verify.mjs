// scripts/verify.mjs — Suite de verificação completa do MR2 Breeder
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const variations = require('../js/variations_data.js');
const unlocks = require('../js/unlocks_data.js');
const data = require('../js/data.js');
const icons = require('../js/icons.js');
const breeding = require('../js/breeding.js');
const advisor = require('../js/advisor.js');
const explorer = require('../js/explorer.js');
const target = require('../js/target.js');
const storage = require('../js/storage.js');

function isValidPng(buf) {
    return (
        buf.length > 500 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a
    );
}

async function verifyAssets() {
    const breeds = Object.keys(data.MONSTER_DATA);
    assert.equal(breeds.length, 38, 'Devem existir exatamente 38 raças');

    const manifestPath = path.join(ROOT_DIR, 'assets', 'sprites', 'manifest.json');
    const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
    assert.equal(manifest.count, 38, 'manifest.json deve registrar 38 sprites');

    for (const breed of breeds) {
        const spriteRel = data.getMonsterSpritePath(breed);
        const cardRel = data.getMonsterCardPath(breed);
        const spriteBuf = await fs.readFile(path.join(ROOT_DIR, spriteRel));
        const cardBuf = await fs.readFile(path.join(ROOT_DIR, cardRel));
        assert.ok(isValidPng(spriteBuf), `Sprite PNG inválido para ${breed}: ${spriteRel}`);
        assert.ok(isValidPng(cardBuf), `Card PNG inválido para ${breed}: ${cardRel}`);
        assert.ok(manifest.sprites[breed], `Ausente no manifest: ${breed}`);
    }
    console.log('PASS: 38 sprites + 38 cards + manifest.json validados.');
}

async function verifyJsSyntax() {
    const jsDir = path.join(ROOT_DIR, 'js');
    const files = (await fs.readdir(jsDir)).filter(f => f.endsWith('.js'));
    for (const file of files) {
        execFileSync(process.execPath, ['--check', path.join(jsDir, file)]);
    }
    console.log(`PASS: Sintaxe JS verificada em ${files.length} arquivos.`);
}

async function verifyNoEmojis() {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
    const targets = [
        path.join(ROOT_DIR, 'index.html'),
        path.join(ROOT_DIR, 'README.md'),
        path.join(ROOT_DIR, 'css', 'style.css')
    ];
    const jsDir = path.join(ROOT_DIR, 'js');
    for (const f of await fs.readdir(jsDir)) {
        if (f.endsWith('.js')) targets.push(path.join(jsDir, f));
    }

    for (const filePath of targets) {
        const text = await fs.readFile(filePath, 'utf8');
        const match = text.match(emojiRegex);
        assert.equal(match, null, `Emoji encontrado em ${path.relative(ROOT_DIR, filePath)}: ${match?.[0]}`);
    }
    console.log('PASS: Varredura confirmou zero emojis em HTML, CSS, JS e README.');
}

function verifyEngines() {
    // Icons SVG
    for (let i = 0; i < 6; i++) {
        assert.ok(icons.stat(i).includes('<svg'), `Icons.stat(${i}) deve retornar SVG`);
    }
    assert.ok(icons.brandDisc().includes('<svg'));
    assert.ok(icons.dadgeEmblem().includes('<svg'));
    assert.ok(icons.unlock().includes('<svg'));
    assert.ok(icons.list().includes('<svg'));
    assert.ok(icons.key().includes('<svg'));
    assert.ok(icons.award().includes('<svg'));

    // Variações oficiais (415 = 38 puras + 296 híbridos + 81 raros ???)
    assert.equal(variations.VARIATIONS.length, 415, 'Devem existir exatamente 415 variações');
    const pureVars = variations.VARIATIONS.filter(v => v.isPure);
    const hybridVars = variations.VARIATIONS.filter(v => !v.isPure && !v.isRare);
    const rareVars = variations.VARIATIONS.filter(v => v.isRare);
    assert.equal(pureVars.length, 38, 'Devem existir 38 variações puras');
    assert.equal(hybridVars.length, 296, 'Devem existir 296 híbridos');
    assert.equal(rareVars.length, 81, 'Devem existir 81 variações raras ???');

    // Guias de desbloqueio (38 raças: 16 iniciais + 22 desbloqueáveis)
    assert.equal(Object.keys(unlocks.BREED_UNLOCKS).length, 38, 'BREED_UNLOCKS deve cobrir todas as 38 raças');
    assert.equal(data.STARTER_BREEDS.length, 16, 'Devem existir 16 raças iniciais no MR2 DX');
    assert.equal(data.UNLOCKABLE_BREEDS.length, 22, 'Devem existir 22 raças desbloqueáveis no MR2 DX');

    // Breeding (apenas combinações reais + variation_name oficial)
    const sim = breeding.calc_all_combos('Tiger', 'Suezo', [150, 140, 220, 310, 260, 110], 'Zuum', 'Suezo', [200, 180, 170, 240, 220, 160]);
    assert.ok(sim.best_child && sim.children.length >= 4, 'calc_all_combos deve gerar filhotes');
    assert.ok(sim.children.every(c => variations.hasValidCombo(c.main, c.sub)), 'Todos os filhotes devem ser combinações válidas do MR2');
    assert.ok(sim.best_child.variation_name && sim.best_child.variation_name.length > 0, 'Filhote deve incluir variation_name');
    const diag = breeding.generate_diagnostic(sim.parent1, sim.parent2, sim.best_child);
    assert.ok(typeof diag.summary === 'string' && diag.summary.length > 0);

    // Pai com variação secreta ??? não herda ??? para o filhote
    const rareTiger = variations.RARES_BY_MAIN['Tiger'][0];
    assert.ok(rareTiger && variations.isRareSubKey(rareTiger.subKey), 'Tiger deve possuir variação secreta ???');
    const simRare = breeding.calc_all_combos('Tiger', rareTiger.subKey, rareTiger.baseline, 'Zuum', 'Zuum', [200, 180, 170, 240, 220, 160]);
    assert.ok(simRare.children.length > 0, 'Cruza com pai ??? deve gerar filhotes válidos');
    assert.ok(simRare.children.every(c => !variations.isRareSubKey(c.sub) && variations.hasValidCombo(c.main, c.sub)), 'Filhote nunca deve herdar sub ???');

    // Advisor
    const advPartners = advisor.findBestPartners({ main: 'Tiger', sub: 'Suezo', stats: [150, 140, 220, 310, 260, 110] }, { starterOnly: true, limit: 5 });
    assert.ok(Array.isArray(advPartners) && advPartners.length > 0, 'findBestPartners deve retornar resultados');

    // Explorer — Foco em Speed [4]
    const p1Tiger = { main: 'Tiger', sub: 'Suezo', stats: [220, 260, 180, 420, 560, 150] };
    const expSpeed = explorer.exploreFromMonster(p1Tiger, {
        mode: 'compare',
        focusStats: [4],
        starterOnly: false,
        purePartnersOnly: true,
        sortBy: 'focus',
        limit: 10
    });
    assert.ok(expSpeed.results.length > 0, 'exploreFromMonster (Speed) deve retornar resultados');
    assert.equal(expSpeed.breedRecommendations.length, 3, 'Deve retornar 3 recomendações de raças');

    // Explorer — allowedBreeds customizado (Minhas Desbloqueadas) + pai raro
    const expCustom = explorer.exploreFromMonster({ main: 'Tiger', sub: rareTiger.subKey, stats: [220, 260, 180, 420, 560, 150] }, {
        mode: 'compare',
        focusStats: [4],
        allowedBreeds: ['Tiger', 'Suezo', 'Zuum', 'Pixie'],
        purePartnersOnly: false,
        limit: 8
    });
    assert.ok(expCustom.results.length > 0, 'exploreFromMonster com pai raro e allowedBreeds deve retornar resultados');
    assert.ok(expCustom.results.every(r => ['Tiger', 'Suezo', 'Zuum', 'Pixie'].includes(r.p2Main) && ['Tiger', 'Suezo', 'Zuum', 'Pixie'].includes(r.p2Sub)), 'allowedBreeds deve restringir parceiros');

    for (const item of expSpeed.results) {
        assert.equal(item.raw.effort, 0, 'Cenário cru deve ter esforço 0');
        assert.ok(item.trained.effort >= 0, 'Cenário treinado deve ter esforço >= 0');

        // Verifica fidelidade 100% com calc_all_combos
        const recheckRaw = breeding.calc_all_combos(p1Tiger.main, p1Tiger.sub, p1Tiger.stats, item.p2Main, item.p2Sub, item.raw.p2Stats);
        const matchRaw = recheckRaw.children.find(c => c.main === item.childMain && c.sub === item.childSub);
        assert.deepEqual(item.raw.predictedStats, matchRaw.predicted_stats, 'Stats cru devem bater exatamente com calc_all_combos');

        const recheckTrained = breeding.calc_all_combos(p1Tiger.main, p1Tiger.sub, p1Tiger.stats, item.p2Main, item.p2Sub, item.trained.p2Stats);
        const matchTrained = recheckTrained.children.find(c => c.main === item.childMain && c.sub === item.childSub);
        assert.deepEqual(item.trained.predictedStats, matchTrained.predicted_stats, 'Stats treinados devem bater exatamente com calc_all_combos');
    }

    // Explorer — Foco múltiplo [1, 3] (Power + Skill)
    const expMulti = explorer.exploreFromMonster(p1Tiger, {
        mode: 'trained',
        focusStats: [1, 3],
        starterOnly: true,
        purePartnersOnly: true
    });
    assert.ok(expMulti.results.length > 0);
    assert.ok(expMulti.results.every(r => r.p2Starter), 'starterOnly deve retornar apenas parceiros iniciais');

    // Explorer — Sem foco []
    const expBalanced = explorer.exploreFromMonster(p1Tiger, {
        mode: 'compare',
        focusStats: [],
        starterOnly: false,
        purePartnersOnly: true
    });
    assert.ok(expBalanced.results.length > 0);

    // Explorer — Híbridos ativados (purePartnersOnly: false) com checagem de performance (< 250ms)
    const t0 = performance.now();
    const expHybrid = explorer.exploreFromMonster(p1Tiger, {
        mode: 'compare',
        focusStats: [4],
        starterOnly: false,
        purePartnersOnly: false,
        limit: 12
    });
    const elapsedMs = performance.now() - t0;
    assert.ok(expHybrid.results.length > 0, 'exploreFromMonster com híbridos deve retornar resultados');
    assert.ok(elapsedMs < 250, `Exploração com híbridos levou ${elapsedMs.toFixed(1)}ms (limite 250ms)`);

    // Target Breeder
    const tgtPreset = target.generateTargetPreset('Tiger', 'Suezo', 'balanced');
    const tgtPairs = target.findIdealParents('Tiger', 'Suezo', tgtPreset, { starterOnly: true, limit: 3 });
    assert.ok(tgtPairs.length > 0, 'findIdealParents deve retornar pares ideais');
    const tgtRare = target.findIdealParents('Tiger', rareTiger.subKey, tgtPreset, { limit: 3 });
    assert.equal(tgtRare.length, 0, 'findIdealParents deve retornar [] para variação ???');

    // Compatibilidade Storage URL hash (incluindo variação rara ???)
    const hash = storage.encodeComboToHash({
        p1: { name: 'Collie', main: 'Tiger', sub: rareTiger.subKey, stats: [150, 140, 220, 310, 260, 110] },
        p2: { name: 'Rex', main: 'Zuum', sub: 'Suezo', stats: [200, 180, 170, 240, 220, 160] },
        seasoning: 'TigerChip',
        goldenPeach: true,
        silverPeach: false
    });
    const decoded = storage.decodeComboFromHash(hash);
    assert.equal(decoded.p1.main, 'Tiger');
    assert.equal(decoded.p1.sub, rareTiger.subKey);
    assert.equal(decoded.seasoning, 'TigerChip');
    assert.equal(decoded.goldenPeach, true);

    console.log(`PASS: Motores validados (Explorer híbrido em ${elapsedMs.toFixed(1)}ms).`);
}

async function main() {
    await verifyAssets();
    await verifyJsSyntax();
    await verifyNoEmojis();
    verifyEngines();
    console.log('\nTODOS OS TESTES PASSARAM.');
}

main().catch(err => {
    console.error('FALHA NA VERIFICAÇÃO:', err);
    process.exit(1);
});
