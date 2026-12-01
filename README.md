# MR2 Breeder — Calculadora, Explorador e Guia de Cruzas

Calculadora de combinações, Explorador de 1 Monstro, Planejador Reverso e Catálogo Visual para **Monster Rancher 2 / Monster Rancher 2 DX (Steam)**.  
100% client-side em Vanilla HTML/CSS/JS com PWA offline e Chart.js embarcado localmente — funciona abrindo `index.html` direto no navegador (`file://`) ou hospedado estaticamente (Vercel / GitHub Pages).

---

## Como usar

### Opção 1: Rodar localmente
1. Sirva a pasta com qualquer servidor estático (ou abra `index.html` diretamente no navegador).
2. O aplicativo abre pronto para uso, sem instalações ou dependências externas em runtime.

### Opção 2: Hospedagem estática / PWA
Compatível com **Vercel**, **GitHub Pages** ou qualquer host estático. Em HTTP/HTTPS, o Service Worker (`sw.js`) habilita funcionamento offline e instalação como aplicativo.

---

## Funcionalidades

- **Base Oficial das 38 Raças e 415 Variações (MR2 / MR2 DX):** Inclui todas as 38 espécies oficiais (38 puras, 296 híbridos e 81 secretos `???` do Shrine), com multiplicadores reais (`A = 2.0x` até `E = 0.0x`), baselines, força de sangue (`bloodStrength`), velocidade na arena, Guts/frame, curva de crescimento e natureza.
- **Sprites & Monster Cards Locais (`assets/sprites/` e `assets/cards/`):**
  - Retratos e cards das 38 raças organizados por slug + `assets/sprites/manifest.json`.
  - Seletor Visual de Raças acessível a partir do retrato de qualquer monstro.
- **Simular Cruza (com Prévia ao Vivo e Multi-Geração):**
  - Sliders interativos e botões `-50` / `+50` nos status, com prévia instantânea enquanto você edita.
  - **Alinhamento Genético Visual (`#1` a `#6`)** comparando Pai 1, Pai 2 e o Alvo do Filhote.
  - **Diagnóstico acionável** com valores numéricos exatos e botão **Aplicar** direto no ajuste sugerido.
  - Alternância entre **Gráfico Radar** (com legenda interativa e base natural) e **Tabela comparativa de deltas**.
  - **Promoção Multi-Geração:** envie qualquer filhote previsto direto para Pai 1, Pai 2 ou Geladeira com um clique.
  - Separação entre **Secret Seasonings**, **Disc Chips** e **Projeção de Pêssegos** (Golden/Silver Peach).
- **Explorar com 1 Monstro:**
  - Insira o monstro treinado (ou puxe do Pai 1, Geladeira ou `.sav`), selecione status prioritários e um **Disc Chip** opcional.
  - Compare lado a lado o resultado **Cru (0 treino no 2º monstro)** vs **Com Treino Otimizado**.
  - Filtre por pool de raças (*Todas*, *Minhas Desbloqueadas* ou *Iniciais*), parceiros puros ou filhote desejado.
- **Planejar Filhote (Target Breeder):**
  - Perfis rápidos (*Iniciante*, *Equilibrado*, *Competitivo*), cálculo reverso completo, suporte a **Disc Chips** e modo **Pai 1 Travado** (para calcular apenas o parceiro ideal para um monstro que você já tem).
- **Catálogo de Raças, Ranking Global (415) e Comparador:**
  - Visão das 38 espécies com controle de progresso de desbloqueios (`16/38` iniciais + `22` desbloqueáveis) e guias passo a passo.
  - **Ranking Global das 415 Variações** com ordenação por Total Base, Ganhos, Longevidade, Guts ou atributo individual.
  - **Curva de Crescimento SVG** e **Barra de Natureza** no modal de detalhes.
  - **Comparador Lado a Lado** para confrontar quaisquer 2 variações e enviá-las direto para a Calculadora.
- **Geladeira Virtual, `.sav` e Tema Claro/Escuro:**
  - Busca, notas, tags e edição inline na Geladeira (`localStorage`), com backup unificado em JSON (monstros + desbloqueios) e links compartilháveis (`#combo=...`).
  - Leitura local de arquivos `.sav` do MR2 DX com opção de **importar todos os monstros encontrados para a Geladeira** de uma vez.
  - Alternância entre **Tema Escuro (Studio)** e **Tema Claro**.

---

## Verificação automatizada

Execute a suíte de verificação com Node.js:

```bash
node scripts/verify.mjs
```

---

## Disclaimer
Projeto open-source e fan-made. Sem afiliação com Koei Tecmo / Tecmo.
