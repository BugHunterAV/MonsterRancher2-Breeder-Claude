// unlocks_data.js — Guias de desbloqueio das 38 raças e itens de fusão (Monster Rancher 2 DX)
(function (root) {
    'use strict';

    const UNLOCK_CATEGORIES = {
        starter: 'Inicial',
        ranch: 'Upgrade do Rancho',
        fimba: 'IMa vs FIMBA',
        expedition: 'Expedição + Item',
        errantry: 'Errantry + Batalha',
        tournament: 'Torneio Especial',
        evolution: 'Evolução Especial',
        event: 'Evento de Campanha'
    };

    const BREED_UNLOCKS = {
        // --- 16 RAÇAS INICIAIS ---
        "Ape": {
            starter: true,
            category: "starter",
            summary: "Disponível desde o início do jogo no Shrine (CDDB) e como sub-raça.",
            requirements: ["Nenhum pré-requisito."],
            steps: ["Gere diretamente no Shrine ou use um Ape em combinações no Laboratório."],
            itemKey: null,
            itemName: null,
            where: "Shrine (Town)",
            tip: "Excelente base física com alta vida (400 sem base pura)."
        },
        "Arrow Head": {
            starter: true,
            category: "starter",
            summary: "Disponível desde o início do jogo no Shrine (CDDB).",
            requirements: ["Nenhum pré-requisito."],
            steps: ["Gere diretamente no Shrine."],
            itemKey: null,
            itemName: null,
            where: "Shrine (Town)",
            tip: "Tanque de Defesa pura, ótimo para alinhar ordem com DEF no topo."
        },
        "ColorPandora": {
            starter: true,
            category: "starter",
            summary: "Disponível desde o início do jogo no Shrine (CDDB).",
            requirements: ["Nenhum pré-requisito."],
            steps: ["Gere diretamente no Shrine."],
            itemKey: null,
            itemName: null,
            where: "Shrine (Town)",
            tip: "Longevidade alta (400 sem) e ótimo utilitário de Vida/Skill."
        },
        "Gaboo": {
            starter: true,
            category: "starter",
            summary: "Disponível desde o início do jogo no Shrine (CDDB).",
            requirements: ["Nenhum pré-requisito."],
            steps: ["Gere diretamente no Shrine."],
            itemKey: null,
            itemName: null,
            where: "Shrine (Town)",
            tip: "Forte em Vida, Power e Speed logo no início da campanha."
        },
        "Hare": {
            starter: true,
            category: "starter",
            summary: "Disponível desde o início do jogo no Shrine (CDDB) e no Mercado.",
            requirements: ["Nenhum pré-requisito."],
            steps: ["Gere no Shrine ou compre no Mercado da cidade."],
            itemKey: null,
            itemName: null,
            where: "Shrine / Market",
            tip: "Um dos melhores starters físicos com Speed A."
        },
        "Hopper": {
            starter: true,
            category: "starter",
            summary: "Disponível desde o início do jogo no Shrine (CDDB).",
            requirements: ["Nenhum pré-requisito."],
            steps: ["Gere diretamente no Shrine."],
            itemKey: null,
            itemName: null,
            where: "Shrine (Town)",
            tip: "Guarde ou crie um Hopper até Rank B para desbloquear Undine e Niton no Inverno."
        },
        "Jell": {
            starter: true,
            category: "starter",
            summary: "Disponível desde o início do jogo no Shrine (CDDB).",
            requirements: ["Nenhum pré-requisito."],
            steps: ["Gere diretamente no Shrine."],
            itemKey: null,
            itemName: null,
            where: "Shrine (Town)",
            tip: "Boa defesa, INT e Skill; excelente para expedições iniciais."
        },
        "Kato": {
            starter: true,
            category: "starter",
            summary: "Disponível desde o início do jogo no Shrine (CDDB).",
            requirements: ["Nenhum pré-requisito."],
            steps: ["Gere diretamente no Shrine."],
            itemKey: null,
            itemName: null,
            where: "Shrine (Town)",
            tip: "Speed e Skill elevados; ótimo para lutas rápidas."
        },
        "Mocchi": {
            starter: true,
            category: "starter",
            summary: "Disponível desde o início do jogo no Shrine (CDDB) e no Mercado.",
            requirements: ["Nenhum pré-requisito."],
            steps: ["Gere no Shrine ou compre no Mercado."],
            itemKey: null,
            itemName: null,
            where: "Shrine / Market",
            tip: "Starter versátil e equilibrado, ótimo primeiro monstro para avançar nos ranks."
        },
        "Monol": {
            starter: true,
            category: "starter",
            summary: "Disponível desde o início do jogo no Shrine (CDDB).",
            requirements: ["Nenhum pré-requisito."],
            steps: ["Gere diretamente no Shrine."],
            itemKey: null,
            itemName: null,
            where: "Shrine (Town)",
            tip: "Forte em Power/Skill/Defesa, mas tem expectativa de vida curta."
        },
        "Naga": {
            starter: true,
            category: "starter",
            summary: "Disponível desde o início do jogo no Shrine (CDDB).",
            requirements: ["Nenhum pré-requisito."],
            steps: ["Gere diretamente no Shrine."],
            itemKey: null,
            itemName: null,
            where: "Shrine (Town)",
            tip: "Alto dano físico e Skill, porém lifespan curto e pouca INT."
        },
        "Pixie": {
            starter: true,
            category: "starter",
            summary: "Disponível desde o início do jogo no Shrine (CDDB).",
            requirements: ["Nenhum pré-requisito."],
            steps: ["Gere diretamente no Shrine."],
            itemKey: null,
            itemName: null,
            where: "Shrine (Town)",
            tip: "Melhor maga inicial (INT A, Guts muito rápido)."
        },
        "Plant": {
            starter: true,
            category: "starter",
            summary: "Disponível desde o início do jogo no Shrine (CDDB).",
            requirements: ["Nenhum pré-requisito."],
            steps: ["Gere diretamente no Shrine."],
            itemKey: null,
            itemName: null,
            where: "Shrine (Town)",
            tip: "Maior longevidade entre os iniciais; excelente para expedições e combinações."
        },
        "Suezo": {
            starter: true,
            category: "starter",
            summary: "Disponível desde o início do jogo no Shrine (CDDB) e no Mercado.",
            requirements: ["Nenhum pré-requisito."],
            steps: ["Gere no Shrine ou compre no Mercado."],
            itemKey: null,
            itemName: null,
            where: "Shrine / Market",
            tip: "Fácil de obter puro no Mercado para cruzar ou treinar INT/Skill."
        },
        "Tiger": {
            starter: true,
            category: "starter",
            summary: "Disponível desde o início do jogo no Shrine (CDDB) e no Mercado.",
            requirements: ["Nenhum pré-requisito."],
            steps: ["Gere no Shrine ou compre no Mercado."],
            itemKey: null,
            itemName: null,
            where: "Shrine / Market",
            tip: "Ótima combinação de Skill A + Speed B para dominar torneios iniciais."
        },
        "Zuum": {
            starter: true,
            category: "starter",
            summary: "Disponível desde o início do jogo no Shrine (CDDB) e no Mercado.",
            requirements: ["Nenhum pré-requisito."],
            steps: ["Gere no Shrine ou compre no Mercado."],
            itemKey: null,
            itemName: null,
            where: "Shrine / Market",
            tip: "Status equilibrados; excelente base neutra para várias combinações."
        },

        // --- 22 RAÇAS DESBLOQUEÁVEIS ---
        "Golem": {
            starter: false,
            category: "ranch",
            summary: "Desbloqueado junto com Baku ao fazer o 1º upgrade de Celeiro (Stable) com Binto.",
            requirements: [
                "Breeder Rank 4 ou superior",
                "1º upgrade de Casa já concluído",
                "Ter pelo menos 17.000 G na 4ª semana de Maio"
            ],
            steps: [
                "Alcance o Breeder Rank 4 e compre o primeiro upgrade da Casa quando Binto visitar.",
                "Junte pelo menos 17.000 G antes da 4ª semana de Maio (o upgrade custa 15.000 G).",
                "Na 4ª semana de Maio, Binto oferecerá a expansão do Celeiro; aceite e pague.",
                "Após a reforma, Golem e Baku ficam liberados permanentemente no Shrine."
            ],
            itemKey: null,
            itemName: null,
            where: "Rancho (4ª sem. de Maio)",
            tip: "Antes de desbloquear como principal, Golem já pode aparecer como sub-raça em monstros do Shrine."
        },
        "Baku": {
            starter: false,
            category: "ranch",
            summary: "Desbloqueado junto com Golem ao construir o 1º upgrade de Celeiro com Binto.",
            requirements: [
                "Breeder Rank 4 ou superior",
                "1º upgrade de Casa já concluído",
                "Ter pelo menos 17.000 G na 4ª semana de Maio"
            ],
            steps: [
                "Alcance o Breeder Rank 4 e conclua o 1º upgrade da Casa.",
                "Tenha ao menos 17.000 G guardados até a 4ª semana de Maio.",
                "Aceite a oferta de Binto para ampliar o Celeiro (15.000 G).",
                "Baku e Golem são liberados imediatamente no Shrine após a obra."
            ],
            itemKey: null,
            itemName: null,
            where: "Rancho (4ª sem. de Maio)",
            tip: "Muito útil para combinações de Vida e Power com alta longevidade."
        },
        "Worm": {
            starter: false,
            category: "fimba",
            summary: "Desbloqueado participando do encontro IMa vs FIMBA junto com Gali, Mew e Henger.",
            requirements: [
                "Breeder Rank 1 (vencer um Torneio Oficial Rank E)",
                "Ter o monstro elegível (Rank D ou superior) ativo no rancho em 1º de Julho"
            ],
            steps: [
                "Vença o Torneio Oficial de Rank E para chegar ao Breeder Rank 1.",
                "Deixe um monstro de Rank D+ no rancho em 1º de Julho para receber o convite da eliminatória.",
                "Vença a eliminatória no fim de Julho para virar representante da IMa.",
                "Participe do torneio IMa vs FIMBA na 4ª semana de Agosto (basta participar, não precisa vencer) para liberar Worm, Gali, Mew e Henger."
            ],
            itemKey: null,
            itemName: null,
            where: "Torneio IMa vs FIMBA (Agosto)",
            tip: "Worm é indispensável para evoluir para Beaclon por meio do casulo especial."
        },
        "Gali": {
            starter: false,
            category: "fimba",
            summary: "Desbloqueado no evento IMa vs FIMBA junto com Worm, Mew e Henger.",
            requirements: [
                "Breeder Rank 1 (vencer Oficial Rank E)",
                "Monstro Rank D ou superior ativo no rancho em 1º de Julho"
            ],
            steps: [
                "Receba o convite da eliminatória em 1º de Julho tendo um monstro Rank D+ no rancho.",
                "Vença a eliminatória de fim de Julho.",
                "Participe do encontro IMa vs FIMBA na 4ª semana de Agosto (não é obrigatório vencer).",
                "Pabs visitará seu rancho liberando Gali, Worm, Mew e Henger no Shrine."
            ],
            itemKey: null,
            itemName: null,
            where: "Torneio IMa vs FIMBA (Agosto)",
            tip: "Excelente espécie de INT A e Skill B para evoluir magos ou cruzar híbridos."
        },
        "Mew": {
            starter: false,
            category: "fimba",
            summary: "Desbloqueado no evento IMa vs FIMBA junto com Worm, Gali e Henger.",
            requirements: [
                "Breeder Rank 1 (vencer Oficial Rank E)",
                "Monstro Rank D ou superior ativo no rancho em 1º de Julho"
            ],
            steps: [
                "Com Breeder Rank 1 e um monstro Rank D+, aguarde o convite em 1º de Julho.",
                "Vença a eliminatória no fim de Julho.",
                "Compareça ao encontro IMa vs FIMBA na 4ª semana de Agosto.",
                "Após o evento, Mew fica liberado permanentemente no Shrine."
            ],
            itemKey: null,
            itemName: null,
            where: "Torneio IMa vs FIMBA (Agosto)",
            tip: "Mew tem ótima combinação de Speed A, INT B e longevidade alta (400+ sem)."
        },
        "Henger": {
            starter: false,
            category: "fimba",
            summary: "Desbloqueado no evento IMa vs FIMBA junto com Worm, Gali e Mew.",
            requirements: [
                "Breeder Rank 1 (vencer Oficial Rank E)",
                "Monstro Rank D ou superior ativo no rancho em 1º de Julho"
            ],
            steps: [
                "Tenha um monstro Rank D+ no rancho em 1º de Julho após alcançar o Breeder Rank 1.",
                "Vença a eliminatória da IMa no final de Julho.",
                "Participe da disputa IMa vs FIMBA na 4ª semana de Agosto.",
                "Henger é desbloqueado imediatamente após o término do encontro."
            ],
            itemKey: null,
            itemName: null,
            where: "Torneio IMa vs FIMBA (Agosto)",
            tip: "Henger possui SKI A e SPD A, sendo uma das melhores raças ofensivas rápidas."
        },
        "Beaclon": {
            starter: false,
            category: "evolution",
            summary: "Desbloqueado ao fazer um Worm entrar em casulo e evoluir na 4ª semana de Junho.",
            requirements: [
                "Raça Worm já desbloqueada",
                "Criar qualquer Worm (puro ou híbrido) com Rank C, D ou E",
                "Idade entre 4 anos e 0 meses e 4 anos e 11 meses em Junho Sem 4",
                "Lealdade >= 80 e ter comido pelo menos 30 Cup Jellies na vida",
                "Fadiga 0 e Stress <= 7 na 4ª semana de Junho"
            ],
            steps: [
                "Alimente seu Worm com Cup Jelly todo mês até acumular 30+ unidades (e não suba além do Rank C).",
                "Mantenha a Lealdade acima de 80 e faça-o descansar na 3ª semana de Junho.",
                "Na 4ª semana de Junho (entre 4a0m e 4a11m), com 0 Fadiga e <= 7 Stress, ele entrará em casulo.",
                "Ao eclodir como Beaclon, a raça é liberada permanentemente no Shrine."
            ],
            itemKey: null,
            itemName: null,
            where: "Rancho (Junho Sem 4, com Worm)",
            tip: "Use um Worm com sub de alta longevidade (ex: Worm/Plant) ou pêssegos para alcançar os 4 anos com folga."
        },
        "Phoenix": {
            starter: false,
            category: "expedition",
            summary: "Desbloqueado usando Fire Feather (encontrada na Expedição Kawrea) em uma fusão.",
            requirements: [
                "Acesso à Expedição Kawrea (monstro Rank E+, 40+ Fama, 140+ LIF)",
                "Recomendado INT alta para vasculhar as ruínas com sucesso"
            ],
            steps: [
                "Envie um monstro qualificado para a Expedição Kawrea (Outubro).",
                "Explore a área do vulcão/altar até encontrar o Secret Seasoning Fire Feather.",
                "Vá ao Laboratório e faça uma combinação usando a Fire Feather como item.",
                "O filhote nascerá Phoenix e a espécie ficará desbloqueada no Shrine."
            ],
            itemKey: "FireFeather",
            itemName: "Fire Feather",
            where: "Expedição Kawrea",
            tip: "Você pode usar a Fire Feather em qualquer par de monstros na Aba Simular Cruza."
        },
        "Joker": {
            starter: false,
            category: "expedition",
            summary: "Desbloqueado usando Joker Mask (drop raro da 2ª Expedição Kawrea) na fusão.",
            requirements: [
                "Breeder Rank 4 ou superior",
                "Já ter completado a 1ª Expedição Kawrea (mapa completo liberado)",
                "Monstro explorador com 300+ Skill/INT recomendado"
            ],
            steps: [
                "Salve o jogo antes de partir para a 2ª+ Expedição Kawrea.",
                "Siga até o Burned Altar (caminho mais próximo do acampamento) e vasculhe.",
                "Como o drop da Joker Mask é raro, recarregue o save caso não encontre na viagem.",
                "Use a Mask na fusão de dois monstros para gerar um Joker e liberar a raça."
            ],
            itemKey: "Mask",
            itemName: "Joker Mask",
            where: "Expedição Kawrea (Burned Altar)",
            tip: "A máscara pode ser encontrada antes do fim da expedição; leve um monstro com boa energia."
        },
        "Durahan": {
            starter: false,
            category: "expedition",
            summary: "Requer achar Old Sheath em Parepare e vencer o torneio Double-Edged (Fevereiro).",
            requirements: [
                "Monstro Rank C+, 40+ Fama, 140+ LIF e >= 300 INT para Parepare",
                "Posteriormente, um monstro Rank A+ no rancho para receber o convite do torneio"
            ],
            steps: [
                "Na Expedição Parepare (Fevereiro), explore o Decaying Palace (atrás da abóbora gigante) com >= 300 INT para achar a Old Sheath.",
                "Visite a Loja de Itens para ouvir o rumor da Aunt Verde sobre a lâmina.",
                "Com um monstro Rank A+, receba o convite para o torneio Double-Edged (Fevereiro) e vença-o.",
                "Use o item Double-Edged ganho como prêmio em uma fusão para desbloquear Durahan."
            ],
            itemKey: "DoubleEdged",
            itemName: "Double Edged",
            where: "Parepare -> Torneio Double-Edged (Fev)",
            tip: "Depois de acionar o evento na loja, a Old Sheath não precisa permanecer no inventário."
        },
        "Dragon": {
            starter: false,
            category: "tournament",
            summary: "Vença o torneio convite em Agosto para ganhar Dragon Tusk e usar na fusão.",
            requirements: [
                "Casa e Celeiro melhorados (pelo menos 1 upgrade)",
                "Já ter participado do encontro IMa vs FIMBA",
                "Ter um monstro Rank B ou superior no rancho em Agosto"
            ],
            steps: [
                "Cumpra os requisitos de reforma da fazenda e participe do evento IMa vs FIMBA.",
                "Mantenha um monstro Rank B+ ativo em Agosto (2ª semana) para receber o convite do Dragon Invitational.",
                "Participe e vença o torneio especial para receber o item Dragon Tusk.",
                "Use a Dragon Tusk durante uma fusão no Laboratório para liberar Dragon."
            ],
            itemKey: "DragonTusk",
            itemName: "Dragon Tusk",
            where: "Torneio Convite de Agosto (2ª sem.)",
            tip: "Dragon tem ganhos A em POW e INT, mas expectativa de vida curta (250 sem)."
        },
        "Centaur": {
            starter: false,
            category: "errantry",
            summary: "Encontre a Spear em Errantry (Mandy Desert) com monstro Rank B+ entre Março e Agosto.",
            requirements: [
                "Breeder Rank 4 ou superior",
                "1ª Expedição Kawrea concluída",
                "Monstro de Rank B ou superior"
            ],
            steps: [
                "Entre Março e Agosto, envie seu monstro Rank B+ para Errantry em Mandy Desert (Heavy).",
                "Durante o treino ele encontrará uma Spear e será emboscado por um Centaur.",
                "Complete o evento de batalha (não é obrigatório vencer a luta).",
                "Use a Spear recebida na fusão no Laboratório para desbloquear Centaur."
            ],
            itemKey: "Spear",
            itemName: "Spear",
            where: "Errantry Mandy Desert (Mar-Ago)",
            tip: "Salve antes da Errantry caso queira garantir o encontro logo na primeira tentativa."
        },
        "Ducken": {
            starter: false,
            category: "expedition",
            summary: "Combine Strong Glue (Torles) + Fun Can para montar Ducken Doll e usar na fusão.",
            requirements: [
                "Breeder Rank 4 ou superior",
                "Expedição Torles liberada (monstro com >= 350 INT)"
            ],
            steps: [
                "Envie um monstro com >= 350 INT à Expedição Torles (Junho) para achar a Strong Glue.",
                "Obtenha um Fun Can (comprando/comendo Cup Jellies na loja ou via evento).",
                "No rancho, os eventos combinam Strong Glue + Fun Can na Ducken Doll (Quack Doll).",
                "Use a Ducken Doll como item na fusão para gerar Ducken e liberar a raça."
            ],
            itemKey: "DuckenDoll",
            itemName: "Ducken Doll",
            where: "Expedição Torles + Rancho",
            tip: "Guarde os Fun Cans que às vezes vêm nos Cup Jellies para agilizar a montagem."
        },
        "Jill": {
            starter: false,
            category: "expedition",
            summary: "Ache Big Footstep em Torles (>= 500 INT), derrote Bighands em Errantry e use Big Boots.",
            requirements: [
                "Monstro Rank C+, 50+ Fama, 210+ LIF e >= 500 INT para Expedição Torles",
                "Monstro forte o suficiente para derrotar Bighands (Rank S) na Errantry de Torles"
            ],
            steps: [
                "Na Expedição Torles, leve um monstro com >= 500 INT e examine a pista Big Footstep.",
                "Depois disso, envie um monstro forte para Errantry em Torles até enfrentar o chefe Bighands.",
                "Derrote Bighands em combate para receber o item Big Boots.",
                "Use Big Boots como Secret Seasoning na fusão para desbloquear Jill."
            ],
            itemKey: "BigBoots",
            itemName: "Big Boots",
            where: "Torles (Expedição + Errantry)",
            tip: "Bighands é poderoso; leve um monstro de Rank A/S bem treinado para a Errantry."
        },
        "Undine": {
            starter: false,
            category: "event",
            summary: "Desbloqueada com Undine Slate, recebida quando um Hopper cava uma fonte termal no Inverno.",
            requirements: [
                "Breeder Rank 4 ou superior",
                "Ter um Hopper de Rank B ou superior no rancho durante o Inverno (Dez, Jan ou Fev)",
                "Fadiga 0 e Stress < 30 no início da semana"
            ],
            steps: [
                "No Inverno (Dezembro a Fevereiro), mantenha seu Hopper Rank B+ com 0 Fadiga e Stress abaixo de 30.",
                "Selecione o comando Rest (Descansar) no rancho.",
                "Se não ativar de primeira, dê uma Mint Leaf, descanse novamente até ele cavar a Hot Spring.",
                "Pabs entregará a Undine Slate (também libera Niton). Use a Slate na fusão para liberar Undine."
            ],
            itemKey: "UndineSlate",
            itemName: "Undine Slate",
            where: "Rancho no Inverno (com Hopper)",
            tip: "Este único evento garante o item de Undine e já desbloqueia Niton no Shrine."
        },
        "Niton": {
            starter: false,
            category: "event",
            summary: "Liberado diretamente no Shrine durante o evento da Fonte Termal (Hot Spring) com Hopper.",
            requirements: [
                "Breeder Rank 4 ou superior",
                "Hopper de Rank B ou superior ativo no Inverno (Dezembro a Fevereiro)",
                "Fadiga 0 e Stress < 30 antes de usar Rest"
            ],
            steps: [
                "No Inverno, zere a Fadiga e deixe o Stress do Hopper Rank B+ abaixo de 30.",
                "Use Rest no rancho para disparar a descoberta da Hot Spring com Pabs.",
                "Além de ganhar a Undine Slate, a raça Niton fica desbloqueada automaticamente no Shrine."
            ],
            itemKey: null,
            itemName: null,
            where: "Rancho no Inverno (Hot Spring)",
            tip: "Niton não precisa de Secret Seasoning na fusão — já sai direto do Shrine após o evento."
        },
        "Zilla": {
            starter: false,
            category: "errantry",
            summary: "Com a Hot Spring ativa, derrote Zilla King na Errantry (Torble Coast) e use Zilla Beard.",
            requirements: [
                "Evento da Hot Spring (Niton/Undine) já concluído",
                "Breeder Rank 6 e pelo menos 1 upgrade de Celeiro",
                "Monstro de Rank B ou superior"
            ],
            steps: [
                "Com todos os pré-requisitos cumpridos, envie um monstro Rank B+ para a Hit Errantry (Torble Coast).",
                "Na primeira viagem você verá um aviso sobre um monstro gigante na água.",
                "Em viagens seguintes à Torble Coast, enfrente e derrote o chefe Zilla King.",
                "Use a Zilla Beard recebida como item na fusão para desbloquear Zilla."
            ],
            itemKey: "ZillaBeard",
            itemName: "Zilla Beard",
            where: "Errantry Torble Coast (Hit)",
            tip: "Zilla tem ganho A em Vida e ótimo Power/Defesa, mas Guts muito lento."
        },
        "Bajarl": {
            starter: false,
            category: "ranch",
            summary: "Receba Magic Pot ao fazer o 3º upgrade de Casa com Binto (4ª semana de Maio) e use na fusão.",
            requirements: [
                "Breeder Rank 8 (vencer pelo menos 2 torneios da Major 4)",
                "Já possuir 2 upgrades de Casa e 2 upgrades de Celeiro",
                "Ter pelo menos 22.000 G na 4ª semana de Maio"
            ],
            steps: [
                "Vença ao menos 2 torneios da Major 4 para atingir o Breeder Rank 8.",
                "Complete os upgrades anteriores de Casa e Celeiro e junte >= 22.000 G até Maio Sem 4.",
                "Compre o último upgrade da Casa quando Binto visitar; ele entregará o Magic Pot (Bajarl Pot).",
                "Use o Magic Pot na fusão no Laboratório para desbloquear Bajarl."
            ],
            itemKey: "MagicPot",
            itemName: "Magic Pot",
            where: "Rancho (4ª sem. de Maio, Rank 8)",
            tip: "Bajarl é um dos últimos monstros de progressão de rancho do jogo."
        },
        "Ghost": {
            starter: false,
            category: "event",
            summary: "Melhore o Altar do rancho 2 vezes após a morte de um monstro para receber o Stick.",
            requirements: [
                "Ao menos 1 monstro morto no rancho para construir o Altar",
                "Fundos suficientes quando Colt pedir para melhorar o Altar (2 vezes, ~140 sem de intervalo)"
            ],
            steps: [
                "Quando um monstro morrer, aceite construir o Altar memorial no rancho.",
                "Aceite o 1º e depois o 2º upgrade do Altar quando forem oferecidos ao longo da campanha.",
                "Após a 2ª melhoria, Colt investigará o local e entregará o item Stick.",
                "Use o Stick na fusão de quaisquer dois monstros para gerar Ghost e liberar a raça."
            ],
            itemKey: "Stick",
            itemName: "Stick",
            where: "Altar do Rancho (2 upgrades)",
            tip: "Nunca recuse construir ou melhorar o Altar se quiser liberar Ghost sem atrasos."
        },
        "Mock": {
            starter: false,
            category: "event",
            summary: "Pegue Mysterious Seeds com Aunt Verde no Rank 4, aguarde a árvore crescer e morrer, e então perca um monstro.",
            requirements: [
                "Alcançar Breeder Rank 4 ANTES que o item Manseitan entre em definitivo na loja",
                "Visitar a Loja em semanas sem liquidação (non-sale)"
            ],
            steps: [
                "No Breeder Rank 4, visite a Loja em semanas comuns até Aunt Verde entregar as Mysterious Seeds.",
                "Colt plantará a semente no rancho; aguarde cerca de 10 anos de jogo até a árvore secar e morrer.",
                "Quando Colt perguntar se deseja regar a árvore morta, responda Sim.",
                "Na próxima vez que um monstro morrer no rancho, um Mock brotará no celeiro e será desbloqueado."
            ],
            itemKey: null,
            itemName: null,
            where: "Loja + Rancho (~10 anos)",
            tip: "Suba para o Rank 4 cedo na campanha para não perder a janela antes do Manseitan."
        },
        "Wracky": {
            starter: false,
            category: "event",
            summary: "Receba Wracky Doll pelo correio (Rank 7, Ano 1005+, 90+ Fama) e deixe o monstro morrer.",
            requirements: [
                "Breeder Rank 7 (vencer pelo menos 1 torneio da Major 4)",
                "Ano 1005 ou posterior",
                "Monstro ativo no rancho com 90+ de Fama"
            ],
            steps: [
                "Com Rank 7, Ano >= 1005 e um monstro com >= 90 Fama, você receberá a Wracky Doll pelo correio.",
                "Colt pedirá para jogar a boneca fora na semana seguinte (sua resposta não impede o evento).",
                "Mantenha a Wracky Doll e deixe o monstro morrer naturalmente.",
                "Após a morte, um Wracky aparecerá no celeiro e a raça ficará liberada no Shrine (a boneca também funciona na fusão)."
            ],
            itemKey: "WrackyDoll",
            itemName: "Wracky Doll",
            where: "Correio + Morte de Monstro (Ano 1005+)",
            tip: "Dica: se já tiver a Wracky Doll no inventário, ela também pode ser usada como Secret Seasoning na fusão."
        },
        "Metalner": {
            starter: false,
            category: "event",
            summary: "Assista ao evento dos Aliens entre Setembro e Novembro (Rank 8, Ano 1010+) e leve o Crystal ao Shrine.",
            requirements: [
                "Breeder Rank 8",
                "Ano 1010 ou posterior",
                "Monstro de Rank B ou superior no rancho entre Setembro e Novembro"
            ],
            steps: [
                "Entre a 1ª semana de Setembro e a 4ª semana de Novembro (Ano >= 1010), com um monstro Rank B+, ocorrerá a visita dos Aliens.",
                "Assista à cena em que os alienígenas deixam para trás um Crystal.",
                "A espécie Metalner é desbloqueada para geração direta no Shrine."
            ],
            itemKey: null,
            itemName: null,
            where: "Rancho (Set-Nov, Ano 1010+)",
            tip: "Em MR2 DX você pode gerar Metalner direto do Shrine após o evento dos Aliens."
        }
    };

    const ITEM_OBTAIN_GUIDES = {
        "DragonTusk": {
            breed: "Dragon",
            where: "Torneio Convite de Agosto (2ª sem.)",
            requirement: "Casa/Celeiro melhorados + IMa vs FIMBA + Monstro Rank B+",
            summary: "Vença o torneio especial de Agosto para receber a Dragon Tusk e usá-la na fusão."
        },
        "DoubleEdged": {
            breed: "Durahan",
            where: "Parepare -> Loja -> Torneio Fev (Rank A+)",
            requirement: "Old Sheath (>=300 INT em Parepare) + vencer Double-Edged Cup",
            summary: "Ache a Old Sheath em Parepare, fale com Verde na loja e vença o torneio de Fevereiro."
        },
        "Mask": {
            breed: "Joker",
            where: "2ª+ Expedição Kawrea (Burned Altar)",
            requirement: "Rank 4+ e 1ª Kawrea concluída (300+ SKI/INT recomendado)",
            summary: "Drop raro no Burned Altar da Expedição Kawrea. Salve antes de viajar."
        },
        "Stick": {
            breed: "Ghost",
            where: "Altar do Rancho",
            requirement: "1 morte de monstro + 2 upgrades no Altar (~140 sem cada)",
            summary: "Após o 2º upgrade do Altar memorial, Colt entrega o Stick para usar na fusão."
        },
        "Spear": {
            breed: "Centaur",
            where: "Errantry Mandy Desert (Março-Agosto)",
            requirement: "Rank 4+ + 1ª Kawrea concluída + Monstro Rank B+",
            summary: "Encontrada em Mandy Desert com batalha contra Centaur (não precisa vencer)."
        },
        "DuckenDoll": {
            breed: "Ducken",
            where: "Expedição Torles + Rancho",
            requirement: "Rank 4+ e >=350 INT em Torles + Fun Can",
            summary: "Combine Strong Glue (Torles) com Fun Can via evento para formar a Ducken Doll."
        },
        "UndineSlate": {
            breed: "Undine",
            where: "Rancho no Inverno (Dez-Fev)",
            requirement: "Rank 4+ + Hopper Rank B+ com 0 Fadiga e <30 Stress",
            summary: "Descanse o Hopper no Inverno para achar a Hot Spring e ganhar a Undine Slate (e liberar Niton)."
        },
        "ZillaBeard": {
            breed: "Zilla",
            where: "Errantry Torble Coast (Hit)",
            requirement: "Hot Spring ativa + Rank 6 + 1 upgrade Celeiro + Rank B+",
            summary: "Derrote o chefe Zilla King em Torble Coast para ganhar a Zilla Beard."
        },
        "FireFeather": {
            breed: "Phoenix",
            where: "1ª Expedição Kawrea",
            requirement: "Monstro Rank E+, 40+ Fama, 140+ LIF",
            summary: "Encontrada explorando as ruínas na Expedição Kawrea."
        },
        "MagicPot": {
            breed: "Bajarl",
            where: "Rancho (4ª sem. de Maio)",
            requirement: "Rank 8 + 2 upgrades Casa/Celeiro + 22.000 G",
            summary: "Entregue por Binto ao comprar o 3º upgrade da Casa em Maio."
        },
        "BigBoots": {
            breed: "Jill",
            where: "Expedição Torles -> Errantry Torles",
            requirement: ">=500 INT para achar Big Footstep + derrotar Bighands",
            summary: "Ache a pista em Torles e derrote Bighands na Errantry para receber as Big Boots."
        },
        "WrackyDoll": {
            breed: "Wracky",
            where: "Correio (Ano 1005+)",
            requirement: "Rank 7 + Ano >= 1005 + Monstro com 90+ Fama",
            summary: "Recebida pelo correio; libera Wracky na morte do monstro ou ao usar na fusão."
        },
        "MockChip":   { breed: null, where: "Shrine / Disc Chips (MR2 DX)", requirement: "Gerado ou obtido em eventos", summary: "+10 semanas de longevidade no nascimento do filhote." },
        "PlantChip":  { breed: null, where: "Shrine / Disc Chips (MR2 DX)", requirement: "Gerado ou obtido em eventos", summary: "+10 semanas de longevidade no nascimento do filhote." },
        "TigerChip":  { breed: null, where: "Expedições / Eventos", requirement: "Item consumível de fusão", summary: "+50 LIFE direto no filhote gerado." },
        "GolemChip":  { breed: null, where: "Expedições / Eventos", requirement: "Item consumível de fusão", summary: "+50 POWER direto no filhote gerado." },
        "PixieChip":  { breed: null, where: "Expedições / Eventos", requirement: "Item consumível de fusão", summary: "+50 INTEL direto no filhote gerado." },
        "NagaChip":   { breed: null, where: "Expedições / Eventos", requirement: "Item consumível de fusão", summary: "+50 SKILL direto no filhote gerado." },
        "DuckenChip": { breed: null, where: "Expedições / Eventos", requirement: "Item consumível de fusão", summary: "+50 SPEED direto no filhote gerado." },
        "MonolChip":  { breed: null, where: "Expedições / Eventos", requirement: "Item consumível de fusão", summary: "+50 DEFENSE direto no filhote gerado." }
    };

    const UNLOCKS_EXPORTS = {
        UNLOCK_CATEGORIES,
        BREED_UNLOCKS,
        ITEM_OBTAIN_GUIDES
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = UNLOCKS_EXPORTS;
    }
    if (root) {
        Object.assign(root, UNLOCKS_EXPORTS);
    }
})(typeof window !== 'undefined' ? window : globalThis);
