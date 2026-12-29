// Ajuda — grupo Principal do menu: Dashboard Executivo, Mapa das UCs, Unidades, Tarefas e Pulso da Equipe. (A Visão Geral está em geral.js.)
// Regras de texto em docs/ajuda/plano.md (§4). Mudou o texto de um guia ⇒ versao + 1.
;(function () {
  // Dashboard Executivo
  const EX_UC   = { abrir: '[onclick="mudarNivel(\'uc\')"]', janela: '.uc-grid' }
  const EX_SEC  = { abrir: '[onclick="mudarNivel(\'secretaria\')"]', janela: '.res-table' }
  const EX_DIR  = { abrir: '[onclick="mudarNivel(\'diretoria\')"]', janela: '#dx-corpo .bar-row' }
  // Mapa: lista de temas, temas abertos e vistas da gaveta
  const CATALOGO = { abrir: '.wg-trilho [data-wg="catalogo"]', janela: '#mlb-btn-areas' }
  const AREAS    = { abrir: '#mlb-btn-areas', janela: '.areas-sec-head.uc' }
  const CAR      = { abrir: '#mlb-btn-car', janela: '#car-toggle' }
  const ALERTAS  = { abrir: '.wg-trilho [data-wg="tema:alertas"]', janela: '#alertas-toggle' }
  const PROJETOS = { abrir: '.wg-trilho [data-wg="tema:projetos"]', janela: '#pj-raiz' }
  const ATIVAS   = { abrir: '.wg-trilho [data-wg="ativas"]', janela: '.wg-vista[data-vista="ativas"]' }
  const ANALISE  = { abrir: '.wg-trilho [data-wg="analise"]', janela: '[data-wan="desenhar"]' }
  const FERRAM   = { abrir: '.wg-trilho [data-wg="ferramentas"]', janela: '#wv-box' }
  const NOVO_PJ  = { abrir: '[data-pj="novo"]', janela: '#pj-f-titulo', fechar: '.pj-ov .modal-close' }
  const { aba: naAba, ficha, nova, salvar: SALVAR } = SigucAjuda.pecas
  const UN_LISTA = naAba('uni', 'unidades'), UN_DOCS = naAba('uni', 'documentos'), UN_NOVA = nova('unic', '#uc-nome'), UN_DOC = nova('unid', '#doc-titulo')

  const TF_LISTA = naAba('tf', 'lista'), TF_FICHA = ficha('tar', 'tf-ficha'), TF_NOVA = { ...nova('tar', '#tf-titulo'), abrir: '[data-tf="nova"]' }
  const TF_SUA = { ...TF_FICHA, abrir: '.imt-grupo:has([data-imt-grupo="sua"]) .imt-abre', janela: '#tf-ficha .tf-comentar' }, TF_APROVAR = { ...TF_FICHA, abrir: '.imt-grupo:has([data-imt-grupo="conferir"]) .imt-abre', janela: '#tf-ficha [data-imt-acao="devolver"]' }
  const TF_REUNIAO = { ...nova('tar', '#tf-d-dia'), abrir: '[data-tf="nova-reuniao"]' }, TF_COM = naAba('tf', 'comunicados'), TF_COM_NOVO = { ...nova('com', '#tc-titulo'), abrir: '[data-tc="novo"]' }
  const RE_BAIXAR = { abrir: '[data-re="baixar"]', janela: '.imt-janela [name="re-formato"]', fechar: '.imt-janela .modal-close' }
  const PU_LISTA = naAba('pu', 'lista'), PU_EVOL = naAba('pu', 'evolucao'), PU_FICHA = ficha('pul', 'pu-ficha'), PU_ABERTO = { ...PU_FICHA, abrir: '.imt-grupo:has([data-imt-grupo="aberto"]) .imt-abre', janela: '#pu-ficha [data-imt-acao="link"]' }, PU_PRONTO = { ...PU_FICHA, abrir: '.imt-grupo:has([data-imt-grupo="pronto"]) .imt-abre', janela: '#pu-ficha .pu-kpis' }, PU_NOVO = { ...nova('pul', '#pu-titulo'), abrir: '[data-pu="novo"]' }

  SigucAjuda.registrar({ telas: {
    'dashboard-executivo': {
      titulo: 'Dashboard Executivo', escopo: 'geral-mesa',
      resumo: 'Os números do Sigabio resumidos para quem decide, em três níveis: por UC, para a diretoria e para a secretaria.',
      partes: [
        { titulo: 'Os três níveis', alvo: '.nivel-tabs', texto: '**Unidade de Conservação** mostra um cartão por UC. **Diretoria** junta tudo e aponta onde há mais alertas. **Secretaria** traz os totais e a tabela com todas as UCs.' },
        { titulo: 'Cartões das UCs', alvo: '.uc-grid', dentro: EX_UC, texto: 'Cada cartão conta as ocorrências abertas, os alertas dos últimos 30 dias, as pesquisas em andamento e os projetos em análise daquela UC.' },
        { titulo: 'UCs com mais alertas', alvo: '#dx-corpo .bar-row', dentro: EX_DIR, texto: 'As seis UCs com mais alertas nos últimos 30 dias. Conta pela data em que o alerta aconteceu.' },
        { titulo: 'Tabela com todas as UCs', alvo: '.res-table', dentro: EX_SEC, texto: 'Uma linha por UC, com alertas, ocorrências abertas, pesquisas e projetos.' },
      ],
      palavras: ['uc', 'sla', 'severidade', 'grupo_uc', 'aap', 'inadimplente'],
      guias: [
        { slug: 'ler-executivo', titulo: 'Ler os números da gestão', icone: 'bar-chart', versao: 1, soMostrar: true, passos: [
          { titulo: 'Escolha o nível', alvo: '.nivel-tabs', texto: 'A tela já abre no nível mais parecido com o seu trabalho. Clique em outro para mudar.' },
          { titulo: 'Olhe primeiro os números', alvo: '#dx-corpo .kpi-grid', dentro: EX_DIR, texto: 'Número em vermelho pede atenção: ocorrência crítica, muitos alertas ou prazo vencido.' },
          { titulo: 'SLA Vencidos', alvo: '#dx-corpo .kpi-grid .kpi-card:last-child', dentro: EX_DIR, texto: 'São os avisos do departamento que passaram do prazo. Para resolver, abra o **Painel do Gestor**, aba **Avisos**.' },
          { titulo: 'Onde estão os alertas', alvo: '#dx-corpo .bar-row', dentro: EX_DIR, texto: 'Mostra quais UCs concentram os alertas. Para ver o lugar de cada um, use o **Mapa das UCs**.' },
          { titulo: 'Compare todas as UCs', alvo: '.res-table', dentro: EX_SEC, texto: 'No nível **Secretaria**, a tabela põe todas as UCs lado a lado.' },
        ] },
      ],
    },

    'mapa': {
      titulo: 'Mapa das UCs', escopo: 'mapa-mesa',
      resumo: 'O mapa do Acre com as unidades de conservação, o CAR, os alertas, o desmatamento e o que a equipe registra em campo.',
      partes: [
        { titulo: 'Botões do lado', alvo: '.wg-trilho', texto: '**Catálogo**: o que dá para mostrar. **Ativas**: o que está ligado agora. **Alertas**, **Projetos**, **Analisar** e **Ferramentas** abrem o painel de cada um. Clique de novo para fechar.' },
        { titulo: 'Busca', alvo: '.wg-busca', texto: 'Acha UC, terra indígena, assentamento, município, número do CAR ou coordenada.' },
        { titulo: 'Legenda', alvo: '#mapa-legenda', texto: 'Explica as cores do que está ligado no mapa. Muda sozinha quando você liga ou desliga uma camada.' },
        { titulo: 'Clicar no mapa', texto: 'Clique numa área para ver **Neste ponto**: tudo o que está ligado naquele lugar. Num ponto, como um alerta, abre um balão com os dados.' },
        { titulo: 'Imagens antigas', alvo: '#tl-fab', texto: 'A **Linha do Tempo** mostra o desmatamento e os focos ano a ano. Em **Ferramentas**, **Comparar imagens** põe duas datas lado a lado, com fotos de satélite de 2017 até hoje.' },
        { titulo: 'Barra de baixo', alvo: '#wg-status', texto: 'Mostra a coordenada do cursor, a escala e a data da imagem de satélite.' },
      ],
      palavras: ['uc', 'car', 'prodes', 'deter', 'foco', 'zee', 'embargo', 'severidade'],
      guias: [
        { slug: 'mapa-camadas', titulo: 'Mostrar uma camada no mapa', icone: 'layers', versao: 1, passos: [
          { titulo: 'O que é uma camada', alvo: '.wg-trilho [data-wg="catalogo"]', texto: 'Camada é cada assunto desenhado no mapa: as UCs, os municípios, o CAR, os alertas. Você liga só o que precisa.' },
          { titulo: 'Escolha o tema', alvo: '#mlb-btn-areas', dentro: CATALOGO, acao: 'clique', texto: 'O **Catálogo** traz os temas em grupos. Para o exemplo, vamos às áreas.', faca: 'clique em **Áreas Territoriais**.' },
          { titulo: 'Ligue e desligue', alvo: '.areas-sec-head.uc', dentro: AREAS, texto: 'A chave ao lado do nome mostra ou esconde a camada. Clique no nome para ver os filtros e as cores.' },
          { titulo: 'Volte à lista', alvo: '#mapa-layerbar .mlb-close', dentro: AREAS, texto: 'Este botão volta para a lista de temas. O que você ligou continua no mapa.' },
          { titulo: 'Veja o que está ligado', alvo: '.wg-trilho [data-wg="ativas"]', dentro: ATIVAS, texto: 'Em **Ativas** você esconde, muda a ordem ou deixa uma camada mais transparente.', nota: 'O mapa guarda as camadas ligadas. Quando você voltar, elas estarão lá.' },
        ] },
        { slug: 'mapa-buscar', titulo: 'Encontrar um lugar ou um CAR', icone: 'search', versao: 1, passos: [
          { titulo: 'Escreva o que procura', alvo: '#wg-busca', acao: 'escrever', texto: 'Pode ser o nome da UC, do município, do assentamento, o número do CAR ou uma coordenada.', faca: 'escreva, por exemplo, **Antimary**.' },
          { titulo: 'Escolha na lista', alvo: '.wg-busca', texto: 'Os resultados aparecem embaixo da busca. Clique num deles e o mapa vai até lá.' },
          { titulo: 'Clique no lugar', texto: 'Clique na área no mapa. O painel **Neste ponto** mostra o que existe ali, com os dados de cada camada ligada.' },
          { titulo: 'Ver os imóveis do CAR', alvo: '#mlb-btn-car', dentro: CATALOGO, texto: 'Para ver os imóveis de uma área, abra **CAR — Imóveis Rurais** no Catálogo.' },
          { titulo: 'Escolha a área do CAR', alvo: 'label:has(#car-toggle)', dentro: CAR, texto: 'Ligue a camada e escolha por **UC**, **município** ou **assentamento**. Os imóveis vêm na hora do SICAR, por isso pode demorar.', nota: 'Se o SICAR estiver fora do ar, a tela avisa. Tente mais tarde.' },
        ] },
        { slug: 'mapa-alertas', titulo: 'Ver alertas e focos de calor', icone: 'flame', versao: 1, passos: [
          { titulo: 'Abra os alertas', alvo: '.wg-trilho [data-wg="tema:alertas"]', acao: 'clique', texto: 'Aqui ficam os alertas de desmatamento e os focos de calor dos últimos dias.', faca: 'clique em **Alertas**.' },
          { titulo: 'Ligue a camada', alvo: 'label:has(#alertas-toggle)', dentro: ALERTAS, texto: 'Marque a caixa para os pontos aparecerem no mapa.' },
          { titulo: 'Escolha o período', alvo: '#alertas-dias', dentro: ALERTAS, texto: 'Com a camada ligada, escolha de quantos dias quer ver. Conta pela data em que o alerta aconteceu.' },
          { titulo: 'Dentro ou fora das UCs', alvo: '[name="alerta-loc"]', dentro: ALERTAS, texto: 'Dá para ver tudo, só o que está dentro das UCs ou só o que está fora.' },
          { titulo: 'Veja o resumo', alvo: '[onclick="abrirResumoAlertas()"]', dentro: ALERTAS, texto: 'O **resumo** conta e desenha em gráficos o que está no mapa, com os filtros que você escolheu.' },
          { titulo: 'Abra um alerta', texto: 'Clique num ponto do mapa para ver a data, a área e a fonte. Dali dá para criar um projeto de acompanhamento.' },
        ] },
        { slug: 'mapa-ocorrencia', titulo: 'Registrar uma ocorrência', icone: 'alert-triangle', versao: 1, requer: '[data-moc="nova"]', passos: [
          { titulo: 'O que registrar aqui', alvo: '[onclick="toggleBloco(\'bloco-oc\')"]', dentro: CATALOGO, texto: 'Ocorrência é um fato que a equipe viu ou soube: incêndio, invasão, desmatamento, caça. Fica no fim do **Catálogo**.' },
          { titulo: 'Comece o registro', alvo: '[data-moc="nova"]', dentro: { abrir: '[onclick="toggleBloco(\'bloco-oc\')"]', janela: '#bloco-oc' }, acao: 'clique', texto: 'O registro começa pelo lugar.', faca: 'clique em **Registrar ocorrência**.' },
          { titulo: 'Marque o lugar', alvo: '#pj-barra-desenho, #moc-titulo', texto: 'Aproxime o mapa e clique onde aconteceu. O Sigabio descobre a UC pelo ponto e abre o formulário. Aí clique em **Próximo**.', nota: 'Errou? Use **Cancelar** na barra e comece de novo.' },
          { titulo: 'Dê um título', alvo: '#moc-titulo', acao: 'escrever', texto: 'Uma frase curta que diga o que houve.', faca: 'escreva o título.' },
          { titulo: 'Tipo e gravidade', alvo: '#moc-form .moc-grade', texto: 'Escolha o **tipo**, a **severidade** e a **data**. A área afetada é opcional.' },
          { titulo: 'Conte o que aconteceu', alvo: '#moc-desc', texto: 'Escreva o que foi visto e o que já foi feito. Evite nomes e documentos de pessoas.' },
          { titulo: 'Agora é com você', alvo: '#moc-salvar', texto: 'Confira e clique em **Salvar**. A ocorrência aparece no mapa e na Visão Geral.', nota: 'O guia não salva por você.' },
        ] },
        { slug: 'mapa-analisar', titulo: 'Saber o que há dentro de uma área', icone: 'target', versao: 1, passos: [
          { titulo: 'Abra Analisar', alvo: '.wg-trilho [data-wg="analise"]', acao: 'clique', texto: 'O Sigabio cruza a área com UCs, terras indígenas, assentamentos, ZEE, desmatamento, alertas, focos e embargos.', faca: 'clique em **Analisar**.' },
          { titulo: 'Diga qual é a área', alvo: '.wan-escolha', dentro: ANALISE, texto: '**Desenhar a área** no mapa ou **Enviar arquivo** (KML, KMZ, GeoJSON ou shapefile em .zip).', nota: 'Também dá para clicar numa área do mapa e escolher **Analisar esta área**.' },
          { titulo: 'Faixa em volta', alvo: '#wan-faixa', dentro: ANALISE, texto: 'Se quiser, inclua uma faixa em volta da área, por exemplo para ver o entorno.' },
          { titulo: 'Analise', alvo: '[data-wan="analisar"]', dentro: ANALISE, texto: 'Com a área escolhida, clique em **Analisar**. O resultado aparece logo abaixo, com o botão do **Relatório (A4)**.', nota: 'Nada fica guardado. Para acompanhar a área, crie um projeto.' },
        ] },
        { slug: 'mapa-projeto', titulo: 'Criar um projeto de acompanhamento', icone: 'polygon', versao: 1, passos: [
          { titulo: 'Abra Projetos', alvo: '.wg-trilho [data-wg="tema:projetos"]', acao: 'clique', texto: 'Projeto guarda uma ou mais áreas para a equipe acompanhar: desenhos, pessoas, diário e avisos.', faca: 'clique em **Projetos**.' },
          { titulo: 'Comece um novo', alvo: '[data-pj="novo"]', dentro: PROJETOS, acao: 'clique', texto: 'A lista mostra os seus projetos, os que dividiram com você e os do setor.', faca: 'clique em **Novo projeto**.' },
          { titulo: 'Dê um título', alvo: '#pj-f-titulo', dentro: NOVO_PJ, acao: 'escrever', texto: 'Diga o que é e onde fica.', faca: 'escreva o título.' },
          { titulo: 'Tipo e situação', alvo: '#pj-f-tipo', dentro: NOVO_PJ, texto: 'Escolha o tipo, como **Verificação de campo** ou **Fiscalização**, e a situação.' },
          { titulo: 'Agora é com você', alvo: '.pj-ov [data-pj-ok]', dentro: NOVO_PJ, texto: 'Confira quem pode ver e crie o projeto. Depois, desenhe a área, a linha ou o ponto dentro dele.', nota: 'Clique em **Seguir** no projeto para receber no sino os alertas e focos que caírem na área.' },
        ] },
        { slug: 'mapa-imprimir', titulo: 'Imprimir o mapa ou mandar para alguém', icone: 'printer', versao: 1, soMostrar: true, passos: [
          { titulo: 'Deixe o mapa como quer', texto: 'Ligue as camadas e enquadre o lugar. A folha sai com o que está na tela.' },
          { titulo: 'Imprimir', alvo: '#btn-imprimir-mapa', texto: 'Abre a folha pronta, com título, legenda, norte, escala e fontes. Escolha o tamanho do papel e salve em PDF.' },
          { titulo: 'Mandar o link', alvo: '[data-ferr="link"]', dentro: FERRAM, texto: '**Copiar link da vista**: quem abrir vê o mesmo lugar e as mesmas camadas. A pessoa precisa ter acesso ao Sigabio.' },
          { titulo: 'Guardar para depois', alvo: '#wv-box', dentro: FERRAM, texto: 'Dê um nome à vista e clique em **Salvar**. Ela fica nesta lista para abrir quando quiser.' },
        ] },
      ],
    },

    'unidades': {
      titulo: 'Unidades de Conservação', escopo: 'unidades-mesa',
      resumo: 'O cadastro das UCs do Acre: dados oficiais, quem gere cada uma e os documentos.',
      partes: [
        { titulo: 'As duas abas', alvo: '.imt-modos', texto: '**Unidades** traz o cadastro. **Documentos** guarda os planos de manejo, decretos, atas e relatórios.' },
        { titulo: 'O que falta', alvo: '#unic-grupos', dentro: UN_LISTA, texto: 'A lista começa pelas UCs com alguma pendência. **Falta gestor(a)** vem primeiro.' },
        { titulo: 'Gestor(a) da UC', alvo: '#unic-ficha', dentro: ficha('unic'), texto: 'É quem recebe os avisos de CAR novo e vê as demandas ao IMAC daquela UC. Só a chefia pode trocar.' },
        { titulo: 'Documentos', alvo: '#unid-grupos', dentro: UN_DOCS, texto: 'Ficam separados por UC. Clique num deles e depois em abrir: o arquivo aparece em outra aba do navegador.' },
      ],
      palavras: ['uc', 'grupo_uc', 'esfera', 'imac'],
      guias: [
        { slug: 'uc-achar', titulo: 'Encontrar uma UC e os documentos dela', icone: 'search', versao: 2, soMostrar: true, passos: [
          { titulo: 'Procure', alvo: '#uni-unidades .imt-busca', dentro: UN_LISTA, texto: 'Escreva parte do nome da UC, o código, o município ou o nome de quem gere.' },
          { titulo: 'Veja só as federais', alvo: '#uni-unidades', dentro: UN_LISTA, texto: 'O botão **Filtros** separa por esfera, grupo e categoria. As estaduais vêm sempre primeiro.' },
          { titulo: 'Abra a UC', alvo: '#unic-ficha', dentro: ficha('unic'), texto: 'A ficha mostra os dados, quem gere e, mais abaixo, os documentos daquela UC.' },
        ] },
        { slug: 'uc-cadastrar', titulo: 'Cadastrar uma UC', icone: 'plus', versao: 2, requer: '[data-cad-novo="unic"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="unic"]', dentro: UN_LISTA, acao: 'clique', texto: 'Antes, busque na lista para ter certeza de que a UC ainda não existe.', faca: 'clique em **Nova unidade**.', nota: 'Para corrigir uma UC que já existe, abra a ficha dela e clique em **Editar**.' },
          { titulo: 'Nome oficial', alvo: '#uc-nome', dentro: UN_NOVA, acao: 'escrever', texto: 'Escreva o nome como está no ato de criação.', faca: 'escreva o nome.' },
          { titulo: 'Categoria', alvo: '#uc-categoria', dentro: UN_NOVA, texto: 'Ao escolher a categoria, o **grupo** é preenchido sozinho.' },
          { titulo: 'Área e ato de criação', alvo: '#uc-area_ha', dentro: UN_NOVA, texto: 'Preencha a área em hectares e, mais abaixo, o decreto ou a lei que criou a UC.' },
          { titulo: 'Gestor(a) da UC', alvo: '#uc-gestor_id', dentro: UN_NOVA, texto: 'Escolha a pessoa responsável. Só a chefia pode mudar este campo; para os demais, ele fica travado.' },
          { titulo: 'Agora é com você', alvo: SALVAR, dentro: UN_NOVA, texto: 'Confira e clique em **Salvar**. Os campos com * são obrigatórios.', nota: 'O guia não salva por você. Para desistir, feche no X.' },
        ] },
        { slug: 'uc-documento', titulo: 'Adicionar um documento', icone: 'upload', versao: 2, requer: '[data-cad-novo="unid"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="unid"]', dentro: UN_DOCS, acao: 'clique', texto: 'Tenha em mãos o endereço (link) do arquivo. O Sigabio guarda o link, não o arquivo.', faca: 'clique em **Novo documento**.' },
          { titulo: 'Título', alvo: '#doc-titulo', dentro: UN_DOC, acao: 'escrever', texto: 'Use um nome que qualquer pessoa entenda, com o ano se houver.', faca: 'escreva o título.' },
          { titulo: 'Tipo e UC', alvo: '#doc-tipo', dentro: UN_DOC, texto: 'Escolha o tipo e a UC. Sem UC, ele entra como documento institucional.' },
          { titulo: 'Endereço do arquivo', alvo: '#doc-arquivo_url', dentro: UN_DOC, texto: 'Cole o link completo, começando com https.' },
          { titulo: 'Visível ao público?', alvo: '#doc-publico', dentro: UN_DOC, texto: 'Deixe desmarcado se tiver nome, CPF ou assunto interno.' },
          { titulo: 'Agora é com você', alvo: SALVAR, dentro: UN_DOC, texto: 'Confira e clique em **Salvar**.', nota: 'O guia não salva por você.' },
        ] },
      ],
    },

    'tarefas': {
      titulo: 'Tarefas', escopo: 'tarefas-mesa',
      resumo: 'Tarefas, reuniões e comunicados do setor num lugar só, com prazo, conversa e arquivos. A lista começa pelo que espera por você.',
      partes: [
        { titulo: 'De quem é a vez', alvo: '#tar-grupos', dentro: TF_LISTA, texto: '**Sua vez** é o que você precisa fazer. **Para você aprovar** é o que alguém entregou. **Esperando outra pessoa** é o que você passou ou já entregou. **Outras tarefas** são as do seu setor em que você não está. Para escondê-las, marque **Só as minhas** nos filtros.' },
        { titulo: 'O próximo passo', alvo: '#tar-passo', dentro: TF_FICHA, texto: 'O botão amarelo mostra o que fazer agora: começar, enviar para revisão, aprovar ou cobrar.' },
        { titulo: 'Quadro', alvo: '#tf-quadro', dentro: naAba('tf', 'quadro'), texto: 'As mesmas tarefas em colunas, da que não começou à que está parada. Reunião não entra aqui: fica na Agenda.' },
        { titulo: 'Reuniões', texto: 'Você marca dia, hora e lugar e chama pessoas de qualquer setor. Cada uma responde se vai. O sino lembra um dia e uma hora antes. Quem é de fora não recebe aviso: use **Copiar o convite** e mande por mensagem. Se ela é de um projeto, escolha o **Projeto**: o painel **Reuniões**, no menu, soma tudo por setor e por projeto.' },
        { titulo: 'Lista de presença', texto: 'Abre sozinha 15 minutos antes da reunião. Quem organiza mostra o QR Code e cada pessoa assina no próprio celular, mesmo sem conta no Sigabio. A lista segue o modelo da SEMA e sai em PDF ou Excel; o contato, a cor, a idade e o gênero vão só de quem autorizar. Para lugar sem internet, imprima a **lista em branco**.' },
        { titulo: 'Uma puxa a outra', texto: 'Terminou a reunião? Escreva o que foi decidido e use **Criar tarefa a partir desta**. As duas ficam ligadas. De uma tarefa também dá para marcar uma reunião.' },
        { titulo: 'Agenda', alvo: '#tf-agenda', dentro: naAba('tf', 'agenda'), texto: 'O mês com as reuniões, de contorno verde, e os prazos das tarefas. Vencido aparece em vermelho.' },
        { titulo: 'Comunicados', alvo: '#com-grupos', dentro: TF_COM, texto: 'Avisos da chefia ao setor. Quem recebe clica em **Estou ciente**; quem enviou vê quem falta. Depois de enviado o texto não muda: para corrigir, sai um novo, ligado ao primeiro.' },
        { titulo: 'Para quem posso passar', texto: 'Para você e para os colegas do seu setor. Para outro setor, só a chefia passa. Para reunião não há essa regra: chame quem precisar.' },
        { titulo: 'Quem vê', texto: 'Quem está na tarefa, o setor de quem faz e a chefia dele. Os colegas leem e comentam, mas não mudam. Outro setor não vê. Marcada como **restrita**, só quem está nela. O Super Admin vê todas.' },
        { titulo: 'Quem aprova', texto: 'Quem criou. Se essa pessoa não responder em 10 dias úteis, a decisão passa para o Super Admin.' },
        { titulo: 'Nada se apaga', texto: 'Mudança de prazo, devolução e arquivo tirado ficam no **Histórico**, com quem fez e quando.' },
      ],
      palavras: ['uc'],
      guias: [
        { slug: 'tarefas-criar', titulo: 'Passar uma tarefa', icone: 'plus', versao: 2, modulo: 'tarefas', nivel: 'editar', requer: '[data-tf="nova"]', passos: [
          { titulo: 'Comece aqui', alvo: '[data-tf="nova"]', dentro: TF_LISTA, acao: 'clique', texto: 'Serve para passar algo a um colega ou para anotar algo seu.', faca: 'clique em **Nova tarefa**.' },
          { titulo: 'O que é para fazer', alvo: '#tf-titulo', dentro: TF_NOVA, texto: 'Comece por um verbo: conferir, enviar, visitar. Quem lê precisa entender sem perguntar.' },
          { titulo: 'Tipo', alvo: '#tf-tipo', dentro: TF_NOVA, texto: 'Alguns tipos pedem mais. Em **Diligência**, por exemplo, você diz para quem vai o pedido.' },
          { titulo: 'Quem faz', alvo: '#tf-resp', dentro: TF_NOVA, texto: 'Pode ser mais de uma pessoa. Elas recebem um aviso no sino.' },
          { titulo: 'Prazo', alvo: '#tf-prazo', dentro: TF_NOVA, texto: 'Pode ficar vazio. Depois de criada, mudar o prazo pede um motivo.' },
          { titulo: 'O resto é opcional', alvo: '.tf-mais summary', dentro: TF_NOVA, texto: 'Aqui você liga a tarefa a uma unidade ou a um assunto do Sigabio, inclui subtarefas e escolhe quem só acompanha.' },
          { titulo: 'Agora é com você', alvo: SALVAR, dentro: TF_NOVA, texto: 'Confira e clique em **Criar tarefa**.', nota: 'O guia não cria por você. Para desistir, feche no X.' },
        ] },
        { slug: 'tarefas-reuniao', titulo: 'Marcar uma reunião', icone: 'calendar', versao: 1, modulo: 'tarefas', nivel: 'editar', requer: '[data-tf="nova-reuniao"]', passos: [
          { titulo: 'Comece aqui', alvo: '[data-tf="nova-reuniao"]', dentro: TF_LISTA, acao: 'clique', texto: 'Qualquer pessoa pode marcar.', faca: 'clique em **Nova reunião**.' },
          { titulo: 'Assunto, dia e hora', alvo: '#tf-titulo', dentro: TF_REUNIAO, texto: 'O horário é sempre o do Acre. Depois de marcada, mudar o dia ou a hora pede um motivo e avisa todos.' },
          { titulo: 'Como vai ser', alvo: '#tf-d-formato', dentro: TF_REUNIAO, texto: 'Presencial pede o local. Pela internet pede o link da chamada.' },
          { titulo: 'Quem participa', alvo: '#tf-obs', dentro: TF_REUNIAO, texto: 'Escolha uma pessoa por vez ou **Todos de** um setor. Elas recebem o aviso no sino e dizem se vão.' },
          { titulo: 'Agora é com você', alvo: SALVAR, dentro: TF_REUNIAO, texto: 'Confira e clique em **Marcar reunião**. Na hora dela, a ficha mostra o QR Code da presença.', nota: 'O guia não marca por você. Para desistir, feche no X.' },
        ] },
        { slug: 'tarefas-comunicado', titulo: 'Enviar um comunicado ao setor', icone: 'megaphone', versao: 1, modulo: 'tarefas', requer: '[data-tc="novo"]', passos: [
          { titulo: 'Comece aqui', alvo: '[data-tc="novo"]', dentro: TF_COM, acao: 'clique', texto: 'Só a chefia do setor e o Super Admin enviam.', faca: 'clique em **Novo comunicado**.' },
          { titulo: 'Título e texto', alvo: '#tc-texto', dentro: TF_COM_NOVO, texto: 'Diga logo o que muda e a partir de quando.' },
          { titulo: 'Para quem', alvo: '.tc-para', dentro: TF_COM_NOVO, texto: 'Para o setor todo ou só para algumas pessoas.' },
          { titulo: 'Agora é com você', alvo: SALVAR, dentro: TF_COM_NOVO, texto: '**Salvar e conferir** guarda o rascunho. O envio é outro botão, com o número de pessoas à vista, e pode ser agendado.', nota: 'O guia não envia por você. Para desistir, feche no X.' },
        ] },
        { slug: 'tarefas-fazer', titulo: 'Cuidar de uma tarefa minha', icone: 'check', versao: 2, soMostrar: true, requer: '[data-imt-grupo="sua"]', passos: [
          { titulo: 'Abra a tarefa', alvo: '.imt-grupo:has([data-imt-grupo="sua"])', dentro: TF_LISTA, texto: 'Em **Sua vez**, as urgentes e as de prazo mais perto vêm primeiro.' },
          { titulo: 'Siga o botão amarelo', alvo: '#tar-passo', dentro: TF_SUA, texto: 'Na tarefa, primeiro **Começar** e, no fim, **Enviar para revisão**. Na reunião, ele pergunta se você vai.' },
          { titulo: 'Converse ali mesmo', alvo: '#tf-ficha .tf-comentar', dentro: TF_SUA, texto: 'Escreva dúvidas e mande arquivos. Quem criou recebe um aviso.' },
          { titulo: 'Parou por falta de algo?', alvo: '#tf-ficha .tf-opcoes', dentro: TF_SUA, texto: 'Use **Avisar que parou** e diga o que falta. A vez passa para quem criou.' },
        ] },
        { slug: 'tarefas-aprovar', titulo: 'Conferir o que me entregaram', icone: 'eye', versao: 1, soMostrar: true, requer: '[data-imt-grupo="conferir"]', passos: [
          { titulo: 'O que chegou', alvo: '.imt-grupo:has([data-imt-grupo="conferir"])', dentro: TF_LISTA, texto: 'Em **Para você aprovar** estão as tarefas que você criou e alguém já entregou.' },
          { titulo: 'Leia a entrega', alvo: '#tar-passo', dentro: TF_APROVAR, texto: '**Aprovar** encerra a tarefa. **Devolver para ajuste** pede que você diga o que falta.' },
          { titulo: 'Veja os arquivos', alvo: '#tf-ficha .tf-arquivos', dentro: TF_APROVAR, texto: 'Clique no nome para abrir.' },
        ] },
      ],
    },

    'reunioes': {
      titulo: 'Reuniões', escopo: 'tarefas-mesa',
      resumo: 'O que as reuniões do setor renderam: quantas foram, quem participou, o que ficou pendente. Tudo sai sozinho da lista de presença e das tarefas.',
      partes: [
        { titulo: 'Pede atenção', alvo: '.re-atencao', texto: 'O que falta resolver: escrever o que foi decidido, tarefa vencida, lista sem ninguém e convite sem resposta. Clique num deles e a lista do fim da página mostra quais são.' },
        { titulo: 'Os filtros', alvo: '.re-filtros', texto: 'Período, setor e projeto valem para a página toda e para o relatório. O endereço da página guarda o filtro: dá para mandar o link.' },
        { titulo: 'Compareceram', alvo: '.re-kpis', texto: 'De cada 100 pessoas **chamadas**, quantas assinaram a lista. Quem veio sem ser chamado conta nas presenças, não aqui. Reunião em que ninguém assinou fica fora da conta.' },
        { titulo: 'Presença não é pessoa', texto: 'Quem foi a três reuniões conta três presenças. O número de pessoas é aproximado, porque quem é de fora é reconhecido só pelo nome.' },
        { titulo: 'Por setor', alvo: '.re-cliques', texto: 'Compara quem organizou. Escolha reuniões, presenças ou comparecimento. O clique num setor filtra o painel; outro clique tira.' },
        { titulo: 'De onde são', texto: 'O setor de quem é da SEMA e a instituição ou comunidade de quem é de fora, como cada um escreveu na lista. “Deuc” e “Departamento de Unidades de Conservação” contam juntos.' },
        { titulo: 'Quem participou', alvo: '#re-publico', texto: 'Gênero, cor e idade, só para a chefia e o Super Admin. Aparece com 5 respostas ou mais, sempre em totais. A resposta de quem não autorizou só entra se a mesma reunião teve 5 ou mais delas.' },
        { titulo: 'Quem vê o quê', texto: 'Você vê as reuniões do seu setor e as que marcou. A chefia vê também as dos setores abaixo. Reunião de outro setor em que você foi chamado fica em Tarefas, e não aqui.' },
      ],
      palavras: ['uc'],
      guias: [
        { slug: 'reunioes-pendencias', titulo: 'Resolver o que ficou pendente', icone: 'check', versao: 1, soMostrar: true, requer: '.re-atencao', passos: [
          { titulo: 'O que falta', alvo: '.re-atencao', texto: 'O número vermelho diz quantas reuniões pedem alguma coisa. Clique e só elas ficam na lista.' },
          { titulo: 'Abra a reunião', alvo: '#re-lista', texto: 'O nome abre a ficha, em Tarefas. Lá você escreve o que foi decidido, inclui quem não assinou ou cobra a tarefa.' },
          { titulo: 'Volte para cá', texto: 'Use o botão de voltar do navegador: o filtro continua como estava.' },
        ] },
        { slug: 'reunioes-relatorio', titulo: 'Baixar o relatório de um projeto', icone: 'download', versao: 1, requer: '[data-re="baixar"]', passos: [
          { titulo: 'Escolha o projeto', alvo: '#re-projeto', texto: 'Só entram as reuniões marcadas com aquele projeto. Faltou alguma? Na ficha dela, use **Pôr num projeto**.' },
          { titulo: 'Escolha o período', alvo: '#re-per', texto: 'Para o período exato da prestação de contas, use **Escolher as datas**.' },
          { titulo: 'Baixe', alvo: '[data-re="baixar"]', acao: 'clique', texto: 'O arquivo sai com estes filtros escritos.', faca: 'clique em **Baixar relatório**.' },
          { titulo: 'PDF ou Excel', alvo: SALVAR, dentro: RE_BAIXAR, texto: 'O PDF traz os gráficos; o Excel, os números. Nenhum dos dois leva o nome de quem participou.', nota: 'O guia não baixa por você. Para desistir, feche no X.' },
        ] },
      ],
    },

    'pulso': {
      titulo: 'Pulso da Equipe', escopo: 'pulso-mesa',
      resumo: 'Um questionário de 2 minutos sobre como a equipe está trabalhando. Cada pessoa responde no próprio celular, pelo QR Code, sem se identificar.',
      partes: [
        { titulo: 'A lista', alvo: '#pul-grupos', dentro: PU_LISTA, texto: 'Você vê os questionários do seu setor e os que alguém chamou você para ajudar. Os abertos vêm primeiro.' },
        { titulo: 'Quem vê e quem muda', texto: 'O setor de quem criou vê o questionário e o resultado. Outro setor não vê; o Super Admin vê todos. Só muda e encerra quem criou e as pessoas escolhidas em **Quem pode mudar**.' },
        { titulo: 'O próximo passo', alvo: '#pul-passo', dentro: PU_FICHA, texto: 'O botão amarelo mostra o que fazer agora: mostrar o QR Code, encerrar ou baixar o resultado.' },
        { titulo: 'Ninguém é identificado', texto: 'Não guardamos nome, dia nem hora. O resultado só aparece com 5 respostas ou mais e depois de encerrar. Setor com menos de 5 respostas aparece somado a outros.' },
        { titulo: 'Comprometimento e sintonia', texto: '**Comprometimento** mostra quanto as pessoas concordam com as frases. **Sintonia** mostra quanto as respostas se parecem. As duas vão de 0 a 100.' },
        { titulo: 'Recomendaria', texto: 'É a parte que deu nota 9 ou 10 menos a parte que deu de 0 a 6. Vai de −100 a +100; acima de zero, mais gente recomenda do que critica.' },
        { titulo: 'Evolução', alvo: '#pu-evolucao', dentro: PU_EVOL, texto: 'Compara os questionários ao longo do tempo. Precisa de pelo menos 2 com resultado. Com mais de um setor, mostra um por vez.' },
      ],
      palavras: [],
      guias: [
        { slug: 'pulso-criar', titulo: 'Criar um questionário', icone: 'plus', versao: 1, modulo: 'pulso', nivel: 'editar', requer: '[data-pu="novo"]', passos: [
          { titulo: 'Comece aqui', alvo: '[data-pu="novo"]', dentro: PU_LISTA, acao: 'clique', texto: 'Ele já vem com 7 perguntas prontas. Você pode mudar depois.', faca: 'clique em **Novo questionário**.' },
          { titulo: 'Título', alvo: '#pu-titulo', dentro: PU_NOVO, texto: 'É o que as pessoas leem no celular. Use o mês ou o nome da reunião.' },
          { titulo: 'Quantas pessoas', alvo: '#pu-esperados', dentro: PU_NOVO, texto: 'Se escrever, a tela mostra quanto da equipe já respondeu.' },
          { titulo: 'Quando encerra', alvo: '#pu-prazo', dentro: PU_NOVO, texto: 'Deixe vazio para encerrar você mesmo, na hora da reunião.' },
          { titulo: 'Setor', alvo: '#pu-setor', dentro: PU_NOVO, texto: 'Marcado, a pessoa escolhe o setor antes das perguntas. Numa equipe pequena, desmarque.' },
          { titulo: 'Agora é com você', alvo: SALVAR, dentro: PU_NOVO, texto: 'Confira e clique em **Criar**.', nota: 'O guia não cria por você. Para desistir, feche no X.' },
        ] },
        { slug: 'pulso-reuniao', titulo: 'Usar na reunião', icone: 'users', versao: 1, soMostrar: true, requer: '[data-imt-grupo="aberto"]', passos: [
          { titulo: 'Abra o questionário', alvo: '#pul-grupos .imt-linha', dentro: PU_LISTA, texto: 'Clique nele na lista. Confira as perguntas antes: elas travam quando chega a 1ª resposta.' },
          { titulo: 'Mostre o QR Code', alvo: '#pu-ficha .pu-opcoes', dentro: PU_ABERTO, texto: 'Projete o QR Code ou copie o link e mande no grupo. A tela mostra quantas pessoas já responderam, nunca quem.' },
          { titulo: 'Encerre', alvo: '#pul-passo', dentro: PU_ABERTO, texto: 'Quando chegarem 5 respostas, este botão passa a encerrar e mostrar o resultado. Depois disso, não dá para reabrir.' },
        ] },
        { slug: 'pulso-ler', titulo: 'Ler o resultado', icone: 'bar-chart', versao: 1, soMostrar: true, requer: '[data-imt-grupo="pronto"]', passos: [
          { titulo: 'Os números', alvo: '#pu-ficha .imt-lado', dentro: PU_PRONTO, texto: 'Comece por aqui. Embaixo dos números há uma frase que explica o que eles dizem juntos.' },
          { titulo: 'Cada pergunta', alvo: '#pu-ficha .imt-resto', dentro: PU_PRONTO, texto: 'Nas barras, laranja é quem discorda e azul é quem concorda. **Opiniões divididas** é bom assunto para a conversa.' },
          { titulo: 'Leve à equipe', alvo: '#pul-passo', dentro: PU_PRONTO, texto: 'O PowerPoint sai pronto para projetar. Combinem até 3 mudanças, com responsável e prazo.' },
        ] },
      ],
    },
  } })
})()
