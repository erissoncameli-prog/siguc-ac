// Ajuda — DEUC. Por enquanto só o Painel do Gestor (piloto). Regras de texto em docs/ajuda/plano.md (§4).
;(function () {
  // O que cada passo precisa à vista: a aba certa e, no cadastro, a janela "Nova demanda".
  const ABA_IMAC   = { abrir: '[data-modo="imac"]', janela: '.imd-quadro' }
  const ABA_CANC   = { abrir: '[data-modo="cancelamentos"]', janela: '#imd-raiz .imd-hoje-c.neutro' }
  const ABA_AVISOS = { abrir: '[data-modo="avisos"]', janela: '#pg-avisos .pg-wrapper' }
  const NOVA       = { abrir: '[data-imd="nova"]', janela: '#imd-n-ass', fechar: '.imd-ov .modal-close' }

  SigucAjuda.registrar({ telas: {
    'painel-gestor': {
      titulo: 'Painel do Gestor', escopo: 'monitoramento-mesa',
      resumo: 'Aqui você acompanha o que a SEMA pediu ao IMAC e os avisos do departamento.',
      partes: [
        { titulo: 'As três abas', alvo: '.imd-modo', texto: '**Demandas ao IMAC**: os pedidos e as respostas. **Cancelamentos observados**: CARs que o SICAR passou a mostrar como cancelados. **Avisos**: o que o sistema mandou para o departamento.' },
        { titulo: 'Faixa do que pede ação hoje', alvo: '.imd-hoje', dentro: ABA_IMAC, texto: 'Conta o que está parado: prazo vencido, mudança no SICAR, falta enviar, falta concluir ou falta registrar no SEI. Clique num número para ver só aquelas demandas.' },
        { titulo: 'Colunas do quadro', alvo: '.imd-quadro', dentro: ABA_IMAC, texto: 'Cada coluna é uma etapa: **Para enviar**, **Aguardando o IMAC**, **Para concluir** e **Concluídas**. O cartão muda de coluna sozinho quando você registra o próximo passo.' },
        { titulo: 'Quais demandas você vê', alvo: '.imd-escopo', dentro: ABA_IMAC, texto: 'Quem gere uma UC vê as demandas dela. A chefia vê todas e pode liberar outras pessoas em **Quem acompanha**. Esta linha diz qual é o seu caso.' },
        { titulo: 'Cancelamentos observados', alvo: '#imd-raiz .imd-hoje', dentro: ABA_CANC, texto: 'O SICAR não informa o dia do cancelamento. Por isso o SIGUC mostra um intervalo: entre qual dia e qual dia o CAR passou a aparecer cancelado.' },
        { titulo: 'Avisos', alvo: '#kpi-bar', dentro: ABA_AVISOS, texto: 'Os números mostram os avisos pendentes, os que passaram do prazo e os que vencem em menos de 6 horas.' },
      ],
      palavras: ['imac', 'car', 'sicar', 'sei', 'reiterar', 'sla', 'escalar', 'uc'],
      guias: [
        { slug: 'nova-demanda-imac', titulo: 'Registrar uma demanda ao IMAC', icone: 'plus', versao: 1, modulo: 'monitoramento', nivel: 'editar', passos: [
          { titulo: 'Abra uma demanda nova', alvo: '[data-imd="nova"]', dentro: ABA_IMAC, acao: 'clique',
            texto: 'Demanda é tudo o que a SEMA pede ao IMAC: cancelar um CAR, apurar um desmate, dar um parecer.', faca: 'clique em **Nova demanda**.' },
          { titulo: 'Escolha o assunto', alvo: '#imd-n-ass', dentro: NOVA, acao: 'escolher', clicavel: '#imd-n-ass [data-v]',
            texto: 'O assunto define os documentos e os itens que aparecem logo abaixo.', faca: 'clique no assunto.' },
          { titulo: 'Tipo de documento', alvo: '#imd-n-tipo', dentro: NOVA,
            texto: 'Escolha o documento que vai ao IMAC, por exemplo **Ofício** ou **Pedido de cancelamento de CAR**.' },
          { titulo: 'Dê um nome à demanda', alvo: '#imd-n-tit', dentro: NOVA, acao: 'escrever',
            texto: 'É a frase que aparece no cartão do quadro. Seja curto e claro.', faca: 'escreva o nome.' },
          { titulo: 'Unidade de Conservação', alvo: '#imd-n-uc', dentro: NOVA,
            texto: 'Escolha a UC de que trata o pedido. A lista traz as UCs que você acompanha.' },
          { titulo: 'O que está sendo pedido', alvo: '#imd-n-vinc', dentro: NOVA, soTour: true,
            texto: 'Ligue os itens de que o pedido trata. Se o assunto é CAR, cole os números, um por linha. Nos outros, marque na lista.',
            nota: 'Com o número do CAR aqui, o SIGUC avisa sozinho quando ele for cancelado no SICAR.' },
          { titulo: 'Já foi enviado?', alvo: '#imd-n-jaenv', dentro: NOVA,
            texto: 'Marque só se o ofício **já saiu**. Aparecem os campos do número e da data. Se ainda não saiu, deixe desmarcado: a demanda fica em **Para enviar**.' },
          { titulo: 'Agora é com você', alvo: '.imd-ov [data-ok]', dentro: NOVA,
            texto: 'Confira tudo e clique em **Salvar demanda**. Ela aparece no quadro e o SIGUC passa a contar o prazo a partir do envio.',
            nota: 'O guia não salva por você. Para desistir, feche a janela no X.' },
        ] },
        { slug: 'acompanhar-demanda', titulo: 'Acompanhar uma demanda até o fim', icone: 'clock', versao: 1, modulo: 'monitoramento', soMostrar: true, passos: [
          { titulo: 'Comece pelo que pede ação', alvo: '.imd-hoje', dentro: ABA_IMAC,
            texto: 'Esta faixa mostra o que está parado hoje. Clique num número para filtrar o quadro. Clique de novo para ver tudo.' },
          { titulo: 'Encontre a demanda', alvo: '.imd-filtros', dentro: ABA_IMAC,
            texto: 'Filtre por assunto ou UC, ou busque pelo protocolo, número do CAR ou ofício. **Só as minhas** esconde as dos outros.' },
          { titulo: 'O botão do cartão', alvo: '.imd-card-acao', dentro: ABA_IMAC, soTour: true,
            texto: 'Cada cartão traz o **próximo passo**: registrar o envio, a cobrança, a resposta ou concluir.' },
          { titulo: 'Abra o cartão para ver tudo', alvo: '.imd-card', dentro: ABA_IMAC,
            texto: 'Clique no cartão para ver os dados, os documentos, a situação do CAR no SICAR e a linha do tempo. Lá também ficam as outras ações, como arquivar.' },
          { titulo: 'E se o IMAC não responder?',
            texto: 'O prazo padrão é de 30 dias. O SIGUC avisa no sino antes de vencer. Venceu? Mande um ofício de cobrança e use **Registrar cobrança**: o prazo recomeça.',
            nota: 'Se o pedido era cancelar um CAR e o SICAR mostrar o cancelamento, a demanda passa sozinha para **Para concluir**.' },
        ] },
        { slug: 'tratar-aviso', titulo: 'Tratar um aviso', icone: 'bell', versao: 1, modulo: 'monitoramento', soMostrar: true, passos: [
          { titulo: 'Abra a aba Avisos', alvo: '[data-modo="avisos"]', dentro: ABA_AVISOS,
            texto: 'O número ao lado do nome mostra quantos avisos ainda não foram resolvidos.' },
          { titulo: 'Escolha a situação', alvo: '#pg-avisos .tab-row', dentro: ABA_AVISOS,
            texto: '**Pendentes** são os que ninguém começou. **Em Análise** já têm alguém cuidando. **Encaminhadas** foram passadas a outra pessoa.' },
          { titulo: 'Leia o aviso', alvo: '#pg-inbox', dentro: ABA_AVISOS,
            texto: 'Clique num aviso da lista. Ele passa a contar como visto, e os detalhes abrem ao lado.' },
          { titulo: 'Decida o que fazer', alvo: '#pg-detalhe', dentro: ABA_AVISOS,
            texto: 'Com o aviso aberto, aqui ficam os botões:',
            lista: ['**Mover para**: diz em que ponto está.', '**Escalar**: passa para outra pessoa.', '**Criar Projeto de Análise**: abre um acompanhamento no mapa.', '**Resolver**: encerra o aviso.'] },
        ] },
      ],
    },
  } })
})()
