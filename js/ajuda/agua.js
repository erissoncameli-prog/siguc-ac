// Ajuda — Recursos Hídricos e Qualidade Ambiental: Água, Bacias, Plataformas, Boletim e Ar (mesa).
// O app de campo da Água tem os guias dele em js/agua-guias.js. Regras de texto em docs/ajuda/plano.md (§4).
// Os slugs caminho-do-dado, lancar-laudo, conferir-quarentena, cadastros-agua, ler-o-painel e mapa-das-coletas são os do
// catálogo antigo: a aba Capacitação continua reconhecendo quem já concluiu. Mudou o texto de um guia ⇒ versao + 1.
;(function () {
  const aba = a => ({ abrir: '#tab-' + a, janela: '#aba-' + a })
  const N_PT = { abrir: '[onclick="abrirPonto(null)"]', janela: '#p-codigo', fechar: '#modal-ponto .modal-close' }
  const N_ES = { abrir: '[onclick="abrirEstacao()"]', janela: '#f-codigo', fechar: '#rhe-modal .modal-close' }
  const N_IM = { abrir: '[onclick="abrirImportacao()"]', janela: '#f-imp-estacao', fechar: '#rhe-modal .modal-close' }
  const NAO_SALVA = 'O guia não salva por você. Para desistir, feche no X.'

  SigucAjuda.registrar({ telas: {
    'agua-mapa': {
      titulo: 'Mapa da Água', escopo: 'agua-mesa',
      resumo: 'A qualidade da água em cada ponto de coleta, campanha por campanha.',
      partes: [
        { titulo: 'Campanhas', alvo: '.amapa-tl-card', texto: 'Arraste a barra ou use as setas para mudar de campanha. O mapa abre na mais recente.' },
        { titulo: 'Cor do ponto', alvo: '#amapa-legenda', texto: 'O **miolo** é a faixa do IQA. A **borda** diz se respeita os limites do CONAMA. São leituras diferentes: um rio pode ter IQA bom e passar do limite em um item.' },
        { titulo: 'Ponto vazado', texto: 'Não houve coleta ali naquela campanha. O ponto continua existindo.' },
      ],
      palavras: ['iqa', 'conama', 'campanha', 'quarentena'],
      guias: [
        { slug: 'mapa-das-coletas', titulo: 'Ver como um rio mudou', icone: 'map', versao: 2, soMostrar: true, passos: [
          { titulo: 'Escolha a campanha', alvo: '#amapa-tl-slider', texto: 'Cada parada é uma campanha. Volte no tempo e veja as cores mudarem.' },
          { titulo: 'Clique num ponto', alvo: '#amapa', texto: 'Abre ao lado o IQA, os limites e as coletas anteriores daquele ponto.' },
          { titulo: 'Compare', texto: 'Na lista de coletas anteriores, clique numa delas. O mapa vai para aquela campanha.' },
        ] },
      ],
    },

    'agua-pontos': {
      titulo: 'Pontos e Laboratórios', escopo: 'agua-mesa',
      resumo: 'Os cadastros que o resto da Qualidade da Água usa: pontos, laboratórios, sondas e etiquetas.',
      partes: [
        { titulo: 'Pontos de coleta', alvo: '#aba-pontos', dentro: aba('pontos'), texto: 'A **classe** do rio define quais limites do CONAMA valem ali. Ponto novo só aparece no app depois que o coletor atualizar os dados no aparelho.' },
        { titulo: 'Laboratórios', alvo: '#aba-labs', dentro: aba('labs'), texto: 'Quem analisa as amostras. Cada laudo diz de qual laboratório veio.' },
        { titulo: 'Equipamentos', alvo: '#aba-equip', dentro: aba('equip'), texto: 'As sondas usadas em campo. A sonda ativa aparece para escolher no app.' },
        { titulo: 'Gabaritos de laudo', alvo: '#aba-templates', dentro: aba('templates'), texto: 'Ensinam o SIGUC a achar cada valor no PDF de um laboratório. É trabalho técnico: só mexa se o laboratório mudou o formato do laudo.' },
        { titulo: 'Capacitação', alvo: '#aba-capacitacao', dentro: aba('capacitacao'), texto: 'Quem já concluiu os guias da Água. É só histórico: não libera nem bloqueia nada.' },
      ],
      palavras: ['enquadramento', 'gabarito', 'campanha'],
      guias: [
        { slug: 'cadastros-agua', titulo: 'Cadastrar um ponto de coleta', icone: 'pin', versao: 2, modulo: 'agua', nivel: 'editar', requer: '[onclick="abrirPonto(null)"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[onclick="abrirPonto(null)"]', dentro: aba('pontos'), acao: 'clique', texto: 'Veja antes se o ponto já não está na lista.', faca: 'clique em **Novo Ponto**.' },
          { titulo: 'Código ANA', alvo: '#p-codigo', dentro: N_PT, acao: 'escrever', texto: 'O número do ponto na Agência Nacional de Águas.', faca: 'escreva o código.' },
          { titulo: 'Nome', alvo: '#p-nome', dentro: N_PT, acao: 'escrever', texto: 'O nome que a equipe usa.', faca: 'escreva o nome.' },
          { titulo: 'Bacia', alvo: '#p-bacia', dentro: N_PT, texto: 'Se não tiver certeza, deixe em branco. É melhor do que errar.' },
          { titulo: 'Classe', alvo: '#p-classe', dentro: N_PT, texto: 'Define os limites do CONAMA. Confirme com quem responde pela área.' },
          { titulo: 'Lugar', alvo: '#pt-mapa-wrap', dentro: N_PT, texto: 'Marque no mapa ou digite as coordenadas embaixo.' },
          { titulo: 'Agora é com você', alvo: '#btn-salvar-ponto', dentro: N_PT, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
        { slug: 'agua-etiquetas', titulo: 'Imprimir de novo uma etiqueta', icone: 'printer', versao: 1, soMostrar: true, passos: [
          { titulo: 'Quando usar', alvo: '#aba-etiquetas', dentro: aba('etiquetas'), texto: 'Quando a impressora falhou em campo. A coleta já precisa ter chegado ao SIGUC.' },
          { titulo: 'Ache a coleta', alvo: '#etq-busca', dentro: aba('etiquetas'), texto: 'Escreva o código ou o ponto, ou escolha o período, e clique em **Buscar**.' },
          { titulo: 'Gere o PDF', alvo: '#etq-btn-gerar', dentro: aba('etiquetas'), texto: 'Marque as coletas e clique aqui. A etiqueta sai com 40 × 60 mm. Imprima sem reduzir.' },
        ] },
      ],
    },

    'agua-laudos': {
      titulo: 'Lançar Laudos', escopo: 'agua-mesa',
      resumo: 'Passe para o SIGUC os resultados que o laboratório enviou. É daqui que sai o IQA.',
      partes: [
        { titulo: 'Fila', alvo: '#tbody-fila', texto: 'Coletas que já vieram do campo e esperam o laudo.' },
        { titulo: 'Por que está sem IQA?', texto: 'O IQA só é calculado depois que o laudo é lançado. Antes disso, é normal a coleta aparecer sem ele.' },
        { titulo: 'Avisos', texto: 'O SIGUC compara cada valor com o histórico do ponto. Valor impossível não deixa salvar. Valor estranho pede confirmação.' },
      ],
      palavras: ['iqa', 'preservacao', 'gabarito', 'quarentena', 'campanha'],
      guias: [
        { slug: 'lancar-laudo', titulo: 'Lançar um laudo', icone: 'clipboard', versao: 2, modulo: 'agua', nivel: 'editar', passos: [
          { titulo: 'Ache a coleta', alvo: '#tbody-fila', acao: 'clique', clicavel: '#tbody-fila .btn-primary', texto: 'Filtre pelo nome do ponto ou use **Escanear QR** na etiqueta do frasco.', faca: 'clique em **Lançar laudo** na linha da coleta.' },
          { titulo: 'Escolha o laboratório', alvo: '#lz-laboratorio', texto: 'O que assinou o laudo.' },
          { titulo: 'Anexe o PDF', alvo: '#lz-arquivo', texto: 'O arquivo fica guardado junto com a coleta e não pode ser trocado nem apagado. Se for preciso corrigir, o outro laudo entra como nova versão.' },
          { titulo: 'Deixe o SIGUC ler', alvo: '#lz-parser-area', texto: '**Ler laudo automaticamente** propõe os valores e mostra o pedaço do papel ao lado. Compare um por um: a leitura pode errar.', nota: 'Se a data ou o ponto do laudo não baterem com a coleta, nada é preenchido.' },
          { titulo: 'Confira os números', alvo: '#lz-lab', texto: 'Dá para digitar ou corrigir qualquer valor, com vírgula. Se o laudo traz **<1**, digite assim mesmo: o SIGUC guarda que ficou abaixo do limite.' },
          { titulo: 'Data de recebimento', alvo: '#lz-recebimento', texto: 'O dia em que a amostra chegou ao laboratório. Se demorou demais, aparece um aviso, mas dá para salvar.' },
          { titulo: 'Agora é com você', alvo: '#btn-salvar-laudo', texto: 'Leia os avisos e clique em **Salvar laudo**.', nota: NAO_SALVA },
        ] },
        { slug: 'caminho-do-dado', titulo: 'O caminho de uma coleta', icone: 'list', versao: 2, soMostrar: true, passos: [
          { titulo: 'Campo', texto: 'O técnico registra a coleta no app e cola a etiqueta no frasco.' },
          { titulo: 'Laboratório', texto: 'Analisa a amostra e envia o laudo em PDF.' },
          { titulo: 'Lançar Laudos', alvo: '#tbody-fila', texto: 'A mesa passa os resultados para o SIGUC. O IQA é calculado sozinho.' },
          { titulo: 'Conferência', texto: 'Se algum valor pareceu errado, a coleta espera alguém conferir com o laudo na mão.' },
          { titulo: 'Relatórios e Mapa', texto: 'O resultado aparece aqui dentro e no painel aberto ao público.' },
        ] },
      ],
    },

    'agua-conferencia': {
      titulo: 'Conferência', escopo: 'agua-mesa',
      resumo: 'Coletas com algum dado duvidoso, esperando alguém conferir com o laudo na mão.',
      partes: [
        { titulo: 'O que é quarentena', texto: 'Não é lixo nem culpa de ninguém: é um valor que o SIGUC não conseguiu dar como certo. A coleta continua nos relatórios, marcada como preliminar.' },
        { titulo: 'Filtros', alvo: '#ag-filtros-attr', texto: 'Filtre por ano, bacia, rio, ponto ou tipo de problema. Eles somam com a busca.' },
        { titulo: 'Lista', alvo: '#tbody-ag', texto: 'Cada linha traz o motivo da dúvida.' },
      ],
      palavras: ['quarentena', 'campanha', 'iqa'],
      guias: [
        { slug: 'conferir-quarentena', titulo: 'Conferir uma coleta', icone: 'search', versao: 2, modulo: 'agua', nivel: 'editar', passos: [
          { titulo: 'Abra a coleta', alvo: '#tbody-ag', acao: 'clique', clicavel: '#tbody-ag .btn', texto: 'Dica: filtre pelo tipo de problema e resolva os parecidos juntos.', faca: 'clique em **Conferir** numa linha.' },
          { titulo: 'Leia o motivo', alvo: '#ag-motivo', texto: 'Diz qual valor levantou a dúvida.' },
          { titulo: 'Compare com o laudo', alvo: '#ag-lab', texto: 'Confira cada número com o papel e corrija o que estiver errado. Se o laudo estiver anexado, há um botão para abrir.' },
          { titulo: 'Escreva o que achou', alvo: '#ag-observacoes', texto: 'Por exemplo: conferido com o laudo, valor confere.' },
          { titulo: 'Tem certeza?', alvo: '#btn-promover', texto: '**Promover a completo** diz que o dado foi conferido e vale.' },
          { titulo: 'Ainda em dúvida?', alvo: '#btn-manter', texto: '**Manter em quarentena** guarda o que você já fez. É melhor do que aprovar no escuro.', nota: NAO_SALVA },
        ] },
      ],
    },

    'agua-relatorios': {
      titulo: 'Relatórios da Água', escopo: 'agua-mesa',
      resumo: 'A qualidade dos rios em números, gráficos e mapa, pronta para virar relatório.',
      partes: [
        { titulo: 'Recorte', alvo: '#rl-bacia', texto: 'A tela abre com o Acre todo. Escolha uma bacia aqui ou use **Filtros** para rio, campanha e faixa.' },
        { titulo: 'IQA médio', texto: 'Aparece só como número. A faixa (Boa, Regular…) vale para uma coleta, não para uma média.' },
        { titulo: 'Avaliação parcial', texto: 'Nada passou do limite, mas faltou medir algum dos seis itens. Fica fora do percentual de conformes.' },
        { titulo: 'Sem limites cadastrados', texto: 'Não quer dizer que está dentro da lei: quer dizer que não há com o que comparar.' },
        { titulo: 'Mapa', alvo: '#rl-mapa', texto: 'Clique num ponto para ver a coleta mais recente e baixar a ficha dela.' },
        { titulo: 'Painel público', texto: 'Há uma versão sem login para o site da SEMA. Ela não mostra quem coletou, fotos nem laudos.' },
      ],
      palavras: ['iqa', 'conama', 'campanha', 'quarentena', 'enquadramento'],
      guias: [
        { slug: 'ler-o-painel', titulo: 'Montar e baixar um relatório', icone: 'bar-chart', versao: 2, soMostrar: true, passos: [
          { titulo: 'Escolha a bacia', alvo: '#rl-bacia', texto: 'Para o estado inteiro, deixe como está.' },
          { titulo: 'Filtre', alvo: '#rl-btn-filtros', texto: 'Abra **Filtros** para escolher campanhas, rio ou faixa. O número no botão diz quantos filtros estão ligados.' },
          { titulo: 'Leia', alvo: '#rl-conteudo', texto: 'Se houver coletas em conferência, diga isso no relatório: elas ainda podem mudar.' },
          { titulo: 'Baixe', alvo: '#rl-btn-export', texto: '**PDF** para o processo, **PPTX** para apresentar, **Excel** para trabalhar os números. O arquivo leva os filtros que você escolheu.' },
        ] },
      ],
    },

    'rh-bacias': {
      titulo: 'Painel das Bacias', escopo: 'bacias-mesa',
      resumo: 'Compare as bacias do Acre: pontos, coletas e qualidade da água de cada uma.',
      partes: [
        { titulo: 'De onde vem a divisão', texto: 'Do cadastro de cada ponto de coleta. O SIGUC ainda não tem o contorno oficial das bacias, por isso o mapa mostra pontos.' },
        { titulo: 'Mapa', alvo: '#rhb-mapa', texto: 'Os pontos de coleta. Ao escolher uma bacia, ficam só os dela.' },
        { titulo: 'Cartões e tabela', alvo: '#rhb-conteudo', texto: 'Um cartão por bacia. **Conforme** é a parte das coletas com os seis itens medidos e dentro dos limites do CONAMA.' },
      ],
      palavras: ['iqa', 'conama', 'campanha', 'quarentena'],
      guias: [
        { slug: 'bacias-comparar', titulo: 'Comparar as bacias', icone: 'bar-chart', versao: 1, soMostrar: true, passos: [
          { titulo: 'Veja quantas coletas há', alvo: '#rhb-conteudo', texto: 'Comece por aqui: bacia com poucas coletas tem média menos confiável.' },
          { titulo: 'Destaque uma bacia', texto: 'Clique no cartão. O mapa mostra só os pontos dela, e as outras continuam na tabela.' },
          { titulo: 'Entenda o número', alvo: '[onclick="alternarExplicacaoIqa()"]', texto: 'Este botão explica como o IQA é calculado.' },
        ] },
      ],
    },

    'rh-estacoes': {
      titulo: 'Plataformas de Coleta', escopo: 'bacias-mesa',
      resumo: 'O nível dos rios e a chuva medidos pelas estações.',
      partes: [
        { titulo: 'Situação', alvo: '#rhe-kpis', texto: 'Quantas estações há e quantas passaram de uma cota.' },
        { titulo: 'Sem cota cadastrada', texto: 'Não quer dizer que está normal: falta cadastrar as cotas da estação para poder avisar.' },
        { titulo: 'Relatório diário', alvo: '#rhe-diario', texto: 'Quanto cada rio subiu ou desceu no dia escolhido, e a chuva.' },
        { titulo: 'Estações', alvo: '#rhe-lista', texto: 'Clique numa linha para ver o gráfico de nível e chuva.' },
      ],
      palavras: ['cota', 'telemetrica'],
      guias: [
        { slug: 'rio-do-dia', titulo: 'Ver a situação dos rios num dia', icone: 'droplet', versao: 1, soMostrar: true, passos: [
          { titulo: 'Escolha o dia', alvo: '#rhe-data', texto: 'A tela abre no dia de hoje.' },
          { titulo: 'Leia por rio', alvo: '#rhe-diario', texto: 'Procure primeiro quem está em alerta ou subindo rápido.' },
          { titulo: 'Baixe', alvo: '#rhe-btn-export', texto: 'O relatório do dia sai em PDF ou planilha.' },
        ] },
        { slug: 'estacao-nova', titulo: 'Cadastrar uma estação', icone: 'plus', versao: 1, modulo: 'bacias', nivel: 'editar', requer: '[onclick="abrirEstacao()"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[onclick="abrirEstacao()"]', acao: 'clique', texto: 'Veja antes se ela já não está na lista.', faca: 'clique em **Nova estação**.' },
          { titulo: 'Nome', alvo: '#f-nome', dentro: N_ES, acao: 'escrever', texto: 'Cidade e referência, por exemplo, **Rio Branco — Ponte Metálica**.', faca: 'escreva o nome.' },
          { titulo: 'Rio', alvo: '#f-rio', dentro: N_ES, texto: 'O relatório diário junta as estações pelo nome do rio. Escreva igual às outras.' },
          { titulo: 'Cotas', alvo: '#f-atencao', dentro: N_ES, texto: 'Atenção, alerta e inundação, em **centímetros**. Use o valor oficial. Sem ele, deixe em branco.' },
          { titulo: 'Agora é com você', alvo: '#rhe-modal .modal-footer .btn-primary', dentro: N_ES, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
        { slug: 'leituras-importar', titulo: 'Importar leituras de uma planilha', icone: 'upload', versao: 1, modulo: 'bacias', nivel: 'editar', requer: '[onclick="abrirImportacao()"]', passos: [
          { titulo: 'Prepare o arquivo', texto: 'Salve em CSV, com uma linha por leitura e o nome das colunas na primeira linha. A própria janela mostra os nomes aceitos.' },
          { titulo: 'Abra a importação', alvo: '[onclick="abrirImportacao()"]', acao: 'clique', texto: 'A estação já precisa estar cadastrada.', faca: 'clique em **Importar leituras**.' },
          { titulo: 'Estação', alvo: '#f-imp-estacao', dentro: N_IM, texto: 'Confira bem: todas as leituras do arquivo vão para ela.' },
          { titulo: 'Arquivo', alvo: '#f-imp-arquivo', dentro: N_IM, texto: 'Escolha o CSV.' },
          { titulo: 'Agora é com você', alvo: '#rhe-modal .modal-footer .btn-primary', dentro: N_IM, texto: 'Clique em **Importar**. Depois, abra a estação e veja se o gráfico faz sentido.', nota: 'O guia não importa por você.' },
        ] },
      ],
    },

    'rh-boletim': {
      titulo: 'Boletim do Tempo', escopo: 'bacias-mesa',
      resumo: 'Monte e publique o boletim do tempo e o relatório hidrometeorológico.',
      partes: [
        { titulo: 'Edições', alvo: '#rhb-lista', texto: 'Rascunhos e edições publicadas, da mais nova para a mais antiga.' },
        { titulo: 'O que já vem pronto', texto: 'Nível dos rios, chuva, focos de calor e qualidade do ar entram sozinhos, pelo dia escolhido.' },
        { titulo: 'Publicado não muda', texto: 'Depois de publicar, a edição não pode mais ser alterada.' },
      ],
      palavras: ['cota', 'foco'],
      guias: [
        { slug: 'boletim-fazer', titulo: 'Fazer uma edição', icone: 'file-text', versao: 1, modulo: 'bacias', nivel: 'editar', requer: '[onclick="alternarNovo()"]', passos: [
          { titulo: 'Comece', alvo: '[onclick="alternarNovo()"]', acao: 'clique', texto: 'Se já houver um rascunho do dia na lista, continue nele.', faca: 'clique em **Nova edição**.' },
          { titulo: 'Escolha o tipo', texto: '**Boletim do Tempo** ou **Relatório Hidrometeorológico**. Clique em um deles para abrir a edição.' },
          { titulo: 'Data', alvo: '#f-data', texto: 'Os dados automáticos seguem esta data.' },
          { titulo: 'Preencha a previsão', texto: 'Uma linha por cidade. **Copiar da edição anterior** poupa trabalho, mas confira tudo antes de publicar.' },
          { titulo: 'Avisos', alvo: '#f-aviso', texto: 'O botão embaixo busca os avisos do INMET que estão valendo.' },
          { titulo: 'Agora é com você', texto: 'Salve o rascunho, confira em **Exportar PDF** e só então clique em **Publicar**.', nota: 'O guia não publica por você.' },
        ] },
      ],
    },

    'ar-qualidade': {
      titulo: 'Qualidade do Ar', escopo: 'ar-mesa',
      resumo: 'A fumaça e a poeira no ar, medidas por sensores no Acre, de hora em hora.',
      partes: [
        { titulo: 'Números do alto', alvo: '#arq-kpis', texto: 'O resumo dos sensores que estão enviando dados.' },
        { titulo: 'Referência', texto: 'A Organização Mundial da Saúde recomenda até 15 µg/m³ na média do dia.' },
        { titulo: 'Por que não diz bom ou ruim?', texto: 'Porque as faixas oficiais ainda não foram conferidas. O SIGUC mostra o número do sensor, sem correção.' },
        { titulo: 'Sensores', alvo: '#arq-lista', texto: 'Clique numa linha para ver os últimos 30 dias.' },
      ],
      palavras: ['pm25'],
      guias: [
        { slug: 'ar-ver', titulo: 'Ver o ar de um município', icone: 'eye', versao: 1, soMostrar: true, passos: [
          { titulo: 'Ache no mapa', alvo: '#arq-mapa', texto: 'Cada ponto é um sensor.' },
          { titulo: 'Abra o histórico', alvo: '#arq-lista', texto: 'Clique no sensor para ver o gráfico de 30 dias. Uma hora alta sozinha pode ser fumaça perto do aparelho.' },
          { titulo: 'Leve os dados', texto: 'Na janela do sensor, **Baixar planilha** traz os valores.' },
        ] },
      ],
    },
  } })
})()
