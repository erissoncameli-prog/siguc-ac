// Ajuda — Frota (Setor de Transporte): 5 telas do menu e as 6 abas de Administrar Frota.
// Regras de texto em docs/ajuda/plano.md (§4). Mudou o texto de um guia ⇒ versao + 1.
;(function () {
  const jan = (abrir, janela, modal) => ({ abrir: `[onclick="${abrir}"]`, janela, fechar: `#${modal} .modal-close` })
  const LISTA    = { abrir: '#btn-view-lista', janela: '#card-lista' }
  const LINHA    = { abrir: '#btn-view-tl', janela: '#card-timeline' }
  const LIVRES   = jan('abrirDisponibilidade()', '#disp-inicio', 'modal-disponibilidade')
  const PLANOS   = { abrir: '#tab-planos', janela: '#aba-planos' }
  const ORDENS   = { abrir: '#tab-os', janela: '#aba-os' }
  const NOVA_OS  = jan('abrirModalOS()', '#os-veiculo', 'modal-os')
  const NOVO_PL  = jan('abrirModalPlano()', '#pl-veiculo', 'modal-plano')
  const FONTE    = jan('abrirFonte(null)', '#f-descricao', 'modal-fonte')
  const CONTRATO = jan('abrirContrato(null)', '#c-numero', 'modal-contrato')
  const VEICULOS = { abrir: '#tab-veiculos', janela: '#aba-veiculos' }
  const MOTORAS  = { abrir: '#tab-motoristas', janela: '#aba-motoristas' }
  const NOVO_VEI = jan('abrirModalVeiculo()', '#v-placa', 'modal-veiculo')
  const NOVO_MOT = jan('abrirModalMotorista()', '#m-nome', 'modal-motorista')
  const NOVO_IT  = jan('abrirModalItem()', '#it-item', 'modal-item')
  const EDITA    = { modulo: 'frota', nivel: 'editar' }
  const NAO_SALVA = 'O guia não salva por você. Para desistir, feche no X.'

  SigucAjuda.registrar({ telas: {
    'frota-tarefas': {
      titulo: 'Minhas Tarefas', escopo: 'frota-mesa',
      resumo: 'Os avisos da frota que são para você: viagem para aprovar, resposta do seu pedido, manutenção chegando.',
      partes: [
        { titulo: 'Pendentes', alvo: '#lista-pendentes', texto: 'O que ainda espera por você. **Nova** marca o que você ainda não abriu.' },
        { titulo: 'Resolvidas recentemente', alvo: '#lista-resolvidas', texto: 'Os últimos 20 avisos que você concluiu.' },
      ],
      palavras: ['os', 'preventiva'],
      guias: [
        { slug: 'frota-ver-tarefas', titulo: 'Cuidar das minhas tarefas', icone: 'check', versao: 1, soMostrar: true, passos: [
          { titulo: 'Veja o que está pendente', alvo: '#lista-pendentes', texto: 'Cada cartão diz do que se trata e quando chegou.' },
          { titulo: 'Clique em Ver', texto: '**Ver** abre a tela onde a tarefa é resolvida, como a **Agenda de Viagens**.' },
          { titulo: 'Depois, clique em Concluir', texto: '**Concluir** só tira o aviso da lista. Ele não aprova viagem nem faz a manutenção: faça isso antes, na tela certa.' },
        ] },
      ],
    },

    'frota-solicitar': {
      titulo: 'Solicitar Viagem', escopo: 'frota-mesa',
      resumo: 'Peça um veículo para uma viagem a trabalho e acompanhe a resposta do setor de transporte.',
      partes: [
        { titulo: 'O pedido', alvo: '#f-destino', texto: 'Preencha para onde vai, por que, quando e com quem. Os campos com * são obrigatórios.' },
        { titulo: 'Passageiros', alvo: '#fp-nome', texto: 'Ao escrever o nome, o SIGUC procura quem já é cadastrado. Se alguém precisa de apoio, como cadeira de rodas, marque ali: o transporte escolhe o veículo certo.' },
        { titulo: 'Minhas solicitações', alvo: '#tbody-minhas', texto: 'Seus pedidos e a situação de cada um. **Acompanhar** mostra o veículo, o motorista e o telefone dele.' },
      ],
      palavras: ['checkin', 'escala', 'nao_realizada'],
      guias: [
        { slug: 'frota-pedir-viagem', titulo: 'Pedir uma viagem', icone: 'truck', versao: 1, passos: [
          { titulo: 'Quantas pessoas vão', alvo: '#f-passageiros', acao: 'escrever', texto: 'Conte só os passageiros, sem o motorista. Com muita gente, podem ir dois veículos.', faca: 'escreva o número.' },
          { titulo: 'Diga quem vai', alvo: '#fp-nome', texto: 'Escreva o nome e clique em **Adicionar passageiro**, uma pessoa por vez. Se ainda não souber, siga só com o número.' },
          { titulo: 'Cidade de destino', alvo: '#f-cidade-destino', acao: 'escrever', texto: 'A origem já vem como Rio Branco. Mude se precisar.', faca: 'escreva a cidade.' },
          { titulo: 'Local exato', alvo: '#f-destino', acao: 'escrever', texto: 'O motorista usa isto para chegar: sede da UC, endereço ou ponto conhecido.', faca: 'escreva o local.' },
          { titulo: 'Motivo da viagem', alvo: '#f-finalidade', acao: 'escrever', texto: 'Diga o que será feito. É o que o transporte lê para decidir.', faca: 'escreva o motivo.' },
          { titulo: 'Saída', alvo: '#f-saida', acao: 'escrever', texto: 'Escolha o dia e a hora em que o veículo precisa estar pronto.', faca: 'escolha a data e a hora.' },
          { titulo: 'Retorno', alvo: '#f-retorno', acao: 'escrever', texto: 'Com as duas datas, o SIGUC mostra se há veículo livre.', faca: 'escolha a data e a hora.' },
          { titulo: 'Agora é com você', alvo: '#btn-solicitar', texto: 'Confira e clique em **Solicitar Viagem**. A resposta chega no sino e em **Minhas solicitações**, no fim desta página.', nota: 'O guia não envia por você.' },
        ] },
        { slug: 'frota-acompanhar', titulo: 'Acompanhar ou cancelar meu pedido', icone: 'clock', versao: 1, soMostrar: true, passos: [
          { titulo: 'Seus pedidos', alvo: '#tbody-minhas', texto: 'A coluna **Status** mostra se o pedido foi aprovado, recusado ou se ainda espera resposta.' },
          { titulo: 'Clique em Acompanhar', texto: 'Mostra cada etapa, o veículo e o motorista, com o telefone para combinar a saída. Se foi recusado, mostra o motivo.' },
          { titulo: 'Mudou de ideia?', texto: 'Use **Cancelar** e diga o motivo. Assim o veículo fica livre para outra pessoa.' },
          { titulo: 'Viagem parecida?', texto: 'Dentro de **Acompanhar**, **Solicitar de novo** copia os dados. Você só informa as datas novas.' },
        ] },
      ],
    },

    'frota-viagens': {
      titulo: 'Agenda de Viagens', escopo: 'frota-mesa',
      resumo: 'Aqui o setor de transporte aprova os pedidos, escolhe veículo e motorista e acompanha as viagens.',
      partes: [
        { titulo: 'Números do alto', alvo: '.kpi-grid', texto: 'Quantos pedidos esperam resposta, quantas viagens vão sair, quantas estão na rua e quais voltaram com avaria.' },
        { titulo: 'Viagens vencidas sem check-in', texto: 'Quando aparece um quadro vermelho, o retorno já passou e o motorista não registrou a volta. Enquanto isso, ele não pode ir em outra viagem.' },
        { titulo: 'Linha do Tempo', alvo: '#card-timeline', dentro: LINHA, texto: 'Mostra os veículos e os dias em que cada um está ocupado. Clique numa barra para ver a viagem.' },
        { titulo: 'Lista', alvo: '#card-lista', dentro: LISTA, texto: 'Mostra as viagens em linhas, com os botões **Aprovar** e **Recusar**.' },
        { titulo: 'Captura de localização', alvo: '#cfg-gps-viagens', texto: 'Ligada, o app guarda onde o veículo estava na saída e na chegada. Não segue o motorista pelo caminho.' },
      ],
      palavras: ['checkin', 'escala', 'dedicado', 'nao_realizada'],
      guias: [
        { slug: 'frota-aprovar', titulo: 'Aprovar um pedido de viagem', icone: 'check', versao: 1, ...EDITA, passos: [
          { titulo: 'Abra a lista', alvo: '#btn-view-lista', acao: 'clique', texto: 'Os botões de aprovar ficam na **Lista**.', faca: 'clique em **Lista**.' },
          { titulo: 'Filtre os pedidos', alvo: '#fil-status', dentro: LISTA, texto: 'Escolha **Solicitadas** para ver só o que espera resposta.' },
          { titulo: 'Abra o pedido', alvo: '#card-lista', dentro: LISTA, acao: 'clique', clicavel: '#tbody .btn-primary', texto: 'Este botão ainda não aprova: ele abre os dados do pedido.', faca: 'clique em **Aprovar** na linha do pedido.' },
          { titulo: 'Leia o pedido', alvo: '#ap-resumo', texto: 'Confira destino, período e passageiros. Avisos sobre número de pessoas ou necessidade especial aparecem logo abaixo.' },
          { titulo: 'Escolha o veículo', alvo: '#ap-veiculo', texto: 'Veículo ocupado ou em manutenção não pode ser escolhido. Se não couber todo mundo, use **Dividir em mais de um veículo**.' },
          { titulo: 'Escolha o motorista', alvo: '#ap-motorista', texto: 'Em viagem entre municípios, o motorista da vez já vem sugerido. Quem está com a habilitação vencida não pode ser escolhido.' },
          { titulo: 'Agora é com você', alvo: '#btn-confirmar-aprovar', texto: 'Clique em **Aprovar**. Quem pediu e o motorista são avisados.', nota: 'Não dá para atender? Feche e use **Recusar**, explicando o motivo.' },
        ] },
        { slug: 'frota-veiculo-livre', titulo: 'Ver quais veículos estão livres', icone: 'search', versao: 1, ...EDITA, passos: [
          { titulo: 'Abra a consulta', alvo: '[onclick="abrirDisponibilidade()"]', acao: 'clique', texto: 'Serve para responder rápido se há veículo para uma data.', faca: 'clique em **Veículos livres por data**.' },
          { titulo: 'Diga o período', alvo: '#disp-inicio', dentro: LIVRES, texto: 'Preencha o início e, ao lado, o fim.' },
          { titulo: 'Consulte', alvo: '[onclick="consultarDisponibilidade()"]', dentro: LIVRES, texto: 'Clique em **Consultar**. A lista aparece embaixo. Consultar não reserva o veículo.' },
        ] },
      ],
    },

    'frota-dashboard': {
      titulo: 'Painel de Frota', escopo: 'frota-mesa',
      resumo: 'Os números da frota para a gestão: viagens, combustível, manutenção e uso dos veículos.',
      partes: [
        { titulo: 'Filtros', alvo: '.rel-topbar', texto: 'Período, setor e tipo de veículo. Tudo na página acompanha a escolha.' },
        { titulo: 'Números', alvo: '#kpi-area', texto: 'Número em vermelho ou dourado pede atenção, como manutenção vencida ou abastecimento parado.' },
        { titulo: 'Consumo médio', texto: 'São os quilômetros rodados divididos pelos litros abastecidos. Só entram abastecimentos já validados.' },
        { titulo: 'Rankings', alvo: '.rank-tabbar', texto: 'Compara veículos, motoristas e setores. Clique numa aba para trocar a comparação.' },
        { titulo: 'O que está vencendo', texto: 'No fim da página ficam manutenções, habilitações e documentos perto do vencimento.' },
      ],
      palavras: ['hodometro', 'preventiva', 'os', 'fonte', 'nao_realizada'],
      guias: [
        { slug: 'frota-ler-painel', titulo: 'Fazer o resumo do período', icone: 'bar-chart', versao: 1, passos: [
          { titulo: 'Escolha o período', alvo: '#sel-periodo', acao: 'escrever', texto: 'A tela abre no mês atual. Para datas próprias, escolha **Personalizado**.', faca: 'confira o período e clique em **Continuar**.' },
          { titulo: 'Só um setor?', alvo: '#sel-setor', texto: 'Escolha o setor para ver só os veículos e as viagens dele.' },
          { titulo: 'Leia os números', alvo: '#kpi-area', texto: 'Comece pelos coloridos. Depois compare viagens, quilômetros e gasto com combustível.' },
          { titulo: 'Encontre o que foge do normal', alvo: '.rank-tabbar', texto: 'Nos rankings, veja quem gasta mais por quilômetro ou quebra mais.' },
          { titulo: 'Leve os dados', alvo: '#btn-exportar', texto: '**Exportar CSV** baixa os dados para abrir no Excel.' },
        ] },
      ],
    },

    'frota-administrar': {
      titulo: 'Administrar Frota', escopo: 'frota-mesa',
      resumo: 'O trabalho do setor de transporte, em seis abas.',
      partes: [{ titulo: 'As abas', alvo: '.mesa-abas', texto: 'Clique numa aba para mudar de assunto. A ajuda muda junto.' }],
      palavras: ['os', 'fonte', 'checkin'],
      guias: [
        { slug: 'frota-abas', titulo: 'Saber em qual aba fica cada coisa', icone: 'help', versao: 1, soMostrar: true, passos: [
          { titulo: 'Manutenção', alvo: '[data-ajuda-tela="frota-manutencao"]', texto: 'Defeitos comunicados pelos motoristas, revisões programadas e ordens de serviço.' },
          { titulo: 'Abastecimentos', alvo: '[data-ajuda-tela="frota-abastecimentos"]', texto: 'Conferir o que os motoristas abasteceram.' },
          { titulo: 'Contratos de Combustível', alvo: '[data-ajuda-tela="frota-contratos"]', texto: 'Os contratos com os postos e de onde vem o dinheiro.' },
          { titulo: 'Veículos e Motoristas', alvo: '[data-ajuda-tela="frota-veiculos"]', texto: 'Os cadastros, os documentos, as multas e o acesso dos motoristas ao app.' },
          { titulo: 'Inspeções', alvo: '[data-ajuda-tela="frota-inspecoes"]', texto: 'O que o motorista confere no veículo antes de sair, e o resultado.' },
          { titulo: 'Desempenho', alvo: '[data-ajuda-tela="frota-desempenho"]', texto: 'O que está parado e quanto tempo o setor leva para responder.' },
        ] },
      ],
    },

    'frota-manutencao': {
      titulo: 'Manutenção', escopo: 'frota-mesa',
      resumo: 'Cuide dos defeitos comunicados, das revisões programadas e das ordens de serviço.',
      partes: [
        { titulo: 'Comunicados de defeito', alvo: '#card-comunicados', texto: 'O que os motoristas avisaram pelo app. **Abrir OS** começa o conserto. **Descartar** é para aviso repetido ou já resolvido.' },
        { titulo: 'Planos preventivos', alvo: '#aba-planos', dentro: PLANOS, texto: 'De quanto em quanto tempo ou quilômetros cada revisão deve ser feita. O SIGUC avisa quando está perto.' },
        { titulo: 'Ordens de serviço', alvo: '#aba-os', dentro: ORDENS, texto: 'Cada conserto ou revisão, com oficina, peças e custo.' },
      ],
      palavras: ['os', 'preventiva', 'hodometro'],
      guias: [
        { slug: 'frota-nova-os', titulo: 'Abrir uma ordem de serviço', icone: 'wrench', versao: 1, ...EDITA, requer: '[onclick="abrirModalOS()"]', passos: [
          { titulo: 'Abra a OS', alvo: '[onclick="abrirModalOS()"]', dentro: ORDENS, acao: 'clique', texto: 'Se o defeito veio de um motorista, prefira **Abrir OS** no comunicado: os dados já vêm preenchidos.', faca: 'clique em **Nova OS**.' },
          { titulo: 'Escolha o veículo', alvo: '#os-veiculo', dentro: NOVA_OS, acao: 'escrever', texto: 'Ao lado, diga se é **corretiva** (conserto) ou **preventiva** (revisão).', faca: 'escolha o veículo.' },
          { titulo: 'Descreva o serviço', alvo: '#os-descricao', dentro: NOVA_OS, acao: 'escrever', texto: 'O que está errado ou o que será feito.', faca: 'escreva o serviço.' },
          { titulo: 'Oficina e quilometragem', alvo: '#os-oficina', dentro: NOVA_OS, texto: 'Informe a oficina e, ao lado, quanto marcava o hodômetro.' },
          { titulo: 'Peças', alvo: '#oi-descricao', dentro: NOVA_OS, texto: 'Escreva a peça, a quantidade e o valor, e clique em **Adicionar**. O total é somado sozinho.' },
          { titulo: 'Situação', alvo: '#os-status', dentro: NOVA_OS, texto: 'Deixe **Aberta** ao começar. Quando o veículo ficar pronto, volte e mude para **Concluída**.' },
          { titulo: 'Agora é com você', alvo: '#btn-salvar-os', dentro: NOVA_OS, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
        { slug: 'frota-plano', titulo: 'Programar uma revisão', icone: 'clock', versao: 1, ...EDITA, requer: '[onclick="abrirModalPlano()"]', passos: [
          { titulo: 'Abra o plano', alvo: '[onclick="abrirModalPlano()"]', dentro: PLANOS, acao: 'clique', texto: 'O plano faz o SIGUC lembrar da revisão na hora certa.', faca: 'clique em **Novo Plano**.' },
          { titulo: 'Escolha o veículo', alvo: '#pl-veiculo', dentro: NOVO_PL, acao: 'escrever', texto: 'Faça um plano para cada tipo de revisão do veículo.', faca: 'escolha o veículo.' },
          { titulo: 'O que será feito', alvo: '#pl-item', dentro: NOVO_PL, acao: 'escrever', texto: 'Por exemplo, **Troca de óleo**.', faca: 'escreva o item.' },
          { titulo: 'De quanto em quanto', alvo: '#pl-intervalo-uso', dentro: NOVO_PL, texto: 'Informe os quilômetros, os meses ou os dois. Vale o que chegar primeiro.' },
          { titulo: 'Última vez', alvo: '#pl-ultima-uso', dentro: NOVO_PL, texto: 'Diga quando foi a última. É daí que o SIGUC conta a próxima.' },
          { titulo: 'Agora é com você', alvo: '#btn-salvar-plano', dentro: NOVO_PL, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
      ],
    },

    'frota-abastecimentos': {
      titulo: 'Abastecimentos', escopo: 'frota-mesa',
      resumo: 'Confira os abastecimentos que os motoristas registraram no app e diga qual contrato paga.',
      partes: [
        { titulo: 'A lista', alvo: '#tbody', texto: 'Abre só com os **Pendentes**. Para ver os outros, mude o filtro de situação.' },
        { titulo: 'Totais por contrato', alvo: '#tbody-contratos', texto: 'Quanto já foi gasto em cada contrato e em cada fonte. Só contam os validados.' },
        { titulo: 'Cupom repetido', texto: 'O selo vermelho aparece embaixo do código quando a mesma nota fiscal está em dois abastecimentos. Clique em **Ver** para saber qual é o outro.' },
        { titulo: 'Captura de localização', alvo: '#cfg-gps-abast', texto: 'Ligada, o app guarda onde o abastecimento foi feito.' },
      ],
      palavras: ['fonte', 'hodometro'],
      guias: [
        { slug: 'frota-validar-abast', titulo: 'Validar um abastecimento', icone: 'check', versao: 2, ...EDITA, passos: [
          { titulo: 'Olhe as fotos primeiro', alvo: '#tbody', texto: 'Clique em **Ver** na linha. Confira a foto do cupom e a do hodômetro com os números informados. Se houver **Abrir a nota na Sefaz**, dá para comparar com a nota oficial.' },
          { titulo: 'Abra a validação', alvo: '#tbody', acao: 'clique', clicavel: '#tbody .btn-primary', texto: 'Está tudo certo? Siga para a validação.', faca: 'feche os detalhes e clique em **Validar** na linha.' },
          { titulo: 'Escolha o contrato', alvo: '#vl-contrato', texto: 'É o contrato do posto. Embaixo aparece de onde vem o dinheiro.' },
          { titulo: 'Corrija, se precisar', alvo: '#vl-litros-ajust', texto: 'Se o cupom mostra outro número, informe os litros e o valor certos. Se está igual, deixe em branco.' },
          { titulo: 'Agora é com você', alvo: '#btn-confirmar-validar', texto: 'Clique em **Validar**. O valor entra nos totais e sai do saldo do contrato.', nota: 'Algo errado? Feche e use **Rejeitar**. O motorista vê o motivo e pode corrigir.' },
        ] },
      ],
    },

    'frota-contratos': {
      titulo: 'Contratos de Combustível', escopo: 'frota-mesa',
      resumo: 'Os contratos com os postos e a fonte de recurso que paga cada um.',
      partes: [
        { titulo: 'Fontes de recurso', alvo: '#tbody-fontes', texto: 'De onde vem o dinheiro. Cadastre a fonte antes do contrato.' },
        { titulo: 'Contratos', alvo: '#tbody-contratos', texto: 'O **saldo** é o valor global menos o que já foi validado. Contrato sem valor global não mostra saldo.' },
      ],
      palavras: ['fonte'],
      guias: [
        { slug: 'frota-contrato', titulo: 'Cadastrar um contrato', icone: 'file-text', versao: 1, ...EDITA, requer: '[onclick="abrirContrato(null)"]', passos: [
          { titulo: 'A fonte já existe?', alvo: '#tbody-fontes', texto: 'O contrato precisa de uma fonte de recurso. Se ela não está nesta lista, cadastre primeiro em **Nova fonte**.' },
          { titulo: 'Abra o contrato', alvo: '[onclick="abrirContrato(null)"]', acao: 'clique', texto: 'Tenha o contrato em mãos.', faca: 'clique em **Novo contrato**.' },
          { titulo: 'Número', alvo: '#c-numero', dentro: CONTRATO, acao: 'escrever', texto: 'Como está no documento. Ao lado, o nome do posto.', faca: 'escreva o número.' },
          { titulo: 'Fonte de recurso', alvo: '#c-fonte', dentro: CONTRATO, texto: 'Escolha de onde vem o dinheiro.' },
          { titulo: 'Vigência', alvo: '#c-vigencia-inicio', dentro: CONTRATO, texto: 'As datas de início e fim do contrato.' },
          { titulo: 'Valor global', alvo: '#c-valor-global', dentro: CONTRATO, texto: 'Se você informar, o SIGUC desconta cada abastecimento validado e mostra o saldo.' },
          { titulo: 'Agora é com você', alvo: '#btn-salvar-contrato', dentro: CONTRATO, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
        { slug: 'frota-fonte', titulo: 'Cadastrar uma fonte de recurso', icone: 'plus', versao: 1, ...EDITA, requer: '[onclick="abrirFonte(null)"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[onclick="abrirFonte(null)"]', acao: 'clique', texto: 'Veja antes se a fonte já não está na lista.', faca: 'clique em **Nova fonte**.' },
          { titulo: 'Tipo e código', alvo: '#f-tipo', dentro: FONTE, texto: 'Escolha o tipo e, embaixo, informe o código da fonte.' },
          { titulo: 'Descrição', alvo: '#f-descricao', dentro: FONTE, acao: 'escrever', texto: 'O nome por extenso, para todos reconhecerem.', faca: 'escreva a descrição.' },
          { titulo: 'Agora é com você', alvo: '#btn-salvar-fonte', dentro: FONTE, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
      ],
    },

    'frota-veiculos': {
      titulo: 'Veículos e Motoristas', escopo: 'frota-mesa',
      resumo: 'O cadastro da frota: veículos, documentos, multas, motoristas e o acesso deles ao app.',
      partes: [
        { titulo: 'Números do alto', alvo: '.kpi-grid', texto: 'Quantos veículos estão disponíveis, em manutenção e quantos documentos ou habilitações pedem atenção.' },
        { titulo: 'Veículos', alvo: '#aba-veiculos', dentro: VEICULOS, texto: '**Docs** guarda os documentos e os vencimentos. **Editar** abre o cadastro, a manutenção, as multas e o consumo.' },
        { titulo: 'Motoristas', alvo: '#aba-motoristas', dentro: MOTORAS, texto: 'Quem dirige, a validade da habilitação e se já tem acesso ao app.' },
        { titulo: 'Quem pode usar o veículo', texto: 'No cadastro do veículo, a aba **Autorizados** libera outros motoristas, além do vinculado.' },
      ],
      palavras: ['dedicado', 'hodometro', 'checkin'],
      guias: [
        { slug: 'frota-novo-veiculo', titulo: 'Cadastrar um veículo', icone: 'truck', versao: 1, ...EDITA, requer: '[onclick="abrirModalVeiculo()"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[onclick="abrirModalVeiculo()"]', dentro: VEICULOS, acao: 'clique', texto: 'Tenha o documento do veículo em mãos.', faca: 'clique em **Novo Veículo**.' },
          { titulo: 'Placa', alvo: '#v-placa', dentro: NOVO_VEI, acao: 'escrever', texto: 'Ao lado, escolha o tipo. O medidor certo é escolhido junto.', faca: 'escreva a placa.' },
          { titulo: 'Modelo', alvo: '#v-modelo', dentro: NOVO_VEI, acao: 'escrever', texto: 'Escreva como no documento, por exemplo **Hilux SW4**.', faca: 'escreva o modelo.' },
          { titulo: 'Quantos passageiros cabem', alvo: '#v-capacidade', dentro: NOVO_VEI, texto: 'Conte **sem o motorista**. Num carro de 5 lugares, são 4. O SIGUC usa este número para dividir os grupos.' },
          { titulo: 'Medidor', alvo: '#v-uso', dentro: NOVO_VEI, texto: 'Quanto o hodômetro marca hoje. As revisões contam a partir daqui.' },
          { titulo: 'Setor', alvo: '#v-setor', dentro: NOVO_VEI, texto: 'O setor do veículo. Marque **Veículo dedicado** só se o uso for exclusivo daquele setor.' },
          { titulo: 'Agora é com você', alvo: '#btn-salvar-veiculo', dentro: NOVO_VEI, texto: 'Confira e clique em **Salvar**. Depois, cadastre os vencimentos em **Docs**.', nota: NAO_SALVA },
        ] },
        { slug: 'frota-novo-motorista', titulo: 'Cadastrar um motorista', icone: 'user', versao: 1, ...EDITA, requer: '[onclick="abrirModalMotorista()"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[onclick="abrirModalMotorista()"]', dentro: MOTORAS, acao: 'clique', texto: 'Os motoristas ficam na segunda aba.', faca: 'clique em **Novo Motorista**.' },
          { titulo: 'Nome', alvo: '#m-nome', dentro: NOVO_MOT, acao: 'escrever', texto: 'Nome completo, como na habilitação.', faca: 'escreva o nome.' },
          { titulo: 'CPF', alvo: '#m-cpf', dentro: NOVO_MOT, texto: 'O CPF vira o login dele no app.' },
          { titulo: 'Habilitação', alvo: '#m-cnh-val', dentro: NOVO_MOT, texto: 'Informe o número, a categoria e a **validade**. Com a habilitação vencida, ele não pode ser escalado.' },
          { titulo: 'Acesso ao app', alvo: '#m-acesso-novo', dentro: NOVO_MOT, texto: 'Deixe marcado para criar o login ao salvar. A senha provisória aparece na tela: entregue só ao motorista.' },
          { titulo: 'Agora é com você', alvo: '#btn-salvar-motorista', dentro: NOVO_MOT, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
      ],
    },

    'frota-inspecoes': {
      titulo: 'Inspeções', escopo: 'frota-mesa',
      resumo: 'Defina o que o motorista confere no veículo e veja o resultado das conferências.',
      partes: [
        { titulo: 'Números do alto', alvo: '.kpi-grid', texto: 'Quantas conferências foram feitas em 30 dias e quantas tiveram problema.' },
        { titulo: 'Lista de conferência', alvo: '#tbody-itens', texto: 'O que aparece no app do motorista. Item reprovado vira um comunicado de defeito, na aba **Manutenção**.' },
        { titulo: 'Inspeções realizadas', alvo: '#tbody-insp', texto: 'Clique em **Ver** para saber o que foi reprovado.' },
      ],
      palavras: ['checkin', 'os'],
      guias: [
        { slug: 'frota-item-inspecao', titulo: 'Incluir um item na conferência', icone: 'plus', versao: 1, ...EDITA, requer: '[onclick="abrirModalItem()"]', passos: [
          { titulo: 'Abra o item', alvo: '[onclick="abrirModalItem()"]', acao: 'clique', texto: 'Poucos itens importantes funcionam melhor que uma lista longa.', faca: 'clique em **Novo item**.' },
          { titulo: 'O que conferir', alvo: '#it-item', dentro: NOVO_IT, acao: 'escrever', texto: 'Por exemplo, **Pneus e estepe**. Embaixo, explique como conferir.', faca: 'escreva o item.' },
          { titulo: 'Quando aparece', alvo: '#it-momento', dentro: NOVO_IT, texto: 'Na saída, na chegada ou nas duas.' },
          { titulo: 'Para quais veículos', alvo: '#it-tipos', dentro: NOVO_IT, texto: 'Se não marcar nenhum, vale para todos.' },
          { titulo: 'É crítico?', alvo: 'label:has(#it-critico)', dentro: NOVO_IT, texto: 'Marque se o problema põe alguém em risco, como freio. A gestão recebe um aviso em destaque.' },
          { titulo: 'Agora é com você', alvo: '#btn-salvar-item', dentro: NOVO_IT, texto: 'Confira e clique em **Salvar**. O app dos motoristas recebe a mudança quando tiver internet.', nota: NAO_SALVA },
        ] },
      ],
    },

    'frota-desempenho': {
      titulo: 'Desempenho', escopo: 'frota-mesa',
      resumo: 'Mostra o que está parado no setor de transporte e em quanto tempo os pedidos são respondidos.',
      partes: [
        { titulo: 'Números do alto', alvo: '.kpi-grid', texto: 'O que espera resposta agora, o que já passou do prazo e o tempo médio para decidir.' },
        { titulo: 'Pendências em aberto', alvo: '#tbody-pendentes', texto: 'Viagens, abastecimentos e defeitos sem resposta. O que espera há mais tempo vem primeiro.' },
        { titulo: 'Sem check-in no prazo', alvo: '#lista-viagens-vencidas', texto: 'Viagens que deviam ter voltado e o motorista não registrou.' },
      ],
      palavras: ['checkin', 'sla'],
      guias: [
        { slug: 'frota-atrasos', titulo: 'Tirar o que está atrasado da fila', icone: 'clock', versao: 1, soMostrar: true, passos: [
          { titulo: 'Há algo atrasado?', alvo: '#kc-atrasados', texto: 'Se este número estiver em vermelho, há pedido esperando além do prazo.' },
          { titulo: 'Veja o que é', alvo: '#tbody-pendentes', texto: 'A coluna **Tipo** diz se é viagem, abastecimento ou defeito.' },
          { titulo: 'Resolva na tela certa', texto: 'Esta aba só mostra.', lista: ['Viagem: **Agenda de Viagens**.', 'Abastecimento: aba **Abastecimentos**.', 'Defeito: aba **Manutenção**.'] },
          { titulo: 'Cobre o check-in', alvo: '#lista-viagens-vencidas', texto: 'Fale com o motorista para ele registrar a volta no app. Sem isso, ele não pode ir em outra viagem.' },
          { titulo: 'Compare os períodos', alvo: '#fil-periodo', texto: 'No histórico, escolha 30, 60 ou 90 dias.' },
        ] },
      ],
    },
  } })
})()
