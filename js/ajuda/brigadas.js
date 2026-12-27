// Ajuda — Brigadas de Incêndio. (pages/brigadas.html não entra: nenhuma tela leva até ela.)
// Regras de texto em docs/ajuda/plano.md (§4). Mudou o texto de um guia ⇒ versao + 1.
;(function () {
  const BRIG   = { abrir: '#tab-brigadas', janela: '#aba-brigadas' }
  const PESS   = { abrir: '#tab-brigadistas', janela: '#aba-brigadistas' }
  const DIARIO = { abrir: '#tab-diario', janela: '#aba-diario' }
  const EQUIP  = { abrir: '#tab-equipamentos', janela: '#aba-equipamentos' }
  const CATAL  = { abrir: '#tab-atividades', janela: '#aba-atividades' }
  const N_BRIG = { abrir: '[onclick="abrirModalBrigada()"]', janela: '#mb-nome', fechar: '#modal-brigada .modal-close' }
  const N_PESS = { abrir: '[onclick="abrirModalBrigadista()"]', janela: '#mbr-nome', fechar: '#modal-brigadista .modal-close' }
  const REGISTRO = { abrir: '#vca-grupos .imt-abre', janela: '#vca-ficha .imt-det-cab', fechar: '#vca-ficha .imt-fechar' }
  const NAO_SALVA = 'O guia não salva por você. Para desistir, feche no X.'

  SigucAjuda.registrar({ telas: {
    'validacao-campo': {
      titulo: 'Validação de Campo', escopo: 'brigadas-mesa',
      resumo: 'Confira os registros que as brigadas enviaram pelo app antes de eles contarem nos relatórios.',
      partes: [
        { titulo: 'A lista', alvo: '#vca-grupos', texto: 'Os registros ficam separados pelo que falta fazer. O que o brigadista já corrigiu vem primeiro.' },
        { titulo: 'A ficha', alvo: '#vca-ficha', dentro: REGISTRO, texto: 'Mostra o próximo passo, os dados, o mapa, as fotos, os animais e o histórico. Clique numa foto para ampliar.' },
        { titulo: 'O mapa', alvo: '#vcm', dentro: REGISTRO, texto: 'Compara o registro com os focos de satélite da data. **Tela cheia** ajuda a ver de perto. **Corrigir o contorno** muda a área antes de validar.' },
        { titulo: 'Incêndio evitado', texto: 'A área que o fogo atingiria sem a ação da brigada. O Sigabio sugere um desenho e você ajusta, ou você desenha do começo.' },
        { titulo: 'Filtros', alvo: '#vca-lista', texto: 'Cada opção mostra quantos registros ela traz. Clique para ver só aqueles e clique de novo para voltar. Ficam no botão **Filtros**.' },
      ],
      palavras: ['combate', 'area_evitada', 'foco', 'severidade'],
      guias: [
        { slug: 'campo-validar', titulo: 'Conferir um registro da brigada', icone: 'check', versao: 2, passos: [
          { titulo: 'Abra um registro', alvo: '#vca-grupos', acao: 'clique', clicavel: '#vca-grupos .imt-abre', texto: 'Comece pelo primeiro da lista: é o que espera há mais tempo.', faca: 'clique num registro da lista.' },
          { titulo: 'Veja o lugar', alvo: '#vcm', dentro: REGISTRO, texto: 'O ponto está na UC certa? A frase embaixo do mapa diz se havia foco de satélite por perto.' },
          { titulo: 'Confira os dados, as fotos e os animais', alvo: '#vca-ficha', dentro: REGISTRO, texto: 'Se houver animal, use **Conferir a espécie**: dá para corrigir os dados e confirmar a espécie.' },
          { titulo: 'Comece a validação', alvo: '#vca-passo', dentro: REGISTRO, texto: 'Está certo? O botão amarelo ainda não valida: ele abre os campos ali mesmo.', lista: ['**Pedir correção**: volta para o brigadista arrumar no app.', '**Rejeitar**: não deve ser usado.'] },
          { titulo: 'Agora é com você', alvo: '.imt-form [data-ok]', texto: 'Confira e clique em **Validar**. O próximo da lista abre sozinho. Para pedir correção ou rejeitar, é preciso escrever o motivo.', nota: 'O guia não decide por você. Só vale depois de confirmar.' },
        ] },
        { slug: 'campo-ocorrencia', titulo: 'Transformar um registro em ocorrência', icone: 'alert-triangle', versao: 2, soMostrar: true, passos: [
          { titulo: 'Quando usar', texto: 'Quando o que a brigada viu precisa de providência, como invasão ou fogo de origem suspeita.' },
          { titulo: 'O registro precisa estar validado', alvo: '#vca-grupos', texto: 'Procure no grupo **Validados** e abra o registro.' },
          { titulo: 'Crie a ocorrência', texto: 'Em **Outras ações**, clique em **Criar ocorrência**, escreva o título e escolha a gravidade. O lugar e a área vão junto.' },
          { titulo: 'Onde ela aparece', texto: 'No **Mapa das UCs** e na **Visão Geral**. Na ficha, o botão passa a ser **Ver a ocorrência no mapa**.' },
        ] },
      ],
    },

    'relatorios-brigadas': {
      titulo: 'Relatórios de Brigadas', escopo: 'brigadas-mesa',
      resumo: 'O trabalho das brigadas em números: no estado, por regional, por UC, os animais e a educação ambiental.',
      partes: [
        { titulo: 'Período', alvo: '.rel-topbar', texto: 'A tela abre no mês atual. Tudo muda junto quando você troca o período.' },
        { titulo: 'As abas', alvo: '.rel-tabs', texto: 'Do geral para o detalhe: **Estado do Acre**, **Por Regional** e **Por UC**. **Fauna** e **Ed. Ambiental** têm relatório próprio.' },
        { titulo: 'Aguardando validação', texto: 'Registro ainda não conferido aparece neste número. Se ele for alto, valide antes de usar o relatório.' },
        { titulo: 'Álbum de fauna', alvo: '#tab-fauna', dentro: { abrir: '[data-tab="fauna"]', janela: '#tab-fauna' }, texto: 'Na aba **Fauna**, o álbum junta as fotos dos animais registrados.' },
      ],
      palavras: ['regional', 'combate', 'area_evitada', 'uc'],
      guias: [
        { slug: 'brig-relatorio', titulo: 'Montar o relatório de um período', icone: 'bar-chart', versao: 1, passos: [
          { titulo: 'Escolha o período', alvo: '#sel-periodo', acao: 'escrever', texto: 'Para datas próprias, escolha **Personalizado** e clique em **Gerar**.', faca: 'confira o período e clique em **Continuar**.' },
          { titulo: 'Escolha o nível', alvo: '.rel-tabs', texto: 'Precisa de uma UC só? Abra **Por UC** e escolha o nome na lista.' },
          { titulo: 'Veja se está tudo conferido', texto: 'Olhe o número **Aguardando validação**. O que não foi conferido ainda pode mudar.' },
          { titulo: 'Leve os dados', alvo: '#btn-exportar', texto: '**Exportar CSV** baixa os registros do período para abrir no Excel.' },
        ] },
      ],
    },

    'admin-brigadas': {
      titulo: 'Administrar Brigadas', escopo: 'brigadas-mesa',
      resumo: 'Os cadastros das brigadas: grupos, pessoas, equipes, equipamentos e o acesso ao app.',
      partes: [
        { titulo: 'Números do alto', alvo: '.kpi-grid', texto: '**Sem Login no App** mostra quem ainda não consegue registrar em campo.' },
        { titulo: 'Brigadas', alvo: '#aba-brigadas', dentro: BRIG, texto: 'Cada brigada, com a UC, o chefe e as vagas. Aqui você também organiza as equipes.' },
        { titulo: 'Brigadistas', alvo: '#aba-brigadistas', dentro: PESS, texto: 'O cadastro das pessoas. **App** mostra quem já tem login.' },
        { titulo: 'Diário de Atividades', alvo: '#aba-diario', dentro: DIARIO, texto: 'Para lançar na mesa uma atividade que não veio pelo app.' },
        { titulo: 'Equipamentos', alvo: '#aba-equipamentos', dentro: EQUIP, texto: 'O que está com cada brigada e em que estado.' },
        { titulo: 'Catálogo de Atividades', alvo: '#aba-atividades', dentro: CATAL, texto: 'A lista de atividades que o brigadista escolhe no app.' },
        { titulo: 'Zona de Perigo', texto: 'Só o administrador do sistema vê esta aba. Ela **apaga os registros de campo e não dá para desfazer**. Não use sem combinar com a chefia.' },
      ],
      palavras: ['regional', 'combate', 'uc'],
      guias: [
        { slug: 'brig-nova-brigada', titulo: 'Cadastrar uma brigada', icone: 'plus', versao: 1, requer: '[onclick="abrirModalBrigada()"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[onclick="abrirModalBrigada()"]', dentro: BRIG, acao: 'clique', texto: 'Cadastre a brigada antes das pessoas.', faca: 'clique em **Nova Brigada**.' },
          { titulo: 'Unidade de Conservação', alvo: '#mb-uc', dentro: N_BRIG, acao: 'escrever', texto: 'A UC onde a brigada trabalha. Ao lado, a regional.', faca: 'escolha a UC.' },
          { titulo: 'Nome', alvo: '#mb-nome', dentro: N_BRIG, acao: 'escrever', texto: 'O nome que todos usam. É ele que aparece no app.', faca: 'escreva o nome.' },
          { titulo: 'Período e vagas', alvo: '#mb-inicio', dentro: N_BRIG, texto: 'Informe o início e o fim da temporada e, embaixo, quantas vagas há.' },
          { titulo: 'Chefe', alvo: '#mb-chefe', dentro: N_BRIG, texto: 'Se o chefe ainda não foi cadastrado, deixe em branco e volte depois.' },
          { titulo: 'Agora é com você', alvo: '#mb-btn', dentro: N_BRIG, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
        { slug: 'brig-novo-brigadista', titulo: 'Cadastrar um brigadista', icone: 'user', versao: 1, requer: '[onclick="abrirModalBrigadista()"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[onclick="abrirModalBrigadista()"]', dentro: PESS, acao: 'clique', texto: 'Tenha em mãos os documentos da pessoa.', faca: 'clique em **Novo Brigadista**.' },
          { titulo: 'Nome', alvo: '#mbr-nome', dentro: N_PESS, acao: 'escrever', texto: 'Nome completo.', faca: 'escreva o nome.' },
          { titulo: 'CPF', alvo: '#mbr-cpf', dentro: N_PESS, texto: 'O CPF também serve de login no app, se a pessoa não tiver e-mail.' },
          { titulo: 'Saúde e emergência', alvo: '#mbr-sangue', dentro: N_PESS, texto: 'Tipo sanguíneo, alergias e contato de emergência ajudam num socorro. São dados pessoais: não repasse.' },
          { titulo: 'Brigada e função', alvo: '#mbr-brigada', dentro: N_PESS, texto: 'Escolha a brigada, a função e a equipe.' },
          { titulo: 'Acesso ao app', alvo: '#mbr-acesso-wrap', dentro: N_PESS, texto: 'Deixe marcado para criar o login ao salvar. A senha provisória aparece na tela: entregue só à pessoa.' },
          { titulo: 'Agora é com você', alvo: '#mbr-btn', dentro: N_PESS, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
        { slug: 'brig-logins', titulo: 'Dar acesso ao app a quem falta', icone: 'key', versao: 1, soMostrar: true, passos: [
          { titulo: 'Quantos faltam', alvo: '#kc-sem-login', texto: 'Este número conta os brigadistas ativos sem login.' },
          { titulo: 'Veja quem são', alvo: '#fil-login', dentro: PESS, texto: 'Na aba **Brigadistas**, use este filtro para listar só quem está sem login.' },
          { titulo: 'Crie todos de uma vez', alvo: '[onclick="gerarLoginsPendentes()"]', dentro: PESS, texto: 'Este botão cria o acesso de todos os que faltam e mostra as senhas provisórias.' },
          { titulo: 'Entregue as senhas', texto: 'Anote ou copie antes de fechar: elas não aparecem de novo. Cada pessoa troca a senha no primeiro acesso.' },
        ] },
      ],
    },
  } })
})()
