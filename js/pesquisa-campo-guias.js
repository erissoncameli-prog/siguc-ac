// Pesquisa em campo: conteúdo dos guias. Dados puros (js/guia-app.js desenha). Regras de texto em docs/ajuda/plano.md (§4).
// Mudou um texto ⇒ versao + 1. O guia nunca troca de tela nem mexe no que foi digitado.
const PESQUISA_GUIAS = {
  escopo: 'pesquisa-app', titulo: 'Ajuda',
  guias: [
    { slug: 'antes-de-ir', titulo: 'Antes de ir a campo', icone: 'download', versao: 1, resumo: 'Faça com internet.', passos: [
      { titulo: 'Atualize', icone: 'refresh-cw', alvo: '#btn-atualizar', texto: 'Toque em **Atualizar** antes de sair. O app guarda as credenciais e as idas no aparelho.' },
      { titulo: 'Confira a data', icone: 'clock', alvo: '#home-dados', texto: 'Aqui aparece de quando são os dados. Sem internet, o app mostra o que foi guardado nesse dia.' },
    ] },
    { slug: 'credencial', titulo: 'Mostrar a credencial', icone: 'user', versao: 1, resumo: 'Para o gestor da UC conferir.', passos: [
      { titulo: 'Abra a credencial', icone: 'user', alvo: '#home-minhas', texto: 'Toque em **Credencial** e escolha a pessoa. Ela abre até sem internet.' },
      { titulo: 'Leve um documento', icone: 'check', texto: 'A credencial vale junto com o documento de identidade.' },
    ] },
    { slug: 'coleta', titulo: 'Registrar uma coleta', icone: 'edit', versao: 2, resumo: 'Com o ponto, a hora e a foto.', passos: [
      { titulo: 'Toque em Nova coleta', icone: 'edit', alvo: '#home-minhas', texto: 'Preencha o nome comum ou o científico e quem coletou. O ponto vem do GPS.' },
      { titulo: 'Fotografe', icone: 'camera', texto: 'Mostre o material coletado, sem pessoas. Cabem até 5 fotos. Se o celular fechar o app, o que você digitou continua lá.' },
      { titulo: 'Espécie ameaçada', icone: 'alert-triangle', texto: 'Marque a opção. O ponto exato nunca é divulgado.' },
      { titulo: 'Guarde', icone: 'check', texto: 'Fica no aparelho e vai para a SEMA quando houver internet. Com sinal fraco, os dados vão primeiro e as fotos depois. Veja em **Envios** o que ainda falta.' },
    ] },
    { slug: 'corrigir-coleta', titulo: 'Corrigir uma coleta', icone: 'edit', versao: 1, resumo: 'Até a SEMA conferir.', passos: [
      { titulo: 'Abra a lista', icone: 'list', alvo: '#home-minhas', texto: 'Toque em **Ver coletas**. A que precisa de correção mostra o motivo em vermelho.' },
      { titulo: 'Corrija', icone: 'edit', texto: 'Toque em **Corrigir**, mude o que estiver errado e guarde. O ponto só muda se você digitar outro.' },
      { titulo: 'Quando trava', icone: 'check', texto: 'Depois que a SEMA confere, a coleta não muda mais. Fale com o gestor da UC.' },
      { titulo: 'Registrou por engano?', icone: 'trash', texto: 'No fim da tela de correção, use **Excluir esta coleta** e diga o motivo.' },
    ] },
    { slug: 'conferir', titulo: 'Conferir uma equipe', icone: 'search', versao: 1, resumo: 'Para o gestor da UC.', passos: [
      { titulo: 'Leia o QR', icone: 'search', alvo: '#btn-conferir', texto: 'Toque em **Conferir credencial** e aponte a câmera. Se não ler, digite o número que está embaixo do QR.' },
      { titulo: 'Compare', icone: 'user', texto: 'Veja o nome no documento da pessoa, a validade e se a pesquisa permite coleta.' },
      { titulo: 'Registre', icone: 'check', texto: 'Marque **Regular** ou **Irregular**. Se irregular, conte o que encontrou.' },
    ] },
  ],
}
