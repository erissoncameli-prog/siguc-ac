// Ajuda — Diagnóstico Socioeconômico, Todos os projetos, Fundo Amazônia e ASL. Regras de texto em docs/ajuda/plano.md (§4).
// Mudou o texto de um guia ⇒ versao + 1.
;(function () {
  const P = SigucAjuda.pecas, soc = a => P.aba('soc', a), N_QU = P.nova('socq', '#sq-codigo')
  // pela Visão geral, um clique no nome já abre a ficha
  const F_PRJ = { ...P.ficha('prjl'), abrir: '#prj-geral:not([hidden]) [data-prj-abrir], #prjl-grupos .imt-abre' }
  const N_PRJ = { abrir: '[data-prj-novo], [data-cad-novo="prjl"]', janela: '#pjn-nome', fechar: '.imt-janela .modal-close' }
  const fa = a => ({ abrir: `[data-aba="${a}"]`, janela: `[data-aba="${a}"][aria-selected="true"]` })
  const NAO_SALVA = 'O guia não salva por você. Para desistir, feche no X.'

  SigucAjuda.registrar({ telas: {
    'socio-questionarios': {
      titulo: 'Questionários', escopo: 'socio-mesa',
      resumo: 'Os questionários aplicados nas comunidades, do texto das perguntas ao resultado. Cada um tem um departamento dono, que decide quem vê.',
      partes: [
        { titulo: 'Questionários', alvo: '#socq-grupos', dentro: soc('lista'), texto: 'Os da SEMA inteira, na ordem do que há para fazer. Os de outro departamento aparecem, mas as respostas só com acesso.' },
        { titulo: 'A ficha do questionário', alvo: '#socq-ficha', dentro: P.ficha('socq'), texto: '**Versões** são as perguntas. **Campanhas** são as idas a campo. **Equipe** diz quem faz o quê.' },
        { titulo: 'Campanhas', alvo: '#soc-campanhas', dentro: soc('campanhas'), texto: 'Quando, onde e com quem o questionário vai a campo. O app só mostra as abertas, e só para a equipe.' },
        { titulo: 'Fichas', alvo: '#soc-fichas', dentro: soc('fichas'), texto: 'As entrevistas que chegaram do campo. Quem gere o questionário valida ou devolve.' },
        { titulo: 'Números', alvo: '#soc-numeros', dentro: soc('numeros'), texto: 'Contam só as fichas validadas. Com menos de 5, o resultado não aparece, para ninguém ser identificado.' },
        { titulo: 'Pedidos de acesso', alvo: '#soc-pedidos', dentro: soc('pedidos'), texto: 'Os que você fez e os que esperam a sua decisão.' },
        { titulo: 'Nome e lugar', texto: 'Só o gestor do questionário e quem fez a entrevista veem quem respondeu.' },
      ],
      palavras: ['versao_quest', 'campanha_quest', 'ficha', 'lotacao'],
      guias: [
        { slug: 'socio-novo', titulo: 'Criar um questionário', icone: 'plus', versao: 2, requer: '[data-cad-novo="socq"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="socq"]', dentro: soc('lista'), acao: 'clique', texto: 'Aqui você cria só a capa. As perguntas vêm depois.', faca: 'clique em **Novo questionário**.' },
          { titulo: 'Departamento', alvo: '#sq-unidade_org_id', dentro: N_QU, texto: 'O dono do questionário. É ele que decide quem tem acesso.' },
          { titulo: 'Código', alvo: '#sq-codigo', dentro: N_QU, acao: 'escrever', texto: 'Uma palavra curta, como **PESCA**. Ela aparece no número de cada ficha.', faca: 'escreva o código.' },
          { titulo: 'Título', alvo: '#sq-titulo', dentro: N_QU, acao: 'escrever', texto: 'O nome completo da pesquisa.', faca: 'escreva o título.' },
          { titulo: 'Para que serve', alvo: '#sq-finalidade', dentro: N_QU, texto: 'Explique em uma ou duas frases. Os outros departamentos leem isto.' },
          { titulo: 'Agora é com você', alvo: P.salvar, dentro: N_QU, texto: 'Clique em **Criar**. Em seguida, o Sigabio abre a janela das perguntas com um modelo.', nota: NAO_SALVA },
        ] },
        { slug: 'socio-pedir', titulo: 'Pedir acesso a um questionário', icone: 'key', versao: 2, passos: [
          { titulo: 'Ache o questionário', alvo: '#socq-grupos', dentro: soc('lista'), texto: 'Os de outro departamento ficam no grupo **Sem acesso**. Abra o que você precisa e clique em **Pedir acesso**.' },
          { titulo: 'O que você precisa', texto: 'Peça só o necessário: **Números**, **Ler fichas** ou **Aplicar**. Ninguém recebe nome nem lugar por aqui.' },
          { titulo: 'Para que precisa', texto: 'Explique o uso, com pelo menos 20 letras. O gestor decide por este texto.' },
          { titulo: 'Até quando', texto: 'No máximo um ano. Depois disso, o acesso termina sozinho.' },
          { titulo: 'Acompanhe', alvo: '#soc-pedidos', dentro: soc('pedidos'), texto: 'A resposta chega como aviso no sino e fica aqui, com o que o gestor escreveu.' },
        ] },
        { slug: 'socio-validar', titulo: 'Conferir uma ficha', icone: 'check', versao: 1, soMostrar: true, passos: [
          { titulo: 'O que chegou', alvo: '#socf-grupos', dentro: soc('fichas'), texto: 'As mais antigas vêm primeiro. A linha já diz o que conferir: pergunta em branco, comunidade para ligar.' },
          { titulo: 'As respostas', alvo: '#socf-ficha', dentro: P.ficha('socf'), texto: 'De um lado, as respostas na ordem das perguntas. Do outro, quem respondeu, as fotos e o que pede atenção.' },
          { titulo: 'Comunidade que não estava na lista', texto: 'Use **Ligar à comunidade certa**. Veja antes se não é a mesma, com outra escrita.' },
          { titulo: 'Falta algo?', texto: 'Em **Outras ações**, clique em **Devolver ao entrevistador** e diga o que corrigir. Ele recebe o aviso e corrige no app.' },
          { titulo: 'Está certa', texto: 'Clique em **Validar a ficha**. Ela entra nos números, e a tela passa para a seguinte.' },
        ] },
        { slug: 'socio-campo', titulo: 'Da pergunta ao resultado', icone: 'list', versao: 2, soMostrar: true, passos: [
          { titulo: 'Escolha o questionário', alvo: '#socq-grupos', dentro: soc('lista'), texto: 'A lista já vem na ordem do que há para fazer.' },
          { titulo: 'Escreva as perguntas', alvo: '#socq-ficha', dentro: P.ficha('socq'), texto: 'Na ficha do questionário, em **Versões**. Versão publicada não muda mais: para corrigir, faça outra.' },
          { titulo: 'Escolha a equipe', texto: 'Ainda na ficha, em **Equipe**, diga quem é **Aplicador**.' },
          { titulo: 'Crie a campanha', alvo: '#soc-campanhas', dentro: soc('campanhas'), texto: 'Informe o período e o lugar, escale os entrevistadores e abra a campanha.' },
          { titulo: 'Vá a campo', texto: 'As entrevistas são feitas no **App de campo**, mesmo sem internet. Dá para treinar antes, sem misturar com as de verdade.' },
          { titulo: 'Confira as fichas', alvo: '#soc-fichas', dentro: soc('fichas'), texto: 'Valide cada entrevista. Se faltar algo, devolva dizendo o quê.' },
          { titulo: 'Veja o resultado', alvo: '#soc-numeros', dentro: soc('numeros'), texto: 'Conta só as fichas validadas, e também sai em planilha.' },
        ] },
      ],
    },

    'fundo-amazonia': {
      titulo: 'Fundo Amazônia', escopo: 'fundo-amazonia-mesa',
      resumo: 'O dinheiro e as entregas da SEMA no projeto do Fundo Amazônia.',
      partes: [
        { titulo: 'As abas', alvo: '.fam-topo', texto: 'O **Painel** resume. As outras mostram os itens, as contratações, os pagamentos, os prazos e o relatório técnico.' },
        { titulo: 'Duas visões', alvo: '[onclick="fapTrocar()"]', texto: 'O Painel abre na **visão da gestão**, mais direta. **Mesa de controle** traz cada item e o que pede atenção.' },
        { titulo: 'Financeiro e físico', texto: '**Financeiro** é quanto já foi pago. **Físico** é quanto do trabalho está pronto. Os dois não precisam andar juntos.' },
        { titulo: 'Um produto não cobre o outro', texto: 'O saldo de um produto não pode ser usado em outro.' },
        { titulo: 'Bens', texto: 'A aba **Bens** mostra, item por item, o que foi comprado e já tem ficha no Patrimônio. Se um item não gera bem (um serviço, por exemplo), diga isso ao editar o item.' },
        { titulo: 'Pagamentos incompletos', texto: 'Quando falta importar um relatório do SICAF, a tela avisa. Até lá, o valor pago aparece menor do que é.' },
      ],
      palavras: ['sicaf', 'empenho', 'sei'],
      guias: [
        { slug: 'fundo-sicaf', titulo: 'Atualizar os pagamentos', icone: 'upload', versao: 1, modulo: 'fundo-amazonia', nivel: 'editar', requer: '#fam-btn-importar', soMostrar: true, passos: [
          { titulo: 'Tenha o relatório em mãos', texto: 'É o PDF que sai do SICAF, um para cada fonte de recurso. Não use foto nem papel digitalizado.' },
          { titulo: 'Importe', alvo: '#fam-btn-importar', texto: 'Escolha o PDF. O Sigabio mostra quantos pagamentos achou e o total, e só grava se você confirmar.' },
          { titulo: 'Confira o total', texto: 'Compare com o que está impresso no papel. Importar o mesmo relatório de novo não repete pagamento.' },
          { titulo: 'Diga de qual item é', alvo: '[data-aba="pagamentos"]', dentro: fa('pagamentos'), texto: 'Em **Pagamentos**, escolha o item de cada empenho novo. Vale para todos os pagamentos dele, inclusive os próximos.' },
        ] },
        { slug: 'fundo-processo', titulo: 'Acompanhar uma contratação', icone: 'clipboard', versao: 1, modulo: 'fundo-amazonia', nivel: 'editar', requer: '#fam-btn-importar', soMostrar: true, passos: [
          { titulo: 'Abra Processos', alvo: '[data-aba="processos"]', texto: 'Cada contratação em andamento fica nesta aba.' },
          { titulo: 'Registre', alvo: '[onclick="faEditarProcesso()"]', dentro: fa('processos'), texto: '**Novo processo** pede o item, a etapa, com quem está e o próximo passo.' },
          { titulo: 'Mantenha em dia', texto: 'Clique no nome do processo sempre que ele mudar de mão. Parado há 30 dias ou mais, ele fica vermelho.' },
          { titulo: 'Veja a fila', texto: 'Na **Mesa de controle**, a fila mostra em que etapa está cada um.' },
        ] },
        { slug: 'fundo-relatorio', titulo: 'Emitir o relatório técnico', icone: 'file-text', versao: 1, soMostrar: true, passos: [
          { titulo: 'Abra Relatório', alvo: '[data-aba="relatorio"]', dentro: fa('relatorio'), texto: 'Os números entram sozinhos. Os textos são escritos aqui.' },
          { titulo: 'Leia os textos', texto: 'Veja a data de cada um. Texto antigo pode não combinar com os números de hoje.' },
          { titulo: 'Emita', alvo: '[onclick="faEmitir(this)"]', dentro: fa('relatorio'), texto: 'O Sigabio gera um arquivo do Word. Se faltar algum dado, ele avisa, mas emite.' },
          { titulo: 'Revise antes de assinar', texto: 'Abra no Word e leia do começo ao fim.' },
        ] },
      ],
    },
    'projetos': {
      titulo: 'Todos os projetos', escopo: 'projetos-mesa',
      resumo: 'Os projetos da Secretaria num lugar só: em que pé está cada um, o próximo prazo e quem responde.',
      partes: [
        { titulo: 'Visão geral', alvo: '#prj-geral', dentro: P.aba('prj', 'geral'), texto: 'Uma linha por projeto. A barra é o que já foi concluído. Ao lado, o próximo prazo. Clique no nome para abrir a ficha.' },
        { titulo: 'Fichas', alvo: '#prjl-grupos', dentro: P.aba('prj', 'fichas'), texto: 'A lista na ordem do que pede atenção. O botão amarelo diz o que fazer agora.' },
        { titulo: 'Prazos', alvo: '#prj-prazos', dentro: P.aba('prj', 'prazos'), texto: 'Os de todos os projetos que você acompanha, do mais atrasado ao mais distante. Quem responde recebe o aviso no sino 60, 30, 7 e 1 dia antes.' },
        { titulo: 'Entregas ou metas', texto: 'Cada projeto se mede do seu jeito. Por **entregas**: os itens do plano, com prazo e valor. Por **metas**: o que o financiador cobra e certifica a cada ano.' },
        { titulo: 'Fundo Amazônia e ASL', texto: 'Continuam nas telas deles. Aqui aparece só o andamento, lido de lá na hora.' },
        { titulo: 'Quem vê o quê', texto: 'Toda a equipe vê a lista, a vigência e o andamento. Valores, entregas, prazos e documentos, só quem cuida do projeto, o setor dele e a chefia.' },
      ],
      palavras: [],
      guias: [
        { slug: 'prj-novo', titulo: 'Cadastrar um projeto', icone: 'plus', versao: 1, modulo: 'projetos', nivel: 'editar', requer: '[data-prj-novo], [data-cad-novo="prjl"]', passos: [
          { titulo: 'O nome e o jeito de medir', alvo: '#pjn-medida', dentro: N_PRJ, texto: 'Escolha **entregas** ou **metas**. Depois de cadastrar a primeira, não muda mais.' },
          { titulo: 'Quem responde', alvo: '#pjn-responsavel_id', dentro: N_PRJ, texto: 'É quem recebe os avisos de prazo e pode mudar a ficha.' },
          { titulo: 'Cadastre', alvo: P.salvar, dentro: N_PRJ, texto: 'O projeto nasce só com isso. O valor, o instrumento e as entregas se completam na ficha. ' + NAO_SALVA },
        ] },
        { slug: 'prj-andamento', titulo: 'Manter o projeto em dia', icone: 'check', versao: 1, requer: '[data-modo="prazos"]', soMostrar: true, passos: [
          { titulo: 'Abra a ficha', alvo: '#prjl-ficha', dentro: F_PRJ, texto: 'O alto da ficha diz o que fazer agora, com um botão só.' },
          { titulo: 'Entregas e metas', alvo: '#prjl-ficha .imt-resto', dentro: F_PRJ, texto: 'Clique no nome para mudar a situação, o prazo ou o valor. **Cadastrar várias** aceita a lista copiada do plano, uma por linha.' },
          { titulo: 'Prazos', texto: 'Ao cumprir, clique em **Cumprido**. O que se repete todo ano já deixa o seguinte marcado.' },
          { titulo: 'Documentos', texto: 'Guarde o convênio, o plano de trabalho e os relatórios. Ficam só para quem cuida, o setor e a chefia.' },
        ] },
      ],
    },
    'asl': {
      titulo: 'ASL Fase 2', escopo: 'asl-mesa',
      resumo: 'As demandas da SEMA no POA 3 do ASL: o que já foi pago, o que está parado e o que precisa de decisão.',
      partes: [
        { titulo: 'As cinco faixas', alvo: '.asl-faixas', texto: 'Mostram em que ponto está o dinheiro planejado. Clique em uma para ver só as demandas dela.' },
        { titulo: 'O que precisa de decisão', alvo: '#asl-pend', texto: 'As pendências da equipe, com quem está cada uma e o prazo. Prazo vencido fica vermelho.' },
        { titulo: 'Demandas', alvo: '#asl-dem', texto: 'Clique no nome para ver os documentos e os subitens.' },
        { titulo: 'Saldo negativo', texto: 'Quer dizer que a demanda gastou mais do que o planejado para ela.' },
        { titulo: 'Livro de demandas', alvo: '#asl-aba-livro', texto: 'Todas as demandas numa tabela, com a parte gasta de cada uma. Clique no título de uma coluna para ordenar e no nome para ver em que o dinheiro foi gasto.' },
        { titulo: 'Mapa do recurso', alvo: '#asl-aba-mapa', texto: 'Cada bloco é uma demanda: quanto maior, mais dinheiro planejado. A parte escura é o que já foi gasto. Os temas são um agrupamento nosso, não vêm da planilha.' },
        { titulo: 'De onde vêm os números', alvo: '.asl-pe', texto: 'Da planilha que a FGV exporta do **Monday**. O rodapé diz qual está em uso. As pendências são escritas aqui e não mudam com a planilha.' },
      ],
      palavras: [],
      guias: [
        { slug: 'asl-planilha', titulo: 'Atualizar a planilha', icone: 'upload', versao: 1, modulo: 'asl', nivel: 'editar', requer: '#asl-enviar', soMostrar: true, passos: [
          { titulo: 'Tenha a planilha em mãos', texto: 'É o arquivo do Excel que a FGV exporta do Monday, com a execução do POA 3. Não mude as colunas.' },
          { titulo: 'Envie', alvo: '#asl-enviar', texto: 'Escolha o arquivo. O Sigabio mostra os totais de hoje e os novos, e só troca se você confirmar.' },
          { titulo: 'Se algo sair errado', texto: 'Depois da troca aparece **Voltar à planilha anterior**. Nenhuma planilha se perde.' },
        ] },
        { slug: 'asl-pendencia', titulo: 'Registrar uma pendência', icone: 'plus', versao: 1, modulo: 'asl', nivel: 'editar', requer: '#asl-nova', soMostrar: true, passos: [
          { titulo: 'Abra', alvo: '#asl-nova', texto: '**Nova pendência** pede a ação, com quem está, o prazo e o valor em jogo.' },
          { titulo: 'Mantenha em dia', alvo: '#asl-pend', texto: 'Clique no nome da pendência para mudar. Quando resolver, marque como feita: ela vai para o fim da lista.' },
        ] },
      ],
    },
  } })
})()
