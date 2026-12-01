# MR2 DX Copiloto — Guia Rapido de Instalacao e Uso

Este diretorio contem a ponte local opcional para conectar o **MR2 Breeder** ao **Monster Rancher 2 DX (Steam)** em tempo real na sua segunda tela.

---

## O que voce precisa em outro PC Windows

1. Baixe ou clone este repositorio no PC onde o jogo esta instalado.
2. **Opcao 1 — Ao Vivo (recomendada para segunda tela):**
   - De duplo clique em `bridge/copiloto.bat`.
   - Se o **Python 3** ainda nao estiver instalado naquele PC, o proprio script avisa com instrucoes passo a passo e oferece a instalacao automatica via `winget`.
   - Quando estiver tudo certo, o script sobe o servidor local (`127.0.0.1:8765`), abre o navegador na aba **Copiloto Live** ja conectado, e passa a ler o processo `MF2.exe` em modo **100% somente leitura** (`PROCESS_VM_READ`).
   - Voce pode abrir o jogo antes ou depois de rodar `copiloto.bat` — a conexao detecta automaticamente.

3. **Opcao 2 — Sem Python (Vigiar Pasta de Save):**
   - Abra `index.html` no **Google Chrome** ou **Microsoft Edge** (ou acesse o site hospedado).
   - Va na aba **Copiloto Live** e clique em **Vigiar Pasta de Save**.
   - Selecione a pasta de saves do MR2 DX:
     `Documentos\KoeiTecmo\mfdx_en\`
   - Sempre que o jogo salvar ou fizer autosave, o Copiloto atualiza automaticamente.

4. **Opcao 3 — Testar sem o jogo aberto (Modo Demo):**
   - De duplo clique em `bridge/copiloto_demo.bat` (ou escolha um cenario demo direto na aba **Copiloto Live** do navegador).

---

## Seguranca e Etica ("Ajuda vs Cheat")

- A ponte `mr2dx_bridge.py` **nunca escreve na memoria do jogo** e **nao modifica arquivos de save**. Ela abre o processo exclusivamente com permissao de leitura (`PROCESS_VM_READ | PROCESS_QUERY_INFORMATION`).
- Na aba Copiloto, voce pode alternar entre:
  - **Modo Treinador (Imersivo):** oculta numeros internos exatos (fadiga, estresse, semanas restantes) e orienta como uma assistente de treino inteligente.
  - **Modo Min-Max (Raio-X):** exibe todos os valores internos, o Indice de Vida (`LI = Stress x 2 + Fatigue`), semanas restantes, gostos ocultos e motivacao dos drills.

---

## Solucao de Problemas

- **"Python nao encontrado":** rode `winget install -e --id Python.Python.3.12` no terminal ou baixe em `https://www.python.org/downloads/` marcando **"Add Python to PATH"**.
- **"Porta 8765 ocupada":** rode `copiloto.bat --port 8766` e informe `ws://127.0.0.1:8766/ws` na aba Copiloto.
- **Jogo aberto mas nao conecta:** verifique se esta executando o `Monster Rancher 2 DX` (`MF2.exe`) e se ja carregou um rancho com monstro ativo (na tela de titulo ele exibe "Aguardando monstro ativo").
