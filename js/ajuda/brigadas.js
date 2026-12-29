// Ajuda — Brigadas de Incêndio. (pages/brigadas.html não entra: nenhuma tela leva até ela.)
// Regras de texto em docs/ajuda/plano.md (§4). Mudou o texto de um guia ⇒ versao + 1.
;(function () {
  const { aba: naAba, ficha, nova, salvar: SALVAR } = SigucAjuda.pecas
  const abr = a => naAba('abr', a), N_BRIG = nova('abrb', '#br-nome'), N_PESS = nova('abrp', '#bg-nome_completo')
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
        { titulo: 'Brigadas', alvo: '#abrb-grupos', dentro: abr('brigadas'), texto: 'Cada brigada, com a UC, quem chefia e as vagas. Na ficha você também organiza as equipes e baixa o QR de instalação do app.' },
        { titulo: 'Brigadistas', alvo: '#abrp-grupos', dentro: abr('pessoas'), texto: 'Primeiro quem está sem acesso ao app, depois quem está com o contrato terminado.' },
        { titulo: 'Diário', alvo: '#abr-diario', dentro: abr('diario'), texto: 'Para lançar na mesa uma atividade que não veio pelo app.' },
        { titulo: 'Equipamentos', alvo: '#abr-equipamentos', dentro: abr('equipamentos'), texto: 'O que está com cada brigada e em que estado.' },
        { titulo: 'Chegou do Patrimônio', texto: 'O que o gestor do patrimônio separou para as Brigadas aparece no alto. Escolha a brigada e a condição. Cada bem ocupa uma linha, com o próprio número. Se quebrar, sumir ou for furtado, use **Avisar um problema** na ficha: a baixa é pedida no Patrimônio.' },
        { titulo: 'Atividades do app', alvo: '#abr-atividades', dentro: abr('atividades'), texto: 'A lista de atividades que o brigadista escolhe no app.' },
        { titulo: 'Apagar registros', texto: 'Só o administrador do sistema vê esta aba. Ela **apaga os registros de campo e não dá para desfazer**. Não use sem combinar com a chefia.' },
      ],
      palavras: ['regional', 'combate', 'uc'],
      guias: [
        { slug: 'brig-nova-brigada', titulo: 'Cadastrar uma brigada', icone: 'plus', versao: 2, requer: '[data-cad-novo="abrb"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="abrb"]', dentro: abr('brigadas'), acao: 'clique', texto: 'Cadastre a brigada antes das pessoas.', faca: 'clique em **Nova brigada**.' },
          { titulo: 'Unidade de Conservação', alvo: '#br-uc_id', dentro: N_BRIG, acao: 'escrever', texto: 'A UC onde a brigada trabalha.', faca: 'escolha a UC.' },
          { titulo: 'Nome', alvo: '#br-nome', dentro: N_BRIG, acao: 'escrever', texto: 'O nome que todos usam. É ele que aparece no app.', faca: 'escreva o nome.' },
          { titulo: 'Período e vagas', alvo: '#br-temporada_inicio', dentro: N_BRIG, texto: 'Informe o início e o fim da temporada e quantas vagas há.' },
          { titulo: 'Chefe', alvo: '#br-chefe_id', dentro: N_BRIG, texto: 'Se a pessoa ainda não foi cadastrada, deixe em branco. A brigada fica em **Sem chefe** até você definir.' },
          { titulo: 'Agora é com você', alvo: SALVAR, dentro: N_BRIG, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
        { slug: 'brig-novo-brigadista', titulo: 'Cadastrar um brigadista', icone: 'user', versao: 2, requer: '[data-cad-novo="abrp"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="abrp"]', dentro: abr('pessoas'), acao: 'clique', texto: 'Tenha em mãos os documentos da pessoa.', faca: 'clique em **Novo brigadista**.' },
          { titulo: 'Nome', alvo: '#bg-nome_completo', dentro: N_PESS, acao: 'escrever', texto: 'Nome completo.', faca: 'escreva o nome.' },
          { titulo: 'CPF', alvo: '#bg-cpf', dentro: N_PESS, texto: 'O CPF também serve de login no app, se a pessoa não tiver e-mail.' },
          { titulo: 'Brigada e função', alvo: '#bg-brigada_id', dentro: N_PESS, texto: 'Escolha a brigada, a equipe e a função.' },
          { titulo: 'Saúde e emergência', alvo: '#bg-tipo_sanguineo', dentro: N_PESS, texto: 'Tipo sanguíneo, alergias e contato de emergência ajudam num socorro. São dados pessoais: não repasse.' },
          { titulo: 'Acesso ao app', alvo: '#bg-acesso', dentro: N_PESS, texto: 'Deixe marcado para criar o login ao salvar. A senha provisória aparece na tela: entregue só à pessoa.' },
          { titulo: 'Agora é com você', alvo: SALVAR, dentro: N_PESS, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
        { slug: 'brig-logins', titulo: 'Dar acesso ao app a quem falta', icone: 'key', versao: 2, soMostrar: true, passos: [
          { titulo: 'Quem falta', alvo: '#abrp-grupos', dentro: abr('pessoas'), texto: 'Na aba **Brigadistas**, o grupo **Sem acesso ao app** vem primeiro.' },
          { titulo: 'Um de cada vez', alvo: '#abrp-ficha', dentro: ficha('abrp'), texto: 'Na ficha, **Criar o acesso ao app** faz o login e mostra a senha provisória.' },
          { titulo: 'Ou todos de uma vez', texto: 'Embaixo da lista, **Criar todos os acessos** faz de uma vez e mostra as senhas numa janela só. O botão só aparece se faltar alguém.' },
          { titulo: 'Entregue as senhas', texto: 'Copie antes de fechar: elas não aparecem de novo. Cada pessoa troca a senha no primeiro acesso.' },
        ] },
        { slug: 'brig-contrato', titulo: 'Contrato que terminou', icone: 'clock', versao: 1, soMostrar: true, passos: [
          { titulo: 'Quem está assim', alvo: '#abrp-grupos', dentro: abr('pessoas'), texto: 'O grupo **Contrato terminado** mostra quem passou da data de fim e segue como ativo.' },
          { titulo: 'Continua na brigada?', texto: 'Na ficha, **Renovar o contrato** pede só a nova data.' },
          { titulo: 'Saiu?', texto: '**Encerrar o vínculo** guarda a data e o motivo. O acesso ao app **continua** até o Super Admin desativar a conta: avise quando alguém sair.' },
        ] },
      ],
    },
  } })
})()
