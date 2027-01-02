// Ajuda — Frota (Setor de Transporte): 5 telas do menu e as 6 abas de Administrar Frota.
// Regras de texto em docs/ajuda/plano.md (§4). Mudou o texto de um guia ⇒ versao + 1.
;(function () {
  // Nas telas em colunas, a ficha: abre o primeiro item da lista
  const item     = tela => ({ abrir: `#${tela}-grupos .imt-abre`, janela: `#${tela}-ficha .imt-det-cab`, fechar: `#${tela}-ficha .imt-fechar` })
  const MINHAS   = { abrir: '[data-modo="minhas"]', janela: '#fso-minhas' }
  const PEDIR    = { abrir: '[data-modo="pedir"]', janela: '#f-pedido' }
  const VIAGENS  = { abrir: '[data-modo="lista"]', janela: '#fvg-lista' }
  const LINHA    = { abrir: '[data-modo="linha"]', janela: '#fvl-corpo' }
  const LIVRES   = { abrir: '[data-fvg="livres"]', janela: '#disp-inicio', fechar: '.imt-ov .modal-close' }
  const NOVA_OS  = { abrir: '[data-fmn="os"]', janela: '#os-veiculo', fechar: '.imt-ov .modal-close' }
  const NOVO_PL  = { abrir: '[data-fmn="plano"]', janela: '#pl-veiculo', fechar: '.imt-ov .modal-close' }
  const TOTAIS   = { abrir: '[data-modo="totais"]', janela: '#fab-totais' }
  const P = SigucAjuda.pecas, fve = a => P.aba('fve', a), fco = a => P.aba('fco', a), fis = a => P.aba('fis', a)
  const NOVO_VEI = P.nova('fvei', '#vei-placa'), NOVO_MOT = P.nova('fmo', '#mot-nome'), CONTRATO = P.nova('fcoc', '#con-numero'), FONTE = P.nova('fcof', '#fon-codigo'), NOVO_IT = P.nova('fisi', '#it-item')
  const EDITA    = { modulo: 'frota', nivel: 'editar' }
  const NAO_SALVA = 'O guia não salva por você. Para desistir, feche no X.'
  const FILTROS = 'Cada opção mostra quantos itens ela traz. Clique para ver só aqueles e clique de novo para voltar. No celular, ficam no botão **Filtros**.'

  SigucAjuda.registrar({ telas: {
    'frota-tarefas': {
      titulo: 'Avisos do transporte', escopo: 'frota-mesa',
      resumo: 'Os avisos da frota que são para você: viagem para aprovar, resposta do seu pedido, manutenção chegando.',
      partes: [
        { titulo: 'A lista', alvo: '#fta-lista', texto: '**Novos** são os que você ainda não abriu. **Já vistos** esperam você concluir. **Concluídos** ficam só para consulta.' },
        { titulo: 'Filtros', texto: FILTROS },
        { titulo: 'O detalhe', texto: 'O botão amarelo abre a tela onde o aviso se resolve, já no item certo.' },
      ],
      palavras: ['os', 'preventiva'],
      guias: [
        { slug: 'frota-ver-tarefas', titulo: 'Cuidar dos avisos do transporte', icone: 'check', versao: 3, soMostrar: true, passos: [
          { titulo: 'Comece pelos novos', alvo: '#fta-grupos', texto: 'Clique num aviso para ver o que ele pede.' },
          { titulo: 'Vá resolver', alvo: '#fta-passo', dentro: item('fta'), texto: 'O botão amarelo leva à viagem, ao defeito ou à revisão de que o aviso fala.' },
          { titulo: 'Depois, conclua', texto: '**Concluir o aviso** só tira da lista. Não aprova viagem nem faz a manutenção: faça isso antes, na tela certa.' },
        ] },
      ],
    },

    'frota-solicitar': {
      titulo: 'Solicitar Viagem', escopo: 'frota-mesa',
      resumo: 'Peça um veículo para uma viagem a trabalho e acompanhe a resposta do setor de transporte.',
      partes: [
        { titulo: 'O pedido', alvo: '#f-destino', dentro: PEDIR, texto: 'Preencha quem vai, para onde, por que e quando. Os campos com * são obrigatórios.' },
        { titulo: 'Passageiros', alvo: '#fp-nome', dentro: PEDIR, texto: 'Ao escrever o nome, o Sigabio procura quem já é cadastrado. Se alguém precisa de apoio, como cadeira de rodas, marque ali: o transporte escolhe o veículo certo.' },
        { titulo: 'Minhas viagens', alvo: '[data-modo="minhas"]', texto: 'Seus pedidos e viagens, com a situação de cada um. O número é quantos ainda não terminaram.' },
      ],
      palavras: ['escala', 'nao_realizada'],
      guias: [
        { slug: 'frota-pedir-viagem', titulo: 'Pedir uma viagem', icone: 'truck', versao: 2, passos: [
          { titulo: 'Quantas pessoas vão', alvo: '#f-passageiros', dentro: PEDIR, acao: 'escrever', texto: 'Conte só os passageiros, sem o motorista. Com muita gente, podem ir dois veículos.', faca: 'escreva o número.' },
          { titulo: 'Diga quem vai', alvo: '#fp-nome', dentro: PEDIR, texto: 'Escreva o nome e clique em **Adicionar passageiro**, uma pessoa por vez. Se ainda não souber, siga só com o número.' },
          { titulo: 'Cidade de destino', alvo: '#f-cidade-destino', dentro: PEDIR, acao: 'escrever', texto: 'A origem já vem como Rio Branco. Mude se precisar.', faca: 'escreva a cidade.' },
          { titulo: 'Local exato', alvo: '#f-destino', dentro: PEDIR, acao: 'escrever', texto: 'O motorista usa isto para chegar: sede da UC, endereço ou ponto conhecido.', faca: 'escreva o local.' },
          { titulo: 'Motivo da viagem', alvo: '#f-finalidade', dentro: PEDIR, acao: 'escrever', texto: 'Diga o que será feito. É o que o transporte lê para decidir.', faca: 'escreva o motivo.' },
          { titulo: 'Saída', alvo: '#f-saida', dentro: PEDIR, acao: 'escrever', texto: 'Escolha o dia e a hora em que o veículo precisa estar pronto.', faca: 'escolha a data e a hora.' },
          { titulo: 'Volta', alvo: '#f-retorno', dentro: PEDIR, acao: 'escrever', texto: 'Com as duas datas, o Sigabio mostra se há veículo livre.', faca: 'escolha a data e a hora.' },
          { titulo: 'Agora é com você', alvo: '#btn-solicitar', dentro: PEDIR, texto: 'Confira e clique em **Enviar o pedido**. A resposta chega no sino e em **Minhas viagens**.', nota: 'O guia não envia por você.' },
        ] },
        { slug: 'frota-acompanhar', titulo: 'Acompanhar ou cancelar meu pedido', icone: 'clock', versao: 2, soMostrar: true, passos: [
          { titulo: 'Suas viagens', alvo: '#fso-grupos', dentro: MINHAS, texto: 'Vêm separadas em **Em andamento**, **Próximas** e **Passadas**, com a situação ao lado.' },
          { titulo: 'Abra a viagem', texto: 'Clique nela. O detalhe mostra em que etapa está, o veículo e o motorista, com o telefone dele. Se foi recusada, mostra o motivo.' },
          { titulo: 'Mudou de ideia?', texto: 'No detalhe, use **Cancelar a viagem**. O veículo fica livre para outra pessoa.' },
          { titulo: 'Viagem parecida?', texto: '**Pedir de novo** abre o pedido já preenchido. Você só escolhe as datas novas.' },
        ] },
      ],
    },

    'frota-viagens': {
      titulo: 'Agenda de Viagens', escopo: 'frota-mesa',
      resumo: 'Aqui o setor de transporte aprova os pedidos, escolhe veículo e motorista e acompanha as viagens.',
      partes: [
        { titulo: 'A lista', alvo: '#fvg-grupos', dentro: VIAGENS, texto: 'As viagens vêm agrupadas pelo que falta fazer, a mais urgente primeiro. Dá para agrupar também por data, veículo ou motorista.' },
        { titulo: 'Sem chegada registrada', texto: 'A volta prevista já passou e o motorista não registrou a chegada. Enquanto isso, ele não pode ir em outra viagem.' },
        { titulo: 'Filtros', alvo: '#fvg-area', dentro: VIAGENS, texto: FILTROS },
        { titulo: 'O detalhe', texto: 'Mostra a viagem escolhida na lista. O botão amarelo é o próximo passo. Em tela menor, o detalhe abre por cima da lista.' },
        { titulo: 'Linha do tempo', alvo: '#fvl-corpo', dentro: LINHA, texto: 'Os próximos 30 dias de cada veículo. Clique numa barra para abrir a viagem.' },
        { titulo: 'Localização', alvo: '[data-frm="gps"]', dentro: VIAGENS, texto: 'Ligada, o app guarda onde o veículo estava na saída e na chegada. Não segue o motorista pelo caminho.' },
      ],
      palavras: ['checkin', 'escala', 'dedicado', 'nao_realizada'],
      guias: [
        { slug: 'frota-aprovar', titulo: 'Aprovar um pedido de viagem', icone: 'check', versao: 2, ...EDITA, passos: [
          { titulo: 'Abra o pedido', alvo: '#fvg-grupos', dentro: VIAGENS, acao: 'clique', clicavel: '#fvg-grupos .imt-abre', texto: 'Os pedidos ficam em **Para aprovar**.', faca: 'clique no pedido, na lista.' },
          { titulo: 'Leia o pedido', alvo: '#fvg-ficha', dentro: item('fvg'), texto: 'Confira o destino, o período e quem vai.' },
          { titulo: 'Comece a aprovação', alvo: '#fvg-passo', dentro: item('fvg'), texto: 'O botão amarelo ainda não aprova: ele abre os campos ali mesmo.' },
          { titulo: 'Escolha o veículo', alvo: '#ap-veiculo', texto: 'Veículo ocupado ou na oficina não pode ser escolhido. Se não couber todo mundo, use **Dividir em mais de um veículo**.' },
          { titulo: 'Escolha o motorista', alvo: '#ap-motorista', texto: 'Em viagem entre municípios, o motorista da vez já vem escolhido, e você pode trocar. Quem está com a habilitação vencida não pode ir.' },
          { titulo: 'Agora é com você', alvo: '#btn-confirmar-aprovar', texto: 'Clique em **Aprovar**. Quem pediu e o motorista são avisados, e o próximo pedido abre sozinho.', nota: 'Não dá para atender? Cancele e use **Recusar**, explicando o motivo.' },
        ] },
        { slug: 'frota-veiculo-livre', titulo: 'Ver quais veículos estão livres', icone: 'search', versao: 2, ...EDITA, passos: [
          { titulo: 'Abra a consulta', alvo: '[data-fvg="livres"]', dentro: VIAGENS, acao: 'clique', texto: 'Serve para responder rápido se há veículo para uma data.', faca: 'clique em **Veículos livres por data**.' },
          { titulo: 'Diga o período', alvo: '#disp-inicio', dentro: LIVRES, texto: 'Preencha a saída e, ao lado, a volta.' },
          { titulo: 'Consulte', alvo: '#disp-consultar', dentro: LIVRES, texto: 'Clique em **Consultar**. A lista aparece na mesma janela. Consultar não reserva o veículo.' },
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
      resumo: 'Cuide dos defeitos avisados, das revisões programadas e das ordens de serviço.',
      partes: [
        { titulo: 'Uma lista só', alvo: '#fmn-grupos', texto: 'Defeitos, revisões e ordens de serviço juntos, separados pelo que falta fazer. O mais urgente vem primeiro.' },
        { titulo: 'Defeitos', texto: 'O que os motoristas avisaram pelo app. O botão amarelo abre a ordem de serviço já preenchida. **Descartar** é para aviso repetido ou já resolvido.' },
        { titulo: 'Revisões', texto: 'De quanto em quanto tempo ou quilômetros cada revisão deve ser feita. O Sigabio avisa quando está perto.' },
        { titulo: 'Ordens de serviço', texto: 'Cada conserto ou revisão, com oficina, peças e custo.' },
        { titulo: 'Filtros', alvo: '#fmn-area', texto: FILTROS },
      ],
      palavras: ['os', 'preventiva', 'hodometro'],
      guias: [
        { slug: 'frota-nova-os', titulo: 'Abrir uma ordem de serviço', icone: 'wrench', versao: 2, ...EDITA, requer: '[data-fmn="os"]', passos: [
          { titulo: 'Abra a ordem', alvo: '[data-fmn="os"]', acao: 'clique', texto: 'Se o defeito veio de um motorista, comece por ele, na lista: os dados já vêm preenchidos.', faca: 'clique em **Nova ordem de serviço**.' },
          { titulo: 'Escolha o veículo', alvo: '#os-veiculo', dentro: NOVA_OS, acao: 'escrever', texto: 'Diga também se é **conserto** ou **revisão**.', faca: 'escolha o veículo.' },
          { titulo: 'Descreva o serviço', alvo: '#os-descricao', dentro: NOVA_OS, acao: 'escrever', texto: 'O que está errado ou o que será feito.', faca: 'escreva o serviço.' },
          { titulo: 'Oficina e quilometragem', alvo: '#os-oficina', dentro: NOVA_OS, texto: 'Informe a oficina e quanto marcava o hodômetro.' },
          { titulo: 'Peças', alvo: '#oi-descricao', dentro: NOVA_OS, texto: 'Escreva a peça, a quantidade e o valor, e clique em **Adicionar**. O total é somado sozinho.' },
          { titulo: 'Situação', alvo: '#os-status', dentro: NOVA_OS, texto: 'Deixe **Aberta** ao começar. Quando o veículo ficar pronto, abra a ordem na lista e use **Concluir a ordem**.' },
          { titulo: 'Agora é com você', alvo: '.imt-ov [data-ok]', dentro: NOVA_OS, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
        { slug: 'frota-plano', titulo: 'Programar uma revisão', icone: 'clock', versao: 2, ...EDITA, requer: '[data-fmn="plano"]', passos: [
          { titulo: 'Abra a revisão', alvo: '[data-fmn="plano"]', acao: 'clique', texto: 'Com ela, o Sigabio lembra na hora certa.', faca: 'clique em **Programar revisão**.' },
          { titulo: 'Escolha o veículo', alvo: '#pl-veiculo', dentro: NOVO_PL, acao: 'escrever', texto: 'Programe cada tipo de revisão do veículo em separado.', faca: 'escolha o veículo.' },
          { titulo: 'O que será feito', alvo: '#pl-item', dentro: NOVO_PL, acao: 'escrever', texto: 'Por exemplo, **Troca de óleo**.', faca: 'escreva o serviço.' },
          { titulo: 'De quanto em quanto', alvo: '#pl-intervalo-uso', dentro: NOVO_PL, texto: 'Informe os quilômetros, os meses ou os dois. Vale o que chegar primeiro.' },
          { titulo: 'Última vez', alvo: '#pl-ultima-uso', dentro: NOVO_PL, texto: 'Diga quando foi a última. É daí que o Sigabio conta a próxima.' },
          { titulo: 'Agora é com você', alvo: '.imt-ov [data-ok]', dentro: NOVO_PL, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
      ],
    },

    'frota-abastecimentos': {
      titulo: 'Abastecimentos', escopo: 'frota-mesa',
      resumo: 'Confira os abastecimentos que os motoristas registraram no app e diga qual contrato paga.',
      partes: [
        { titulo: 'A lista', alvo: '#fab-grupos', texto: 'Vem agrupada pelo que falta fazer. Os que têm cupom repetido aparecem primeiro.' },
        { titulo: 'Cupom repetido', texto: 'A mesma nota fiscal está em dois abastecimentos. No detalhe, o outro aparece com um botão para abrir.' },
        { titulo: 'Filtros', alvo: '#fab-area', texto: FILTROS },
        { titulo: 'Totais por contrato', alvo: '#fab-totais', dentro: TOTAIS, texto: 'Quanto já foi gasto em cada contrato e em cada fonte. Só contam os validados.' },
        { titulo: 'Localização', alvo: '[data-frm="gps"]', texto: 'Ligada, o app guarda onde o abastecimento foi feito.' },
      ],
      palavras: ['fonte', 'hodometro'],
      guias: [
        { slug: 'frota-validar-abast', titulo: 'Validar um abastecimento', icone: 'check', versao: 3, ...EDITA, passos: [
          { titulo: 'Abra o abastecimento', alvo: '#fab-grupos', acao: 'clique', clicavel: '#fab-grupos .imt-abre', texto: 'Os que esperam você ficam em **Para validar**.', faca: 'clique no abastecimento, na lista.' },
          { titulo: 'Compare com as fotos', alvo: '#fab-ficha', dentro: item('fab'), texto: 'As fotos do cupom e do painel ficam no detalhe. Clique nelas para ampliar. Se houver **Abrir a nota na Sefaz**, dá para comparar com a nota oficial.' },
          { titulo: 'Comece a validação', alvo: '#fab-passo', dentro: item('fab'), texto: 'Está tudo certo? O botão amarelo abre os campos ali mesmo.' },
          { titulo: 'Escolha o contrato', alvo: '#fab-contrato', texto: 'É o contrato do posto. Embaixo aparece de onde vem o dinheiro.' },
          { titulo: 'Corrija, se precisar', alvo: '#fab-litros', texto: 'Se o cupom mostra outro número, informe os litros e o valor certos. Se está igual, deixe em branco.' },
          { titulo: 'Agora é com você', alvo: '.imt-form [data-ok]', texto: 'Clique em **Validar**. O valor entra nos totais e o próximo da lista abre sozinho.', nota: 'Algo errado? Cancele e use **Rejeitar**. O motorista vê o motivo e pode corrigir.' },
        ] },
      ],
    },

    'frota-contratos': {
      titulo: 'Contratos de Combustível', escopo: 'frota-mesa',
      resumo: 'Os contratos com os postos e a fonte de recurso que paga cada um.',
      partes: [
        { titulo: 'Contratos', alvo: '#fcoc-grupos', dentro: fco('contratos'), texto: 'Primeiro os que terminaram e os que estão com o saldo no fim. O **saldo** é conta do Sigabio: o valor do contrato menos o que já foi validado.' },
        { titulo: 'O mesmo de Contratos', texto: 'Cada contrato daqui é o mesmo da tela **Contratos**. Aqui ficam a fonte de recurso e os abastecimentos. Prorrogar, aumentar e encerrar é lá, pelo termo.' },
        { titulo: 'Fontes de recurso', alvo: '#fcof-grupos', dentro: fco('fontes'), texto: 'De onde vem o dinheiro. Cadastre a fonte antes do contrato.' },
        { titulo: 'Filtros', texto: FILTROS },
      ],
      palavras: ['fonte'],
      guias: [
        { slug: 'frota-contrato', titulo: 'Cadastrar um contrato', icone: 'file-text', versao: 2, ...EDITA, requer: '[data-cad-novo="fcoc"]', passos: [
          { titulo: 'Abra o contrato', alvo: '[data-cad-novo="fcoc"]', dentro: fco('contratos'), acao: 'clique', texto: 'Tenha o contrato em mãos. A fonte de recurso precisa já estar cadastrada, na segunda aba.', faca: 'clique em **Novo contrato**.' },
          { titulo: 'Número', alvo: '#con-numero', dentro: CONTRATO, acao: 'escrever', texto: 'Como está no documento. Ao lado, o nome do posto.', faca: 'escreva o número.' },
          { titulo: 'Fonte de recurso', alvo: '#con-fonte_recurso_id', dentro: CONTRATO, texto: 'Escolha de onde vem o dinheiro.' },
          { titulo: 'Vigência', alvo: '#con-vigencia_inicio', dentro: CONTRATO, texto: 'As datas de início e fim. O Sigabio mostra quando estiver acabando.' },
          { titulo: 'Valor do contrato', alvo: '#con-valor_global', dentro: CONTRATO, texto: 'O Sigabio desconta cada abastecimento validado e mostra o saldo. Se o contrato já estava em uso, diga também quanto já tinha sido gasto.' },
          { titulo: 'Agora é com você', alvo: P.salvar, dentro: CONTRATO, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
        { slug: 'frota-contrato-fim', titulo: 'Contrato terminando ou sem saldo', icone: 'clock', versao: 2, ...EDITA, soMostrar: true, passos: [
          { titulo: 'Veja quais são', alvo: '#fcoc-grupos', dentro: fco('contratos'), texto: 'Os grupos do alto mostram vigência terminada, saldo no fim e os que acabam em 60 dias.' },
          { titulo: 'Prorrogou ou aumentou?', alvo: '#fcoc-ficha', dentro: P.ficha('fcoc'), texto: 'Na ficha, **Abrir em Contratos** leva ao lugar certo: quem cuida dos contratos registra o termo, e o prazo, o valor e o saldo mudam aqui também.' },
          { titulo: 'Acabou mesmo?', texto: 'Encerrar também é em Contratos. O contrato sai da lista de quem valida os abastecimentos, e o histórico fica guardado.' },
        ] },
        { slug: 'frota-fonte', titulo: 'Cadastrar uma fonte de recurso', icone: 'plus', versao: 2, ...EDITA, requer: '[data-cad-novo="fcof"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="fcof"]', dentro: fco('fontes'), acao: 'clique', texto: 'Veja antes se a fonte já não está na lista.', faca: 'clique em **Nova fonte**.' },
          { titulo: 'Código', alvo: '#fon-codigo', dentro: FONTE, acao: 'escrever', texto: 'O código da fonte. Ao lado, escolha o tipo.', faca: 'escreva o código.' },
          { titulo: 'Descrição', alvo: '#fon-descricao', dentro: FONTE, acao: 'escrever', texto: 'O nome por extenso, para todos reconhecerem.', faca: 'escreva a descrição.' },
          { titulo: 'Agora é com você', alvo: P.salvar, dentro: FONTE, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
      ],
    },

    'frota-veiculos': {
      titulo: 'Veículos e Motoristas', escopo: 'frota-mesa',
      resumo: 'O cadastro da frota: veículos, documentos, multas, motoristas e o acesso deles ao app.',
      partes: [
        { titulo: 'Veículos', alvo: '#fvei-grupos', dentro: fve('veiculos'), texto: 'Separados pelo que falta fazer: documento vencido e revisão atrasada vêm primeiro. **Situação**, no alto da lista, mostra quem está livre agora.' },
        { titulo: 'A ficha do veículo', alvo: '#fvei-ficha', dentro: P.ficha('fvei'), texto: 'Documentos, multas, revisões, quem dirige e o consumo ficam juntos. O botão amarelo diz o próximo passo.' },
        { titulo: 'Quem pode usar o veículo', texto: 'Na ficha, **Liberar outro motorista** deixa mais alguém abastecer com ele, sem trocar o motorista vinculado.' },
        { titulo: 'Chegou do Patrimônio', texto: 'Veículo comprado é cadastrado uma vez, no Patrimônio, e aparece no alto desta tela. **Completar o cadastro** pede só o que falta: placa, medidor e setor. Marca, modelo e chassi vêm de lá. Em acidente ou furto, use **Avisar um problema** na ficha: a baixa é pedida lá.' },
        { titulo: 'Motoristas', alvo: '#fmo-grupos', dentro: fve('motoristas'), texto: 'Primeiro quem está com a habilitação vencida e quem ainda não tem acesso ao app.' },
        { titulo: 'Filtros', texto: FILTROS },
      ],
      palavras: ['dedicado', 'hodometro', 'checkin'],
      guias: [
        { slug: 'frota-novo-veiculo', titulo: 'Cadastrar um veículo', icone: 'truck', versao: 2, ...EDITA, requer: '[data-cad-novo="fvei"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="fvei"]', dentro: fve('veiculos'), acao: 'clique', texto: 'Tenha o documento do veículo em mãos.', faca: 'clique em **Novo veículo**.' },
          { titulo: 'Placa', alvo: '#vei-placa', dentro: NOVO_VEI, acao: 'escrever', texto: 'Ao lado, escolha o tipo. O medidor certo é escolhido junto.', faca: 'escreva a placa.' },
          { titulo: 'Modelo', alvo: '#vei-modelo', dentro: NOVO_VEI, acao: 'escrever', texto: 'Escreva como no documento, por exemplo **Hilux SW4**.', faca: 'escreva o modelo.' },
          { titulo: 'Quantos passageiros cabem', alvo: '#vei-capacidade_passageiros', dentro: NOVO_VEI, texto: 'Conte **sem o motorista**. Num carro de 5 lugares, são 4. O Sigabio usa este número para dividir os grupos.' },
          { titulo: 'Medidor', alvo: '#vei-hodometro_km', dentro: NOVO_VEI, texto: 'Quanto o hodômetro marca hoje. As revisões contam a partir daqui.' },
          { titulo: 'Setor', alvo: '#vei-setor_id', dentro: NOVO_VEI, texto: 'O setor do veículo. Marque **Uso exclusivo do setor** só se ninguém mais puder usar.' },
          { titulo: 'Agora é com você', alvo: P.salvar, dentro: NOVO_VEI, texto: 'Confira e clique em **Salvar**. Depois, na ficha, registre o vencimento do licenciamento.', nota: NAO_SALVA },
        ] },
        { slug: 'frota-documento', titulo: 'Não perder o vencimento dos documentos', icone: 'clock', versao: 1, ...EDITA, soMostrar: true, passos: [
          { titulo: 'O que está vencendo', alvo: '#fvei-grupos', dentro: fve('veiculos'), texto: '**Documento vencido** e **Documento a vencer** são grupos da lista.' },
          { titulo: 'Renovou?', alvo: '#fvei-ficha', dentro: P.ficha('fvei'), texto: 'O botão amarelo pede só a nova data. Não precisa excluir o documento antigo.' },
          { titulo: 'Ainda não está na lista?', texto: 'Na ficha, use **Adicionar documento**. Sem a data do licenciamento, o Sigabio não tem como avisar.' },
          { titulo: 'E as multas', texto: '**Consultar no Detran-AC** abre o site oficial. Achou uma multa? Volte e use **Registrar multa**. Quando pagar, mude a situação dela.' },
        ] },
        { slug: 'frota-novo-motorista', titulo: 'Cadastrar um motorista', icone: 'user', versao: 2, ...EDITA, requer: '[data-cad-novo="fmo"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="fmo"]', dentro: fve('motoristas'), acao: 'clique', texto: 'Os motoristas ficam na segunda aba.', faca: 'clique em **Novo motorista**.' },
          { titulo: 'Nome', alvo: '#mot-nome', dentro: NOVO_MOT, acao: 'escrever', texto: 'Nome completo, como na habilitação.', faca: 'escreva o nome.' },
          { titulo: 'CPF', alvo: '#mot-cpf', dentro: NOVO_MOT, texto: 'O CPF vira o login dele no app.' },
          { titulo: 'Habilitação', alvo: '#mot-cnh_validade', dentro: NOVO_MOT, texto: 'Informe o número, a categoria e a **validade**. Com a habilitação vencida, ele não pode ser escalado.' },
          { titulo: 'Já tem conta no Sigabio?', alvo: '#mot-usuario_id', dentro: NOVO_MOT, texto: 'Se tem, escolha o nome: ele entra no app com a mesma senha.' },
          { titulo: 'Se não tem conta', alvo: '#mot-acesso', dentro: NOVO_MOT, texto: 'Deixe marcado para criar o login ao salvar. A senha provisória aparece na tela: entregue só ao motorista.' },
          { titulo: 'Agora é com você', alvo: P.salvar, dentro: NOVO_MOT, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
      ],
    },

    'frota-inspecoes': {
      titulo: 'Inspeções', escopo: 'frota-mesa',
      resumo: 'Veja o resultado das conferências do veículo e defina o que o motorista confere.',
      partes: [
        { titulo: 'Conferências feitas', alvo: '#fis-feitas', dentro: fis('feitas'), texto: 'O que os motoristas conferiram na saída e na chegada. Problema em item crítico vem primeiro.' },
        { titulo: 'O que o motorista confere', alvo: '#fisi-grupos', dentro: fis('itens'), texto: 'A lista que aparece no app. Item reprovado vira um defeito comunicado, na aba **Manutenção**.' },
        { titulo: 'Filtros', texto: FILTROS },
      ],
      palavras: ['checkin', 'os'],
      guias: [
        { slug: 'frota-item-inspecao', titulo: 'Incluir um item na conferência', icone: 'plus', versao: 2, ...EDITA, requer: '[data-cad-novo="fisi"]', passos: [
          { titulo: 'Abra o item', alvo: '[data-cad-novo="fisi"]', dentro: fis('itens'), acao: 'clique', texto: 'Poucos itens importantes funcionam melhor que uma lista longa.', faca: 'clique em **Novo item**.' },
          { titulo: 'O que conferir', alvo: '#it-item', dentro: NOVO_IT, acao: 'escrever', texto: 'Por exemplo, **Pneus e estepe**. Embaixo, explique como conferir.', faca: 'escreva o item.' },
          { titulo: 'Quando aparece', alvo: '#it-quando', dentro: NOVO_IT, texto: 'Na saída, na chegada ou nas duas.' },
          { titulo: 'Para quais veículos', alvo: '#it-tipos_veiculo', dentro: NOVO_IT, texto: 'Se não marcar nenhum, vale para todos.' },
          { titulo: 'É crítico?', alvo: 'label:has(#it-critico)', dentro: NOVO_IT, texto: 'Marque se o problema põe alguém em risco, como freio. A gestão recebe um aviso em destaque.' },
          { titulo: 'Agora é com você', alvo: P.salvar, dentro: NOVO_IT, texto: 'Confira e clique em **Salvar**. O app dos motoristas recebe a mudança quando tiver internet.', nota: NAO_SALVA },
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
