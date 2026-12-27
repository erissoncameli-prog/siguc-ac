// Painel do Gestor: três abas sobre a mesma peça (js/lista-detalhe.js). Cada aba é montada na primeira vez em que é aberta.
// Endereço: ?visao=imac|cancelamentos|avisos (&demanda=<id> abre a demanda). Sem ?visao=, abre nas Demandas ao IMAC.
const PG_MODOS = [
  { id: 'imac', rotulo: 'Demandas ao IMAC', icone: 'file-text', raiz: 'imd-raiz', montar: imdMontar, tela: () => IMD.tela },
  { id: 'cancelamentos', rotulo: 'Cancelamentos observados', icone: 'map', raiz: 'pg-cancelamentos', montar: canMontar, tela: () => CAN.tela },
  { id: 'avisos', rotulo: 'Avisos', icone: 'bell', raiz: 'pg-avisos', montar: aviMontar, tela: () => AVI.tela },
]
let _pgModo = ''

async function pgIniciar() {
  if (!await carregarUsuario()) { location.href = '../index.html'; return }
  document.getElementById('app').innerHTML = gerarLayout('Painel do Gestor', 'painel-gestor') + `<div class="fade-in">
    <div class="imt-alto"><div class="imt-modos" role="tablist" aria-label="O que acompanhar">${PG_MODOS.map(m =>
      `<button type="button" role="tab" class="imt-modo" aria-selected="false" aria-controls="${m.raiz}" data-modo="${m.id}">${bico(m.icone)} ${m.rotulo}${m.id === 'avisos' ? '<span class="imt-modo-n" id="pg-n-avisos" hidden></span>' : ''}</button>`).join('')}</div><div id="imd-acoes"></div></div>
    ${PG_MODOS.map(m => `<div id="${m.raiz}" role="tabpanel" aria-label="${m.rotulo}" hidden></div>`).join('')}</div></div></div>`
  document.querySelector('.imt-modos').addEventListener('click', ev => { const b = ev.target.closest('[data-modo]'); if (b) mudarModo(b.dataset.modo) })
  const q = new URLSearchParams(location.search), visao = q.get('visao')
  await Promise.all([
    aviCarregar(),
    db.from('usuarios').select('id, nome_completo').eq('ativo', true).order('nome_completo').then(r => { AVI.usuarios = r.data || [] }),
    mudarModo(PG_MODOS.some(m => m.id === visao) ? visao : 'imac', q.get('demanda')),
  ])
  _sigucBarCompleta()
}

async function mudarModo(id, item) {
  const antes = PG_MODOS.find(m => m.id === _pgModo), m = PG_MODOS.find(x => x.id === id)
  if (antes && antes !== m && antes.tela() && !(await antes.tela().podeDescartar())) return
  _pgModo = id
  document.querySelectorAll('.imt-modo').forEach(b => { const on = b.dataset.modo === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }) })   // no celular a faixa rola
  for (const x of PG_MODOS) {
    document.getElementById(x.raiz).hidden = x !== m
    if (x.tela()) x.tela().mostrar(x === m)
  }
  try { history.replaceState(null, '', `${location.pathname}?visao=${id}${item ? '&demanda=' + encodeURIComponent(item) : ''}`) } catch (_) { /* sem histórico */ }
  if (!m.tela()) await m.montar(document.getElementById(m.raiz), document.getElementById('imd-acoes'))
  if (item) m.tela().abrir(item)
}
