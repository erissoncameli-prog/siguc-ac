// Ajuda — conteúdo geral: Visão Geral, passeio "Conhecer o SIGUC" e o glossário de TODAS as telas.
// Regras de texto em docs/ajuda/plano.md (§4). Mudou o texto de um guia ⇒ versao + 1.
SigucAjuda.registrar({
  // Uma definição por palavra, usada por qualquer tela (palavras: ['car', …]).
  palavras: {
    uc:      { nome: 'UC', texto: 'Unidade de Conservação: área protegida por lei, como parque, estação ecológica, floresta estadual ou APA.' },
    car:     { nome: 'CAR', texto: 'Cadastro Ambiental Rural. É o registro obrigatório de cada imóvel rural, com o desenho dos limites. **Não prova** que a pessoa é dona da terra.' },
    sicar:   { nome: 'SICAR', texto: 'Sistema nacional onde ficam os CARs. O SIGUC confere nele, todo dia, os imóveis das UCs estaduais.' },
    imac:    { nome: 'IMAC', texto: 'Instituto de Meio Ambiente do Acre. É quem analisa, cancela ou manda corrigir um CAR e quem licencia e fiscaliza.' },
    sei:     { nome: 'SEI', texto: 'Sistema Eletrônico de Informações, onde ficam os processos e ofícios do Governo. O SIGUC só guarda o número; o documento é feito lá.' },
    sla:     { nome: 'SLA', texto: 'Prazo combinado para tratar um aviso. **Vencido** quer dizer que o prazo passou.' },
    reiterar:{ nome: 'Cobrança', texto: 'Novo ofício pedindo resposta para algo que o IMAC ainda não respondeu. Fica na mesma demanda e o prazo recomeça.' },
    escalar: { nome: 'Escalar', texto: 'Passar o aviso para outra pessoa resolver, por exemplo a chefia.' },
    severidade: { nome: 'Severidade', texto: 'Gravidade da ocorrência: baixa, média, alta ou crítica.' },
  },
  telas: {
    'dashboard': {
      titulo: 'Visão Geral', escopo: 'geral-mesa',
      resumo: 'É a primeira tela do SIGUC: um resumo das unidades de conservação e das ocorrências.',
      partes: [
        { titulo: 'Números do topo', alvo: '#kpi-card-oc', texto: 'Quantas UCs existem, a área total e quantas ocorrências estão abertas ou são críticas. O número só ganha cor quando pede atenção.' },
        { titulo: 'Lista de unidades', alvo: '#tbody-ucs', texto: 'Mostra até 10 UCs, com as estaduais primeiro. Para ver a lista inteira, clique em **Ver todas**.' },
        { titulo: 'Ocorrências recentes', alvo: '#lista-ocorrencias', texto: 'As últimas ocorrências registradas, com a gravidade e a situação. Para registrar uma nova, use o **Mapa das UCs**.' },
      ],
      palavras: ['uc', 'severidade'],
      guias: [
        { slug: 'conhecer-o-siguc', titulo: 'Conhecer o SIGUC', icone: 'home', versao: 1, soMostrar: true, passos: [
          { titulo: 'Vamos conhecer o SIGUC', texto: 'Vou mostrar onde fica cada coisa. É só ler e clicar em **Próximo**. Nada é alterado.' },
          { titulo: 'O menu', alvo: '#sidebar .sidebar-nav, .mobile-menu-btn',
            texto: 'As telas ficam no menu, separadas por setor. Clique no nome do setor para abrir ou fechar a lista.', nota: 'No celular, o menu abre no botão de três riscos. Você só vê as telas do seu trabalho.' },
          { titulo: 'Seus avisos', alvo: '#tb-sino', soTour: true,
            texto: 'O sino avisa quando algo precisa de você. O número mostra quantos avisos ainda não foram lidos.' },
          { titulo: 'Tela clara ou escura', alvo: '.topbar-dir .mesa-tema', soTour: true,
            texto: 'Escolha **Claro** ou **Escuro**, o que for melhor para os seus olhos.' },
          { titulo: 'Sua conta', alvo: '#sidebar-avatar',
            texto: 'Clique na foto para abrir seu perfil, mudar a cor do menu ou **Sair**.' },
          { titulo: 'Sempre que tiver dúvida', alvo: '#topbar-guia',
            texto: 'O botão de **ajuda** explica a tela em que você está e ensina passo a passo. Ele aparece nas telas que já têm guia.' },
        ] },
      ],
    },
  },
})
