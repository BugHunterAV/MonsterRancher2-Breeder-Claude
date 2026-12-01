// scripts/verify.mjs — Suíte de verificação completa do MR2 Breeder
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
const saveParser = require('../js/save_parser.js');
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

async function listFilesRecursive(dir, extFilter = null) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    let out = [];
    for (const ent of entries) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) {
            out = out.concat(await listFilesRecursive(full, extFilter));
        } else if (!extFilter || extFilter.some(ext => ent.name.endsWith(ext))) {
            out.push(full);
        }
    }
    return out;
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

    const chartStat = await fs.stat(path.join(ROOT_DIR, 'vendor', 'chart.umd.min.js'));
    assert.ok(chartStat.size > 50000, 'vendor/chart.umd.min.js deve existir e ser > 50 KB');

    const faviconSvg = await fs.readFile(path.join(ROOT_DIR, 'assets', 'favicon.svg'), 'utf8');
    assert.ok(faviconSvg.includes('<svg'), 'assets/favicon.svg deve ser um SVG válido');

    let emptyUiExists = true;
    try {
        await fs.access(path.join(ROOT_DIR, 'assets', 'ui'));
    } catch {
        emptyUiExists = false;
    }
    assert.equal(emptyUiExists, false, 'Pasta vazia assets/ui deve ter sido removida');

    console.log('PASS: 38 sprites + 38 cards + manifest + Chart.js offline + favicon validados.');
}

async function verifyJsSyntax() {
    const jsFiles = await listFilesRecursive(path.join(ROOT_DIR, 'js'), ['.js']);
    jsFiles.push(path.join(ROOT_DIR, 'sw.js'));
    for (const file of jsFiles) {
        execFileSync(process.execPath, ['--check', file]);
    }
    console.log(`PASS: Sintaxe JS verificada em ${jsFiles.length} arquivos.`);
}

async function verifyNoEmojis() {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
    const targets = [
        path.join(ROOT_DIR, 'index.html'),
        path.join(ROOT_DIR, 'README.md'),
        path.join(ROOT_DIR, 'manifest.webmanifest'),
        path.join(ROOT_DIR, 'sw.js'),
        ...(await listFilesRecursive(path.join(ROOT_DIR, 'css'), ['.css'])),
        ...(await listFilesRecursive(path.join(ROOT_DIR, 'js'), ['.js']))
    ];

    for (const filePath of targets) {
        const text = await fs.readFile(filePath, 'utf8');
        const match = text.match(emojiRegex);
        assert.equal(match, null, `Emoji encontrado em ${path.relative(ROOT_DIR, filePath)}: ${match?.[0]}`);
    }
    console.log(`PASS: Varredura confirmou zero emojis em ${targets.length} arquivos.`);
}

async function verifyCssTokensAndUnlockConsistency() {
    const tokensCss = await fs.readFile(path.join(ROOT_DIR, 'css', 'tokens.css'), 'utf8');
    const definedVars = new Set(Array.from(tokensCss.matchAll(/--([a-zA-Z0-9-]+)\s*:/g)).map(m => m[1]));

    const jsFiles = await listFilesRecursive(path.join(ROOT_DIR, 'js'), ['.js']);
    for (const file of jsFiles) {
        const text = await fs.readFile(file, 'utf8');
        for (const match of text.matchAll(/var\(--([a-zA-Z0-9-]+)\)/g)) {
            assert.ok(definedVars.has(match[1]), `Variável CSS indefinida var(--${match[1]}) em ${path.relative(ROOT_DIR, file)}`);
        }
    }

    for (const [breed, info] of Object.entries(unlocks.BREED_UNLOCKS)) {
        const m = (info.tip || '').match(/(\d+)\s*sem/);
        if (m && variations.PURE_BREED_STATS[breed]) {
            assert.equal(
                Number(m[1]),
                variations.PURE_BREED_STATS[breed].lifespan,
                `Lifespan divergente na dica de ${breed}: tip=${m[1]}, oficial=${variations.PURE_BREED_STATS[breed].lifespan}`
            );
        }
    }
    console.log('PASS: Tokens CSS e consistência de longevidade nos guias validados.');
}

