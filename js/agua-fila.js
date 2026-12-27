// ── SIGUC Qualidade da Água — fila de coletas em colunas ──────
// O que Lançar Laudos e Conferência têm em comum: lista estreita (js/lista-detalhe.js) com a ficha da coleta ao lado
// (js/agua-ficha.js), os filtros e a coleta aberta no endereço, e a aba Números. Cada tela diz de onde vem a lista, os
// filtros, a linha e os números (js/agua-laudos.js, js/agua-conferencia.js).

const AQF = { tela: null, lista: null, modo: 'fila', aberta: '' }

// o: { id, chave, nome (da 1ª aba), sub, def, agrupar, agruparDe, textos, linha(c), topoAcoes(estreita), buscar() → { data, error }, numeros(lista, porStatus, total) → html }
async function aguaFilaMontar(raiz, o) {
  const { id } = o, q = aguaLerEndereco()
  AQF.o = o
  const aba = (modo, painel, rotulo, extra = '') => `<button type="button" role="tab" class="imt-modo" data-modo="${modo}" aria-controls="${painel}" aria-selected="false">${rotulo}${extra}</button>`
  raiz.innerHTML = `
    <div class="imt-alto"><div class="imt-modos" role="tablist" aria-label="O que ver">${aba('fila', id + '-fila', esc(o.nome), `<span class="imt-modo-n" id="${id}-total" hidden></span>`)}${aba('numeros', id + '-kpis', 'Números')}</div>
      <p class="imt-sub">${esc(o.sub)}</p><div id="${id}-acoes"></div></div>
    <div id="${id}-fila" role="tabpanel" aria-label="${esc(o.nome)}"></div>
    <div id="${id}-kpis" class="adash" role="tabpanel" aria-label="Números" hidden></div>`
  raiz.querySelector('.imt-modos').addEventListener('click', ev => { const b = ev.target.closest('[data-modo]'); if (b) aguaFilaModo(b.dataset.modo) })
  AQF.tela = imtCriar({
    id, ficha: id + '-ficha', el: document.getElementById(id + '-fila'), acoes: document.getElementById(id + '-acoes'), chave: o.chave, eu: () => appState.usuario?.id,
    def: o.def, lista: () => AQF.lista || [], agrupar: o.agrupar, agruparDe: o.agruparDe, fichaLarga: true, vaziaInteira: true,
    textos: { lista: 'Coletas', detalhe: 'Ficha da coleta', semFiltro: 'Nenhuma coleta com esses filtros.', escolha: 'Escolha uma coleta na lista.', detalheVazio: '', ...o.textos },
    topoAcoes: o.topoAcoes, linha: o.linha, propria: aguaFichaNaColuna(_aguaFilaFicha, () => AQF.tela),
    aoFiltrar: _aguaFilaEndereco, aoAbrir: coleta => { AQF.aberta = coleta; _aguaFilaEndereco() }, aoFechar: () => { AQF.aberta = ''; _aguaFilaEndereco() },
  })
  AQF.tela.filtro.busca = q.q || ''
  for (const k of Object.keys(o.def.campos)) AQF.tela.filtro[k] = q[k] || ''
  aguaFilaModo(q.ver === 'numeros' ? 'numeros' : 'fila')
  await aguaFilaCarregar(q.coleta)
}

// coleta = a que veio no endereço, para abrir junto
async function aguaFilaCarregar(coleta) {
  const { o, tela } = AQF
  const [{ data, error }, { data: situacoes }] = await Promise.all([o.buscar(), db.from('agua_coletas').select('status').is('excluido_em', null)])
  if (error) {
    console.error('[fila]', error)
    if (AQF.lista) toast('A lista não atualizou. Confira a internet.', 'error')     // a ficha aberta continua como está
    else tela.erro('As coletas não carregaram. Confira a internet. <button type="button" class="btn btn-sm btn-secondary" onclick="aguaFilaCarregar()">Tentar de novo</button>')
    return
  }
  const primeira = !AQF.lista, f = tela.filtro
  AQF.lista = data || []
  // filtro de um link antigo que não serve a nenhuma coleta de hoje: ignora, em vez de mostrar a lista vazia
  if (primeira) for (const [k, c] of Object.entries(o.def.campos)) if (f[k] && !AQF.lista.some(d => imtValores(c.valor(d)).includes(f[k]))) f[k] = ''
  const total = document.getElementById(o.id + '-total')
  total.textContent = AQF.lista.length
  total.hidden = !AQF.lista.length
  document.getElementById(o.id + '-kpis').innerHTML = o.numeros(AQF.lista, aguaContarPorStatus(situacoes), (situacoes || []).length)
  tela.desenhar(coleta)
}

// As setas da ficha andam na ordem em que a lista está na tela.
function _aguaFilaFicha(id, { auto } = {}) {
  return aguaFichaAbrir(id, { auto, lista: AQF.tela.grupos.flatMap(g => g.itens.map(c => c.id)), aoSalvar: () => aguaFilaCarregar() })
}

// Trocar de aba não mexe na ficha: o que foi digitado continua lá.
function aguaFilaModo(modo) {
  AQF.modo = modo
  document.querySelectorAll('.imt-modo').forEach(b => { const on = b.dataset.modo === modo; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); document.getElementById(b.getAttribute('aria-controls')).hidden = !on })
  AQF.tela.mostrar(modo === 'fila')
  _aguaFilaEndereco()
}

function _aguaFilaEndereco() {
  const { busca, todas, ...f } = AQF.tela.filtro
  aguaGravarEndereco({ q: busca.trim(), ...f, ver: AQF.modo === 'numeros' ? 'numeros' : '', coleta: AQF.aberta })
}
