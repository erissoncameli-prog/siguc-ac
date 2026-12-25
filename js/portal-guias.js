// ── Portal do Pesquisador — conteúdo dos guias ─────────────
// DADOS PUROS: quem desenha é js/guia-app.js (mesmo molde de js/agua-guias.js). Fica no código
// para abrir sem internet. Regras de texto em docs/ajuda/plano.md (§4). Mudou um texto ⇒ versao + 1.
// `alvo` só destaca o que estiver à vista; o guia nunca troca de tela nem mexe no que foi digitado.
const PORTAL_GUIAS = {
  escopo: 'pesquisa-portal',
  titulo: 'Ajuda',
  guias: [
    { slug: 'enviar-pesquisa', titulo: 'Enviar uma pesquisa', icone: 'file', versao: 2, resumo: 'O pedido de autorização para pesquisar numa UC.', passos: [
      { titulo: 'Tenha em mãos', texto: 'O ofício, o formulário assinado, o projeto da pesquisa e os dados da equipe. Se for coletar material, também a licença do SISBIO.' },
      { titulo: 'Comece', alvo: '#btn-nova', texto: 'Clique em **Nova pesquisa**. Primeiro aparece a norma da SEMA: leia até o fim para poder continuar.' },
      { titulo: 'Quatro partes', texto: 'Preencha **Identificação**, **Projeto**, **Equipe** e **Documentos**. Dá para voltar e corrigir antes de enviar.' },
      { titulo: 'Depois de enviar', texto: 'Guarde o número do processo. Ainda não é autorização: espere a análise antes de ir a campo.' },
    ] },
    { slug: 'acompanhar-pesquisa', titulo: 'Acompanhar o pedido', icone: 'list', versao: 2, resumo: 'Em que etapa está e o que falta.', passos: [
      { titulo: 'Suas pesquisas', alvo: '#tab-pesquisas', texto: 'Cada cartão mostra em que passo está o pedido e se é a sua vez.' },
      { titulo: 'Aviso no cartão', texto: 'Quando for a sua vez, o aviso diz o que fazer e até quando. Clique em **Ver detalhes** para responder.' },
      { titulo: 'Autorização pronta', texto: 'Aprovada a pesquisa, envie o **Termo de Compromisso** assinado. Depois disso aparece o botão **Autorização** no cartão. Leve uma cópia a campo e veja a validade.' },
      { titulo: 'Relatórios', texto: 'Ao terminar o campo, informe a data. O relatório de coleta vence em 30 dias e o final em 60. Com relatório vencido, não dá para pedir nova pesquisa.' },
    ] },
    { slug: 'perfil-pesquisador', titulo: 'Seu cadastro e seus dados', icone: 'user', versao: 1, resumo: 'Atualizar contato e pedir correção.', passos: [
      { titulo: 'Abra o perfil', alvo: '#h-nome', texto: 'Clique no seu nome, no alto da página.' },
      { titulo: 'Mantenha atualizado', alvo: '#p-tel', texto: 'É por este contato que a SEMA fala com você. Depois de mudar, clique em **Salvar alterações**.' },
      { titulo: 'Seus direitos', alvo: '#lgpd-solic-form', texto: 'No fim da página você pode pedir correção ou explicação sobre os seus dados. A resposta aparece ali mesmo.' },
    ] },
  ],
}

// O portal não carrega js/config.js: ícones mínimos, no mesmo traço do sistema.
if (typeof bico !== 'function') {
  const P = { help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>', list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M12 18v-6M9 15h6"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>' }
  window.bico = n => P[n] ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>` : ''
}

// Botão flutuante depois que a página carrega (e por baixo da ciência de privacidade, que vem antes).
function portalGuiasIniciar() {
  if (typeof guiaDefinir !== 'function') return
  guiaDefinir(PORTAL_GUIAS)
  guiaBotaoFlutuante()
}
