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
const gameIcons = require('../js/game_icons.js');
const breeding = require('../js/breeding.js');
const advisor = require('../js/advisor.js');
const explorer = require('../js/explorer.js');
const target = require('../js/target.js');
const copilot = require('../js/copilot.js');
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
    // 1. Bloco nativo MR2 DX (offsets reais + nome codificado MR2)
    const dxBuf = new ArrayBuffer(0x400);
    const dxBytes = new Uint8Array(dxBuf);
    const dxView = new DataView(dxBuf);
    const base = 0x40;

    dxView.setUint16(base + 0x00, 128, true); // Age
    dxBytes[base + 0x04] = 11; // Tiger
    dxBytes[base + 0x08] = 23; // Suezo
    // RAM order: LIF, POW, DEF, SKI, SPD, INT
    [250, 210, 160, 520, 410, 390].forEach((val, idx) => dxView.setUint16(base + 0x0C + idx * 2, val, true));
    dxView.setUint16(base + 0x1C, 190, true); // Lifespan
    dxView.setUint16(base + 0x1E, 320, true); // InitialLifespan
    dxBytes[base + 0x23] = 24; // Fatigue
    dxView.setInt8(base + 0x27, 14); // Stress
    [1, 3, 1, 4, 2, 0].forEach((g, idx) => { dxBytes[base + 0x2C + idx] = g; }); // POW, INT, LIF, SKI, SPD, DEF
    dxBytes[base + 0xB2] = 1; // UsedPeachGold
    dxBytes[base + 0x108] = 5; // ItemDislike = Tablets
    // Nome MR2 encoded: "Collie"
    const mr2Name = [0xB5, 0x02, 0xB5, 0x28, 0xB5, 0x25, 0xB5, 0x25, 0xB5, 0x22, 0xB5, 0x1E, 0xFF];
    mr2Name.forEach((b, i) => { dxBytes[base + 0x16C + i] = b; });
    dxBytes[base + 0x18E] = 3; // Rank B
    dxBytes[base + 0x18F] = 4; // LifeStage Prime
    dxBytes[base + 0x190] = 2; // LifeType LateBloom

    const parsedDx = saveParser.parseSaveBuffer(dxBuf);
    assert.equal(parsedDx.length, 1, 'Scanner DX deve detectar bloco nativo');
    assert.equal(parsedDx[0].name, 'Collie');
    assert.equal(parsedDx[0].main, 'Tiger');
    assert.equal(parsedDx[0].sub, 'Suezo');
    assert.deepEqual(parsedDx[0].stats, [250, 210, 390, 520, 410, 160]);
    assert.deepEqual(parsedDx[0].growthRates, [2, 2, 4, 5, 3, 1]);
    assert.equal(parsedDx[0].fatigue, 24);
    assert.equal(parsedDx[0].stress, 14);
    assert.equal(parsedDx[0].usedPeachGold, true);
    assert.equal(parsedDx[0].itemDislike, 5);
    assert.equal(parsedDx[0].source, 'dx_struct');

    // 2. Fallback legado 0x200 + deduplicacao usando IDs oficiais (11=Tiger, 23=Suezo, 8=Zuum, 25=Mocchi)
    const buf = new ArrayBuffer(0x500);
    const bytes = new Uint8Array(buf);
    const view = new DataView(buf);

    const writeMonster = (offset, name, mainId, subId, stats) => {
        for (let i = 0; i < name.length; i++) bytes[offset + i] = name.charCodeAt(i);
        bytes[offset + 0x10] = mainId;
        bytes[offset + 0x11] = subId;
        stats.forEach((val, idx) => view.setUint16(offset + 0x20 + idx * 2, val, true));
    };

    writeMonster(0x000, 'Collie', 11, 23, [220, 260, 180, 420, 560, 150]); // Tiger / Suezo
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

    // 3. Fallback 0x10 offset
    const fallbackBuf = new ArrayBuffer(0x100);
    const fBytes = new Uint8Array(fallbackBuf);
    const fView = new DataView(fallbackBuf);
    const name = 'Mocchi';
    for (let i = 0; i < name.length; i++) fBytes[0x30 + i] = name.charCodeAt(i);
    fBytes[0x30 + 0x10] = 25;
    fBytes[0x30 + 0x11] = 25;
    [150, 140, 130, 160, 120, 150].forEach((v, idx) => fView.setUint16(0x30 + 0x20 + idx * 2, v, true));
    const parsedFallback = saveParser.parseSaveBuffer(fallbackBuf);
    assert.equal(parsedFallback.length, 1);
    assert.equal(parsedFallback[0].main, 'Mocchi');

    console.log('PASS: save_parser.js validado (struct DX real + CharMap + fallback 0x200/0x10 + deduplicacao).');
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
    ['brandDisc', 'dadgeEmblem', 'unlock', 'list', 'key', 'award', 'sun', 'moon', 'scale', 'layers', 'table', 'radar', 'tag', 'arrowUp', 'activity', 'monitor', 'folder', 'shield', 'alertTriangle', 'play', 'wifi', 'refresh'].forEach(fn => {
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

function verifyCopilotEngine() {
    // 1. Lifespan Index (LI) faixas oficiais
    assert.equal(copilot.calcLifespanIndex(29, 20).extraWeeksLost, 0);
    assert.equal(copilot.calcLifespanIndex(30, 20).extraWeeksLost, 1);
    assert.equal(copilot.calcLifespanIndex(25, 40).extraWeeksLost, 2);
    assert.equal(copilot.calcLifespanIndex(20, 60).extraWeeksLost, 3);
    assert.equal(copilot.calcLifespanIndex(0, 140).extraWeeksLost, 7);

    // 2. Cenario Prime + Golden Peach
    const primeSnap = copilot.buildMockSnapshot('prime_healthy');
    const primeEval = copilot.evaluateCopilot(primeSnap, { spoilerMode: 'minmax', goalMode: 'competitive' });
    assert.equal(primeEval.ready, true);
    assert.equal(primeEval.mode, 'prime_push');
    assert.ok(primeEval.alerts.some(a => a.title.includes('Golden Peach') && a.priority === 'critical'), 'Deve alertar sobre Golden Peach no Prime');
    assert.ok(primeEval.afterOutcome && typeof primeEval.afterOutcome.li === 'number', 'Deve retornar afterOutcome com LI previsto');
    assert.equal(primeEval.projection.length, 3);
    assert.ok('itemId' in primeEval.projection[0] && primeEval.projection[0].drillId, 'Projecao deve incluir itemId e drillId para icones');
    assert.equal(primeEval.metrics.visible, true);

    // Validacao dos icones SVG de jogo (itens e acoes)
    [23, 18, 5, 8, 4, 26, 27, 7, 0].forEach(id => {
        assert.ok(gameIcons.item(id).includes('<svg'), `GameIcons.item(${id}) deve retornar SVG`);
    });
    ['Run', 'Domino', 'Study', 'Shoot', 'Dodge', 'Endure', 'Pull', 'Meditate', 'Leap', 'Swim', 'rest', 'freeze', 'errantry'].forEach(act => {
        assert.ok(gameIcons.action(act).includes('<svg'), `GameIcons.action(${act}) deve retornar SVG`);
    });

    // 3. Modo Treinador esconde numeros internos exatos
    const trainerEval = copilot.evaluateCopilot(primeSnap, { spoilerMode: 'trainer', goalMode: 'competitive' });
    assert.equal(trainerEval.metrics.visible, false);
    assert.equal(trainerEval.metrics.fatigue, undefined);
    assert.equal(trainerEval.metrics.lifespan, undefined);

    // 4. Pos-erro com sobrecarga -> Modo Recuperacao (Rest)
    const overloadSnap = copilot.buildMockSnapshot('post_error_overload');
    const overloadEval = copilot.evaluateCopilot(overloadSnap, { spoilerMode: 'minmax' });
    assert.equal(overloadEval.mode, 'recovery');
    assert.equal(overloadEval.recommendation.actionType, 'rest');

    // 5. Monstro que odeia Tablets -> Alerta de dieta adaptada
    const tabletsSnap = copilot.buildMockSnapshot('hates_tablets');
    const tabletsEval = copilot.evaluateCopilot(tabletsSnap, { spoilerMode: 'minmax' });
    assert.ok(tabletsEval.alerts.some(a => a.title.includes('Tablets')), 'Deve alertar quando monstro odeia Tablets');

    // 6. Orcamento baixo -> Rota economica / Errantry
    const lowGoldSnap = copilot.buildMockSnapshot('low_budget');
    const lowGoldEval = copilot.evaluateCopilot(lowGoldSnap, { spoilerMode: 'trainer' });
    assert.ok(lowGoldEval.alerts.some(a => a.title.includes('Orcamento')), 'Deve detectar orcamento baixo');
    assert.notEqual(lowGoldEval.recommendation.actionType, 'hard');

    // 7. Alinhamento para Cruza (breeding) + ponto de congelar 6/6
    const breedSnap = copilot.buildMockSnapshot('breeding_align');
    const breedEval = copilot.evaluateCopilot(breedSnap, {
        goalMode: 'breeding',
        breedingTarget: { childMain: 'Pixie', childSub: 'Dragon' }
    });
    assert.ok(breedEval.alignment && breedEval.alignment.matches >= 4);

    const alignedSnap = copilot.buildMockSnapshot('breeding_align');
    alignedSnap.monster.stats = [200, 300, 600, 500, 420, 120]; // INT > SKI > SPD > POW > LIF > DEF -> 6/6 Pixie/Dragon
    const freezeEval = copilot.evaluateCopilot(alignedSnap, {
        goalMode: 'breeding',
        breedingTarget: { childMain: 'Pixie', childSub: 'Dragon' }
    });
    assert.equal(freezeEval.alignment.matches, 6);
    assert.equal(freezeEval.mode, 'freeze_ready');
    assert.equal(freezeEval.recommendation.actionType, 'freeze');

    // 8. Stats no teto 999 -> redireciona para stats restantes e nunca recomenda drill em 999
    const cappedSnap = copilot.buildMockSnapshot('stat_capped_999');
    const cappedEval = copilot.evaluateCopilot(cappedSnap, { spoilerMode: 'minmax', goalMode: 'competitive' });
    assert.ok(cappedEval.recommendation.drill, 'Deve recomendar drill para os stats ainda < 999');
    assert.notEqual(cappedEval.recommendation.drill.primary, 2, 'Nao deve recomendar treinar INT=999');
    assert.notEqual(cappedEval.recommendation.drill.primary, 3, 'Nao deve recomendar treinar SKI=999');
    assert.equal(cappedEval.rankedDrills[0].isCapped, false);
    assert.ok(cappedEval.alerts.some(a => a.title.includes('999')), 'Deve informar redirecionamento por stats em 999');

    // 9. Todos os 6 stats em 999 -> modo maxed_out (Torneios)
    const allMaxSnap = copilot.buildMockSnapshot('stat_capped_999');
    allMaxSnap.monster.stats = [999, 999, 999, 999, 999, 999];
    const allMaxEval = copilot.evaluateCopilot(allMaxSnap, { spoilerMode: 'minmax', goalMode: 'competitive' });
    assert.equal(allMaxEval.mode, 'maxed_out');
    assert.equal(allMaxEval.recommendation.actionType, 'tournament');
    assert.equal(allMaxEval.recommendation.drill, null);

    // 10. Protecao contra Hard Drill derrubando stat 999 (ex: POW=999, evita Leap -POW e prefere Dodge)
    const protectPowSnap = copilot.buildMockSnapshot('prime_healthy');
    protectPowSnap.monster.main = 'Hare';
    protectPowSnap.monster.sub = 'Hare';
    protectPowSnap.monster.growthRates = [3, 5, 1, 3, 5, 1];
    protectPowSnap.monster.stats = [300, 999, 150, 320, 420, 120];
    const protectEval = copilot.evaluateCopilot(protectPowSnap, { spoilerMode: 'minmax', goalMode: 'competitive' });
    assert.ok(protectEval.recommendation.drill && protectEval.recommendation.drill.id !== 'Leap', 'Nao deve usar Leap (-POW) quando POW ja e 999');

    // 11. Catalogo de itens completo (nao retorna "ID 1") + bonus Nuts Oil em Henger + alerta lifespan <= 10
    assert.equal(copilot.ITEM_CATALOG[0].label, 'Potato');
    assert.equal(copilot.ITEM_CATALOG[1].label, 'Fish');
    assert.equal(copilot.ITEM_CATALOG[2].label, 'Meat');
    assert.equal(copilot.ITEM_CATALOG[3].label, 'Milk');

    const hengerState = copilot.normalizeSnapshot({
        monster: { name: 'Mech', main: 'Henger', sub: 'Henger', stats: [200, 200, 200, 200, 200, 200], fatigue: 35, stress: 20, lifespan: 8, itemLike: 1, itemDislike: 0 }
    });
    const tigerState = copilot.normalizeSnapshot({
        monster: { name: 'Tig', main: 'Tiger', sub: 'Tiger', stats: [200, 200, 200, 200, 200, 200], fatigue: 35, stress: 20, lifespan: 100 }
    });
    const hOut = copilot.simulateActionOutcome(hengerState, 23, 'light');
    const tOut = copilot.simulateActionOutcome(tigerState, 23, 'light');
    assert.ok(hOut.stress < tOut.stress, 'Henger deve ganhar reducao extra de estresse com Nuts Oil');

    const lowLifeEval = copilot.evaluateCopilot(hengerState, { spoilerMode: 'minmax' });
    assert.ok(lowLifeEval.alerts.some(a => a.title.includes('Fim de Vida')), 'Deve alertar quando lifespan <= 10');
    assert.equal(lowLifeEval.metrics.itemLike, 'Fish');
    assert.equal(lowLifeEval.metrics.itemDislike, 'Potato');

    // 12. Curvas de Ciclo de Vida (calcLifeStageFromLifespan)
    // Normal (0): 0..10% Baby(0), 40..55% Prime(4), 55..70% SubPrime(5), 95%+ Twilight(9)
    assert.equal(copilot.calcLifeStageFromLifespan(290, 300, 0).stage, 0);
    assert.equal(copilot.calcLifeStageFromLifespan(165, 300, 0).stage, 4);
    assert.equal(copilot.calcLifeStageFromLifespan(110, 300, 0).stage, 5);
    assert.equal(copilot.calcLifeStageFromLifespan(10, 300, 0).stage, 9);
    // Precocious (1): 25..45% Prime(4), LateBloom (2): 55..70% Prime(4), Sustainable (3): 40..65% Prime(4)
    assert.equal(copilot.calcLifeStageFromLifespan(200, 300, 1).stage, 4);
    assert.equal(copilot.calcLifeStageFromLifespan(120, 300, 2).stage, 4);
    assert.equal(copilot.calcLifeStageFromLifespan(150, 300, 3).stage, 4);

    // 13. advanceMockSnapshot atualiza lifespan (incluindo extraWeeksLost), age e lifeStage
    const demoLowSnap = copilot.buildMockSnapshot('low_budget');
    const initialStageLow = demoLowSnap.monster.lifeStage;
    const initialLifeLow = demoLowSnap.monster.lifespan;
    copilot.advanceMockSnapshot(demoLowSnap, { spoilerMode: 'minmax', goalMode: 'competitive' }, 20);
    assert.equal(demoLowSnap.monster.age, 92);
    assert.ok(demoLowSnap.monster.lifespan <= initialLifeLow - 20, 'Lifespan deve diminuir a cada semana no Demo');
    assert.ok(demoLowSnap.monster.lifeStage > initialStageLow, 'Ciclo de vida deve avancar no Demo ao passar semanas');

    const demoOverSnap = copilot.buildMockSnapshot('post_error_overload');
    const lifeBeforeOver = demoOverSnap.monster.lifespan;
    copilot.advanceMockSnapshot(demoOverSnap, { spoilerMode: 'minmax', goalMode: 'competitive' }, 16);
    assert.ok(demoOverSnap.monster.lifespan < lifeBeforeOver, 'Lifespan deve diminuir no cenario overload');
    assert.equal(demoOverSnap.monster.lifeStage, 4, 'Zuum Pre-Prime deve atingir Prime apos ~16 semanas');

    // 14. Estimativa de treino (ganho, % falha/trapaca, Swim bug, item reduz falha, motivos e dicas)
    const primeBaseState = copilot.normalizeSnapshot({
        monster: { name: 'Tester', main: 'Tiger', sub: 'Tiger', stats: [200, 200, 200, 200, 200, 200], growthRates: [1, 3, 4, 5, 3, 1], lifeStage: 4, fatigue: 10, stress: 5, loyalSpoil: 80, loyalFear: 80 }
    });
    const babyBaseState = { ...primeBaseState, lifeStage: 0 };
    const twilightBaseState = { ...primeBaseState, lifeStage: 9 };

    const primeShoot = copilot.estimateDrillOutcome(primeBaseState, 'Shoot', { spoilerMode: 'minmax' });
    const babyShoot = copilot.estimateDrillOutcome(babyBaseState, 'Shoot', { spoilerMode: 'minmax' });
    const twilightShoot = copilot.estimateDrillOutcome(twilightBaseState, 'Shoot', { spoilerMode: 'minmax' });
    const primeEndure = copilot.estimateDrillOutcome(primeBaseState, 'Endure', { spoilerMode: 'minmax' });
    const primeMeditate = copilot.estimateDrillOutcome(primeBaseState, 'Meditate', { spoilerMode: 'minmax' });

    assert.ok(primeShoot.primaryGain.max > babyShoot.primaryGain.max, 'Ganho no Prime deve superar estagio Baby');
    assert.ok(primeShoot.primaryGain.max > twilightShoot.primaryGain.max, 'Ganho no Prime deve superar Crepusculo');
    assert.ok(primeShoot.primaryGain.max > primeEndure.primaryGain.max, 'Grau A deve render mais que grau E');
    assert.ok(primeMeditate.primaryGain.max > primeShoot.primaryGain.max, 'Hard Drill deve render ganho primario maior que Light');
    assert.ok(primeMeditate.secondaryGain && primeMeditate.penaltyDrop, 'Hard Drill deve retornar ganho secundario e penalidade');

    // Swim bug (usa LIF growthRate para DEF)
    const swimLifA = copilot.normalizeSnapshot({ monster: { main: 'Plant', sub: 'Plant', stats: [200, 200, 200, 200, 200, 200], growthRates: [5, 2, 2, 2, 2, 1], lifeStage: 4 } });
    const swimDefA = copilot.normalizeSnapshot({ monster: { main: 'Golem', sub: 'Golem', stats: [200, 200, 200, 200, 200, 200], growthRates: [1, 2, 2, 2, 2, 5], lifeStage: 4 } });
    const swimResLifA = copilot.estimateDrillOutcome(swimLifA, 'Swim');
    const swimResDefA = copilot.estimateDrillOutcome(swimDefA, 'Swim');
    assert.ok(swimResLifA.primaryGain.max > swimResDefA.primaryGain.max, 'Swim deve usar grau de LIF para calcular ganho de DEF');

    // Fadiga/estresse altos aumentam falha; Nuts Oil reduz; Lealdade 90+ zera trapaca
    const tiredState = copilot.normalizeSnapshot({
        monster: { main: 'Zuum', sub: 'Zuum', stats: [200, 200, 200, 200, 200, 200], fatigue: 60, stress: 32, loyalSpoil: 95, loyalFear: 90, lifeStage: 4 }
    });
    const tiredNoItem = copilot.estimateDrillOutcome(tiredState, 'Pull', { itemId: 0, spoilerMode: 'minmax' });
    const tiredNutsOil = copilot.estimateDrillOutcome(tiredState, 'Pull', { itemId: 23, spoilerMode: 'minmax' });
    assert.ok(tiredNoItem.failPct > primeShoot.failPct, 'Fadiga/estresse altos devem aumentar chance de falha');
    assert.ok(tiredNutsOil.itemFailDelta < 0 && tiredNutsOil.failPct < tiredNoItem.failPct, 'Nuts Oil deve reduzir chance de falha');
    assert.equal(tiredNoItem.cheatPct, 0, 'Lealdade >= 90 deve zerar chance de trapaca');
    assert.ok(tiredNoItem.reasons.length > 0 && tiredNoItem.tips.length > 0, 'Estimativa deve explicar motivos e dicas');

    // Modo treinador preserva metrics.visible === false e traz todos os 10 drills com forecast
    const trainerForecastEval = copilot.evaluateCopilot(primeSnap, { spoilerMode: 'trainer', goalMode: 'competitive' });
    assert.equal(trainerForecastEval.metrics.visible, false);
    assert.equal(trainerForecastEval.rankedDrills.length, 10, 'rankedDrills deve listar todos os 10 treinos');
    assert.ok(trainerForecastEval.rankedDrills.every(d => d.forecast && typeof d.forecast.failPct === 'number'));
    assert.ok(trainerForecastEval.recommendation.forecast, 'Recomendacao deve incluir forecast');

    // 15. evaluateMonsterCondition (Lealdade, 5 Estilos, 5 Formas, Treinador vs Min-Max e evolucao no Demo)
    const condMinMax = copilot.evaluateMonsterCondition({ loyalSpoil: 78, loyalFear: 38, form: 2 }, 'minmax');
    assert.equal(condMinMax.loyalty, Math.floor((78 + 38) / 2));
    assert.equal(condMinMax.spoil, 78);
    assert.equal(condMinMax.fear, 38);
    assert.equal(condMinMax.form.value, 2);
    assert.equal(condMinMax.form.key, 'normal');
    assert.equal(condMinMax.style.key, 'soft');

    const condTrainer = copilot.evaluateMonsterCondition({ loyalSpoil: 78, loyalFear: 38, form: 2 }, 'trainer');
    assert.equal(condTrainer.loyalty, Math.floor((78 + 38) / 2));
    assert.equal(condTrainer.spoil, null);
    assert.equal(condTrainer.fear, null);
    assert.equal(condTrainer.form.value, null);
    assert.equal(condTrainer.style.key, 'soft');

    assert.equal(copilot.evaluateMonsterCondition({ loyalSpoil: 10, loyalFear: 80, form: -70 }).style.key, 'spartan');
    assert.equal(copilot.evaluateMonsterCondition({ loyalSpoil: 30, loyalFear: 60, form: -30 }).style.key, 'strict');
    assert.equal(copilot.evaluateMonsterCondition({ loyalSpoil: 50, loyalFear: 50, form: 0 }).style.key, 'even');
    assert.equal(copilot.evaluateMonsterCondition({ loyalSpoil: 90, loyalFear: 20, form: 65 }).style.key, 'doting');

    assert.equal(copilot.evaluateMonsterCondition({ form: -70 }).form.key, 'skinny');
    assert.equal(copilot.evaluateMonsterCondition({ form: -30 }).form.key, 'slim');
    assert.equal(copilot.evaluateMonsterCondition({ form: 0 }).form.key, 'normal');
    assert.equal(copilot.evaluateMonsterCondition({ form: 30 }).form.key, 'plump');
    assert.equal(copilot.evaluateMonsterCondition({ form: 65 }).form.key, 'fat');

    assert.ok(trainerForecastEval.condition && primeEval.condition, 'evaluateCopilot deve retornar condition');

    // advanceMockSnapshot evolui form, loyalSpoil e loyalFear no Demo
    const demoCondSnap = copilot.buildMockSnapshot('prime_healthy');
    const formBefore = demoCondSnap.monster.form;
    const spoilBefore = demoCondSnap.monster.loyalSpoil;
    const fearBefore = demoCondSnap.monster.loyalFear;
    copilot.advanceMockSnapshot(demoCondSnap, { spoilerMode: 'minmax' }, 6);
    assert.ok(
        demoCondSnap.monster.form !== formBefore
        || demoCondSnap.monster.loyalSpoil !== spoilBefore
        || demoCondSnap.monster.loyalFear !== fearBefore,
        'advanceMockSnapshot deve atualizar dinamicamente form e spoil/fear'
    );

    // 16. calcMr2Calendar e evaluateWeeklyCoaching (Mes/Comida, Scold/Praise, Forma)
    const cal0 = copilot.calcMr2Calendar(0);
    assert.equal(cal0.label, 'Abr · Sem 1/4');
    assert.equal(cal0.isFeedWeek, true);
    const cal1 = copilot.calcMr2Calendar(1);
    assert.equal(cal1.isFeedWeek, false);

    // Monstro que odeia Tablets nunca recebe Tablets na monthlyFood
    assert.notEqual(tabletsEval.coaching.monthlyFood.id, 5, 'Nao deve sugerir Tablets quando monstro odeia Tablets');
    assert.ok(trainerForecastEval.coaching && primeEval.coaching, 'evaluateCopilot deve retornar coaching em ambos os modos');

    // Monstro magro recebe Meat e shortTag Engordar
    const thinState = copilot.normalizeSnapshot({ monster: { main: 'Tiger', sub: 'Tiger', stats: [200, 200, 200, 200, 200, 200], form: -30, money: 5000 } });
    const thinCoach = copilot.evaluateWeeklyCoaching(thinState, copilot.evaluateMonsterCondition(thinState), 'light');
    assert.equal(thinCoach.monthlyFood.name, 'Meat');
    assert.equal(thinCoach.formAction.shortTag, 'Engordar');

    // Fear > 80 -> Sem Scold / Reduzir Fear; Spoil alto -> Subir Fear (Scold)
    const highFearState = copilot.normalizeSnapshot({ monster: { main: 'Tiger', sub: 'Tiger', stats: [200, 200, 200, 200, 200, 200], loyalSpoil: 40, loyalFear: 85 } });
    const highFearCoach = copilot.evaluateWeeklyCoaching(highFearState, copilot.evaluateMonsterCondition(highFearState), 'light');
    assert.equal(highFearCoach.discipline.shortTag, 'Reduzir Fear');
    assert.equal(highFearCoach.discipline.zone, 'crit');

    const spoiledState = copilot.normalizeSnapshot({ monster: { main: 'Tiger', sub: 'Tiger', stats: [200, 200, 200, 200, 200, 200], loyalSpoil: 80, loyalFear: 30 } });
    const spoiledCoach = copilot.evaluateWeeklyCoaching(spoiledState, copilot.evaluateMonsterCondition(spoiledState), 'light');
    assert.equal(spoiledCoach.discipline.shortTag, 'Subir Fear (Scold)');

    console.log('PASS: copilot.js validado (LI, Prime/Peach, Recuperacao, Gostos, Orcamento, Treinador vs Min-Max, Teto 999, Ciclo de Vida, Estimativas, Condicao e Coaching).');
}

async function verifyHtmlStatInputs() {
    const html = await fs.readFile(path.join(ROOT_DIR, 'index.html'), 'utf8');
    const statInputs = html.match(/<input type="number" id="(p1|p2|exp|tgt)-(life|pow|int|skl|spd|def)"[^>]*>/g) || [];
    assert.equal(statInputs.length, 24, 'Devem existir 24 inputs numericos de status em index.html');
    for (const tag of statInputs) {
        assert.ok(tag.includes('min="1"') && tag.includes('max="999"'), `Input de status fora do padrao 1..999: ${tag}`);
    }
    console.log('PASS: Todos os 24 inputs de status em index.html validados com min="1" max="999".');
}

async function main() {
    await verifyAssets();
    await verifyJsSyntax();
    await verifyNoEmojis();
    await verifyCssTokensAndUnlockConsistency();
    await verifyHtmlStatInputs();
    verifySaveParser();
    verifyStorage();
    verifyEngines();
    verifyCopilotEngine();
    console.log('\nTODOS OS TESTES PASSARAM.');
}

main().catch(err => {
    console.error('FALHA NA VERIFICAÇÃO:', err);
    process.exit(1);
});
