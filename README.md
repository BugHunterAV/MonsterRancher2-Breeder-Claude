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
- **Geladeira Virtual, Saves DX e Tema Claro/Escuro:**
  - Busca, notas, tags e edição inline na Geladeira (`localStorage`), com backup unificado em JSON (monstros + desbloqueios) e links compartilháveis (`#combo=...`).
  - Leitura local de arquivos de save do MR2 DX (`BISLPS-*` e `.sav`) usando o mapa oficial `MonsterGenus` e decodificação de texto do MR2, com opção de **importar todos os monstros encontrados para a Geladeira** de uma vez.
  - Alternância entre **Tema Escuro (Studio)** e **Tema Claro**.
- **Copiloto Live & Segunda Tela (`MR2 DX Steam`):**
  - **Ponte Local Read-Only (`bridge/copiloto.bat`):** script 100% em Python padrão (sem instalações extras) que lê `MF2.exe` apenas em modo leitura (`PROCESS_VM_READ`) e envia os dados em tempo real via WebSocket para o navegador na sua segunda tela. Caso o Python não esteja instalado em outro PC, o `.bat` avisa e oferece instalação automática via `winget`.
  - **Vigiar Pasta de Save (sem Python):** no Chrome/Edge, selecione `Documentos\KoeiTecmo\mfdx_en\` uma vez para atualizar automaticamente a cada save/autosave.
  - **Motor Não-Linear ("GPS de Treino"):** recalcula a melhor jogada semana a semana com base em Fadiga, Estresse, Índice de Vida (`LI = Stress x 2 + Fatigue`), Estágio (`Prime`, janela de *Golden/Silver Peach* e *Errantry*), orçamento, gostos ocultos (`ItemDislike`) e alinhamento genético para cruza (avisando quando congelar).
  - **Treinador vs Min-Max:** alterne entre o **Modo Treinador (Sem Spoilers)** e o **Modo Min-Max (Raio-X completo)**, além de **Modo Segunda Tela** compacto e 5 cenários Demo para testar sem o jogo aberto.

---

## Como usar o Copiloto Live em outro PC (Windows / Steam)

1. Baixe/clone este repositório no PC onde o **Monster Rancher 1 & 2 DX** está instalado.
2. Execute `bridge/copiloto.bat` (ou use **Vigiar Pasta Save** na aba *Copiloto Live* se preferir não usar Python).
3. Para testar sem o jogo instalado, abra `bridge/copiloto_demo.bat` ou escolha um cenário em **Demo sem jogo** na aba *Copiloto Live*.
4. Consulte [bridge/README_COPILOTO.md](bridge/README_COPILOTO.md) para detalhes completos.

---

## Verificação automatizada

Execute as suítes de verificação (Node.js + Python):

```bash
node scripts/verify.mjs
python bridge/test_bridge.py
```

---

## Disclaimer
Projeto open-source e fan-made. Sem afiliação com Koei Tecmo / Tecmo.
