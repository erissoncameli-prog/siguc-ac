// ── Projetos em campo — conteúdo dos guias ─────────────
// DADOS PUROS: quem desenha é js/guia-app.js (mesmo molde de js/agua-guias.js). Fica no código
// para abrir sem internet. Regras de texto em docs/ajuda/plano.md (§4). Mudou um texto ⇒ versao + 1.
// `alvo` só destaca o que estiver à vista; o guia nunca troca de tela nem mexe no que foi digitado.
const PROJETOS_GUIAS = {
  escopo: 'projetos-app',
  titulo: 'Ajuda',
  guias: [
    { slug: 'levar-projeto', titulo: 'Levar um projeto para o campo', icone: 'download', versao: 1, resumo: 'Faça antes de sair, com internet.', passos: [
      { titulo: 'Escolha o projeto', icone: 'list', alvo: '#home-levar', texto: 'Aparecem os projetos do Mapa das UCs que você pode ver. Toque em **Levar para o campo**.' },
      { titulo: 'Confira se veio', icone: 'check', alvo: '#home-aparelho', texto: 'Ele passa para **No aparelho** e abre mesmo sem internet.' },
      { titulo: 'Mudou no escritório?', icone: 'refresh-cw', texto: 'Toque em **Atualizar** antes de sair de novo.' },
      { titulo: 'Sem satélite', icone: 'map', texto: 'Sem internet, o mapa mostra só os desenhos e os limites. A imagem de satélite não aparece.' },
    ] },
    { slug: 'anotar', titulo: 'Anotar o que você viu', icone: 'edit', versao: 1, resumo: 'Com o lugar onde você está.', passos: [
      { titulo: 'Abra o projeto', icone: 'map', alvo: '#home-aparelho', texto: 'Toque em **Abrir**. O mapa mostra onde você está e o quanto falta até cada item.' },
      { titulo: 'Toque em Anotar aqui', icone: 'edit', texto: 'Escreva o que viu, com detalhes: tamanho, tipo de vegetação, se é recente.' },
      { titulo: 'Sua posição', icone: 'pin', texto: 'Ela só vai junto se você deixar marcado. Quem vê o projeto também vê o ponto.' },
      { titulo: 'Guarde', icone: 'check', texto: 'Toque em **Guardar**. A anotação entra no diário do projeto.' },
    ] },
    { slug: 'enviar-anotacoes', titulo: 'Enviar as anotações', icone: 'upload', versao: 1, resumo: 'Quando a internet voltar.', passos: [
      { titulo: 'Veja o que falta', icone: 'list', alvo: '[data-tela="tela-fila"]', texto: 'O número em **Anotações** diz quantas ainda estão só no aparelho.' },
      { titulo: 'Envie', icone: 'upload', alvo: '#btn-enviar-agora', texto: 'Com internet, elas vão sozinhas. Para adiantar, toque em **Enviar**.' },
      { titulo: 'Não foi aceita?', icone: 'alert-triangle', texto: 'O motivo aparece na própria anotação.' },
    ] },
  ],
}
