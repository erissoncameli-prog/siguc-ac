// Ajuda — Contratos. Regras de texto em docs/ajuda/plano.md (§4). Mudou o texto de um guia ⇒ versao + 1.
;(function () {
  const { ficha, nova, salvar: SALVAR } = SigucAjuda.pecas
  const FICHA = ficha('ctr'), NOVO = nova('ctr', '#ctn-numero'), PL = { abrir: '[data-ctr="planilha"]', janela: '#ctp-arq', fechar: '.imt-janela .modal-close' }
  const NAO_SALVA = 'O guia não salva por você. Para desistir, feche no X.'

  SigucAjuda.registrar({
    palavras: {
      'gestor-contrato': { nome: 'Gestor e fiscal', texto: 'O **fiscal** confere no dia a dia se o que foi contratado chegou. O **gestor** cuida do contrato como um todo: prazo, prorrogação, problemas com a empresa. Os dois são indicados por portaria.' },
      'saldo-contrato': { nome: 'Saldo', texto: 'O que foi contratado menos o que já chegou. Cai sozinho quando o fiscal registra uma entrega.' },
      'termo-aditivo': { nome: 'Termo aditivo', texto: 'O documento que muda o contrato: prazo, quantidade ou valor. Para prorrogar, precisa ser assinado **antes** de o contrato vencer.' },
    },
    telas: {
      'contratos': {
        titulo: 'Contratos', escopo: 'contratos-mesa',
        resumo: 'Todos os contratos da Secretaria, da água mineral às grandes compras: quanto resta, quando vence e quem cuida.',
        partes: [
          { titulo: 'A lista', alvo: '#ctr-grupos', texto: 'Vem primeiro o que pede atenção: vencido, entrega atrasada, saldo acabando, perto de vencer e sem fiscal.' },
          { titulo: 'A ficha', alvo: '#ctr-ficha', dentro: FICHA, texto: 'O alto diz o que fazer agora. Embaixo, o tempo do contrato e o saldo de cada item.' },
          { titulo: 'Três jeitos de contrato', texto: '**Vai sendo usado**: água, papel, combustível. **Todo mês**: limpeza, internet, aluguel. **Entrega única**: veículo, obra, estudo.' },
          { titulo: 'Quando o saldo acaba', texto: 'A previsão usa o ritmo desde o início do contrato e aparece depois de 30 dias. Quando ele entrou aqui já em andamento, é preciso dizer quanto já tinha sido usado.' },
          { titulo: 'Os avisos', texto: 'Gestor, fiscal e quem cuida dos contratos recebem no **sino**: 120, 60 e 30 dias antes de vencer, quando o saldo vai acabar antes da hora e quando a entrega atrasa.' },
          { titulo: 'Terceirização', texto: 'É o mesmo contrato do **Quadro de pessoal**: mudou a data num lado, muda no outro. Postos, salário e custo ficam só lá.' },
          { titulo: 'Quem vê o quê', texto: 'Toda a equipe vê a lista, a vigência e o saldo. Valores, entregas e documentos, só o gestor, o fiscal, o setor do contrato, quem cuida do projeto que paga, quem cuida dos contratos e a chefia.' },
        ],
        palavras: ['gestor-contrato', 'saldo-contrato', 'termo-aditivo'],
        guias: [
          { slug: 'ctr-entrega', titulo: 'Registrar o que chegou', icone: 'check', versao: 1, soMostrar: true, passos: [
            { titulo: 'Abra o contrato', alvo: '#ctr-grupos', texto: 'Procure pelo nome da empresa ou do que foi comprado. Em **Filtros**, marque **Sou gestor ou fiscal** para ver só os seus.' },
            { titulo: 'Registre', alvo: '#ctr-ficha', dentro: FICHA, texto: 'Clique em **Registrar entrega**. Diga quando chegou e quanto de cada item. Dá para juntar a foto ou a nota fiscal.' },
            { titulo: 'O saldo muda na hora', alvo: '#ctr-ficha .ctr-itens', dentro: FICHA, texto: 'Mais do que resta não entra: se o contrato cresceu, quem cuida dos contratos corrige o item antes.' },
            { titulo: 'Errou?', texto: 'Em **Entregas**, clique em **Anular** e diga por quê. A quantidade volta para o saldo, e a entrega continua na lista, riscada.' },
          ] },
          { slug: 'ctr-novo', titulo: 'Cadastrar um contrato', icone: 'plus', versao: 1, requer: '[data-cad-novo="ctr"]', passos: [
            { titulo: 'Abra o cadastro', alvo: '[data-cad-novo="ctr"]', acao: 'clique', texto: 'O número e a empresa bastam para começar.', faca: 'clique em **Novo contrato**.' },
            { titulo: 'Número e empresa', alvo: '#ctn-numero', dentro: NOVO, acao: 'escrever', texto: 'Como estão no contrato. O mesmo número da mesma empresa não entra duas vezes.', faca: 'escreva o número.' },
            { titulo: 'Como ele funciona', alvo: '#ctn-tipo', dentro: NOVO, texto: 'É o que decide o que a ficha acompanha: o saldo, o vencimento ou o prazo de entrega.' },
            { titulo: 'Início e fim', alvo: '#ctn-fim', dentro: NOVO, texto: 'O fim já com os aditivos. É por ele que saem os avisos.' },
            { titulo: 'Agora é com você', alvo: SALVAR, dentro: NOVO, texto: 'Depois de cadastrar, a ficha mostra o que falta: os itens, o fiscal e quanto já foi usado. ' + NAO_SALVA },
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
