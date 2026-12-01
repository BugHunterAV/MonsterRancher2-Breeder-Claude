# MR2 Breeder — Calculadora, Explorador e Guia de Cruzas

Calculadora de combinações, Explorador de 1 Monstro, Planejador Reverso e Catálogo Visual para **Monster Rancher 2 / Monster Rancher 2 DX (Steam)**.  
100% client-side em Vanilla HTML/CSS/JS — funciona abrindo `index.html` direto no navegador ou hospedado estaticamente (Vercel / GitHub Pages).

---

## Como usar

### Opção 1: Rodar localmente
1. Sirva a pasta com qualquer servidor estático (ou abra `index.html` diretamente no navegador).
2. O aplicativo abre pronto para uso, sem instalações ou dependências em runtime.

### Opção 2: Hospedagem estática
Compatível com **Vercel**, **GitHub Pages** ou qualquer host de arquivos estáticos.

---

## Funcionalidades

- **Base Oficial das 38 Raças (MR2 / MR2 DX):** Inclui todas as 38 espécies oficiais (incluindo `Mocchi` e `Ape`), com multiplicadores de ganho reais (`A = 2.0x` até `E = 0.0x`), baselines combinadas (Main + Sub) e longevidades exatas (`60% Main + 40% Sub`).
- **Sprites & Monster Cards Locais (`assets/sprites/` e `assets/cards/`):**
  - Retratos e cards das 38 raças organizados por slug (`assets/sprites/<slug>.png` e `assets/cards/<slug>.png`) + `assets/sprites/manifest.json`.
  - Seletor Visual de Raças acessível a partir do retrato de qualquer monstro.
- **Simular Cruza (com Prévia ao Vivo):**
  - Busca rápida e seleção visual de raças com indicação de Inicial vs Desbloqueável.
  - Prévia instantânea do melhor filhote e nota de compatibilidade enquanto você edita os status.
  - Diagnóstico prático explicando *por que* deu aquela nota e o que ajustar nos pais.
  - Gráfico Radar interativo (Chart.js v4) atualizado ao clicar em qualquer filhote possível.
  - Separação entre **Itens de Fusão** (Secret Seasonings & Disc Chips) e **Projeção de Pêssegos** (Golden/Silver Peach).
- **Explorar com 1 Monstro:**
  - Insira o monstro que você já treinou (ou puxe do Pai 1, da Geladeira ou de um `.sav`).
  - Escolha 1 ou mais **status prioritários** (ex.: só *Speed*, ou *Power + Skill*), ignorando os demais.
  - Compare lado a lado o resultado **Cru (0 treino no 2º monstro)** vs **Com Treino Focado/Otimizado**, vendo exatamente quais status treinar e sugestões de raças compatíveis.
  - Filtre por raças iniciais, parceiros puros (fáceis de obter no Shrine) ou filhote desejado.
- **Planejar Filhote (Target Breeder):**
  - Perfis rápidos de meta (*Iniciante*, *Equilibrado*, *Competitivo*) e cálculo reverso com revalidação exata.
- **Catálogo de Raças:**
  - Galeria visual com todas as 38 espécies, filtro por ganho `A/B` em cada status e visualização do Monster Card completo com atalhos diretos para simular, explorar ou planejar.
- **Geladeira Virtual & Compartilhamento:**
  - Salve monstros localmente (`localStorage`), exporte/importe backup em JSON e compartilhe cruzas por link (`#combo=...`).
  - Leitura local de arquivos `.sav` do MR2 DX com seleção quando múltiplos monstros são detectados.

---

## Como funciona o Breeding no MR2

1. Cada raça tem multiplicadores internos (`2.0x`, `1.5x`, `1.0x`, `0.5x`, `0.0x`) para cada um dos 6 stats.
2. O jogo multiplica os stats atuais pelos multiplicadores (sem limite artificial de 999) e **ordena do maior para o menor**.
3. Essa ordem dos dois pais é comparada com a ordem natural (baseline) do filhote gerado.
4. Quanto mais posições coincidirem (até **6 por pai / 12 no total**), maior o bônus herdado no nascimento.

---

## Disclaimer
Projeto open-source e fan-made. Sem afiliação com Koei Tecmo / Tecmo.
