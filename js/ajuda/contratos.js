// Ajuda — Contratos. Regras de texto em docs/ajuda/plano.md (§4). Mudou o texto de um guia ⇒ versao + 1.
;(function () {
  const { ficha, nova, salvar: SALVAR } = SigucAjuda.pecas
  const FICHA = ficha('ctr'), NOVO = nova('ctr', '#ctn-numero'), PL = { abrir: '[data-ctr="planilha"]', janela: '#ctp-arq', fechar: '.imt-janela .modal-close' }
  const PN = { abrir: '[data-ctr="portal"]', janela: '#cpo', fechar: '.imt-janela .modal-close' }
  const SI = { abrir: '[data-ctr="sicaf"]', janela: '#cts-arq', fechar: '.imt-janela .modal-close' }
  const NAO_SALVA = 'O guia não salva por você. Para desistir, feche no X.'

  SigucAjuda.registrar({
    palavras: {
      'gestor-contrato': { nome: 'Gestor e fiscal', texto: 'O **fiscal** confere no dia a dia se o que foi contratado chegou. O **gestor** cuida do contrato como um todo: prazo, prorrogação, problemas com a empresa. Os dois são indicados por portaria.' },
      'saldo-contrato': { nome: 'Saldo', texto: 'O que foi contratado menos o que já chegou. Cai sozinho quando o fiscal registra uma entrega.' },
      'termo-aditivo': { nome: 'Termo aditivo', texto: 'O documento que muda o contrato: prazo, quantidade ou valor. Para prorrogar, precisa ser assinado **antes** de o contrato vencer.' },
      'empenho': { nome: 'Empenho', texto: 'A reserva do dinheiro no orçamento para pagar o contrato. Tem 10 números e o ano. É por ele que o Sigabio sabe de que contrato é cada pagamento do SICAF.' },
      'portal-nacional': { nome: 'Portal nacional', texto: 'O **Portal Nacional de Contratações Públicas**, onde a lei manda publicar todo contrato. O Sigabio consulta toda segunda-feira o que a Secretaria publicou. Ele não mostra termo aditivo, gestor, fiscal nem entrega.' },
      'limite-aditivo': { nome: 'Limite do aditivo', texto: 'Pela lei, o contrato pode crescer ou encolher até **25%** do valor inicial. Na reforma, o acréscimo vai a 50%. O período novo de uma prorrogação não entra nessa conta.' },
    },
    telas: {
      'contratos': {
        titulo: 'Contratos', escopo: 'contratos-mesa',
        resumo: 'Todos os contratos da Secretaria, da água mineral às grandes compras: quanto resta, quando vence e quem cuida.',
        partes: [
          { titulo: 'A lista', alvo: '#ctr-grupos', texto: 'Vem primeiro o que pede atenção: vencido, entrega atrasada, problema fora do prazo, saldo acabando, perto de vencer, sem fiscal e mês por conferir.' },
          { titulo: 'A ficha', alvo: '#ctr-ficha', dentro: FICHA, texto: 'O alto diz o que fazer agora. Embaixo, o tempo do contrato e o saldo de cada item.' },
          { titulo: 'Três jeitos de contrato', texto: '**Vai sendo usado**: água, papel, combustível. **Todo mês**: limpeza, internet, aluguel. **Entrega única**: veículo, obra, estudo.' },
          { titulo: 'Mês a mês', texto: 'No contrato de todo mês, o fiscal diz se o serviço foi feito em cada mês que acaba, com o valor a pagar. O Sigabio cobra a partir do mês em que o contrato entrou aqui.' },
          { titulo: 'Recebido e pago', texto: 'O recebido sai das entregas e dos meses conferidos. O pago vem do relatório do **SICAF**, pelo empenho, ou é registrado à mão. Quando falta informação de um dos lados, a ficha diz o que falta em vez de comparar.' },
          { titulo: 'Problemas', texto: 'Atraso, qualidade, pessoal que faltou: fica registrado com a providência e o prazo. Nada se apaga: resolve-se ou anula-se, com motivo.' },
          { titulo: 'Quando o saldo acaba', texto: 'A previsão usa o ritmo desde o início do contrato e aparece depois de 30 dias. Quando ele entrou aqui já em andamento, é preciso dizer quanto já tinha sido usado.' },
          { titulo: 'Os avisos', texto: 'Gestor, fiscal e quem cuida dos contratos recebem no **sino**: 120, 60 e 30 dias antes de vencer, quando o saldo vai acabar antes da hora, quando a entrega atrasa, quando um mês fica sem conferência e quando vence o prazo de um problema.' },
          { titulo: 'Terceirização', texto: 'É o mesmo contrato do **Quadro de pessoal**: mudou a data num lado, muda no outro. Postos, salário e custo ficam só lá.' },
          { titulo: 'Combustível', texto: 'É o mesmo contrato da **Frota**. O uso vem dos abastecimentos validados lá: ninguém registra entrega aqui.' },
          { titulo: 'O que vira bem', texto: 'No item, marque **Vira bem do Patrimônio**. Quando o fiscal registra a entrega, o gestor do patrimônio é avisado e cadastra a ficha com a nota, o fornecedor e quem paga já preenchidos.' },
          { titulo: 'Baixar', texto: 'O relatório sai em PDF ou Excel, de todos os contratos ou só dos que um projeto paga, para a prestação de contas. Cada ficha também se baixa sozinha.' },
          { titulo: 'Quem vê o quê', texto: 'Toda a equipe vê a lista, a vigência e o saldo. Valores, entregas e documentos, só o gestor, o fiscal, o setor do contrato, quem cuida do projeto que paga, quem cuida dos contratos e a chefia.' },
        ],
        palavras: ['gestor-contrato', 'saldo-contrato', 'termo-aditivo', 'limite-aditivo', 'empenho', 'portal-nacional'],
        guias: [
          { slug: 'ctr-entrega', titulo: 'Registrar o que chegou', icone: 'check', versao: 2, soMostrar: true, passos: [
            { titulo: 'Abra o contrato', alvo: '#ctr-grupos', texto: 'Procure pelo nome da empresa ou do que foi comprado. Em **Filtros**, marque **Sou gestor ou fiscal** para ver só os seus.' },
            { titulo: 'Registre', alvo: '#ctr-ficha', dentro: FICHA, texto: 'Clique em **Registrar entrega**. Diga quando chegou e quanto de cada item. Dá para juntar a foto ou a nota fiscal.' },
            { titulo: 'O saldo muda na hora', alvo: '#ctr-ficha .ctr-itens', dentro: FICHA, texto: 'Mais do que resta não entra: se o contrato cresceu, quem cuida dos contratos registra o termo antes.' },
            { titulo: 'Errou?', texto: 'Em **Entregas**, clique em **Anular** e diga por quê. A quantidade volta para o saldo, e a entrega continua na lista, riscada.' },
          ] },
          { slug: 'ctr-mes', titulo: 'Conferir o mês', icone: 'calendar', versao: 1, soMostrar: true, passos: [
            { titulo: 'Abra o contrato', alvo: '#ctr-grupos', texto: 'Os que esperam por você ficam em **Mês por conferir**. O sino também avisa no começo do mês.' },
            { titulo: 'Diga se foi feito', alvo: '#ctr-ficha', dentro: FICHA, texto: 'Em **Mês a mês**, clique em **Conferir**. Escolha se o serviço foi feito por completo, com alguma falta ou não foi feito, e o valor a pagar.' },
            { titulo: 'Se faltou algo', texto: 'Conte o que faltou e desconte do valor. Se a empresa precisa resolver, registre também em **Problemas**, com prazo.' },
            { titulo: 'Errou?', texto: 'Clique em **Corrigir** e diga por quê. A conferência de antes fica guardada.' },
          ] },
          { slug: 'ctr-termo', titulo: 'Prorrogar ou aumentar um contrato', icone: 'edit', versao: 1, requer: '[data-cad-novo="ctr"]', soMostrar: true, passos: [
            { titulo: 'Decida a tempo', alvo: '#ctr-ficha', dentro: FICHA, texto: 'A 120 dias do fim, a ficha pergunta: prorrogar, fazer nova compra ou deixar acabar.' },
            { titulo: 'Os passos', texto: 'Ao escolher prorrogar, aparecem os seis passos que a lei pede. Marque cada um com o número do documento.' },
            { titulo: 'Registre o termo', texto: 'Com o termo assinado, clique em **Registrar termo** e diga o que ele muda: prazo, quantidade, valor ou reajuste. O contrato muda na hora.' },
            { titulo: 'O limite', texto: 'A ficha mostra até onde o contrato pode ir. Passou do limite, o Sigabio pede a justificativa, com o parecer.' },
          ] },
          { slug: 'ctr-sicaf', titulo: 'Trazer os pagamentos do SICAF', icone: 'file-text', versao: 1, requer: '[data-ctr="sicaf"]', soMostrar: true, passos: [
            { titulo: 'Abra a janela', alvo: '[data-ctr="sicaf"]', texto: 'Serve para trazer de uma vez o que foi pago em todos os contratos.' },
            { titulo: 'O relatório', alvo: '.ctp-arq', dentro: SI, texto: 'Emita no SICAF o **Pagamentos de Empenhos**, em PDF, um por fonte de recurso. Ele é lido no seu computador.' },
            { titulo: 'Confira o contrato', texto: 'O que já está ligado entra sozinho. Quando o nome da empresa é parecido, o Sigabio sugere o contrato: confira antes de gravar.' },
            { titulo: 'Pode repetir', texto: 'Ler um relatório mais novo só acrescenta o que mudou. Diárias e quem não tem contrato não são guardados.' },
          ] },
          { slug: 'ctr-novo', titulo: 'Cadastrar um contrato', icone: 'plus', versao: 1, requer: '[data-cad-novo="ctr"]', passos: [
            { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="ctr"]', acao: 'clique', texto: 'O número e a empresa bastam para começar.', faca: 'clique em **Novo contrato**.' },
            { titulo: 'Número e empresa', alvo: '#ctn-numero', dentro: NOVO, acao: 'escrever', texto: 'Como estão no contrato. O mesmo número da mesma empresa não entra duas vezes.', faca: 'escreva o número.' },
            { titulo: 'Como ele funciona', alvo: '#ctn-tipo', dentro: NOVO, texto: 'É o que decide o que a ficha acompanha: o saldo, o vencimento ou o prazo de entrega.' },
            { titulo: 'Início e fim', alvo: '#ctn-fim', dentro: NOVO, texto: 'O fim já com os aditivos. É por ele que saem os avisos.' },
            { titulo: 'Agora é com você', alvo: SALVAR, dentro: NOVO, texto: 'Depois de cadastrar, a ficha mostra o que falta: os itens, o fiscal e quanto já foi usado. ' + NAO_SALVA },
          ] },
          { slug: 'ctr-portal', titulo: 'Trazer do portal nacional', icone: 'building', versao: 1, requer: '[data-ctr="portal"]', soMostrar: true, passos: [
            { titulo: 'Abra a janela', alvo: '[data-ctr="portal"]', texto: 'O número ao lado diz quantos contratos valem no portal e ainda não estão aqui.' },
            { titulo: 'Confira', alvo: '#cpo', dentro: PN, texto: 'O nome é uma sugestão tirada do texto oficial: deixe como a equipe conhece. Veja também como cada contrato funciona.' },
            { titulo: 'O que não interessa', texto: 'Desmarque para decidir depois, ou clique em **Não é para trazer** para ele sair da conta. Dá para voltar atrás no fim da lista.' },
            { titulo: 'Os que já venceram', texto: 'O portal não mostra termo aditivo. Se um deles foi prorrogado, marque e diga até quando vai.' },
            { titulo: 'Depois de trazer', texto: 'A ficha pergunta o que o portal não tem: o fiscal, quem paga e quanto já foi usado.' },
          ] },
          { slug: 'ctr-planilha', titulo: 'Trazer a planilha de contratos', icone: 'upload', versao: 1, requer: '[data-ctr="planilha"]', soMostrar: true, passos: [
            { titulo: 'Abra a janela', alvo: '[data-ctr="planilha"]', texto: 'Serve para trazer de uma vez os contratos que estão valendo.' },
            { titulo: 'O arquivo', alvo: '.ctp-arq', dentro: PL, texto: 'Excel ou CSV, com uma linha por contrato ou uma por item. Se preferir, baixe o modelo.' },
            { titulo: 'Confira', texto: 'Antes de gravar, aparece a lista do que entra. Os que já venceram ficam de fora, a não ser que você peça. Confira o tipo de cada um.' },
            { titulo: 'O que já existe', texto: 'Contrato que já está no cadastro só recebe o que falta. Nada do que alguém corrigiu aqui é trocado.' },
          ] },
        ],
      },
    },
  })
})()