function verifySaveParser() {
    const buf = new ArrayBuffer(0x500);
    const bytes = new Uint8Array(buf);
    const view = new DataView(buf);

    const writeMonster = (offset, name, mainId, subId, stats) => {
        for (let i = 0; i < name.length; i++) bytes[offset + i] = name.charCodeAt(i);
        bytes[offset + 0x10] = mainId;
        bytes[offset + 0x11] = subId;
        stats.forEach((val, idx) => view.setUint16(offset + 0x20 + idx * 2, val, true));
    };

    writeMonster(0x000, 'Collie', 11, 13, [220, 260, 180, 420, 560, 150]); // Tiger / Suezo
    writeMonster(0x200, 'Rex', 8, 8, [300, 320, 210, 340, 290, 280]);     // Zuum / Zuum
    writeMonster(0x400, 'Rex', 8, 8, [300, 320, 210, 340, 290, 280]);     // Duplicado

    const parsed = saveParser.parseSaveBuffer(buf);
    assert.equal(parsed.length, 2, 'parseSaveBuffer deve deduplicar monstros repetidos');
    assert.equal(parsed[0].name, 'Collie');
    assert.equal(parsed[0].main, 'Tiger');
    assert.equal(parsed[0].sub, 'Suezo');
    assert.deepEqual(parsed[0].stats, [220, 260, 180, 420, 560, 150]);
    assert.equal(parsed[1].main, 'Zuum');
    assert.equal(parsed[1].sub, 'Zuum');

    // Testa fallback 0x10 offset
    const fallbackBuf = new ArrayBuffer(0x100);
    const fBytes = new Uint8Array(fallbackBuf);
    const fView = new DataView(fallbackBuf);
    const name = 'Mocchi';
    for (let i = 0; i < name.length; i++) fBytes[0x30 + i] = name.charCodeAt(i);
    fBytes[0x30 + 0x10] = 40;
    fBytes[0x30 + 0x11] = 40;
    [150, 140, 130, 160, 120, 150].forEach((v, idx) => fView.setUint16(0x30 + 0x20 + idx * 2, v, true));
    const parsedFallback = saveParser.parseSaveBuffer(fallbackBuf);
    assert.equal(parsedFallback.length, 1);
    assert.equal(parsedFallback[0].main, 'Mocchi');

    console.log('PASS: save_parser.js validado (alinhamento 0x200, fallback 0x10 e deduplicação).');
}

function verifyStorage() {
    const storeMap = new Map();
    globalThis.localStorage = {
        getItem: k => (storeMap.has(k) ? storeMap.get(k) : null),
        setItem: (k, v) => storeMap.set(k, String(v)),
        removeItem: k => storeMap.delete(k)
    };

    assert.equal(storage.getTheme(), 'dark');
    storage.setTheme('light');
    assert.equal(storage.getTheme(), 'light');

    const added1 = storage.saveToFreezer({
        name: 'Collie',
        main: 'Tiger',
        sub: 'Suezo',
        stats: [200, 220, 180, 350, 410, 150],
        note: 'Velocista Rank B',
        tags: ['Speed', 'Torneio']
    });
    assert.ok(added1.id);
    assert.equal(added1.note, 'Velocista Rank B');
    assert.deepEqual(added1.tags, ['Speed', 'Torneio']);

    const updated = storage.updateFreezerMonster(added1.id, { name: 'Collie S', note: 'Rank S' });
    assert.equal(updated.name, 'Collie S');
    assert.equal(updated.note, 'Rank S');

    const batchRes = storage.addManyToFreezer([
        { name: 'Collie S', main: 'Tiger', sub: 'Suezo', stats: [200, 220, 180, 350, 410, 150] },
        { name: 'Rex', main: 'Zuum', sub: 'Zuum', stats: [250, 260, 150, 280, 240, 220] }
    ]);
    assert.equal(batchRes.added, 1, 'addManyToFreezer deve evitar duplicados exatos');
    assert.equal(batchRes.total, 2);

    storage.saveUnlockedBreeds(['Dragon', 'Joker']);
    const exported = storage.exportFreezerJSON();
    const parsedExport = JSON.parse(exported);
    assert.equal(parsedExport.version, 3);
    assert.ok(parsedExport.unlockedBreeds.includes('Dragon'));

    storeMap.clear();
    const imp = storage.importFreezerJSON(exported);
    assert.equal(imp.added, 2);
    assert.ok(imp.unlockedAdded >= 2);
    assert.ok(storage.getUnlockedBreeds().includes('Dragon'));

    const rareTiger = variations.RARES_BY_MAIN['Tiger'][0];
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

    console.log('PASS: storage.js validado (tema, edição na geladeira, lote, backup v3 e hash).');
}

