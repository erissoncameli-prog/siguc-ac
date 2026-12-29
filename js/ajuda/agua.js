// Ajuda — Recursos Hídricos e Qualidade Ambiental: Água, Bacias, Plataformas, Boletim e Ar (mesa).
// O app de campo da Água tem os guias dele em js/agua-guias.js. Regras de texto em docs/ajuda/plano.md (§4).
// Os slugs caminho-do-dado, lancar-laudo, conferir-quarentena, cadastros-agua, ler-o-painel e mapa-das-coletas são os do
// catálogo antigo: a aba Capacitação continua reconhecendo quem já concluiu. Mudou o texto de um guia ⇒ versao + 1.
;(function () {
  const P = SigucAjuda.pecas, apt = a => P.aba('apt', a), N_PT = P.nova('aptp', '#pt-codigo_ana')
  const rhe = a => P.aba('rhe', a), N_ES = P.nova('rhee', '#es-nome'), N_IM = { abrir: '[data-rhe="importar"]', janela: '#imp-estacao', fechar: '.imt-janela .modal-close' }
  const N_CP = { abrir: '#cp-editar', janela: '#cp-inicio', fechar: '#modal-camp .modal-close' }
  const N_LT = { abrir: '#lz-btn-lote', janela: '#lt-lab', fechar: '#lote .modal-close' }
  const ficha = tela => ({ abrir: `#${tela}-grupos .imt-abre`, janela: '#fi-dados', fechar: '.imt-fechar' })
  const NAO_SALVA = 'O guia não salva por você. Para desistir, feche no X.'
  const NAO_SALVA_FICHA = 'O guia não salva por você.'

  SigucAjuda.registrar({ telas: {
    'agua-campanha': {
      titulo: 'Campanha', escopo: 'agua-mesa',
      resumo: 'A campanha inteira numa tela, rio por rio: o que já foi coletado, o que está no laboratório e o que falta.',
      partes: [
        { titulo: 'Escolher a campanha', alvo: '#cp-campanha', texto: 'A tela abre na campanha de hoje. São quatro por ano: março, junho, setembro e dezembro.' },
        { titulo: 'Quantos em cada situação', alvo: '#cp-contagem', texto: 'Clique em **no laboratório** ou **em conferência** para ir direto à lista daquela campanha.' },
        { titulo: 'Os rios', alvo: '#cp-rios', texto: 'Cada bolinha é um ponto, da cabeceira para a foz. Vazia: falta coletar. Meia: esperando laudo. Com visto: completa. **Contorno vermelho**: atrasado.' },
        { titulo: 'A mesma época em outros anos', alvo: '#cp-epoca', texto: 'Compara dezembro com dezembro, março com março. O rio na cheia não se compara com o rio na seca.' },
      ],
      palavras: ['campanha', 'iqa', 'conama', 'quarentena'],
      guias: [
        { slug: 'campanha-acompanhar', titulo: 'Ver o que falta na campanha', icone: 'eye', versao: 1, soMostrar: true, passos: [
          { titulo: 'Comece pelos números', alvo: '#cp-contagem', texto: 'Dizem quantos pontos estão em cada situação.' },
          { titulo: 'Procure o vermelho', alvo: '#cp-rios', texto: 'Ponto atrasado é o que passou da data final sem coleta, ou o laudo que não chegou em 30 dias.' },
          { titulo: 'Abra a coleta', alvo: '#cp-rios', texto: 'Clique num ponto já coletado. A ficha mostra os valores, o laudo e o histórico.' },
        ] },
        { slug: 'campanha-datas', titulo: 'Definir as datas e os pontos', icone: 'clock', versao: 1, modulo: 'agua', nivel: 'editar', requer: '#cp-editar', passos: [
          { titulo: 'Abra', alvo: '#cp-editar', acao: 'clique', texto: 'Escolha antes a campanha certa.', faca: 'clique em **Datas e pontos**.' },
          { titulo: 'Quando começa', alvo: '#cp-inicio', dentro: N_CP, texto: 'O primeiro dia de campo. Só entram datas que são desta campanha.' },
          { titulo: 'Quando termina', alvo: '#cp-fim', dentro: N_CP, texto: 'Depois deste dia, o ponto sem coleta aparece como atrasado.' },
          { titulo: 'Quais pontos', alvo: '#cp-pontos', dentro: N_CP, texto: 'Desmarque o ponto que não será visitado. Ele deixa de contar como falta.' },
          { titulo: 'Agora é com você', alvo: '#cp-salvar', dentro: N_CP, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
        { slug: 'coleta-corrigir', titulo: 'Corrigir uma coleta completa', icone: 'edit', versao: 1, modulo: 'agua', nivel: 'editar', soMostrar: true, passos: [
          { titulo: 'Abra a coleta', alvo: '#cp-rios', texto: 'Clique no ponto. Para uma campanha antiga, escolha-a no alto.' },
          { titulo: 'Clique em Corrigir', texto: 'O botão fica embaixo, na ficha. Mude só o que está errado.' },
          { titulo: 'Diga por quê', texto: 'Ao mudar um valor que já estava gravado, o Sigabio pede o motivo. Ele fica no histórico, com o seu nome.' },
          { titulo: 'Na dúvida, devolva', texto: '**Devolver à conferência** tira a coleta de completa até alguém conferir com o laudo.' },
        ] },
      ],
    },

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
        { titulo: 'Pontos', alvo: '#aptp-grupos', dentro: apt('pontos'), texto: 'Separados pelo que falta: **Falta conferir o lugar** quer dizer que ninguém confirmou em campo a posição do ponto. A ficha mostra as últimas coletas.' },
        { titulo: 'Classe do rio', texto: 'A **classe** define quais limites do CONAMA valem no ponto. Hoje o Sigabio tem os limites da Classe 2.' },
        { titulo: 'Laboratórios', alvo: '#aptl-grupos', dentro: apt('labs'), texto: 'Quem analisa as amostras. **Sem gabarito**, o laudo dele é digitado à mão.' },
        { titulo: 'Sondas', alvo: '#apts-grupos', dentro: apt('sondas'), texto: 'Os aparelhos de campo. Só a sonda em uso aparece para escolher no app.' },
        { titulo: 'Chegou do Patrimônio', texto: 'Sonda comprada é cadastrada uma vez, no Patrimônio, e aparece no alto desta tela. Dê o nome que o coletor vai ver no app; o resto vem de lá. Se quebrar, sumir ou for furtado, use **Avisar um problema** na ficha: a baixa é pedida lá.' },
        { titulo: 'Gabaritos', alvo: '#aptg-grupos', dentro: apt('gabaritos'), texto: 'Ensinam o Sigabio a achar cada valor no PDF de um laboratório. A ficha desenha a página com os quadros. É trabalho técnico: só mexa se o laboratório mudou o formato do laudo.' },
        { titulo: 'Capacitação', alvo: '#cap-lista', dentro: apt('capacitacao'), texto: 'Quem já concluiu os guias da Água. É só histórico: não libera nem bloqueia nada.' },
        { titulo: 'Senha e motivo', texto: 'Cadastrar é direto. Para **mudar** o que já existe, o Sigabio pede a senha uma vez por sessão e o motivo, que fica no histórico.' },
      ],
      palavras: ['enquadramento', 'gabarito', 'campanha'],
      guias: [
        { slug: 'cadastros-agua', titulo: 'Cadastrar um ponto de coleta', icone: 'pin', versao: 3, modulo: 'agua', nivel: 'editar', requer: '[data-cad-novo="aptp"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="aptp"]', dentro: apt('pontos'), acao: 'clique', texto: 'Veja antes se o ponto já não está na lista.', faca: 'clique em **Novo ponto**.' },
          { titulo: 'Código ANA', alvo: '#pt-codigo_ana', dentro: N_PT, acao: 'escrever', texto: 'O número do ponto na Agência Nacional de Águas.', faca: 'escreva o código.' },
          { titulo: 'Nome', alvo: '#pt-nome', dentro: N_PT, acao: 'escrever', texto: 'O nome que a equipe usa.', faca: 'escreva o nome.' },
          { titulo: 'Bacia', alvo: '#pt-bacia', dentro: N_PT, texto: 'Se não tiver certeza, deixe em branco. É melhor do que errar.' },
          { titulo: 'Classe', alvo: '#pt-classe_enquadramento', dentro: N_PT, texto: 'Define os limites do CONAMA. Confirme com quem responde pela área.' },
          { titulo: 'Lugar', alvo: '[data-cad-lugar]', dentro: N_PT, texto: 'Clique no mapa ou escreva as coordenadas embaixo. Se o lugar cair fora do Acre, o Sigabio avisa.' },
          { titulo: 'Agora é com você', alvo: P.salvar, dentro: N_PT, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
        { slug: 'agua-lugar-conferido', titulo: 'Registrar que o lugar foi conferido', icone: 'check', versao: 1, modulo: 'agua', nivel: 'editar', soMostrar: true, passos: [
          { titulo: 'Quais faltam', alvo: '#aptp-grupos', dentro: apt('pontos'), texto: 'O grupo **Falta conferir o lugar** traz os pontos cuja posição veio só do papel.' },
          { titulo: 'Quando alguém for ao ponto', alvo: '#aptp-ficha', dentro: P.ficha('aptp'), texto: 'O botão amarelo abre o mapa. Corrija a posição, se precisar, e escreva como foi conferido.' },
          { titulo: 'A anotação antiga fica', texto: 'O que já estava escrito sobre o lugar continua, com a sua anotação embaixo.' },
        ] },
        { slug: 'agua-etiquetas', titulo: 'Imprimir de novo uma etiqueta', icone: 'printer', versao: 2, soMostrar: true, passos: [
          { titulo: 'Quando usar', alvo: '#etq-form', dentro: apt('etiquetas'), texto: 'Quando a impressora falhou em campo. A coleta já precisa ter chegado ao Sigabio.' },
          { titulo: 'Ache a coleta', alvo: '#etq-busca', dentro: apt('etiquetas'), texto: 'Escreva o código ou o ponto, ou escolha o período, e clique em **Buscar**.' },
          { titulo: 'Gere o PDF', alvo: '#etq-btn-gerar', dentro: apt('etiquetas'), texto: 'Marque as coletas e clique aqui. A etiqueta sai com 40 × 60 mm. Imprima sem reduzir.' },
        ] },
      ],
    },

    'agua-laudos': {
      titulo: 'Lançar Laudos', escopo: 'agua-mesa',
      resumo: 'Passe para o Sigabio os resultados que o laboratório enviou. É daqui que sai o IQA.',
      partes: [
        { titulo: 'A fila', alvo: '#lz-grupos', texto: 'Coletas que já vieram do campo e esperam o laudo, separadas pelo tempo de espera. A mais antiga vem primeiro. O botão **Filtros** separa por campanha e por rio.' },
        { titulo: 'A ficha', alvo: '#ficha', texto: 'O papel fica de um lado e os valores do outro. **Tela cheia** dá mais espaço sem perder o que você digitou. Em tela menor, a ficha abre por cima da lista.' },
        { titulo: 'Enviar laudos', alvo: '#lz-btn-lote', texto: 'Para o PDF do laboratório com vários laudos: entra de uma vez e o Sigabio diz de que coleta é cada página.' },
        { titulo: 'Números', alvo: '[data-modo="numeros"]', texto: 'Quantas coletas esperam, há quanto tempo e a situação da série toda.' },
        { titulo: 'Por que está sem IQA?', texto: 'O IQA só é calculado depois que o laudo é lançado. Antes disso, é normal a coleta aparecer sem ele.' },
        { titulo: 'Avisos', texto: 'O Sigabio compara cada valor com o histórico do ponto. Valor impossível não deixa salvar. Valor estranho pede confirmação.' },
        { titulo: 'Senha e motivo', texto: 'A senha é pedida uma vez por sessão. O motivo, só quando você muda um valor que já estava gravado.' },
      ],
      palavras: ['iqa', 'preservacao', 'gabarito', 'quarentena', 'campanha'],
      guias: [
        { slug: 'laudos-lote', titulo: 'Lançar vários laudos de uma vez', icone: 'upload', versao: 1, modulo: 'agua', nivel: 'editar', requer: '#lz-btn-lote', passos: [
          { titulo: 'Abra', alvo: '#lz-btn-lote', acao: 'clique', texto: 'Tenha em mãos o PDF que o laboratório mandou.', faca: 'clique em **Enviar laudos**.' },
          { titulo: 'Laboratório', alvo: '#lt-lab', dentro: N_LT, texto: 'O Sigabio precisa saber de qual é, porque cada um tem o seu modelo de laudo.' },
          { titulo: 'Escolha o PDF', alvo: '#lt-arquivos', dentro: N_LT, texto: 'A leitura leva alguns segundos por página. O Sigabio mostra a data e o lugar que estão no papel e sugere a coleta.' },
          { titulo: 'Confira a lista', alvo: '#lt-lista', dentro: N_LT, texto: 'Se alguma página estiver com a coleta errada, troque. Página sem coleta não é lançada.' },
          { titulo: 'Agora é com você', alvo: '#lt-comecar', dentro: N_LT, texto: 'Os laudos abrem um depois do outro. **Deixar para depois** pula sem gravar nada.', nota: NAO_SALVA },
        ] },
        { slug: 'lancar-laudo', titulo: 'Lançar um laudo', icone: 'clipboard', versao: 4, modulo: 'agua', nivel: 'editar', passos: [
          { titulo: 'Ache a coleta', alvo: '#lz-grupos', acao: 'clique', clicavel: '#lz-grupos .imt-abre', texto: 'Busque pelo nome do ponto ou use **Escanear QR** na etiqueta do frasco.', faca: 'clique na coleta, na lista.' },
          { titulo: 'Escolha o laudo', alvo: '#fi-papel', dentro: ficha('lz'), texto: 'PDF ou foto. O papel fica de um lado e os valores do outro. Precisa de mais espaço? Use **Tela cheia**.' },
          { titulo: 'O laudo é desta coleta?', texto: 'O Sigabio compara a data e o lugar do papel com a coleta. Se não baterem, nada é preenchido.' },
          { titulo: 'Confira cada valor', alvo: '#fi-form', dentro: ficha('lz'), texto: 'Debaixo de cada campo aparece o pedaço do papel. Bateu: aperte **Enter**. Não bateu: corrija. O leitor erra sem avisar, por isso é um por um.', nota: 'Se o laudo traz **<1**, digite assim mesmo.' },
          { titulo: 'Agora é com você', alvo: '#fi-salvar', dentro: ficha('lz'), texto: 'Leia os avisos e clique em **Salvar laudo**. A próxima da lista abre sozinha.', nota: NAO_SALVA_FICHA },
        ] },
        { slug: 'caminho-do-dado', titulo: 'O caminho de uma coleta', icone: 'list', versao: 2, soMostrar: true, passos: [
          { titulo: 'Campo', texto: 'O técnico registra a coleta no app e cola a etiqueta no frasco.' },
          { titulo: 'Laboratório', texto: 'Analisa a amostra e envia o laudo em PDF.' },
          { titulo: 'Lançar Laudos', alvo: '#lz-grupos', texto: 'A mesa passa os resultados para o Sigabio. O IQA é calculado sozinho.' },
          { titulo: 'Conferência', texto: 'Se algum valor pareceu errado, a coleta espera alguém conferir com o laudo na mão.' },
          { titulo: 'Relatórios e Mapa', texto: 'O resultado aparece aqui dentro e no painel aberto ao público.' },
        ] },
      ],
    },

    'agua-conferencia': {
      titulo: 'Conferência', escopo: 'agua-mesa',
      resumo: 'Coletas com algum valor duvidoso, esperando alguém comparar com o laudo.',
      partes: [
        { titulo: 'O que é quarentena', texto: 'Não é lixo nem culpa de ninguém: é um valor que o Sigabio não conseguiu dar como certo. A coleta continua nos relatórios, marcada como preliminar.' },
        { titulo: 'A lista', alvo: '#ag-grupos', texto: 'As coletas vêm separadas por campanha, na ordem da planilha, com o tipo de problema de cada uma.' },
        { titulo: 'Filtros', alvo: '#ag [data-imt="filtros-abrir"]', texto: 'O botão **Filtros** separa por tipo de problema, campanha, ano, bacia, rio, município e ponto. Ali também dá para agrupar por rio ou por quem já tem laudo guardado. Os filtros ficam no endereço: dá para mandar o link para outra pessoa.' },
        { titulo: 'A ficha', alvo: '#ficha', texto: 'O laudo fica de um lado e os valores do outro. **Tela cheia** dá mais espaço sem perder o que você digitou. Em tela menor, a ficha abre por cima da lista.' },
        { titulo: 'Números', alvo: '[data-modo="numeros"]', texto: 'Quantas coletas estão em conferência, há quanto tempo e a situação da série toda.' },
      ],
      palavras: ['quarentena', 'campanha', 'iqa'],
      guias: [
        { slug: 'conferir-quarentena', titulo: 'Conferir uma coleta', icone: 'search', versao: 4, modulo: 'agua', nivel: 'editar', passos: [
          { titulo: 'Abra a coleta', alvo: '#ag-grupos', acao: 'clique', clicavel: '#ag-grupos .imt-abre', texto: 'Dica: pegue os laudos de uma campanha e confira todas as coletas dela de uma vez.', faca: 'clique na coleta, na lista.' },
          { titulo: 'Leia o motivo', alvo: '#fi-dados', dentro: ficha('ag'), texto: 'No alto da ficha está escrito o que levantou a dúvida.' },
          { titulo: 'Compare com o laudo', alvo: '#fi-form', dentro: ficha('ag'), texto: 'Corrija o que estiver errado. Se o laudo não estiver guardado, use **Escolher o laudo**.' },
          { titulo: 'Escreva o que achou', alvo: '#fi-observacoes', dentro: ficha('ag'), texto: 'Por exemplo: conferido com o laudo, valor confere.' },
          { titulo: 'Tem certeza?', alvo: '#fi-salvar', dentro: ficha('ag'), texto: '**Conferida: marcar completa** diz que o dado vale. A próxima da lista abre sozinha.' },
          { titulo: 'Ainda em dúvida?', alvo: '#fi-manter', dentro: ficha('ag'), texto: '**Salvar, ainda em conferência** guarda o que você já fez. É melhor do que aprovar no escuro.', nota: NAO_SALVA_FICHA },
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
        { titulo: 'De onde vem a divisão', texto: 'Do cadastro de cada ponto de coleta. O Sigabio ainda não tem o contorno oficial das bacias, por isso o mapa mostra pontos.' },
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
        { titulo: 'Estações', alvo: '#rhee-grupos', dentro: rhe('estacoes'), texto: 'Quem está acima da cota vem primeiro. **Parou de mandar** quer dizer mais de 36 horas sem leitura: o nível mostrado pode estar velho.' },
        { titulo: 'Sem cota de cheia', texto: 'Não quer dizer que está normal: falta cadastrar as cotas da estação para o Sigabio poder avisar.' },
        { titulo: 'A ficha', alvo: '#rhee-ficha', dentro: P.ficha('rhee'), texto: 'O gráfico dos últimos 30 dias, com a chuva em cima e o nível embaixo, as cotas e o cadastro.' },
        { titulo: 'Rios no dia', alvo: '#rhe-diario', dentro: rhe('dia'), texto: 'Quanto cada rio subiu ou desceu no dia escolhido, e a chuva. Sai em PDF e em planilha.' },
        { titulo: 'Mapa', alvo: '#rhe-mapa-frase', dentro: rhe('mapa'), texto: 'Clique num ponto para abrir a estação. Sem o lugar marcado, ela não aparece aqui.' },
      ],
      palavras: ['cota', 'telemetrica'],
      guias: [
        { slug: 'rio-do-dia', titulo: 'Ver a situação dos rios num dia', icone: 'droplet', versao: 2, soMostrar: true, passos: [
          { titulo: 'Escolha o dia', alvo: '#rhe-data', dentro: rhe('dia'), texto: 'A tela abre no dia de hoje.' },
          { titulo: 'Leia por rio', alvo: '#rhe-diario', dentro: rhe('dia'), texto: 'Procure primeiro quem está em alerta ou subindo rápido. O botão com o nome da estação abre o gráfico dela.' },
          { titulo: 'Baixe', alvo: '#rhe-dia-pdf', dentro: rhe('dia'), texto: 'O relatório do dia sai em PDF ou em planilha.' },
        ] },
        { slug: 'estacao-nova', titulo: 'Cadastrar uma estação', icone: 'plus', versao: 2, modulo: 'bacias', nivel: 'editar', requer: '[data-cad-novo="rhee"]', passos: [
          { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="rhee"]', dentro: rhe('estacoes'), acao: 'clique', texto: 'Veja antes se ela já não está na lista.', faca: 'clique em **Nova estação**.' },
          { titulo: 'Nome', alvo: '#es-nome', dentro: N_ES, acao: 'escrever', texto: 'Cidade e referência, por exemplo, **Rio Branco — Ponte Metálica**.', faca: 'escreva o nome.' },
          { titulo: 'Rio', alvo: '#es-rio', dentro: N_ES, texto: 'O relatório do dia junta as estações pelo nome do rio. Escreva igual às outras.' },
          { titulo: 'Cotas', alvo: '#es-cota_atencao_cm', dentro: N_ES, texto: 'Atenção, alerta e inundação, em **centímetros**. Use o valor oficial. Sem ele, deixe em branco.' },
          { titulo: 'Agora é com você', alvo: P.salvar, dentro: N_ES, texto: 'Confira e clique em **Salvar**.', nota: NAO_SALVA },
        ] },
        { slug: 'leituras-importar', titulo: 'Importar leituras de uma planilha', icone: 'upload', versao: 2, modulo: 'bacias', nivel: 'editar', requer: '[data-rhe="importar"]', passos: [
          { titulo: 'Prepare o arquivo', texto: 'Salve em CSV, com uma linha por leitura e o nome das colunas na primeira linha. A hora do arquivo é lida como hora do Acre.' },
          { titulo: 'Abra a importação', alvo: '[data-rhe="importar"]', dentro: rhe('estacoes'), acao: 'clique', texto: 'A estação já precisa estar cadastrada.', faca: 'clique em **Importar leituras**.' },
          { titulo: 'Arquivo', alvo: '#imp-arquivo', dentro: N_IM, texto: 'Escolha o CSV. O Sigabio lê e mostra um resumo, sem gravar nada ainda.' },
          { titulo: 'Estação', alvo: '#imp-estacao', dentro: N_IM, texto: 'Se o arquivo traz o código da ANA, cada leitura vai para a estação dela. Se não traz, escolha a estação aqui.' },
          { titulo: 'Agora é com você', alvo: P.salvar, dentro: N_IM, texto: 'Confira o período e a faixa do nível no resumo e clique em **Importar**. Repetir o mesmo arquivo não duplica.', nota: 'O guia não importa por você.' },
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
        { titulo: 'Por que não diz bom ou ruim?', texto: 'Porque as faixas oficiais ainda não foram conferidas. O Sigabio mostra o número do sensor, sem correção.' },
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
