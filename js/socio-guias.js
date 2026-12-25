// ── Diagnóstico Socioeconômico, app de campo — conteúdo dos guias ─────────────
// DADOS PUROS: quem desenha é js/guia-app.js (mesmo molde de js/agua-guias.js). Fica no código
// para abrir sem internet. Regras de texto em docs/ajuda/plano.md (§4). Mudou um texto ⇒ versao + 1.
// `alvo` só destaca o que estiver à vista; o guia nunca troca de tela nem mexe no que foi digitado.
const SOCIO_GUIAS = {
  escopo: 'socio-app',
  titulo: 'Ajuda',
  guias: [
    { slug: 'antes-de-sair', titulo: 'Antes de ir a campo', icone: 'clipboard', versao: 1, resumo: 'Faça com internet, na véspera.', passos: [
      { titulo: 'Atualize', icone: 'refresh-cw', alvo: '#btn-atualizar-pacote', texto: 'Em **Ajustes**, toque em **Atualizar campanhas e questionários**.' },
      { titulo: 'Sua campanha apareceu?', icone: 'list', alvo: '#home-campanhas', texto: 'Ela fica no **Início**. Se não estiver lá, fale com o gestor do questionário.' },
      { titulo: 'Pratique', icone: 'edit', alvo: '#home-treino-sec', texto: '**Praticar uma entrevista** é igual à de verdade, mas não conta nos resultados.' },
      { titulo: 'Cuide do celular', icone: 'smartphone', texto: 'Leve carregado. As entrevistas ficam nele até serem enviadas.' },
    ] },
    { slug: 'entrevistar', titulo: 'Fazer uma entrevista', icone: 'edit', versao: 1, resumo: 'Do aviso até concluir.', passos: [
      { titulo: 'Comece', icone: 'plus', alvo: '[data-nova]', texto: 'Na campanha, toque em **Nova entrevista**.' },
      { titulo: 'Leia o aviso em voz alta', icone: 'shield', texto: 'Leia inteiro, com calma. Só depois pergunte se a pessoa aceita participar.' },
      { titulo: 'Não quis participar?', icone: 'x', texto: 'Tudo bem. Marque **Não**, agradeça e registre a recusa. Nenhuma resposta é guardada.' },
      { titulo: 'Pergunte como está escrito', icone: 'list', texto: 'Não sugira resposta. Se a pessoa não quiser responder uma pergunta, marque **Não respondeu** e siga.' },
      { titulo: 'Fotos', icone: 'camera', texto: 'Só se a pessoa deixar. Da casa e do entorno, **nunca de pessoas**.' },
      { titulo: 'Precisou parar?', icone: 'clock', texto: 'Toque em **Sair e guardar**. Depois continue de onde parou, em **Fichas**.' },
      { titulo: 'Revise e conclua', icone: 'check', texto: 'A última tela mostra o que ficou faltando. Resolva com a pessoa ainda por perto.' },
    ] },
    { slug: 'enviar-fichas', titulo: 'Enviar as fichas', icone: 'upload', versao: 1, resumo: 'E corrigir as que voltarem.', passos: [
      { titulo: 'Veja o que falta', icone: 'list', alvo: '[data-tela="tela-fila"]', texto: 'Em **Fichas** estão todas as que ficaram no aparelho.' },
      { titulo: 'Envie', icone: 'upload', alvo: '#btn-enviar-agora', texto: 'Com internet, elas vão sozinhas. Para adiantar, toque em **Enviar**.' },
      { titulo: 'Voltou com problema?', icone: 'edit', texto: 'Leia o motivo, corrija e envie de novo. Não precisa refazer tudo.' },
      { titulo: 'Atenção ao prazo', icone: 'clock', texto: 'Terminada a campanha, há 15 dias para enviar o que foi feito a tempo.' },
    ] },
  ],
}
