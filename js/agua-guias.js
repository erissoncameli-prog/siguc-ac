// ── Qualidade da Água — conteúdo dos guias do app de campo ─────
// DADOS PUROS. O motor (js/guia-app.js) desenha; este arquivo só diz
// o que ensinar. Conteúdo no código de propósito: precisa abrir
// offline no primeiro dia, em aparelho que nunca sincronizou.
//
// Campo `alvo`: seletor do elemento real. Quando o guia é lido em
// Configurações, o alvo está escondido e o passo vira cartão de texto;
// lido dentro da tela certa, vira destaque sobre o elemento. É o mesmo
// conteúdo nos dois casos — nunca duas versões.
//
// Ao mudar um texto de forma relevante, subir a `versao` do guia: quem
// já concluiu volta a vê-lo como pendente (o histórico no banco fica).

const AGUA_GUIAS = {
  escopo: 'agua-app',
  titulo: 'Ajuda e treinamento',

  guias: [
    {
      slug: 'primeiros-passos', titulo: 'Primeiros passos', icone: 'help', versao: 1,
      resumo: 'Como entrar, o PIN de campo e o que funciona sem internet.',
      passos: [
        { titulo: 'Bem-vindo ao app de campo', icone: 'leaf',
          texto: 'Este app registra a coleta de amostras de água para o cálculo do IQA. Ele foi feito para funcionar **sem internet**: você coleta o dia inteiro offline e ele envia sozinho quando houver sinal.' },
        { titulo: 'Duas credenciais, papéis diferentes', icone: 'key',
          texto: 'Você entra **uma vez** com e-mail e senha, os mesmos do sistema no computador. Depois disso, o app pede só um **PIN de 4 dígitos**.',
          lista: ['O PIN é deste aparelho — não é senha do sistema e ninguém o recupera por e-mail.',
                  'Trocar o PIN: Perfil › Alterar PIN de campo.',
                  'Sair ou trocar de conta não apaga as coletas que ainda não foram enviadas.'],
          nota: 'Depois de alguns PINs errados o app pede para esperar. Se esquecer, toque em **Esqueci o PIN** e entre com e-mail e senha; as coletas da fila continuam guardadas.' },
        { titulo: 'O que cada aba faz', icone: 'home',
          texto: 'A barra de baixo tem quatro abas.',
          lista: ['**Campanha**: quantos pontos já foram coletados, qual está mais perto e o botão para coletar.',
                  '**Histórico**: o IQA de campanhas passadas por ponto e as suas coletas.',
                  '**Envio**: o que espera sinal, o que precisa de você e o que já chegou.',
                  '**Perfil**: etiquetas, treinamento, PIN e privacidade.'],
          alvo: '#pill-nav' },
        { titulo: 'O ponto mais perto', icone: 'navigation',
          texto: 'Toque em **Ver o ponto mais perto de mim** uma vez, e o botão azul passa a dizer onde coletar: "Coletar em Xapuri, você está a 40 m do ponto". Essa posição fica só no aparelho, não é gravada nem enviada.',
          alvo: '#btn-nova-coleta', tela: 'tela-home' },
        { titulo: 'Sem sinal', icone: 'clock',
          texto: 'Ao lado da sua foto o app diz se há sinal. **Sem sinal não impede nada**: a coleta fica no aparelho e vai sozinha assim que houver rede.',
          alvo: '#conn-chip', tela: 'tela-home' }
      ]
    },

    {
      slug: 'antes-de-ir-a-campo', titulo: 'Antes de ir a campo', icone: 'clipboard', versao: 1,
      resumo: 'A preparação que evita descobrir problema no meio do rio.',
      passos: [
        { titulo: 'Três coisas, ainda com internet', icone: 'check',
          texto: 'Faça isso **antes de sair**, enquanto ainda há sinal. Nenhuma delas é possível no meio do campo.',
          lista: ['Atualizar os pontos e as faixas.',
                  'Reservar códigos de etiqueta.',
                  'Conferir o espaço do aparelho.'],
          nota: 'O cartão no fim da tela Campanha diz se está tudo pronto e de quando são os dados.' },
        { titulo: 'Atualizar os pontos', icone: 'pin',
          texto: 'A lista de pontos que aparece no formulário é uma **cópia guardada no aparelho**. O app atualiza sozinho quando abre com internet; este botão força na hora.',
          alvo: '#btn-atualizar-pontos', tela: 'tela-config' },
        { titulo: 'Reservar códigos de etiqueta', icone: 'hash',
          texto: 'O código da amostra (COL-2026-0001) é gerado pelo servidor. Para conseguir **imprimir a etiqueta offline**, o app precisa ter códigos reservados de antemão.',
          lista: ['Sem código reservado, a etiqueta só sai depois do envio.',
                  'Reserve com folga: 20 códigos cobrem uma campanha típica.',
                  'Código reservado e não usado não é reciclado — some da numeração, e isso é normal e auditável.'],
          alvo: '#btn-reservar-codigos', tela: 'tela-config' },
        { titulo: 'Espaço no aparelho', icone: 'download',
          texto: 'Cada coleta com foto ocupa espaço até ser enviada. A barra mostra quanto já foi usado. Se estiver perto do limite, envie antes de sair.',
          alvo: '#quota-fill', tela: 'tela-config' }
      ]
    },

    {
      slug: 'fazer-uma-coleta', titulo: 'Fazer uma coleta', icone: 'leaf', versao: 2,
      resumo: 'As quatro etapas: Local, Medir, Amostra e Conferir.',
      passos: [
        { titulo: 'Quatro etapas', icone: 'list',
          texto: 'A coleta tem quatro etapas: **Local, Medir, Amostra e Conferir**. Continuar leva à próxima, e tocar no nome de uma etapa vai direto para ela. Nada trava: dá para ir e voltar.',
          alvo: '#et-passos', tela: 'tela-form' },
        { titulo: 'Local: o ponto', icone: 'pin',
          texto: 'Confira o ponto de coleta. Ele define os limites do CONAMA que valem ali e o histórico com que suas leituras serão comparadas. O app já lê o GPS e diz a que distância você está.',
          alvo: '#f-ponto', tela: 'tela-form#local' },
        { titulo: 'Local: data e hora', icone: 'clock',
          texto: 'Já vêm com o momento atual. Corrija se estiver lançando uma coleta feita antes. A data entra no prazo de preservação da amostra e diz a campanha.',
          alvo: '#f-data', tela: 'tela-form#local' },
        { titulo: 'Medir', icone: 'sliders',
          texto: 'Aqui entra só o que se mede **na hora, com a sonda**. Ao lado de cada nome está o que costuma dar naquele ponto, nesta época do ano.',
          lista: ['O resto (DBO, coliformes, fósforo, nitrogênio) vem do laudo e é lançado na mesa.',
                  'Vírgula ou ponto, tanto faz.',
                  'Fora do usual, o campo fica amarelo: confira na sonda.'],
          alvo: '#f-medidas', tela: 'tela-form#medir' },
        { titulo: 'Amostra e foto', icone: 'camera',
          texto: 'A foto mostra como estava o rio no dia: cor, nível, espuma, lixo. Data, hora e coordenada entram sozinhas como **marca d\'água**.',
          alvo: '#btn-abrir-camera', tela: 'tela-form#amostra' },
        { titulo: 'Conferir', icone: 'check',
          texto: 'A última etapa mostra tudo o que vai. O que falta aparece em amarelo, e tocar na linha leva ao lugar certo.',
          alvo: '#et-resumo', tela: 'tela-form#conferir' },
        { titulo: 'Faltou foto ou medição?', icone: 'help',
          texto: 'Ao salvar, o app pergunta o motivo, em um toque: chuva, sonda com problema, e assim por diante. **Isso não impede salvar.** Quem cuida dos laudos deixa de adivinhar o que houve.' },
        { titulo: 'Salvar', icone: 'check',
          texto: 'A coleta fica gravada no aparelho e vai para o envio. **Funciona sem internet.**',
          alvo: '#btn-salvar', tela: 'tela-form#conferir',
          nota: 'Se houver código reservado, o app oferece imprimir a etiqueta do frasco logo depois.' },
        { titulo: 'Pode parar no meio', icone: 'clock',
          texto: 'Se sair da tela, atender uma ligação ou fechar o app, a coleta fica guardada. Na tela Campanha, o botão vira **Continuar coleta**.' }
      ]
    },

    {
      slug: 'gps-e-foto', titulo: 'GPS e localização', icone: 'map', versao: 1,
      resumo: 'Como o app usa o GPS e o que fazer quando avisa divergência.',
      passos: [
        { titulo: 'Uma posição por coleta', icone: 'pin',
          texto: 'O app **não fica rastreando** você. Ele lê o GPS enquanto a coleta do dia está aberta e guarda uma posição, junto com ela. Coleta lançada em outro dia vai sem localização.',
          alvo: '#form-gps-card', tela: 'tela-form#local' },
        { titulo: 'Para que serve', icone: 'shield',
          texto: 'A posição comprova que a amostra foi tirada no ponto certo. É conferência da coleta, não acompanhamento de pessoa. Na tela Campanha, a posição serve só para dizer o ponto mais perto e não é guardada.' },
        { titulo: 'Quando aparece "divergência"', icone: 'help',
          texto: 'Se você estiver a mais de 150 m do ponto cadastrado, o app avisa e, ao salvar, pergunta se é aquele ponto mesmo. **É aviso, não erro — e não impede salvar.**',
          lista: ['Confira se escolheu o ponto certo na lista.',
                  'Se o ponto está certo e o acesso mudou (margem, ponte, cheia), salve assim mesmo e escreva o motivo nas Observações.',
                  'GPS sem céu aberto erra bastante: mata fechada, dentro do carro ou sob ponte.'] },
        { titulo: 'Se o GPS falhar', icone: 'x',
          texto: 'Sem sinal de satélite, a coleta é salva do mesmo jeito, e o motivo vai junto sozinho. **Nada no app pode impedir o trabalho de campo.**' }
      ]
    },

    {
      slug: 'alertas-valor-atipico', titulo: 'Alertas de valor atípico', icone: 'bell', versao: 1,
      resumo: 'O que significa o campo amarelo na etapa Medir.',
      passos: [
        { titulo: 'O que o app está comparando', icone: 'sliders',
          texto: 'Enquanto você digita, o app compara cada valor com o **histórico daquele mesmo ponto**, na mesma época do ano (cheia ou seca), e com os outros parâmetros da própria amostra.' },
        { titulo: 'A mensagem diz a base usada', icone: 'help',
          texto: 'O aviso diz de onde veio a comparação: "Acima do usual (histórico deste ponto nesta época do ano, n=31)". O n é o número de coletas. Se houver pouca série no ponto, o app diz que usou o rio inteiro ou a série toda.',
          alvo: '#f-medidas', tela: 'tela-form#medir' },
        { titulo: 'Alerta não é proibição', icone: 'check',
          texto: 'No app **nenhum alerta bloqueia o salvamento**, nem valor fisicamente impossível. O aviso pede que você **reconfira a leitura na sonda** — não que apague o número.',
          lista: ['Releu e o valor é esse mesmo? Salve e registre nas Observações.',
                  'Errou de campo ou de vírgula? Corrija antes de salvar.',
                  'Sonda descalibrada ou com bolha? Anote na observação — o laboratório e a conferência precisam saber.'] },
        { titulo: 'Fora do limite do CONAMA é outra coisa', icone: 'shield',
          texto: 'Violação de limite legal **não é alerta de digitação**: pode ser um resultado verdadeiro e grave (turbidez alta em cheia, por exemplo). Ela aparece em bloco separado e nunca deve ser "corrigida" para caber no limite.' }
      ]
    },

    {
      slug: 'etiqueta-e-codigo', titulo: 'Etiqueta e código da amostra', icone: 'hash', versao: 1,
      resumo: 'A regra mais confundida do módulo — quando deixar em branco.',
      passos: [
        { titulo: 'Deixe em branco (o caso normal)', icone: 'hash',
          texto: 'O campo "Código do frasco" deve ficar **vazio** na maioria das vezes. O sistema gera um código único (COL-2026-0001), e é ele que vai na etiqueta do frasco e no laudo do laboratório.',
          alvo: '#f-codigo-amostra', tela: 'tela-form#amostra' },
        { titulo: 'Quando preencher', icone: 'edit',
          texto: 'Preencha **só** se o frasco já vier com etiqueta própria (numeração do laboratório ou de outro programa). Nesse caso o app não oferece imprimir etiqueta — não faz sentido colar a nossa por cima de outra.' },
        { titulo: 'Imprimir a etiqueta', icone: 'printer',
          texto: 'Depois de salvar, o app oferece a etiqueta do frasco: código, ponto, rio, coordenada cadastrada, data da coleta e um QR com o código.',
          lista: ['Precisa haver **código reservado** — reserve em Perfil antes de ir a campo.',
                  'Dá para reimprimir a qualquer momento pelo cartão da coleta, na aba Envio.',
                  'Sem código reservado, a etiqueta só fica disponível depois do envio.'] },
        { titulo: 'Por que o código não pode ser provisório', icone: 'shield',
          texto: 'O código escrito no frasco é o mesmo que volta no laudo do laboratório, meses depois. Se fosse provisório, alguém teria de reconciliar frasco físico com registro — é exatamente o erro que a reserva de códigos evita.' }
      ]
    },

    {
      slug: 'fila-e-sincronizacao', titulo: 'Envio das coletas', icone: 'upload', versao: 2,
      resumo: 'Onde ficam as coletas até chegarem ao sistema, e o que fazer quando uma não é aceita.',
      passos: [
        { titulo: 'Esperar sinal não é erro', icone: 'clock',
          texto: 'Toda coleta salva entra em **Esperando sinal**. Ela está guardada no aparelho e vai sozinha assim que houver rede.',
          alvo: '#fila-resumo', tela: 'tela-fila' },
        { titulo: 'Quando uma precisa de você', icone: 'alert-triangle',
          texto: 'Se o sistema não aceitar uma coleta, ela sobe para **Precisam de você**, com o motivo escrito e o botão que resolve: **Trocar código**, por exemplo, abre direto no código do frasco.',
          alvo: '#fila-lista', tela: 'tela-fila' },
        { titulo: 'Errou? Corrija', icone: 'edit',
          texto: 'Enquanto a coleta não foi enviada, **Corrigir** abre tudo preenchido, inclusive a foto. Ela volta para o envio quando você salvar.',
          nota: '"Descartar" apaga a coleta deste aparelho e não dá para recuperar.' },
        { titulo: 'Enviar agora', icone: 'upload',
          texto: 'O envio é automático. O botão serve para forçar na hora, quando você chega ao sinal e quer ter certeza antes de guardar o aparelho.',
          tela: 'tela-fila' },
        { titulo: 'Nada se perde', icone: 'shield',
          texto: 'Coleta que não foi enviada **nunca é apagada** pelo app, nem por falta de espaço, nem ao fechar. A enviada fica alguns dias no aparelho e depois some sozinha.',
          nota: '"Apagar as coletas deste aparelho", em Perfil, apaga tudo de propósito. Use só se orientado.' }
      ]
    },

    {
      slug: 'historico-e-iqa', titulo: 'Entender o histórico e o IQA', icone: 'binoculo', versao: 1,
      resumo: 'Como ler o gráfico do ponto e o que significa "em conferência".',
      passos: [
        { titulo: 'O IQA é calculado, nunca digitado', icone: 'sliders',
          texto: 'O Índice de Qualidade da Água sai de nove parâmetros com pesos diferentes, calculado pelo servidor quando o laudo do laboratório chega. Ninguém escolhe a faixa (Ótima, Boa, Regular, Ruim, Péssima) na mão.' },
        { titulo: 'A linha do ponto', icone: 'binoculo',
          texto: 'Escolha um ponto no Histórico para ver a evolução do IQA campanha a campanha. É assim que se percebe piora ou melhora do rio ao longo dos anos.',
          alvo: '#h-ponto', tela: 'tela-historico' },
        { titulo: '"Em conferência" não é erro', icone: 'help',
          texto: 'Coleta marcada como em conferência (quarentena) tem algum dado ainda sendo confirmado com o laudo físico pela equipe de mesa. Ela **aparece assim mesmo**, com marca — esconder daria a impressão falsa de que não houve coleta.' },
        { titulo: 'Suas coletas', icone: 'user',
          texto: 'Abaixo do gráfico ficam as coletas que você registrou. Tocar em uma abre a ficha completa, com todos os parâmetros, e permite exportar em PDF (isso exige conexão).' }
      ]
    },

    {
      slug: 'modo-treinamento', titulo: 'Praticar sem risco', icone: 'award', versao: 1,
      resumo: 'O modo treinamento: a coleta inteira, sem nada chegar ao sistema.',
      passos: [
        { titulo: 'Para que serve', icone: 'award',
          texto: 'Em **Perfil › Modo treinamento** o app inteiro entra em ensaio: você preenche o formulário, tira foto, lê o GPS e vê os alertas de valor atípico exatamente como na coleta real — e nada disso chega ao sistema.',
          alvo: '#btn-modo-treino', tela: 'tela-config' },
        { titulo: 'A faixa fica na tela o tempo todo', icone: 'bell',
          texto: 'Enquanto o modo está ligado, uma faixa amarela no topo avisa em todas as telas. É de propósito: nunca pode haver dúvida sobre estar treinando ou coletando de verdade.' },
        { titulo: 'O que NÃO acontece no treino', icone: 'shield',
          texto: 'Três garantias, para praticar sem medo de estragar alguma coisa.',
          lista: ['A coleta **não entra no envio**.',
                  'Nenhum código de etiqueta reservado é gasto: a etiqueta de treino sai com o código "TREINO".',
                  'Nada é gravado no servidor, nem aparece no histórico de ninguém.'] },
        { titulo: 'Ao terminar', icone: 'check',
          texto: 'Desligue o modo pelo botão da faixa ou em Perfil. As coletas de treino são descartadas e a próxima coleta volta a valer de verdade.',
          nota: 'O modo continua ligado se você fechar o app — é estado, não sessão. Confira a faixa antes de começar a coleta do dia.' }
      ]
    }
  ],

  // ── Verbetes do "?" ao lado dos campos ──────────────────────
  // Texto curto, no instante da dúvida. Mesmo dicionário dos guias —
  // nunca um segundo texto sobre o mesmo assunto.
  verbetes: {
    'ponto': { titulo: 'Ponto de coleta', guia: 'fazer-uma-coleta',
      texto: 'A lista vem de uma cópia guardada no aparelho. Ponto novo cadastrado na mesa só aparece depois de abrir o app com internet, ou de **Perfil › Atualizar pontos e faixas**.' },
    'gps': { titulo: 'GPS da coleta', guia: 'gps-e-foto',
      texto: 'O app lê o GPS enquanto a coleta do dia está aberta e guarda uma posição, sem rastrear você. A mais de 150 m do ponto ele avisa, e isso nunca impede salvar.' },
    'equipamento': { titulo: 'Equipamento de leitura', guia: 'fazer-uma-coleta',
      texto: 'A sonda usada na medição. A última escolhida fica como padrão neste aparelho. Registrar qual sonda foi usada permite rastrear leituras suspeitas até o equipamento.' },
    'parametros': { titulo: 'Parâmetros de campo', guia: 'fazer-uma-coleta',
      texto: 'Só o que se mede na hora, com a sonda. DBO, coliformes, fósforo e nitrogênio vêm do laudo do laboratório e são lançados na mesa depois.',
      lista: ['Temperatura em °C', 'OD em mg/L', 'Turbidez em UNT', 'Condutividade em µS/cm'] },
    'codigo-amostra': { titulo: 'Código do frasco', guia: 'etiqueta-e-codigo',
      texto: 'Deixe **em branco**: o sistema gera o código definitivo (COL-2026-0001), que vai na etiqueta e volta no laudo. Preencha só se o frasco já tiver etiqueta própria de outro programa.' },
    'foto': { titulo: 'Foto do ponto', guia: 'fazer-uma-coleta',
      texto: 'Registra a condição visual do rio no dia. Data, hora e coordenada entram como **marca d\'água automática** — não escreva nada na imagem.' },
    'alertas': { titulo: 'Alertas de valor atípico', guia: 'alertas-valor-atipico',
      texto: 'Comparação com o histórico do próprio ponto. Pede **reconferir a leitura na sonda** — nunca apagar o número, e nunca bloqueia o salvamento.' },
    'observacoes': { titulo: 'Observações', guia: 'fazer-uma-coleta',
      texto: 'Onde registrar o que os números não contam: chuva recente, obra a montante, espuma, mortandade de peixe, sonda com comportamento estranho, motivo de estar longe do ponto cadastrado.' }
  }
}

if (typeof window !== 'undefined') window.AGUA_GUIAS = AGUA_GUIAS
