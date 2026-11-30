# MR2 Breeder — Calculadora & Guia de Cruzas 🐉

Calculadora de combinações, Advisor de Matchmaking e Planejador Reverso para **Monster Rancher 2 / Monster Rancher 2 DX (Steam)**.  
100% client-side em Vanilla HTML/CSS/JS — funciona abrindo `index.html` direto no navegador ou hospedado estaticamente (Vercel / GitHub Pages).

## 🚀 Como usar

### Opção 1: Rodar localmente
1. Dê um duplo clique no arquivo `index.html` (ou sirva a pasta com qualquer servidor estático).
2. O aplicativo abre no navegador pronto para uso, sem instalações.

### Opção 2: Hospedagem estática
Compatível com **Vercel**, **GitHub Pages** ou qualquer host de arquivos estáticos.

---

## ✨ Funcionalidades

- **Base Oficial das 38 Raças (MR2 / MR2 DX):** Inclui todas as 38 espécies oficiais (incluindo `Mocchi` e `Ape`), com multiplicadores de ganho reais (`A = 2.0x` até `E = 0.0x`), baselines combinadas (Main + Sub) e longevidades exatas (`60% Main + 40% Sub`).
- **Simular Cruza (com Prévia ao Vivo):**
  - Busca rápida de raças com indicação de ★ Inicial vs 🔒 Desbloqueável.
  - Prévia instantânea do melhor filhote e nota de compatibilidade enquanto você digita.
  - Diagnóstico prático explicando *por que* deu aquela nota e o que ajustar nos pais.
  - Gráfico Radar interativo (Chart.js v4) atualizado ao clicar em qualquer filhote possível.
  - Separação correta entre **Itens de Fusão** (Secret Seasonings & Disc Chips) e **Projeção de Pêssegos** (Golden/Silver Peach).
- **Achar Parceiro (Advisor):**
  - Encontra os melhores parceiros para o seu Pai 1 com o menor esforço adicional de treino.
  - Opção **"Apenas raças iniciais"** para quem está no começo do jogo.
- **Planejar Filhote (Target Breeder):**
  - Perfis rápidos de meta (*Iniciante*, *Equilibrado*, *Competitivo*) e cálculo reverso ultrarrápido com revalidação exata da nota final.
- **Geladeira Virtual & Compartilhamento:**
  - Salve seus monstros no navegador (`localStorage`), exporte/importe backup em JSON e compartilhe cruzas por link.
  - Leitura local de arquivos `.sav` do MR2 DX com seleção quando múltiplos monstros são detectados.

---

## ⚙️ Como funciona o Breeding no MR2

1. Cada raça tem multiplicadores internos (`2.0x`, `1.5x`, `1.0x`, `0.5x`, `0.0x`) para cada um dos 6 stats.
2. O jogo multiplica os stats atuais pelos multiplicadores (sem limite artificial de 999) e **ordena do maior para o menor**.
3. Essa ordem dos dois pais é comparada com a ordem natural (baseline) do filhote gerado.
4. Quanto mais posições coincidirem (até **6 por pai / 12 no total**), maior o bônus herdado no nascimento!

## ⚖️ Disclaimer
Projeto open-source e fan-made. Sem afiliação com Koei Tecmo / Tecmo.
