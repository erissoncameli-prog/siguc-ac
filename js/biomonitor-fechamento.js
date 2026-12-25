// ── SIGUC Biomonitor · Fechamento da temporada (contado × estimado) ─────
// Fonte única do quadro mostrado no relatório, no Relatório Científico e na
// aba Dados do app. Só desenha o que a RPC bio_fechamento_temporada devolve
// (migration 398b) — nenhuma conta aqui.
// `f` null (temporada sem fechamento) ⇒ string vazia.
function _bfeEsc(t) {
  return String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}
function _bfeN(v) { return v == null ? '—' : Number(v).toLocaleString('pt-BR') }
function _bfeData(iso) { return iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—' }

// Parcela estimada a SOMAR aos números contados de uma tela (cartões e roscas).
// Só vale se a tela conta os MESMOS ninhos encerrados do fechamento: filtro que
// o fechamento não conhece (espécie, UC) ⇒ null, e a tela segue só com o contado.
function bioFechamentoParcela(f, ninhosEncerradosDaTela) {
  if (!f || !(Number(f.ninhos_encerrados) > 0) || Number(f.ninhos_encerrados) !== Number(ninhosEncerradosDaTela)) return null
  const n = c => Number(f[c]) || 0
  return { filhotes: n('soltos_estimados'), ninhosPredados: n('predados_estimados'),
           ovosPredados: n('ovos_predados_estimados'), ovosGorados: n('ovos_gorados_estimados') }
}
// "2.189 contados + 4.311 estimados"
function bioFechamentoSub(contado, estimado) { return `${_bfeN(contado || 0)} contados + ${_bfeN(estimado)} estimados` }

function bioFechamentoHTML(f, opts) {
  if (!f || !(Number(f.ninhos) > 0)) return ''
  const o = opts || {}
  const linha = (lbl, cont, est, tot) =>
    `<tr><th scope="row">${lbl}</th><td>${_bfeN(cont)}</td><td>${_bfeN(est)}</td><td><b>${_bfeN(tot)}</b></td></tr>`
  const predador = f.predador ? ` por ${_bfeEsc(f.predador)}` : ''
  const praias = (f.praias || []).length > 1
    ? `<div class="bfe-rolar table-wrap"><table class="bfe-tab"><thead><tr><th scope="col">Filhotes soltos por praia</th><th scope="col">Contados</th><th scope="col">Estimados</th><th scope="col">Ninhos s/ registro</th></tr></thead><tbody>${
        f.praias.map(p => `<tr><th scope="row">${_bfeEsc(p.praia)}</th><td>${_bfeN(p.soltos_contados)}</td><td>${_bfeN(p.soltos_estimados)}</td><td>${_bfeN(p.ninhos_encerrados)}</td></tr>`).join('')
      }</tbody></table></div>` : ''
  return `<div class="bfe">
    ${o.semTitulo ? '' : '<h3 class="bfe-tit">Fechamento da temporada</h3>'}
    <p class="bfe-frase"><b>${_bfeN(f.soltos_total)} filhotes soltos</b>: ${_bfeN(f.soltos_contados)} contados e ${_bfeN(f.soltos_estimados)} estimados. Soltura em ${_bfeData(f.data_soltura)}.</p>
    <div class="bfe-rolar table-wrap"><table class="bfe-tab">
      <thead><tr><th scope="col"></th><th scope="col">Contado</th><th scope="col">Estimado</th><th scope="col">Total</th></tr></thead>
      <tbody>
        ${linha('Filhotes soltos', f.soltos_contados, f.soltos_estimados, f.soltos_total)}
        ${Number(f.predados_total) > 0 ? linha(`Ninhos predados${predador}`, f.predados_contados, f.predados_estimados, f.predados_total) : ''}
      </tbody></table></div>
    ${Number(f.ninhos_encerrados) > 0 ? `<p class="bfe-nota">${_bfeN(f.ninhos_encerrados)} ninhos (${_bfeN(f.ovos_encerrados)} ovos) foram encerrados sem registro individual. Estimativa para esses ovos: ${_bfeN(f.soltos_estimados)} viraram filhotes soltos, ${_bfeN(f.ovos_predados_estimados)} foram predados e ${_bfeN(f.ovos_gorados_estimados)} goraram.</p>` : ''}
    ${praias}
    <p class="bfe-nota">As taxas por ninho usam só os ${_bfeN(f.ninhos_conferidos)} ninhos com eclosão conferida e os perdidos registrados. ${_bfeEsc(f.metodo || '')} Lançado por ${_bfeEsc(f.lancado_por || '—')} em ${_bfeData(f.lancado_em)}.</p>
  </div>`
}
