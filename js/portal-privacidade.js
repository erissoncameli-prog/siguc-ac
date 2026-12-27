// Política de Privacidade da Área do Pesquisador (pages/privacidade-pesquisador.html), aberta a quem não tem conta.
// O texto vive no banco (lgpd_documentos, tipo 'politica_pesquisa', migration 422): mudar = versão nova lá, nunca aqui.
// O contato vem de config_sistema: designado o Encarregado em Configurações › Privacidade, o nome aparece sozinho.
const pvPar = (t, v) => v ? `<dt>${t}</dt><dd>${v}</dd>` : ''
function pvContato(dados) {
  const enc = dados.encarregado || {}, sec = dados.secretaria || {}, email = enc.email || sec.email, tel = enc.telefone || sec.telefone
  return `<h2>Fale com a SEMA</h2>
    <p class="pt-txt">${enc.nome ? 'Quem cuida dos pedidos sobre dados pessoais é o Encarregado pelo Tratamento de Dados Pessoais.' : 'O Encarregado pelo Tratamento de Dados Pessoais ainda não foi designado. Até lá, quem responde é a própria Secretaria, por este contato.'}</p>
    <dl class="pt-resumo">${pvPar('Encarregado', esc(enc.nome))}${pvPar('Designação', esc(enc.portaria))}${pvPar('E-mail', email && `<a href="mailto:${esc(email)}">${esc(email)}</a>`)}${pvPar('Telefone', esc(tel))}${pvPar('Endereço', esc(sec.endereco))}</dl>
    <p class="pt-txt">Tem conta? Faça o pedido em <a href="perfil-pesquisador.html#lgpd-solic-form">Meus dados</a>.</p>`
}
// No celular cada linha da tabela vira um cartão: a célula leva o nome da coluna.
function pvTabelas(raiz) {
  raiz.querySelectorAll('table').forEach(t => {
    const nomes = [...t.querySelectorAll('th')].map(h => { h.scope = 'col'; return h.textContent })
    t.querySelectorAll('tbody tr').forEach(l => [...l.children].forEach((c, i) => { c.dataset.col = nomes[i] }))
  })
}
ptIniciar(async () => {
  try {
    const [doc, cfg] = await Promise.all([lgpdDocumentoVigente('politica_pesquisa'), db.from('config_sistema').select('dados').eq('id', 1).maybeSingle()])
    if (!doc) throw new Error('política não encontrada')
    $('pv-versao').textContent = `Versão ${doc.versao}, em vigor desde ${new Date(doc.vigente_desde + 'T12:00:00').toLocaleDateString('pt-BR')}.`
    const texto = $('pv-texto'); texto.innerHTML = lgpdMarkdown(doc.conteudo_md); pvTabelas(texto)
    const itens = [...texto.querySelectorAll('h2')].map((h, i) => { h.id = 'parte-' + i; return `<li><a href="#parte-${i}">${h.innerHTML}</a></li>` })
    $('pv-indice').querySelector('ul').innerHTML = itens.join('') + '<li><a href="#contato">Fale com a SEMA</a></li>'
    $('contato').innerHTML = pvContato(cfg?.data?.dados || {})
    $('pv-hash').textContent = 'Código de conferência do texto (SHA-256): ' + doc.hash_sha256
    for (const id of ['pv-acoes', 'pv-indice', 'contato', 'pv-hash']) $(id).hidden = false
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView()   // o destino só existe agora
  } catch (e) {
    console.error('[privacidade]', e)
    $('pv-versao').textContent = 'Não foi possível abrir a política agora. Recarregue a página em alguns minutos.'
    $('pv-texto').innerHTML = '<p>Enquanto isso, você pode ler a <a href="privacidade.html">Política de Privacidade do Sigabio</a>.</p>'
  }
})
$('pv-imprimir').addEventListener('click', () => print())
