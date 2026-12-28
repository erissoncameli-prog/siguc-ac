// ── Biomonitor · Taxas e fechamento da temporada (contado × estimado) ───
// Fonte única dos dois quadros mostrados no relatório, no Relatório Científico
// e na aba Dados do app. Só desenha o que vem do banco (bio_taxas_temporada,
// migration 443, e bio_fechamento_temporada, 398b) — nenhuma conta aqui.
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
    <p class="bfe-nota">${_bfeEsc(f.metodo || '')} Lançado por ${_bfeEsc(f.lancado_por || '—')} em ${_bfeData(f.lancado_em)}.</p>
  </div>`
}

// ── Taxas (bio_taxas_temporada) ─────────────────────────────────────────
function bioPct(v) { return v == null ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%' }

// Destino dos ovos postos: soma sempre o total da postura.
const BIO_DESTINO_OVOS = [
  { k: 'filhotes',  lbl: 'Viraram filhote',             cor: '#2A9D6F' },
  { k: 'goraram',   lbl: 'Goraram ou não nasceram',     cor: '#9CA3AF' },
  { k: 'perdidos',  lbl: 'Predados ou perdidos',        cor: '#EF4444' },
  { k: 'mortos',    lbl: 'Filhotes mortos no ninho',    cor: '#1A6B8C' },
  { k: 'diferenca', lbl: 'Diferença de contagem',       cor: '#C9A84C' },
]

// Os dois números de destaque, com a frase que diz de onde saíram. Sem taxa da
// temporada (em andamento ou filtro que corta o fechamento), valem os conferidos.
function bioTaxasResumo(t) {
  const c = (t && t.conferidos) || {}, m = t && t.temporada, n = _bfeN
  if (m) return {
    taxa:   { rotulo: 'Ovos que viraram filhote', valor: bioPct(m.taxa_pct), sub: `${m.estimada ? 'estimativa: ' : ''}${n(m.filhotes)} filhotes de ${n(m.ovos_postos)} ovos postos` },
    ninhos: { rotulo: 'Ninhos com filhote', valor: bioPct(m.nidificacao_pct), sub: m.estimada
      ? `estimativa: ${n(m.com_filhote)} de ${n(t.ninhos)} ninhos, entre ${bioPct(m.nidificacao_min_pct)} e ${bioPct(m.nidificacao_max_pct)}` : `${n(m.com_filhote)} de ${n(t.ninhos)} ninhos` },
    predacao: { rotulo: 'Ninhos predados', valor: bioPct(m.predacao_pct), sub: `${n(m.predados)} de ${n(t.ninhos)} ninhos${m.predados > m.predados_contados ? `, ${n(m.predados - m.predados_contados)} estimados` : ''}` },
  }
  return {
    taxa:   { rotulo: 'Ovos que viraram filhote', valor: bioPct(c.taxa_pct), sub: `só nos ${n(c.ninhos)} ninhos conferidos, de ${n(t && t.ninhos)}` },
    ninhos: { rotulo: 'Ninhos com filhote', valor: bioPct(c.nidificacao_pct), sub: `${n(c.com_filhote)} de ${n(c.desfecho)} ninhos com desfecho registrado` },
    predacao: null,
  }
}

// opts.link: endereço da lista de ninhos a conferir (só na mesa).
function bioTaxasHTML(t, opts) {
  const c = t && t.conferidos
  if (!c || !(c.desfecho > 0 || t.temporada)) return ''
  const o = opts || {}, m = t.temporada, n = _bfeN, r = bioTaxasResumo(t)
  const parte = `${n(c.ninhos)} de ${n(t.ninhos)} ninhos`
  const falta = t.motivo === 'em_andamento'
    ? `${n(c.sem_desfecho)} ninhos ainda não têm desfecho. A taxa da temporada sai quando todos tiverem.`
    : `Neste filtro não dá para calcular a taxa da temporada: ${n(c.encerrados)} ninhos foram encerrados sem registro individual, e o total informado existe só por praia berçário.`
  const itens = m ? BIO_DESTINO_OVOS.map(x => ({ ...x, v: Number(m[x.k]) || 0, est: Number(m[x.k + '_estimados']) || 0 })).filter(x => x.v !== 0) : []
  const p = v => bioPct(100 * v / m.ovos_postos)
  const conferir = t.a_conferir > 0
    ? `<p class="bfe-nota">Em ${n(t.a_conferir)} ninhos abertos a contagem não fecha com a postura.${o.link ? ` <a href="${_bfeEsc(o.link)}">Ver os ninhos a conferir</a>` : ''}</p>` : ''
  return `<div class="bfe bfe-taxas">
    <div class="bfe-topo"><span class="bfe-num">${r.taxa.valor}</span>
      <p class="bfe-frase"><b>${m ? 'dos ovos postos viraram filhote' : 'dos ovos viraram filhote, nos ninhos conferidos'}</b>${m && m.estimada ? ' <span class="bfe-est">Estimativa</span>' : ''}<br>
        ${m ? `${n(m.filhotes)} filhotes de ${n(m.ovos_postos)} ovos, em ${n(t.ninhos)} ninhos.` : `São ${parte}. ${falta}`}</p></div>
    ${itens.length ? `<div class="bfe-barra" role="img" aria-label="${_bfeEsc(itens.map(x => `${x.lbl}: ${p(x.v)}`).join(', '))}">${itens.filter(x => x.v > 0).map(x => `<i style="flex:${x.v};background:${x.cor}"></i>`).join('')}</div>
    <div class="bfe-rolar table-wrap"><table class="bfe-tab"><thead><tr><th scope="col">Destino dos ovos</th><th scope="col">Ovos</th><th scope="col">Parte</th><th scope="col">Estimados</th></tr></thead><tbody>
      ${itens.map(x => `<tr><th scope="row"><i class="bfe-cor" style="background:${x.cor}"></i>${x.lbl}</th><td>${n(x.v)}</td><td>${p(x.v)}</td><td>${x.est ? n(x.est) : '—'}</td></tr>`).join('')}
      <tr class="bfe-total"><th scope="row">Ovos postos</th><td>${n(m.ovos_postos)}</td><td>100%</td><td></td></tr></tbody></table></div>` : ''}
    <dl class="bfe-linhas">
      ${m ? `<div><dt>Ninhos com filhote</dt><dd><b>${r.ninhos.valor}</b> ${m.estimada
        ? `${m.com_filhote == null ? '' : `Cerca de ${n(m.com_filhote)} de ${n(t.ninhos)}: ${n(m.com_filhote_contados)} contados e ${n(m.com_filhote_estimados)} estimados. A conta usa a média dos ninhos abertos, ${Number(m.media_filhotes_ninho).toLocaleString('pt-BR')} filhotes por ninho. `}O número real deve ficar entre ${n(m.com_filhote_min)} (${bioPct(m.nidificacao_min_pct)}) e ${n(m.com_filhote_max)} (${bioPct(m.nidificacao_max_pct)}).`
        : `${n(m.com_filhote)} de ${n(t.ninhos)}.`}</dd></div>
      ${m.predados > 0 ? `<div><dt>Ninhos predados</dt><dd><b>${r.predacao.valor}</b> ${r.predacao.sub}.</dd></div>` : ''}
      ${m.estimada && c.ninhos > 0 ? `<div><dt>Só os ninhos conferidos</dt><dd><b>${bioPct(c.taxa_pct)}</b> dos ovos viraram filhote, em ${parte}. A equipe abriu e contou só estes; o número não vale para a temporada toda.</dd></div>` : ''}`
      : `<div><dt>Ninhos com filhote</dt><dd><b>${r.ninhos.valor}</b> ${r.ninhos.sub}.</dd></div>`}
    </dl>
    ${conferir}
  </div>`
}
