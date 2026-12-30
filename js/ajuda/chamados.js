// Ajuda — Chamados de TI (js/chamados*.js). Regras de texto em docs/ajuda/plano.md (§4). Mudou o texto de um guia ⇒ versao + 1.
;(function () {
  const { aba, ficha, nova, salvar: SALVAR } = SigucAjuda.pecas
  const LISTA = aba('chm', 'chamados'), FICHA = ficha('chml', 'chm-ficha'), NOVO = { ...nova('chm', '#chm-a-titulo'), abrir: '[data-chm="abrir"]' }
  const CHEGOU = { ...FICHA, abrir: '.imt-grupo:has([data-imt-grupo="chegou"]) .imt-abre' }
  const EQUIP = aba('chm', 'equipamentos'), EQ_FICHA = ficha('chel', 'che-ficha'), EQ_NOVO = { ...nova('che', '#che-tipo'), abrir: '[data-che="novo"]' }, PLANILHA = { ...nova('che', '#che-arq'), abrir: '[data-che="planilha"]', janela: '.imt-janela label:has(#che-arq)' }
  const PAINEL = aba('chm', 'painel')
  const SO_TI = '[data-modo="equipamentos"]'

  SigucAjuda.registrar({ telas: {
    'chamados': {
      titulo: 'Chamados de TI', escopo: 'chamados-mesa',
      resumo: 'Peça ajuda com computador, impressora, internet, senha ou programa, e acompanhe até ficar pronto.',
      partes: [
        { titulo: 'De quem é a vez', alvo: '#chml-grupos', dentro: LISTA, texto: '**Sua vez** é o que espera por você: responder uma pergunta da TI ou confirmar que ficou bom. **Com a TI** é o que ela está cuidando.' },
        { titulo: 'As fases', alvo: '.chm-fases', dentro: FICHA, texto: '**Recebido**, **Em análise**, **Em atendimento**, **Resolvido** e **Encerrado**, com o dia e a hora de cada uma.' },
        { titulo: 'Conversa', alvo: '#chm-comentar', dentro: FICHA, texto: 'Escreva para a TI aqui, com foto se ajudar. A resposta chega no sino.' },
        { titulo: 'Quem decide que acabou', texto: 'Você. A TI avisa que resolveu e você confirma e dá uma nota. Sem resposta em 5 dias úteis, o chamado encerra sozinho. Se o problema voltar, use **Reabrir** em até 30 dias.' },
        { titulo: 'Equipamento novo', texto: 'Compra e troca passam primeiro pela chefia do setor. Depois a TI separa o equipamento e você aceita o termo em **Meus bens**, com a sua senha. Conserto vai direto para a TI.' },
        { titulo: 'Quando vai para o conserto', texto: 'A TI diz na conversa para onde foi e quando deve voltar. O prazo para de contar até a volta.' },
        { titulo: 'Quem vê', texto: 'Você, a chefia do seu setor e quem atende. O que a TI marca com **Só a TI vê** não aparece para mais ninguém.' },
        { titulo: 'Quem atende', texto: 'O responsável pela DITEC, o substituto dele e o Super Admin. Todos os outros pedem e acompanham.' },
        { titulo: 'O adesivo com QR Code', texto: 'Aponte a câmera do celular para o adesivo do equipamento e peça ajuda na hora, mesmo sem conta. Quem pede assim acompanha por um link.' },
        { titulo: 'Equipamentos (só a TI)', alvo: '#chel-grupos', dentro: EQUIP, texto: 'A ficha de cada computador, impressora ou roteador: configuração, onde está, garantia e o que já foi consertado. O que está no Patrimônio aparece aqui sozinho. Em **Filtros** dá para ver os que estão livres e os que estão com a garantia acabando.' },
        { titulo: 'Painel (só a TI)', alvo: '.re-atencao', dentro: PAINEL, texto: 'Quantos chamados chegam, quantos saem no prazo, quanto tempo levam, que nota as pessoas dão e quais equipamentos mais dão problema. **Baixar relatório** faz o PDF ou o Excel do que está na tela.' },
      ],
      palavras: ['plaqueta', 'prioridade_ti', 'expediente_ti'],
      guias: [
        { slug: 'chamado-abrir', titulo: 'Pedir ajuda à TI', icone: 'plus', versao: 2, passos: [
          { titulo: 'Comece aqui', alvo: '[data-chm="abrir"]', dentro: LISTA, acao: 'clique', texto: 'Um pedido por problema: fica mais fácil acompanhar.', faca: 'clique em **Abrir chamado**.' },
          { titulo: 'Sobre o que é', alvo: '.chm-cats', dentro: NOVO, texto: 'Escolha o assunto. Na dúvida, use **Outro assunto**: a TI ajusta.' },
          { titulo: 'O que está acontecendo', alvo: '#chm-a-titulo', dentro: NOVO, acao: 'escrever', texto: 'Uma frase curta, do jeito que você contaria por telefone.', faca: 'escreva o que está acontecendo.' },
          { titulo: 'Mostre o problema', alvo: '.chm-form .chm-anexar label', dentro: NOVO, texto: 'Uma foto da tela ou do aparelho costuma resolver mais rápido que uma explicação longa.' },
          { titulo: 'Qual equipamento', alvo: '#chm-a-equip', dentro: NOVO, texto: 'Marque o seu, se ele aparecer, ou digite o número da **plaqueta** colada nele. No celular, dá para **ler o QR Code** do adesivo. Não achou? Pode seguir sem isso.' },
          { titulo: 'As duas perguntas', alvo: '.chm-seg', dentro: NOVO, texto: 'Se impede o trabalho e quem é afetado. É daí que sai a prioridade e o prazo.' },
          { titulo: 'Agora é com você', alvo: SALVAR, dentro: NOVO, texto: 'Confira e clique em **Abrir chamado**.', nota: 'O guia não envia por você. Para desistir, feche no X.' },
        ] },
        { slug: 'chamado-acompanhar', titulo: 'Acompanhar um pedido', icone: 'eye', versao: 1, soMostrar: true, passos: [
          { titulo: 'Veja o que espera por você', alvo: '#chml-grupos', dentro: LISTA, texto: 'O grupo **Sua vez** vem primeiro. Clique num chamado para abrir.' },
          { titulo: 'O próximo passo', alvo: '#chml-passo', dentro: FICHA, texto: 'Diz em que pé está e o que falta. Quando é a sua vez, aparece um botão amarelo.' },
          { titulo: 'Em que fase está', alvo: '.chm-fases', dentro: FICHA, texto: 'A bolinha marcada é a fase de agora.' },
          { titulo: 'Converse com a TI', alvo: '#chm-mensagem', dentro: FICHA, texto: 'Escreva aqui para completar o pedido ou responder uma pergunta. Enquanto a TI espera a sua resposta, o prazo fica parado.' },
        ] },
        { slug: 'chamado-atender', titulo: 'Atender um chamado', icone: 'check', versao: 2, soMostrar: true, requer: SO_TI, passos: [
          { titulo: 'O que chegou', alvo: '#chml-grupos', dentro: LISTA, texto: '**Chegaram agora** são os que ninguém assumiu. O que vence antes vem primeiro.' },
          { titulo: 'Assumir ou passar', alvo: '#chml-passo', dentro: CHEGOU, texto: '**Assumir** diz a quem pediu que é você quem atende. **Passar para um colega** serve para distribuir.' },
          { titulo: 'Anotação da equipe', alvo: '#chm-interna', dentro: CHEGOU, texto: 'Marque **Só a TI vê** para anotar algo que não é para quem pediu.' },
          { titulo: 'Quando depende de alguém', texto: 'Use **Avisar que parou** e escolha: a resposta de quem pediu, uma peça ou a assistência. O prazo para de contar. Se o equipamento sair para o conserto, veja o guia **Mandar para o conserto**.' },
          { titulo: 'Ao terminar', texto: 'Clique em **Está resolvido** e escreva o que foi feito. Quem pediu lê, confirma e dá a nota. O texto fica na ficha do equipamento, para a próxima vez.' },
        ] },
        { slug: 'chamado-conserto', titulo: 'Mandar para o conserto', icone: 'wrench', versao: 1, soMostrar: true, requer: SO_TI, passos: [
          { titulo: 'O equipamento precisa estar no chamado', alvo: '[data-imt-acao="ligar-equip"]', dentro: FICHA, texto: 'Se ele ainda não está ligado, use **Ligar equipamento** e procure pela plaqueta. A garantia aparece embaixo do nome.' },
          { titulo: 'Registre a saída', texto: 'Clique em **Avisar que parou**, escolha **A assistência técnica** e marque o que vai. Diga para onde, o que precisa ser feito e quando volta. Quem pediu é avisado, e o prazo para de contar.' },
          { titulo: 'O Patrimônio fica sabendo', texto: 'Se o equipamento está no Patrimônio, o conserto aparece lá também, e o gestor recebe um aviso. Se foi ele quem mandou consertar, o chamado para sozinho.' },
          { titulo: 'Quando voltar', texto: 'O botão amarelo vira **Registrar a volta**. Diga se foi consertado, em que estado veio e quanto custou. O prazo volta a contar. Se passar do dia combinado, chega um aviso no sino.' },
        ] },
        { slug: 'chamado-entregar', titulo: 'Entregar um equipamento novo', icone: 'monitor', versao: 1, soMostrar: true, requer: SO_TI, passos: [
          { titulo: 'Depois da chefia', texto: 'O pedido de equipamento novo só chega à TI aprovado pela chefia do setor. Assuma o chamado.' },
          { titulo: 'Escolha', texto: 'O botão amarelo vira **Escolher o equipamento** e mostra os que estão livres. Não há nenhum? Use **Falta comprar**: o prazo para de contar.' },
          { titulo: 'O termo', texto: 'O gestor do patrimônio recebe um aviso e manda o termo, já com o nome da pessoa. O equipamento só muda de mãos quando ela aceita com a senha.' },
          { titulo: 'Acompanhe', alvo: '#chml-passo', dentro: FICHA, texto: 'Aqui aparece em que pé está: falta o termo, falta aceitar, recusado ou entregue. Entregue, marque como resolvido.' },
        ] },
        { slug: 'chamado-dados', titulo: 'Apagar os dados antes da baixa', icone: 'check', versao: 1, soMostrar: true, requer: SO_TI, passos: [
          { titulo: 'Por que', texto: 'Computador, notebook, servidor, celular e tablet guardam dados das pessoas e da SEMA. O Patrimônio só dá baixa depois que a TI confirma que eles foram apagados. Furto e sumiço são a exceção.' },
          { titulo: 'O pedido', alvo: '#chml-grupos', dentro: LISTA, texto: 'O gestor do patrimônio pede pelo Sigabio. Chega aqui como um chamado: **Apagar os dados antes da baixa**.' },
          { titulo: 'Confirme', texto: 'Apague os dados, ou retire o disco, e clique em **Confirmar que foi feito**. Fica guardado com o seu nome e a data, e o chamado encerra sozinho.', nota: 'Se o equipamento voltar a ser usado por alguém, a confirmação deixa de valer.' },
        ] },
        { slug: 'chamado-equipamento', titulo: 'Cadastrar um equipamento', icone: 'monitor', versao: 1, requer: SO_TI, passos: [
          { titulo: 'Comece aqui', alvo: '[data-che="novo"]', dentro: EQUIP, acao: 'clique', texto: 'Antes, busque pela plaqueta para ver se ele já existe.', faca: 'clique em **Cadastrar equipamento**.' },
          { titulo: 'O que é', alvo: '#che-descricao', dentro: EQ_NOVO, texto: 'Escreva como a equipe chama: "Computador Dell", "Impressora HP".' },
          { titulo: 'A plaqueta', alvo: '#che-tombamento', dentro: EQ_NOVO, texto: 'O número do Estado, colado no aparelho. É por ele que se acha o equipamento e se evita cadastrar duas vezes.' },
          { titulo: 'Com quem está', alvo: '#che-pessoa', dentro: EQ_NOVO, texto: 'A pessoa vai ver o equipamento na lista dela ao abrir um chamado.' },
          { titulo: 'Configuração', alvo: '#che-config', dentro: EQ_NOVO, texto: 'Processador, memória, disco e sistema. Pode completar depois.' },
          { titulo: 'Agora é com você', alvo: SALVAR, dentro: EQ_NOVO, texto: 'Confira e clique em **Cadastrar**.', nota: 'O guia não cadastra por você. Para desistir, feche no X.' },
        ] },
        { slug: 'chamado-etiqueta', titulo: 'Colar o QR Code nos equipamentos', icone: 'qr', versao: 1, soMostrar: true, requer: SO_TI, passos: [
          { titulo: 'Escolha os equipamentos', alvo: '#chel-grupos', dentro: EQUIP, texto: 'Use a busca e os filtros para separar um setor ou um tipo. No computador, o botão **Etiquetas**, acima da lista, faz a folha com tudo o que está na tela.' },
          { titulo: 'Ou só a de um', alvo: '[data-imt-acao="etiqueta"]', dentro: EQ_FICHA, texto: 'Na ficha do equipamento. Escolha o tamanho do adesivo e imprima em tamanho real. A etiqueta não diz com quem ele está.' },
          { titulo: 'O que acontece depois', texto: 'Quem apontar a câmera do celular cai numa página simples, conta o problema e deixa nome e telefone. O chamado chega na sua fila marcado como **pelo QR Code**. Essa pessoa não recebe aviso: ligue ou mande o link do chamado.' },
        ] },
        { slug: 'chamado-planilha', titulo: 'Trazer a planilha de bens', icone: 'upload', versao: 1, soMostrar: true, requer: SO_TI, passos: [
          { titulo: 'Para começar o cadastro', alvo: '[data-che="planilha"]', dentro: EQUIP, texto: 'Se o sistema do Estado exporta os bens em planilha, não é preciso digitar um por um.' },
          { titulo: 'Escolha o arquivo', alvo: 'label:has(#che-arq)', dentro: PLANILHA, texto: 'Em .xlsx ou .csv. O Sigabio descobre sozinho qual coluna é a plaqueta e qual é a descrição, e você pode corrigir.' },
          { titulo: 'Confira antes de gravar', alvo: SALVAR, dentro: PLANILHA, texto: 'Aparece quantos são novos, quantos já existem e que linhas não entram. Só depois do seu clique alguma coisa é gravada.', nota: 'O que a TI já escreveu nunca é trocado pela planilha.' },
        ] },
        { slug: 'chamado-painel', titulo: 'Ler o painel da TI', icone: 'bar-chart', versao: 1, soMostrar: true, requer: SO_TI, passos: [
          { titulo: 'O que pede atenção', alvo: '.re-atencao', dentro: PAINEL, texto: 'É sempre sobre agora, seja qual for o período. Clique num número para ver quais são, na lista do fim da página.' },
          { titulo: 'O período', alvo: '[data-chp-f="per"]', dentro: PAINEL, texto: '**Chegaram** conta pelo dia do pedido. Prazo, tempo e nota contam pelo dia em que ficou pronto.' },
          { titulo: 'Quanto tempo leva', alvo: '.re-kpis .kpi-card:nth-child(3)', dentro: PAINEL, texto: '**Para resolver** é o tempo do meio: metade dos chamados levou menos que isso. Só conta o expediente, sem o que ficou parado esperando alguém.' },
          { titulo: 'Compare', alvo: '.chp-seg', dentro: PAINEL, texto: 'Por assunto, setor, prioridade, quem atendeu ou como pediram. O clique num nome filtra a página toda, e outro clique desfaz.' },
          { titulo: 'O que mais quebra', alvo: '.chp-equips', dentro: PAINEL, texto: 'Equipamento que volta muitas vezes pode valer a troca. A ficha mostra o que já foi feito nele.' },
          { titulo: 'Para levar adiante', alvo: '[data-chp="baixar"]', dentro: PAINEL, texto: 'O PDF serve para enviar; o Excel, para fazer outras contas. Nenhum dos dois leva o nome de quem pediu.' },
        ] },
      ],
    },
  }, palavras: {
    plaqueta: { nome: 'Plaqueta', texto: 'A etiqueta de metal ou de papel com o número do bem no patrimônio do Estado. Também chamada de tombamento.' },
    prioridade_ti: { nome: 'Prioridade', texto: 'Sai das suas respostas. **Crítica**: impede o trabalho do prédio todo. **Alta**, **normal** e **baixa** têm prazos cada vez maiores. A TI pode mudar, e o motivo fica no histórico.' },
    expediente_ti: { nome: 'Expediente da TI', texto: 'O horário em que o prazo conta, de segunda a sexta. Noite, fim de semana e feriado nacional não contam.' },
  } })
})()
