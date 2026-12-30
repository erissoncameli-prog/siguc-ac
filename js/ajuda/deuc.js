// Ajuda — DEUC: Painel do Gestor, Painel das UCs, Fogo e Desmate, CAR nas UCs e Pesquisas. Regras de texto em docs/ajuda/plano.md (§4).
;(function () {
  // O que cada passo precisa à vista: a aba certa e, no cadastro, a janela "Nova demanda".
  const ABA_IMAC   = { abrir: '[data-modo="imac"]', janela: '#imt-grupos' }
  const DEMANDA    = { abrir: '#imt-grupos .imt-abre', janela: '#imd-ficha .imt-det-cab', fechar: '#imd-ficha .imt-fechar' }
  const ABA_CANC   = { abrir: '[data-modo="cancelamentos"]', janela: '#can-grupos' }
  const ABA_AVISOS = { abrir: '[data-modo="avisos"]', janela: '#avi-grupos' }
  const NOVA       = { abrir: '[data-imd="nova"]', janela: '#imd-n-ass', fechar: '.imt-ov .modal-close' }

  // Painel das UCs (o ranking some quando a ficha de uma UC está aberta), CAR nas UCs e Pesquisas
  const RANKING  = { abrir: '.pucs-voltar', janela: '#pucs-ranking' }
  const CAR_ABA  = { abrir: '#aba-btn-car', janela: '#aba-car' }
  const MODELOS  = { abrir: '#aba-btn-sol', janela: '#aba-sol' }
  const PESQ_NOVA = { abrir: '[onclick="abrirModalNova()"]', janela: '#n-titulo', fechar: '#modal-nova .modal-close' }

  SigucAjuda.registrar({ telas: {
    'painel-gestor': {
      titulo: 'Painel do Gestor', escopo: 'monitoramento-mesa',
      resumo: 'Aqui você acompanha o que a SEMA pediu ao IMAC e os avisos do departamento.',
      partes: [
        { titulo: 'As três abas', alvo: '.imt-modos', texto: '**Demandas ao IMAC**: os pedidos e as respostas. **Cancelamentos observados**: CARs que o SICAR passou a mostrar como cancelados. **Avisos**: o que o sistema mandou para o departamento.' },
        { titulo: 'Lista do que fazer', alvo: '#imt-grupos', dentro: ABA_IMAC, texto: 'As demandas vêm agrupadas pelo que falta fazer, a mais urgente primeiro: **Cobrar o IMAC**, **Conferir no SICAR**, **Concluir**, **Enviar ao IMAC**, **Aguardando o IMAC** e **Concluídas**. Clique no nome do grupo para abrir ou fechar.' },
        { titulo: 'Filtros', alvo: '#imt-filtros', dentro: ABA_IMAC, texto: 'Cada opção mostra quantas demandas ela traz. Clique para ver só aquelas e clique de novo para voltar. No celular, os filtros ficam no botão **Filtros**.' },
        { titulo: 'Detalhe da demanda', alvo: '#imd-ficha', texto: 'Mostra a demanda escolhida na lista. O botão amarelo é o próximo passo. Em tela menor, o detalhe abre por cima da lista.' },
        { titulo: 'Fixar no topo', alvo: '#imt-grupos .imt-fixar', dentro: ABA_IMAC, texto: 'O marcador ao lado do item deixa ele sempre no alto da lista. Funciona nas três abas. Vale só para você, neste aparelho.' },
        { titulo: 'Quais demandas você vê', alvo: '.imd-escopo', dentro: ABA_IMAC, texto: 'Quem gere uma UC vê as demandas dela. A chefia vê todas e pode liberar outras pessoas em **Quem acompanha**. Esta linha diz qual é o seu caso.' },
        { titulo: 'Cancelamentos observados', alvo: '#can-grupos', dentro: ABA_CANC, texto: 'Os CARs que passaram a aparecer cancelados, separados em **Com pedido da SEMA** e **Sem pedido da SEMA**. O SICAR não informa o dia: por isso o Sigabio mostra um intervalo, entre duas datas.' },
        { titulo: 'Avisos', alvo: '#avi-grupos', dentro: ABA_AVISOS, texto: 'Vêm agrupados pelo que falta fazer: **Prazo vencido**, **Para decidir**, **Em análise**, **Com outra pessoa** e **Resolvidos**.' },
      ],
      palavras: ['imac', 'car', 'sicar', 'sei', 'reiterar', 'uc'],
      guias: [
        { slug: 'nova-demanda-imac', titulo: 'Registrar uma demanda ao IMAC', icone: 'plus', versao: 1, modulo: 'monitoramento', nivel: 'editar', passos: [
          { titulo: 'Abra uma demanda nova', alvo: '[data-imd="nova"]', dentro: ABA_IMAC, acao: 'clique',
            texto: 'Demanda é tudo o que a SEMA pede ao IMAC: cancelar um CAR, apurar um desmate, dar um parecer.', faca: 'clique em **Nova demanda**.' },
          { titulo: 'Escolha o assunto', alvo: '#imd-n-ass', dentro: NOVA, acao: 'escolher', clicavel: '#imd-n-ass [data-v]',
            texto: 'O assunto define os documentos e os itens que aparecem logo abaixo.', faca: 'clique no assunto.' },
          { titulo: 'Tipo de documento', alvo: '#imd-n-tipo', dentro: NOVA,
            texto: 'Escolha o documento que vai ao IMAC, por exemplo **Ofício** ou **Pedido de cancelamento de CAR**.' },
          { titulo: 'Dê um nome à demanda', alvo: '#imd-n-tit', dentro: NOVA, acao: 'escrever',
            texto: 'É a frase que aparece na lista. Seja curto e claro.', faca: 'escreva o nome.' },
          { titulo: 'Unidade de Conservação', alvo: '#imd-n-uc', dentro: NOVA,
            texto: 'Escolha a UC de que trata o pedido. A lista traz as UCs que você acompanha.' },
          { titulo: 'O que está sendo pedido', alvo: '#imd-n-vinc', dentro: NOVA, soTour: true,
            texto: 'Ligue os itens de que o pedido trata. Se o assunto é CAR, cole os números, um por linha. Nos outros, marque na lista.',
            nota: 'Com o número do CAR aqui, o Sigabio avisa sozinho quando ele for cancelado no SICAR.' },
          { titulo: 'Já foi enviado?', alvo: '#imd-n-jaenv', dentro: NOVA,
            texto: 'Marque só se o ofício **já saiu**. Aparecem os campos do número e da data. Se ainda não saiu, deixe desmarcado: a demanda fica em **Enviar ao IMAC**.' },
          { titulo: 'Agora é com você', alvo: '.imt-ov [data-ok]', dentro: NOVA,
            texto: 'Confira tudo e clique em **Salvar demanda**. Ela aparece na lista e o Sigabio passa a contar o prazo a partir do envio.',
            nota: 'O guia não salva por você. Para desistir, feche a janela no X.' },
        ] },
        { slug: 'acompanhar-demanda', titulo: 'Acompanhar uma demanda até o fim', icone: 'clock', versao: 2, modulo: 'monitoramento', soMostrar: true, passos: [
          { titulo: 'Comece pelo alto da lista', alvo: '#imt-grupos .imt-grupo', dentro: ABA_IMAC,
            texto: 'O primeiro grupo é sempre o mais urgente. Resolva de cima para baixo.' },
          { titulo: 'Encontre a demanda', alvo: '#imt .imt-busca', dentro: ABA_IMAC,
            texto: 'Busque pelo protocolo, número do CAR ou ofício. Nos **Filtros**, escolha o assunto ou a UC. **Só as minhas** esconde as dos outros.' },
          { titulo: 'Abra a demanda', alvo: '#imt-grupos .imt-linha', dentro: ABA_IMAC,
            texto: 'Clique na demanda. O detalhe mostra os dados, os documentos, a situação do CAR no SICAR e a linha do tempo.' },
          { titulo: 'Faça o próximo passo', alvo: '#imt-passo', dentro: DEMANDA,
            texto: 'O botão amarelo registra o envio, a cobrança, a resposta ou a conclusão. Os campos abrem ali mesmo. As outras ações, como arquivar, ficam mais abaixo.' },
          { titulo: 'E se o IMAC não responder?',
            texto: 'O prazo padrão é de 30 dias. O Sigabio avisa no sino antes de vencer. Venceu? Mande um ofício de cobrança e use **Registrar cobrança**: o prazo recomeça.',
            nota: 'Se o pedido era cancelar um CAR e o SICAR mostrar o cancelamento, a demanda passa sozinha para o grupo **Concluir**.' },
        ] },
        { slug: 'tratar-aviso', titulo: 'Tratar um aviso', icone: 'bell', versao: 2, modulo: 'monitoramento', soMostrar: true, passos: [
          { titulo: 'Abra a aba Avisos', alvo: '[data-modo="avisos"]', dentro: ABA_AVISOS,
            texto: 'O número ao lado do nome mostra quantos avisos ainda não foram resolvidos.' },
          { titulo: 'Comece pelo alto da lista', alvo: '#avi-grupos', dentro: ABA_AVISOS,
            texto: '**Prazo vencido** vem primeiro. **Para decidir** são os que ninguém começou. **Em análise** já têm alguém cuidando.' },
          { titulo: 'Abra o aviso', alvo: '#avi-grupos .imt-linha', dentro: ABA_AVISOS,
            texto: 'Clique no aviso. Ele passa a contar como visto e o detalhe aparece.' },
          { titulo: 'Faça o próximo passo', alvo: '#avi-passo', dentro: ABA_AVISOS,   // não abre sozinho: abrir marca o aviso como visto
            texto: 'O botão amarelo começa a análise ou resolve o aviso. Mais abaixo, em **Outras ações**:',
            lista: ['**Passar para outra pessoa**: ela passa a cuidar do aviso.', '**Criar projeto no mapa**: abre um acompanhamento no mapa.', '**Resolver**: encerra o aviso.'] },
        ] },
      ],
    },

    'painel-ucs': {
      titulo: 'Painel das UCs', escopo: 'monitoramento-mesa',
      resumo: 'Compara as UCs estaduais: desmatamento, focos de calor e CAR, lado a lado e ano a ano.',
      partes: [
        { titulo: 'Filtros do alto', alvo: '.pucs-filtros', texto: 'Escolha o ano analisado e o ano para comparar. Os números, a tabela e os gráficos mudam juntos.' },
        { titulo: 'O que é o índice', alvo: '#pucs-ranking', dentro: RANKING, texto: 'Quantos hectares foram desmatados para cada 1.000 hectares da UC. Assim dá para comparar uma UC grande com uma pequena.' },
        { titulo: 'Número preliminar', alvo: '.pucs-fontes', texto: 'A temporada de fogo mais recente pode estar incompleta. A tela avisa e deixa esse ano fora das comparações.' },
        { titulo: 'CAR por UC', alvo: '#pucs-car', dentro: RANKING, texto: 'Mostra os CARs que valem, os cancelados, os novos e os que podem repetir um CAR cancelado.' },
        { titulo: 'Baixar', alvo: '.pucs-exportar', dentro: RANKING, texto: '**PDF** gera o relatório pronto. **Planilha** traz os números para o Excel.' },
      ],
      palavras: ['prodes', 'foco', 'tendencia', 'car', 'redeclaracao', 'sicar'],
      guias: [
        { slug: 'ucs-comparar', titulo: 'Ver qual UC está pior e por quê', icone: 'bar-chart', versao: 1, passos: [
          { titulo: 'Escolha o ano', alvo: '#pucs-ano', dentro: RANKING, acao: 'escrever', texto: 'A tela abre no último ano completo. Mude só se precisar de outro.', faca: 'confira o ano e clique em **Continuar**.' },
          { titulo: 'Escolha com que ano comparar', alvo: '#pucs-comp', dentro: RANKING, texto: 'A coluna **Variação** mostra quanto mudou entre os dois anos.' },
          { titulo: 'Leia a tabela', alvo: '#pucs-ranking thead', dentro: RANKING, texto: 'A UC com o índice mais alto vem primeiro. A **tendência** diz se o desmatamento vem subindo ou caindo.' },
          { titulo: 'Abra uma UC', alvo: '.pucs-uc', dentro: RANKING, acao: 'clique', clicavel: '.pucs-uc', texto: 'O nome da UC abre a ficha dela, com os anos anteriores.', faca: 'clique no nome de uma UC.' },
          { titulo: 'Na ficha da UC', texto: 'A ficha mostra o desmatamento e os focos por ano, o CAR e uma leitura curta. Dali você abre o **Relatório CAR na UC** ou baixa a ficha em PDF.' },
          { titulo: 'Volte para comparar', alvo: '.pucs-voltar', texto: 'Na ficha, use **Voltar ao ranking das UCs**, no alto da página.' },
        ] },
        { slug: 'ucs-car-novo', titulo: 'Ver os CARs novos de cada UC', icone: 'home', versao: 1, soMostrar: true, passos: [
          { titulo: 'Escolha o período', alvo: '.pucs-periodo', dentro: RANKING, texto: 'Use um atalho, como **3 meses**, ou escolha as datas. Vale a data em que o CAR foi inscrito.' },
          { titulo: 'Veja quantos entraram', alvo: '#pucs-car', dentro: RANKING, texto: 'A coluna **Inscritos no período** conta os CARs daquelas datas em cada UC.' },
          { titulo: 'Atenção a estas colunas', alvo: '#pucs-car thead', dentro: RANKING, texto: '**Possível redeclaração** conta os CARs que repetem o desenho de um cancelado. Clique no número para ver a lista.' },
          { titulo: 'Abra a lista da UC', alvo: '#pucs-car tbody tr:first-child', dentro: RANKING, texto: '**Abrir no CAR na UC** leva à lista dos imóveis, já com o período escolhido.' },
        ] },
      ],
    },

    'painel-fogo-desmatamento': {
      titulo: 'Fogo e Desmate no Acre', escopo: 'monitoramento-mesa',
      resumo: 'A história do fogo e do desmatamento no Acre, por ano. Vale para o estado, um município ou uma UC.',
      partes: [
        { titulo: 'Filtros', alvo: '#pfd-filtros', texto: 'Escolha o que mostrar, onde e de que ano a que ano. Tudo na tela acompanha a escolha.' },
        { titulo: 'Leitura do período', alvo: '.pfd-parecer', texto: 'Um resumo em texto do que subiu ou caiu e do que o clima diz sobre isso. É montado por regras fixas, sem inteligência artificial.' },
        { titulo: 'Fogo e desmatamento separados', texto: 'Nunca são somados. O fogo é contado em **focos** e o desmatamento em **hectares**, em meses diferentes do ano.' },
        { titulo: 'De onde vêm os focos', alvo: '#pfd-campo-fonte', texto: '**FIRMS/NASA** serve para acompanhar o ano atual. **Só VIIRS** é a parte dele que continua comparável quando o satélite Aqua acabar. **BDQueimadas/INPE** é a série oficial, com o ano inteiro. Os números são diferentes e não se misturam.' },
        { titulo: 'Ponto vazado no gráfico', texto: 'O ano ainda não terminou. O número vai mudar.' },
      ],
      palavras: ['prodes', 'foco', 'tendencia', 'esfera', 'uc'],
      guias: [
        { slug: 'fogo-consultar', titulo: 'Consultar um município ou uma UC', icone: 'search', versao: 1, passos: [
          { titulo: 'O que você quer ver', alvo: '[aria-labelledby="pfd-lbl-tipo"]', texto: 'Dá para ver fogo e desmatamento juntos na página ou só um deles.' },
          { titulo: 'Escolha onde', alvo: '#pfd-onde', acao: 'escolher', clicavel: '#pfd-onde button', texto: 'Comece pelo tipo de lugar.', faca: 'clique em **Municípios** ou **Unidades de Conservação**.' },
          { titulo: 'Escolha o nome', alvo: '#pfd-mun, #pfd-uc', texto: 'Ao escolher Municípios ou Unidades de Conservação, aparece uma lista com os nomes. Sem escolher nenhum, a tela compara todos.' },
          { titulo: 'Escolha o período', alvo: '#pfd-ini', texto: 'Use **De** e **Até**. A tendência só aparece com 5 anos ou mais.' },
          { titulo: 'Leia o resumo', alvo: '.pfd-parecer h3', texto: 'Comece por aqui. O texto diz o que mudou no período. Os gráficos logo abaixo mostram de onde vieram os números.' },
          { titulo: 'Mande para alguém', texto: 'Copie o endereço do navegador. Quem abrir vê a tela com os mesmos filtros.' },
        ] },
      ],
    },

    'relatorios': {
      titulo: 'CAR nas UCs', escopo: 'monitoramento-mesa',
      resumo: 'Lista os imóveis do CAR que caem dentro de uma UC e mostra quais pedem atenção primeiro.',
      partes: [
        { titulo: 'Escolha da UC', alvo: '#caruc-uc', dentro: CAR_ABA, texto: 'Os imóveis são buscados no SICAR na hora. Por isso, uma UC grande demora mais.' },
        { titulo: 'Prioridade', texto: 'Cada imóvel recebe **Alta**, **Média** ou **Baixa**, com o motivo escrito ao lado. A prioridade alta só aparece se você pedir os dados de desmatamento (PRODES ou DETER).' },
        { titulo: 'CPF e nome', alvo: '#caruc-gerar', dentro: CAR_ABA, texto: 'O CPF sai sempre com parte escondida. Cada consulta fica registrada com o seu nome. Use só para o trabalho.' },
        { titulo: 'Filtros e relatório', texto: 'O PDF, o Excel e o CSV saem com o que está filtrado na tela. O filtro usado vai escrito no documento.' },
        { titulo: 'Modelos de fundamentação', alvo: '#aba-sol', dentro: MODELOS, texto: 'Os textos jurídicos usados no pedido ao IMAC. Enquanto o Jurídico não valida, o pedido sai marcado como minuta.' },
      ],
      palavras: ['car', 'sicar', 'redeclaracao', 'amortecimento', 'prodes', 'deter', 'embargo', 'zee', 'imac'],
      guias: [
        { slug: 'car-gerar', titulo: 'Gerar a lista de imóveis de uma UC', icone: 'file-text', versao: 1, passos: [
          { titulo: 'Escolha a UC', alvo: '#caruc-uc', dentro: CAR_ABA, acao: 'escrever', texto: 'Ao escolher, a tela mostra a área da UC e se ela tem zoneamento cadastrado.', faca: 'escolha a UC na lista.' },
          { titulo: 'Quer dados ambientais?', alvo: '.caruc-check:has(#caruc-prodes)', dentro: CAR_ABA, texto: 'Marque **Focos**, **DETER** ou **PRODES** para cruzar com os imóveis. O **PRODES** demora mais, mas é ele que mostra a prioridade alta.' },
          { titulo: 'Gere a lista', alvo: '#caruc-gerar', dentro: CAR_ABA, acao: 'clique', texto: 'A consulta fica registrada com o seu nome, porque traz dados de pessoas.', faca: 'clique em **Gerar relatório** e espere.' },
          { titulo: 'Aguarde o resultado', alvo: '#caruc-prog', texto: 'A barra mostra o andamento. Quando ela sumir, a lista aparece embaixo. Se o SICAR estiver fora do ar, a tela avisa.' },
          { titulo: 'Clique nos números', alvo: '#caruc-conteudo .kpi-card', texto: 'Cada número do resumo filtra a lista. Clique de novo para voltar.' },
          { titulo: 'Refine a busca', alvo: '#caruc-btn-filtros', texto: 'Em **Filtros** você combina município, situação, tamanho, zona e outros.' },
          { titulo: 'Baixe o relatório', alvo: '[onclick="carucExportar(\'pdf\', this)"]', texto: 'Escolha **PDF** para o processo ou **Excel** para trabalhar os dados. Sai só o que está filtrado.' },
        ] },
        { slug: 'car-redeclarado', titulo: 'Achar CAR cancelado que voltou', icone: 'refresh-cw', versao: 1, soMostrar: true, passos: [
          { titulo: 'Gere a lista da UC', alvo: '#caruc-uc', dentro: CAR_ABA, texto: 'Escolha uma UC **estadual** e gere a lista. Só essas são conferidas todo dia no SICAR.' },
          { titulo: 'Olhe o primeiro número', alvo: '#caruc-conteudo .kpi-card', texto: '**Possível redeclaração de CAR cancelado** é o primeiro cartão do resumo. Clique nele para ver só esses imóveis.' },
          { titulo: 'Compare os desenhos', texto: 'Na linha do imóvel, abra **Ver os dois desenhos**. O cancelado aparece tracejado em laranja e o atual em azul.', nota: 'É um indício. Confira antes de afirmar que é o mesmo caso.' },
          { titulo: 'Leve para o processo', alvo: '#caruc-btn-redecl', texto: 'Quando há casos, aparece o botão **PDF das redeclarações**, com uma ficha para cada um.' },
        ] },
        { slug: 'car-pedido-imac', titulo: 'Preparar um pedido ao IMAC', icone: 'clipboard', versao: 1, modulo: 'monitoramento', nivel: 'editar', soMostrar: true, passos: [
          { titulo: 'Gere a lista da UC', alvo: '#caruc-gerar', dentro: CAR_ABA, texto: 'O pedido nasce da lista de imóveis. Gere a lista e encontre o imóvel.' },
          { titulo: 'Botão Pedido ao IMAC', alvo: '[data-dossie]', texto: 'Ele aparece na linha do imóvel, só quando cabe um pedido. O Sigabio indica se é para **cancelar** ou para **corrigir** o CAR.' },
          { titulo: 'Confira antes de emitir', texto: 'Leia o texto e os dados. O PDF sai com protocolo e **não pode ser trocado** depois. O nome e o CPF do titular não vão no documento.' },
          { titulo: 'Confira o texto jurídico', alvo: '#aba-btn-sol', texto: 'Os modelos ficam nesta aba. Pedido feito com modelo não validado sai com a marca **MINUTA**.' },
          { titulo: 'Acompanhe a resposta', texto: 'O pedido aparece no **Painel do Gestor**, em **Demandas ao IMAC**, na coluna **Para enviar**. Registre lá o envio e a resposta.' },
        ] },
      ],
    },

    'pesquisas': {
      titulo: 'Pesquisas', escopo: 'monitoramento-mesa',
      resumo: 'Do pedido de pesquisa ao relatório final, com os pareceres e a decisão.',
      partes: [
        { titulo: 'De quem é a vez', alvo: '#ps-grupos', texto: 'Os pedidos vêm agrupados por quem precisa agir. **Sua vez** é o primeiro grupo. Depois vêm os que passaram do prazo, os que têm pendência, os que estão com a equipe e os que estão com o pesquisador.' },
        { titulo: 'Filtros', alvo: '#ps [data-imt="filtros-abrir"]', texto: 'O botão **Filtros** abre a etapa, a UC e o prazo vencido. Ali também dá para agrupar por etapa. As encerradas e arquivadas ficam no fim da lista.' },
        { titulo: 'A ficha', alvo: '#ps-ficha', texto: 'O botão amarelo é o próximo passo. Os documentos ficam ao lado, para você conferir enquanto escreve. Em tela menor, a ficha abre por cima da lista.' },
        { titulo: 'Quem faz o quê', texto: 'A chefia do DEUC ou quem ela definir confere os documentos. A UC e a biodiversidade dão um parecer cada uma. A **Diretoria Técnica** decide. Você só vê os botões que são seus.' },
      ],
      palavras: ['aap', 'sisbio', 'parecer', 'termo_compromisso', 'sei', 'inadimplente', 'uc'],
      guias: [
        { slug: 'pesquisa-tratar', titulo: 'Dar andamento a uma pesquisa', icone: 'clock', versao: 3, soMostrar: true, passos: [
          { titulo: 'Comece pela sua vez', alvo: '#ps-grupos', texto: 'O primeiro grupo, **Sua vez**, mostra o que espera por você.' },
          { titulo: 'Abra o pedido', alvo: '#ps-grupos .imt-linha', texto: 'Clique no pedido. Na ficha, o botão amarelo é o próximo passo.' },
          { titulo: 'Confira os documentos', texto: 'O botão amarelo leva ao documento que falta conferir. Abra o arquivo e escolha aceitar ou recusar. Para recusar, diga o motivo: é ele que o pesquisador lê.' },
          { titulo: 'Falta alguma coisa?', texto: 'Use **Pedir correção ao pesquisador**. O prazo da SEMA para até ele responder.' },
          { titulo: 'Pareceres e decisão', texto: 'Quem dá parecer ou decide assina com a própria senha. Um parecerista só lê o outro depois que os dois assinam.' },
        ] },
        { slug: 'pesquisa-dossie', titulo: 'Levar o processo para o SEI', icone: 'file', versao: 2, soMostrar: true, passos: [
          { titulo: 'Abra a pesquisa', alvo: '#ps-grupos', texto: 'Clique na pesquisa. Se já terminou, clique antes em **Ver as encerradas e arquivadas**, no fim da lista.' },
          { titulo: 'Baixe o dossiê', texto: 'Em **Outras ações**, clique em **Dossiê para o SEI**. Vem um arquivo .zip com todos os documentos, os pareceres, a decisão e o índice.' },
          { titulo: 'Anote o número do SEI', texto: 'Depois de criar o processo lá, volte à ficha e informe o número em **Registro no SEI**.' },
        ] },
        { slug: 'pesquisa-acervo', titulo: 'Conferir os estudos publicados', icone: 'search', versao: 3, soMostrar: true, passos: [
          { titulo: 'Abra a lista', texto: 'Clique em **Estudos publicados**, no alto da tela. É a mesma lista que o público vê.' },
          { titulo: 'Confira', texto: 'Clique no endereço do estudo e veja se abre a obra certa. Se algo estiver errado, use **Editar**.' },
          { titulo: 'Marque os assuntos', texto: 'Em **Editar**, marque os assuntos do estudo. O público escolhe por eles, tocando nas fotos da página. O filtro **Sem assunto** mostra os que faltam.' },
          { titulo: 'Confirme', texto: 'Quem confirma é a equipe da CBIO, no botão **Confirmar**. Se alguém mudar o estudo depois, ele volta a esperar confirmação.' },
          { titulo: 'Pedidos do público', texto: 'Em **E-mail dos pedidos**, informe o e-mail do setor. Ele aparece nos estudos sem texto aberto.' },
        ] },
        { slug: 'pesquisa-pdf', titulo: 'Pôr o PDF de um estudo no site', icone: 'upload', versao: 2, soMostrar: true, passos: [
          { titulo: 'Escolha os arquivos', texto: 'Em **Estudos publicados**, clique em **Enviar PDFs**. Pode escolher vários de uma vez.' },
          { titulo: 'Confira a sugestão', texto: 'O sistema lê o arquivo e sugere o estudo. PDF escaneado não tem texto: escolha você.' },
          { titulo: 'Diga por que pode publicar', texto: 'Licença aberta, documento da SEMA ou autorização do autor. Estar aberto em outro site não basta. Ainda sem autorização? Escolha **Ainda não tem autorização**: o arquivo fica guardado só para a equipe.' },
          { titulo: 'A autorização chegou', texto: 'Filtre por **Com PDF, falta autorização**, abra o PDF do estudo e use **Registrar autorização**. A CBIO confere depois. Se o pedido foi feito pelo Sigabio, use **Autorização dos autores**.' },
          { titulo: 'A CBIO confere', texto: 'Em **Conferir PDF**, abra o arquivo, marque os três itens e confirme. Só depois disso ele pode ir ao público.' },
          { titulo: 'Reclamação de autor ou editora', texto: 'Abra o PDF e use **Retirar este PDF**. Ele sai do site na hora.' },
        ] },
        { slug: 'pesquisa-autores', titulo: 'Pedir autorização aos autores', icone: 'users', versao: 1, soMostrar: true, passos: [
          { titulo: 'Cadastre o contato', texto: 'Em **Estudos publicados**, abra **Autorização dos autores** e use **Incluir contato**. Marque todos os estudos da mesma pessoa: ela recebe um pedido só.' },
          { titulo: 'Monte o e-mail', texto: 'Clique em **Montar e-mail**, copie o texto e envie pelo e-mail do setor. O Sigabio não envia sozinho.' },
          { titulo: 'Marque que enviou', texto: 'Volte à mesma janela, confira a data e clique em **Já enviei este e-mail**. O envio só é liberado depois do parecer do Jurídico sobre o texto.' },
          { titulo: 'Sem resposta em 30 dias', texto: 'Você recebe um aviso no sino. Abra **Lembrar** e envie o lembrete pronto.' },
          { titulo: 'O autor respondeu', texto: 'Use **Registrar resposta** e anexe o e-mail em PDF. Se autorizou, a resposta já vale como motivo do PDF e a CBIO confere. Se recusou, ninguém pede de novo.' },
          { titulo: 'O autor mudou de ideia', texto: 'Registre a nova resposta. Se ele cancelou, o PDF sai do site na hora.' },
        ] },
        { slug: 'pesquisa-nova', titulo: 'Cadastrar uma pesquisa', icone: 'plus', versao: 2, requer: '[onclick="abrirModalNova()"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[onclick="abrirModalNova()"]', acao: 'clique', texto: 'Use quando o pedido chegou por fora, em papel ou e-mail.', faca: 'clique em **Nova pesquisa**.' },
          { titulo: 'Título', alvo: '#n-titulo', dentro: PESQ_NOVA, acao: 'escrever', texto: 'Escreva como está no projeto.', faca: 'escreva o título.' },
          { titulo: 'Resumo', alvo: '#n-resumo', dentro: PESQ_NOVA, texto: 'Conte em poucas linhas o que será estudado.' },
          { titulo: 'Tipo e UC', alvo: '#n-uc', dentro: PESQ_NOVA, texto: 'Escolha a UC onde a pesquisa vai acontecer. Ao lado, o tipo.' },
          { titulo: 'Pesquisador', alvo: '#n-pnome', dentro: PESQ_NOVA, texto: 'O nome é obrigatório. O e-mail ajuda a equipe a falar com a pessoa.' },
          { titulo: 'O que a pesquisa envolve', alvo: '#n-coleta', dentro: PESQ_NOVA, texto: 'Marque o que houver. Cada opção pede um documento a mais.' },
          { titulo: 'Agora é com você', alvo: '[onclick="comBotao(this, salvarNova)"]', dentro: PESQ_NOVA, texto: 'Confira e clique em **Cadastrar pesquisa**. Depois, anexe os documentos na ficha.', nota: 'O guia não salva por você.' },
        ] },
      ],
    },
  } })
})()
