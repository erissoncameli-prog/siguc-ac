// Ajuda — Biomonitor (quelônios), telas de mesa. O app de campo tem os guias dele em js/biomonitor-guias.js.
// Regras de texto em docs/ajuda/plano.md (§4). Mudou o texto de um guia ⇒ versao + 1.
;(function () {
  const { ficha, nova, salvar: SALVAR } = SigucAjuda.pecas
  const bam = a => SigucAjuda.pecas.aba('bam', a)
  const rel = (a, janela) => ({ abrir: '#tab-btn-' + a, janela })
  const EQUIPS = { abrir: '[data-modo="equipamentos"]', janela: '#beq-equipamentos' }
  const N_EQ = { abrir: '[data-beq="novo"]', janela: '#eq-descricao', fechar: '.imt-ov .modal-close' }
  const N_MO = nova('bammonitores', '#mo-nome_completo'), N_PR = nova('bampraias', '#pr-nome'), N_TE = nova('bamtemporadas', '#te-nome')
  const NAO_SALVA = 'O guia não salva por você. Para desistir, feche no X.'

  SigucAjuda.registrar({ telas: {
    'biomonitor-validacao': {
      titulo: 'Validação de Ninhos', escopo: 'biomonitor-mesa',
      resumo: 'Confira os ninhos que os monitores registraram no app antes de usar os dados.',
      partes: [
        { titulo: 'A lista', alvo: '#bnv-grupos', texto: 'Os ninhos ficam separados pelo que falta fazer. O que espera sua validação vem primeiro.' },
        { titulo: 'A ficha', alvo: '#bnv-ficha', dentro: ficha('bnv'), texto: 'Mostra o próximo passo, os ovos, o lugar, as fotos e tudo o que aconteceu com o ninho. Clique numa foto para ampliar.' },
        { titulo: 'Filtros', alvo: '#bnv-lista', texto: 'Por praia, espécie, monitor, mês do encontro e outros. Cada opção mostra quantos ninhos ela traz. Ficam no botão **Filtros**.' },
        { titulo: 'Contagem não fecha', texto: 'Marque este filtro para ver os ninhos abertos em que os filhotes e os ovos contados não somam a postura. A ficha diz a diferença. Depois de conferir com o monitor, use **Corrigir nascimento**.' },
        { titulo: 'Posição estimada', texto: 'Alguns ninhos têm a posição sorteada dentro da praia, porque foram anotados sem GPS. A ficha avisa. Se tiver a posição certa, use **Corrigir praia ou posição**.' },
      ],
      palavras: ['temporada', 'postura', 'transferencia', 'viaveis'],
      guias: [
        { slug: 'ninho-validar', titulo: 'Conferir um ninho', icone: 'check', versao: 3, soMostrar: true, passos: [
          { titulo: 'Abra o ninho', alvo: '#bnv-grupos', texto: 'Os que esperam você ficam em **Para validar**. Clique no primeiro.' },
          { titulo: 'Leia a ficha', alvo: '#bnv-ficha', dentro: ficha('bnv'), texto: 'Confira a quantidade de ovos, a praia e a data. Abra as fotos e veja se a espécie é essa.' },
          { titulo: 'Está certo?', alvo: '#bnv-passo', dentro: ficha('bnv'), texto: 'Clique em **Validar**. O Sigabio mostra o número do ninho e pede sua confirmação.' },
          { titulo: 'Tem algo errado?', texto: 'Em **Outras ações**, **Pedir correção** devolve ao monitor, com o motivo. **Rejeitar** é para registro que não deve ser usado.' },
          { titulo: 'Validou sem querer?', texto: 'Abra o ninho em **Validados** e use **Pedir correção**. O histórico, no fim da ficha, guarda cada mudança e quem fez.' },
        ] },
        { slug: 'ninho-nascimento', titulo: 'Corrigir o nascimento de um ninho', icone: 'edit', versao: 1, nivel: 'editar', soMostrar: true, passos: [
          { titulo: 'Ache os ninhos', alvo: '#bnv-lista', texto: 'Em **Filtros**, marque **Contagem não fecha**. São os ninhos em que os ovos contados não somam a postura.' },
          { titulo: 'Fale com o monitor', alvo: '#bnv-ficha', dentro: ficha('bnv'), texto: 'A ficha diz quantos ovos faltam ou sobram. Confira no caderno de campo antes de mudar qualquer número.' },
          { titulo: 'Corrija', texto: 'Clique em **Corrigir nascimento** e acerte a postura, os vivos, os mortos e os que não nasceram. A conta aparece na hora: ela precisa fechar.' },
          { titulo: 'Os números já estavam certos?', texto: 'Salve sem mudar nada e escreva o motivo. O ninho sai desta lista e fica registrado que alguém conferiu.' },
          { titulo: 'O que muda junto', texto: 'Ao mudar os filhotes vivos, o Sigabio acerta também o berçário e a soltura do ninho. Os números de antes ficam no histórico, no fim da ficha.' },
        ] },
      ],
    },

    'biomonitor-transferencias': {
      titulo: 'Transferência em lote', escopo: 'biomonitor-mesa',
      resumo: 'Registre de uma vez a mudança de vários ninhos de uma praia para outra.',
      partes: [
        { titulo: 'Quando usar', texto: 'Depois que a equipe mudou os ninhos de lugar. A tela só registra o que foi feito em campo.' },
        { titulo: 'Ninhos da praia', alvo: '#tl-ninhos', texto: 'Aparecem os ninhos que ainda não nasceram na praia de origem. **Todos** marca a lista inteira.' },
      ],
      palavras: ['transferencia', 'bercario'],
      guias: [
        { slug: 'ninhos-transferir', titulo: 'Registrar uma transferência', icone: 'swap', versao: 1, passos: [
          { titulo: 'De onde saíram', alvo: '#tl-origem', acao: 'escrever', texto: 'Ao escolher a praia, os ninhos dela aparecem embaixo.', faca: 'escolha a praia de origem.' },
          { titulo: 'Para onde foram', alvo: '#tl-destino', acao: 'escrever', texto: 'A praia que recebeu os ninhos. A lista só traz as marcadas como **berçário/experimental** em Administrar.', faca: 'escolha a praia de destino.' },
          { titulo: 'Data', alvo: '#tl-data', texto: 'O dia em que a mudança aconteceu, não o dia de hoje.' },
          { titulo: 'Motivo', alvo: '#tl-motivo', acao: 'escrever', texto: 'É obrigatório e aparece nos relatórios.', faca: 'escolha o motivo.' },
          { titulo: 'Marque os ninhos', alvo: '#tl-ninhos', texto: 'Marque só os que foram mudados.' },
          { titulo: 'Prepare', alvo: '#tl-btn-preparar', acao: 'clique', texto: 'Ainda não grava. Mostra o número que cada ninho vai receber na praia nova.', faca: 'clique em **Preparar transferência**.' },
          { titulo: 'Confira os números', alvo: '#tl-conf-lista', texto: 'Compare com a placa que está no campo e corrija se for diferente.' },
          { titulo: 'Agora é com você', alvo: '#tl-btn-confirmar', texto: 'Clique em **Confirmar transferência**. Viu algo errado? Use **Voltar**.', nota: 'O guia não confirma por você.' },
        ] },
      ],
    },

    'biomonitor-bercarios': {
      titulo: 'Berçários', escopo: 'biomonitor-mesa',
      resumo: 'Acompanhe os filhotes: quantos há em cada berçário, como crescem e o que pede cuidado.',
      partes: [
        { titulo: 'A lista', alvo: '#ber-grupos', texto: 'O berçário com alerta vem primeiro. Depois, os que estão quase cheios, a partir de 90% da capacidade.' },
        { titulo: 'A ficha', alvo: '#ber-ficha', dentro: ficha('ber'), texto: 'Mostra quantos filhotes há, o que aconteceu com eles, os lotes, as medidas e as ocorrências.' },
        { titulo: 'De onde vêm os dados', texto: 'Tudo é registrado pelos monitores no app. Aqui você consulta e trata os alertas.' },
      ],
      palavras: ['bercario', 'lote', 'eclosao'],
      guias: [
        { slug: 'bercario-ver', titulo: 'Ver como estão os filhotes', icone: 'eye', versao: 2, soMostrar: true, passos: [
          { titulo: 'Olhe os alertas primeiro', alvo: '#ber-grupos', texto: 'Se houver o grupo **Com alerta**, comece por ele.' },
          { titulo: 'Abra o berçário', alvo: '#ber-ficha', dentro: ficha('ber'), texto: 'De um lado ficam os números e os gráficos de crescimento. Do outro, os lotes e as ocorrências.' },
          { titulo: 'Medidas de cada filhote', texto: 'Quando os filhotes são acompanhados um a um, **Ver as medidas** abre a tabela com casco, plastrão e peso.' },
          { titulo: 'Trate o alerta', texto: '**Marcar como visto** diz que você viu. **Resolver** diz que o problema acabou.' },
        ] },
      ],
    },

    'biomonitor-equipamentos': {
      titulo: 'Equipamentos', escopo: 'biomonitor-mesa',
      resumo: 'O que o projeto tem, com qual monitor está e quando deve voltar.',
      partes: [
        { titulo: 'As duas partes', alvo: '.imt-modos', texto: '**Cautelas e problemas** mostra o que pede uma decisão. **Equipamentos** mostra tudo o que o projeto tem.' },
        { titulo: 'O que fazer primeiro', alvo: '#beqm-grupos', dentro: { abrir: '[data-modo="movimento"]', janela: '#beq-movimento' }, texto: 'Problema avisado, devolução atrasada e cautela para validar vêm no alto.' },
        { titulo: 'O equipamento', alvo: '#beqc-grupos', dentro: EQUIPS, texto: 'Clique num deles para ver a foto, o cadastro e com quem já esteve.' },
        { titulo: 'Chegou do Patrimônio', texto: 'O que o gestor do patrimônio separou para o Biomonitor aparece no alto. **Completar o cadastro** pede o grupo e a categoria; marca, série e plaqueta vêm de lá. Se quebrar, sumir ou for furtado, use **Avisar um problema** na ficha: a baixa é pedida lá.' },
        { titulo: 'Avisos', texto: 'O Sigabio avisa quem validou a cautela quando a devolução está perto e quando o prazo vence.' },
      ],
      palavras: ['cautela'],
      guias: [
        { slug: 'equip-cadastrar', titulo: 'Cadastrar um equipamento', icone: 'plus', versao: 2, requer: '[data-beq="novo"]', passos: [
          { titulo: 'Vá aos equipamentos', alvo: '[data-modo="equipamentos"]', acao: 'clique', texto: 'O monitor só consegue retirar no app o que está cadastrado aqui.', faca: 'clique em **Equipamentos**.' },
          { titulo: 'Abra o cadastro', alvo: '[data-beq="novo"]', dentro: EQUIPS, acao: 'clique', texto: 'Tenha em mãos a marca, o modelo e o número de série.', faca: 'clique em **Novo equipamento**.' },
          { titulo: 'O que é', alvo: '#eq-descricao', dentro: N_EQ, acao: 'escrever', texto: 'Por exemplo, **GPS Garmin eTrex 22x**.', faca: 'escreva o que é.' },
          { titulo: 'Categoria', alvo: '#eq-categoria', dentro: N_EQ, texto: 'Conforme a categoria, aparecem outros campos mais abaixo.' },
          { titulo: 'Grupo', alvo: '#eq-grupo', dentro: N_EQ, texto: 'Só os monitores deste grupo vão poder retirar o equipamento.' },
          { titulo: 'Série e plaqueta', alvo: '#eq-numero-serie', dentro: N_EQ, texto: 'Ajudam a saber qual é, se houver dois iguais.' },
          { titulo: 'Agora é com você', alvo: '#btn-salvar-equip', dentro: N_EQ, texto: 'Confira e clique em **Salvar**. O código é criado sozinho.', nota: NAO_SALVA },
        ] },
        { slug: 'equip-cautela', titulo: 'Validar uma retirada e receber de volta', icone: 'clipboard', versao: 2, soMostrar: true, passos: [
          { titulo: 'O monitor assina no app', alvo: '#beqm-grupos', dentro: { abrir: '[data-modo="movimento"]', janela: '#beq-movimento' }, texto: 'A retirada aparece aqui, em **Cautela para validar**.' },
          { titulo: 'Valide', alvo: '#beqm-passo', dentro: ficha('beqm', 'beq-ficha'), texto: 'Clique em **Validar a cautela**, confira a data de devolução e ajuste se precisar.' },
          { titulo: 'Receba de volta', texto: 'Só registre depois de estar com o equipamento na mão. Clique em **Registrar devolução** e marque o que voltou. Pode ser uma parte. O que está em manutenção continua em manutenção.' },
          { titulo: 'Voltou com defeito?', texto: 'Se o monitor avisou, o problema fica no alto da lista. Clique em **Resolver** e diga como o equipamento fica.' },
        ] },
      ],
    },

    'relatorios-biomonitor': {
      titulo: 'Relatórios do Biomonitor', escopo: 'biomonitor-mesa',
      resumo: 'Os resultados do monitoramento: ninhos, ovos, filhotes, berçários e o mapa das praias.',
      partes: [
        { titulo: 'Filtros', alvo: '.rel-filtros', texto: 'Escolha a temporada, o programa, o lugar e a praia. Nada muda até clicar em **Aplicar**.' },
        { titulo: 'As abas', alvo: '.rel-tabs', texto: '**Painel** resume. **Detalhado** traz tudo. **Mapa** mostra as praias e os ninhos. **Fichas de Ninho** gera o PDF de cada um.' },
        { titulo: 'A taxa da temporada', texto: '**Ovos que viraram filhote** conta todos os ovos postos, com a parte estimada. As **taxas dos ninhos conferidos** são só dos ninhos que a equipe abriu e contou, e costumam ser mais altas. Compare temporadas pela primeira.' },
        { titulo: 'Imprimir ou salvar em PDF', alvo: '[onclick="relImprimir()"]', texto: '**Imprimir** leva para a folha a aba aberta, com o timbre e os filtros. Para guardar em PDF, escolha **Salvar como PDF** na janela do navegador. No mapa, abre a folha própria do mapa.' },
        { titulo: 'Fotos da temporada', texto: 'São as que os monitores enviaram pelo app, do encontro do ninho à soltura, e as que a equipe pôs aqui. A foto repetida aparece uma vez só. Se uma não deve sair, por exemplo com o rosto de alguém, clique em **Tirar**: vale para os relatórios do Biomonitor neste computador, e nada é apagado.' },
        { titulo: 'Pôr ou corrigir fotos', texto: 'Só para quem edita o módulo. Serve para a foto da equipe que não é de um ninho, como as da câmera no dia da soltura. Use o botão **Pôr ou corrigir fotos**, embaixo das fotos: escolha o arquivo, diga a etapa e escreva a legenda, sem o nome de quem aparece. Ela entra em todos os relatórios da temporada. **Excluir** tira para todo mundo e apaga o arquivo.' },
        { titulo: 'Ponto vazado no mapa', texto: 'É um ninho com posição estimada, não medida em campo.' },
      ],
      palavras: ['temporada', 'postura', 'viaveis', 'eclosao', 'bercario', 'transferencia'],
      guias: [
        { slug: 'bio-relatorio', titulo: 'Montar o relatório da temporada', icone: 'bar-chart', versao: 1, passos: [
          { titulo: 'Escolha a temporada', alvo: '#fil-temporada', acao: 'escrever', texto: 'Sem escolher, soma todas as temporadas.', faca: 'escolha a temporada.' },
          { titulo: 'Só uma praia?', alvo: '#fil-praia', texto: 'Escolha a praia, se quiser ver só uma.' },
          { titulo: 'Aplique', alvo: '[onclick="aplicar()"]', acao: 'clique', texto: 'Os números só mudam depois deste botão.', faca: 'clique em **Aplicar**.' },
          { titulo: 'Comece pelo Painel', alvo: '#tab-btn-painel', texto: 'Mostra os alertas, o que deve nascer nos próximos 7 dias e o resumo. Para o PDF, use o botão desta aba.' },
          { titulo: 'Precisa de detalhe?', alvo: '#tab-btn-detalhado', texto: 'O **Detalhado** separa por espécie, praia, berçário e monitor.' },
          { titulo: 'Leve os dados', alvo: '[onclick="exportarCSV()"]', texto: '**CSV** baixa os dados para abrir no Excel.' },
        ] },
        { slug: 'bio-fichas', titulo: 'Gerar a ficha em PDF dos ninhos', icone: 'file-text', versao: 1, soMostrar: true, passos: [
          { titulo: 'Filtre antes', alvo: '.rel-filtros', texto: 'Escolha a temporada e a praia e clique em **Aplicar**. Assim a lista fica curta.' },
          { titulo: 'Abra a aba', alvo: '#tab-btn-fichas', texto: 'Clique em **Fichas de Ninho**.' },
          { titulo: 'Marque os ninhos', alvo: '.rel-fichas-todos', dentro: rel('fichas', '#fichas-conteudo'), texto: 'Marque um a um ou todos os da lista.' },
          { titulo: 'Gere o PDF', alvo: '#fichas-gerar-btn', dentro: rel('fichas', '#fichas-conteudo'), texto: 'O botão mostra quantos foram marcados. Muitos ninhos demoram mais.' },
        ] },
      ],
    },

    'analise-cientifica-biomonitor': {
      titulo: 'Relatório Científico', escopo: 'biomonitor-mesa',
      resumo: 'Um relatório completo da temporada, com métodos, gráficos e referências, pronto para publicar ou prestar contas.',
      partes: [
        { titulo: 'Filtros', alvo: '.ac-filtros', texto: 'Uma temporada gera o relatório dela. Duas ou mais geram a **comparação** entre temporadas.' },
        { titulo: 'O relatório', alvo: '#ac-conteudo', texto: 'Tem fundo branco mesmo no tema escuro, porque é o que vai para o papel.' },
        { titulo: 'Fotos da temporada', texto: 'São as que os monitores enviaram pelo app e as que a equipe pôs em Relatórios. Cada uma fica na seção de que trata. A foto repetida aparece uma vez só. Se uma não deve sair, por exemplo com o rosto de alguém, clique em **Tirar**: vale para os relatórios do Biomonitor neste computador, e nada é apagado.' },
        { titulo: 'Observado, referência e estimado', texto: 'Cada número diz de onde veio: medido em campo, tirado da literatura ou calculado.' },
      ],
      palavras: ['temporada', 'postura', 'eclosao', 'viaveis'],
      guias: [
        { slug: 'bio-cientifico', titulo: 'Gerar o relatório científico', icone: 'file-text', versao: 1, passos: [
          { titulo: 'Marque a temporada', alvo: '.ac-filtros label:first-child', texto: 'Clique na temporada. Marque mais de uma só se quiser comparar.' },
          { titulo: 'Gere', alvo: '#acf-aplicar', acao: 'clique', texto: 'O Sigabio monta o texto, as tabelas e os gráficos.', faca: 'clique em **Gerar relatório** e espere.' },
          { titulo: 'Leia os principais achados', alvo: '#ac-conteudo', texto: 'Vêm no começo. Confira também a parte que diz quais dados estão faltando.' },
          { titulo: 'Salve em PDF', alvo: '#ac-imprimir', texto: 'Clique em **Imprimir** e, na janela do navegador, escolha **Salvar como PDF**.' },
        ] },
      ],
    },

    'admin-biomonitor': {
      titulo: 'Administrar Biomonitor', escopo: 'biomonitor-mesa',
      resumo: 'Os cadastros do monitoramento: grupos, monitores, praias, temporadas, espécies, berçários e alertas.',
      partes: [
        { titulo: 'As abas', alvo: '.imt-modos', texto: 'A ordem para começar é: **Temporadas**, **Grupos**, **Praias** e **Monitores**.' },
        { titulo: 'Acesso ao app', alvo: '#bammonitores-grupos', dentro: bam('monitores'), texto: 'Quem está sem acesso vem primeiro. **Login com outro e-mail** quer dizer que a pessoa entra com um e-mail diferente do cadastro: a ficha mostra qual.' },
        { titulo: 'Praia de berçário', alvo: '#bampraias-grupos', dentro: bam('praias'), texto: 'A praia que **recebe ninhos de outras** é marcada no cadastro dela. É para lá que vão as transferências.' },
        { titulo: 'Alertas', alvo: '#bamalertas-grupos', dentro: bam('alertas'), texto: 'Avisos automáticos de calor, alagamento e predação, cada um com o que fazer.' },
        { titulo: 'Espécies', alvo: '#bamespecies-grupos', dentro: bam('especies'), texto: 'O nome mudado aqui muda em todo o sistema. Só gestor e Super Admin mudam espécies e limites.' },
      ],
      palavras: ['temporada', 'bercario', 'severidade'],
      guias: [
        { slug: 'bio-novo-monitor', titulo: 'Cadastrar um monitor', icone: 'user', versao: 2, requer: '[data-cad-novo="bammonitores"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="bammonitores"]', dentro: bam('monitores'), acao: 'clique', texto: 'O grupo dele já precisa existir.', faca: 'clique em **Novo monitor**.' },
          { titulo: 'Nome', alvo: '#mo-nome_completo', dentro: N_MO, acao: 'escrever', texto: 'Nome completo.', faca: 'escreva o nome.' },
          { titulo: 'Grupo', alvo: '#mo-grupo_id', dentro: N_MO, acao: 'escrever', texto: 'O monitor só vê no app as praias e os equipamentos do grupo dele.', faca: 'escolha o grupo.' },
          { titulo: 'Início', alvo: '#mo-data_inicio', dentro: N_MO, texto: 'Informe quando a pessoa começou.' },
          { titulo: 'E-mail', alvo: '#mo-email', dentro: N_MO, texto: 'Vai ser usado para entrar no app. Confira letra por letra.' },
          { titulo: 'Agora é com você', alvo: SALVAR, dentro: N_MO, texto: 'Confira e clique em **Salvar**. Depois, crie o acesso ao app na ficha do monitor.', nota: NAO_SALVA },
        ] },
        { slug: 'bio-nova-praia', titulo: 'Cadastrar uma praia', icone: 'map', versao: 2, requer: '[data-cad-novo="bampraias"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="bampraias"]', dentro: bam('praias'), acao: 'clique', texto: 'Veja antes se a praia já não está na lista.', faca: 'clique em **Nova praia**.' },
          { titulo: 'Nome', alvo: '#pr-nome', dentro: N_PR, acao: 'escrever', texto: 'O nome usado pela comunidade.', faca: 'escreva o nome.' },
          { titulo: 'Sigla', alvo: '#pr-sigla', dentro: N_PR, texto: 'Curta e diferente das outras. Ela entra no número de cada ninho, então não mude depois.' },
          { titulo: 'Onde fica', alvo: '#pr-tipo_localizacao', dentro: N_PR, texto: 'Diga se está dentro de uma UC ou fora. O campo da UC só aparece quando precisa.' },
          { titulo: 'Agora é com você', alvo: SALVAR, dentro: N_PR, texto: 'Confira e clique em **Salvar**.', nota: 'Depois de salvar, a ficha pede o desenho no mapa. É ele que confere se o ninho foi marcado no lugar certo.' },
        ] },
        { slug: 'bio-nova-temporada', titulo: 'Começar uma temporada nova', icone: 'clock', versao: 2, requer: '[data-cad-novo="bamtemporadas"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="bamtemporadas"]', dentro: bam('temporadas'), acao: 'clique', texto: 'Faça isso antes de os monitores irem a campo.', faca: 'clique em **Nova temporada**.' },
          { titulo: 'Nome', alvo: '#te-nome', dentro: N_TE, acao: 'escrever', texto: 'Por exemplo, **Quelônios 2026/2027**.', faca: 'escreva o nome.' },
          { titulo: 'Início e fim', alvo: '#te-data_inicio', dentro: N_TE, texto: 'Do começo da postura até a última soltura.' },
          { titulo: 'Copiar as praias', alvo: '#te-clonar', dentro: N_TE, texto: 'Traz as praias da temporada anterior, para não escolher uma por uma.' },
          { titulo: 'Ativar agora', alvo: '#te-ativar', dentro: N_TE, texto: '**Encerra a temporada atual**: só marque se ela já acabou.' },
          { titulo: 'Agora é com você', alvo: SALVAR, dentro: N_TE, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
      ],
    },
  } })
})()