function verifyEngines() {
    // Icons SVG
    for (let i = 0; i < 6; i++) {
        assert.ok(icons.stat(i).includes('<svg'), `Icons.stat(${i}) deve retornar SVG`);
    }
    ['brandDisc', 'dadgeEmblem', 'unlock', 'list', 'key', 'award', 'sun', 'moon', 'scale', 'layers', 'table', 'radar', 'tag', 'arrowUp'].forEach(fn => {
        assert.ok(icons[fn]().includes('<svg'), `Icons.${fn}() deve retornar SVG`);
    });

    // Variações oficiais
    assert.equal(variations.VARIATIONS.length, 415);
    assert.equal(variations.VARIATIONS.filter(v => v.isPure).length, 38);
    assert.equal(variations.VARIATIONS.filter(v => !v.isPure && !v.isRare).length, 296);
    assert.equal(variations.VARIATIONS.filter(v => v.isRare).length, 81);

    // Unlocks
    assert.equal(Object.keys(unlocks.BREED_UNLOCKS).length, 38);
    assert.equal(data.STARTER_BREEDS.length, 16);
    assert.equal(data.UNLOCKABLE_BREEDS.length, 22);

    // Dadge tier B color fix
    const tierB = breeding.dadge_evaluation(2, 6);
    assert.equal(tierB.color, 'var(--teal)');

    // Breeding & bloodStrength
    const sim = breeding.calc_all_combos('Tiger', 'Suezo', [150, 140, 220, 310, 260, 110], 'Zuum', 'Suezo', [200, 180, 170, 240, 220, 160]);
    assert.ok(sim.best_child && sim.children.length >= 4);
    assert.ok(sim.children.every(c => variations.hasValidCombo(c.main, c.sub)));
    assert.ok(typeof sim.best_child.bloodStrength === 'number' && typeof sim.best_child.arenaSpeed === 'number');

    // Diagnostic com valor exato e aplicável (sem empate) e proteção contra empates
    const misalignedSim = breeding.calc_all_combos('Tiger', 'Tiger', [400, 100, 220, 300, 260, 100], 'Tiger', 'Tiger', [400, 100, 220, 300, 260, 100]);
    const diag = breeding.generate_diagnostic(misalignedSim.parent1, misalignedSim.parent2, misalignedSim.best_child);
    assert.ok(diag.tips.length >= 1, 'Diagnóstico deve retornar dicas para pais desalinhados');
    const applyTip = diag.tips.find(t => t.canApply && t.suggestedStat !== null);
    assert.ok(applyTip, 'Diagnóstico deve incluir ao menos uma dica aplicável com valor numérico');

    const p1StatsAfter = misalignedSim.parent1.stats.slice();
    p1StatsAfter[applyTip.statIndex] = applyTip.suggestedStat;
    const afterSim = breeding.calc_all_combos('Tiger', 'Tiger', p1StatsAfter, 'Tiger', 'Tiger', [400, 100, 220, 300, 260, 100]);
    assert.ok(afterSim.best_child.matches_p1 > misalignedSim.best_child.matches_p1, 'Aplicar dica do diagnóstico deve melhorar o alinhamento');

    const tiedSim = breeding.calc_all_combos('Tiger', 'Tiger', [300, 100, 100, 100, 100, 100], 'Tiger', 'Tiger', [300, 100, 100, 100, 100, 100]);
    const tiedDiag = breeding.generate_diagnostic(tiedSim.parent1, tiedSim.parent2, tiedSim.best_child);
    assert.ok(tiedDiag.tips.every(t => !t.canApply), 'Empates que não melhoram o score não devem oferecer botão Aplicar');

    // Pai ??? não herda ???
    const rareTiger = variations.RARES_BY_MAIN['Tiger'][0];
    const simRare = breeding.calc_all_combos('Tiger', rareTiger.subKey, rareTiger.baseline, 'Zuum', 'Zuum', [200, 180, 170, 240, 220, 160]);
    assert.ok(simRare.children.length > 0);
    assert.ok(simRare.children.every(c => !variations.isRareSubKey(c.sub) && variations.hasValidCombo(c.main, c.sub)));

    // Advisor
    const advPartners = advisor.findBestPartners({ main: 'Tiger', sub: 'Suezo', stats: [150, 140, 220, 310, 260, 110] }, { starterOnly: true, limit: 5 });
    assert.ok(Array.isArray(advPartners) && advPartners.length > 0);

    // Explorer + Disc Chip
    const p1Tiger = { main: 'Tiger', sub: 'Suezo', stats: [220, 260, 180, 420, 560, 150] };
    const expNoChip = explorer.exploreFromMonster(p1Tiger, { mode: 'raw', focusStats: [4], purePartnersOnly: true, limit: 5 });
    const expWithChip = explorer.exploreFromMonster(p1Tiger, { mode: 'raw', focusStats: [4], purePartnersOnly: true, seasoning: 'DuckenChip', limit: 5 });
    const baseItem = expNoChip.results[0];
    const chipItem = expWithChip.results.find(r => r.p2Main === baseItem.p2Main && r.childMain === baseItem.childMain && r.childSub === baseItem.childSub);
    assert.ok(chipItem && chipItem.raw.predictedStats[4] === Math.min(999, baseItem.raw.predictedStats[4] + 50), 'DuckenChip deve somar +50 em Speed no Explorer');

    // Explorer híbrido performance
    const t0 = performance.now();
    const expHybrid = explorer.exploreFromMonster(p1Tiger, {
        mode: 'compare',
        focusStats: [4],
        starterOnly: false,
        purePartnersOnly: false,
        limit: 12
    });
    const elapsedMs = performance.now() - t0;
    assert.ok(expHybrid.results.length > 0);
    assert.ok(elapsedMs < 250, `Exploração com híbridos levou ${elapsedMs.toFixed(1)}ms (limite 250ms)`);

    // Target Breeder (padrão, Disc Chip e Pai 1 Travado)
    const tgtPreset = target.generateTargetPreset('Tiger', 'Suezo', 'balanced');
    const tgtPairs = target.findIdealParents('Tiger', 'Suezo', tgtPreset, { starterOnly: true, seasoning: 'TigerChip', limit: 3 });
    assert.ok(tgtPairs.length > 0);

    const tgtLocked = target.findIdealParents('Tiger', 'Suezo', tgtPreset, {
        lockedParent1: p1Tiger,
        starterOnly: true,
        limit: 3
    });
    assert.ok(tgtLocked.length > 0, 'Target Breeder com Pai 1 travado deve encontrar parceiros');
    assert.ok(tgtLocked.every(r => r.lockedP1 === true && r.p1M === 'Tiger' && r.p1Effort === 0));

    const tgtRare = target.findIdealParents('Tiger', rareTiger.subKey, tgtPreset, { limit: 3 });
    assert.equal(tgtRare.length, 0);

    console.log(`PASS: Motores validados (Explorer híbrido em ${elapsedMs.toFixed(1)}ms).`);
}

async function main() {
    await verifyAssets();
    await verifyJsSyntax();
    await verifyNoEmojis();
    await verifyCssTokensAndUnlockConsistency();
    verifySaveParser();
    verifyStorage();
    verifyEngines();
    console.log('\nTODOS OS TESTES PASSARAM.');
}

main().catch(err => {
    console.error('FALHA NA VERIFICAÇÃO:', err);
    process.exit(1);
});
