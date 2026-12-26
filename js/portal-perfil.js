// Meus dados (pages/perfil-pesquisador.html): cadastro e pedidos de privacidade (LGPD, art. 18)
const PERFIL = { nome_completo: 'nome', rg: 'rg', telefone: 'tel', instituicao: 'inst', titulacao: 'tit', area_formacao: 'area', especialidade: 'esp', lattes: 'lattes', logradouro: 'logradouro', numero: 'numero', complemento: 'complemento', bairro: 'bairro', municipio: 'municipio', uf: 'uf', pais: 'pais' }
const LGPD_TIPO = { acesso: 'Ver os meus dados', correcao: 'Corrigir um dado', exclusao: 'Excluir os meus dados', portabilidade: 'Receber uma cópia dos meus dados', compartilhamento: 'Saber com quem são compartilhados', outro: 'Outro assunto' }
const LGPD_STATUS = { recebida: 'Recebido', em_analise: 'Em análise', respondida: 'Respondido', indeferida: 'Negado' }
let _conta = null
$('p-tit').innerHTML = ptOpcoes(PT_TITULACAO); $('p-area').innerHTML = ptOpcoes(PT_AREA)
$('lgpd-tipo').innerHTML = Object.entries(LGPD_TIPO).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')

ptIniciar(async () => {
  _conta = await ptExigirConta(); if (!_conta) return
  for (const [col, id] of Object.entries(PERFIL)) $('p-' + id).value = String(_conta[col] || '').trim()
  $('p-email').value = _conta.email || ''; $('p-cpf').value = ptCPF(_conta.cpf); $('p-pais').value ||= 'Brasil'
  $('p-cep').value = String(_conta.cep || '').replace(/^(\d{5})(\d{3})$/, '$1-$2')
  $('loading').hidden = true; $('conteudo').hidden = false
  portalGuiasIniciar(); lgpdLista()
})

$('p-cep').addEventListener('input', async ev => {
  const n = ev.target.value.replace(/\D/g, '').slice(0, 8); ev.target.value = n.length > 5 ? n.slice(0, 5) + '-' + n.slice(5) : n
  if (n.length !== 8) return
  try {
    const d = await (await fetch(`https://viacep.com.br/ws/${n}/json/`)).json()
    if ($('p-cep').value.replace(/\D/g, '') !== n) return   // já mudou enquanto buscava
    if (d.erro) return ptErros([['p-cep', 'CEP não encontrado. Confira ou preencha o endereço à mão.']])
    ptErros([]); for (const [id, c] of [['logradouro', 'logradouro'], ['bairro', 'bairro'], ['municipio', 'localidade'], ['uf', 'uf']]) if (d[c]) $('p-' + id).value = d[c]
  } catch (_) { ptAviso('A busca de CEP não respondeu. Preencha o endereço à mão.', true) }
})

$('form-perfil').addEventListener('submit', async ev => {
  ev.preventDefault(); ptCaixa('msg-erro', '')
  const val = id => $('p-' + id).value.trim()
  if (!ptErros([!val('nome') && ['p-nome', 'Escreva o seu nome.'], !val('inst') && ['p-inst', 'Escreva a sua instituição.'], !val('tit') && ['p-tit', 'Escolha a titulação.']])) return
  const volta = ptEspera($('btn-salvar'), 'Salvando…')
  const linha = { ...Object.fromEntries(Object.entries(PERFIL).map(([c, id]) => [c, val(id) || null])), cep: val('cep').replace(/\D/g, '') || null, pais: val('pais') || 'Brasil' }
  const { error } = await db.from('pesquisadores').update(linha).eq('id', _conta.id)
  volta()
  if (error) ptCaixa('msg-erro', 'Não foi possível salvar agora. Tente de novo.'); else ptAviso('Alterações salvas')
})

async function lgpdLista() {
  const { data, error } = await db.from('lgpd_solicitacoes_titular').select('id,tipo,descricao,status,resposta,criado_em').order('criado_em', { ascending: false })
  $('lgpd-solic-lista').innerHTML = error ? '<li>Não foi possível buscar os seus pedidos anteriores.</li>' : (data || []).map(s =>
    `<li><div><b>${esc(LGPD_TIPO[s.tipo] || s.tipo)}</b><small>${new Date(s.criado_em).toLocaleDateString('pt-BR')}</small><p class="ac-pre">${esc(s.descricao)}</p>${s.resposta ? `<p class="ac-pre"><b>Resposta:</b> ${esc(s.resposta)}</p>` : ''}</div><span class="pt-sit ${s.status === 'respondida' ? 'bem' : ''}">${esc(LGPD_STATUS[s.status] || s.status)}</span></li>`).join('')
}
$('lgpd-solic-form').addEventListener('submit', async ev => {
  ev.preventDefault()
  const descricao = $('lgpd-desc').value.trim()
  if (!ptErros([!descricao && ['lgpd-desc', 'Conte o que você precisa.']])) return
  const volta = ptEspera($('lgpd-solic-btn'), 'Enviando…')
  const { error } = await db.from('lgpd_solicitacoes_titular').insert({ tipo: $('lgpd-tipo').value, descricao })   // usuario_id tem DEFAULT auth.uid()
  volta()
  if (error) return ptAviso('Não foi possível enviar agora. O texto continua aqui.', true)
  $('lgpd-desc').value = ''; ptAviso('Pedido enviado'); lgpdLista()
})
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-lgpd]'); if (!b) return
  const d = await lgpdDocumentoVigente(b.dataset.lgpd)
  if (!d) return ptAviso('Não foi possível abrir o documento agora.', true)
  ptJanela(`<h2>${esc(d.titulo)}</h2><p class="pt-dica">Versão ${esc(d.versao)}, em vigor desde ${new Date(d.vigente_desde + 'T12:00:00').toLocaleDateString('pt-BR')}</p>`, lgpdMarkdown(d.conteudo_md), '<button type="button" class="btn btn-secondary" data-fechar>Fechar</button>', true)
})
