// Patrimônio — os bens de um projeto, item por item. Prefixo pat. Usado em Controle de bens, Fundo Amazônia e ASL (depois de js/patrimonio.js).
// O número de cada item sai de pat_relacao (banco): nenhuma tela conta fichas por conta própria.

// Item por item: comprado × com ficha. `gere` mostra o Reabrir.
function patPlanoHTML(plano, gere) {
  const q = plano.filter(p => p.quantidade != null), tot = q.reduce((s, p) => s + p.quantidade, 0), com = q.reduce((s, p) => s + Math.min(p.com_ficha, p.quantidade), 0)
  return `<div class="pat-plano">${q.length ? `<p class="pat-plano-tit"><b>${com} de ${tot}</b> unidades compradas têm ficha</p>` : ''}${plano.map(p => {
    const falta = patFalta(p), mais = p.quantidade != null && p.com_ficha > p.quantidade
    return `<div class="pat-item"><span class="pat-item-nome">${falta ? `<a class="pat-lk" href="patrimonio.html?item=${encodeURIComponent(patIdPlano(p))}">${esc(p.item)} ${esc(p.nome)}</a>` : `${esc(p.item)} ${esc(p.nome)}`}${p.fechado ? `<span class="pat-meta">Nada mais a cadastrar: ${esc(p.fechado)}${gere ? ` <button type="button" class="pat-lk" data-pat="reabrir" data-v="${esc(p.projeto)}|${esc(p.item)}">Reabrir</button>` : ''}</span>` : ''}</span>
      ${p.quantidade == null ? '<span></span>' : `<span class="pat-barra" aria-hidden="true"><i style="width:${Math.min(100, p.com_ficha / Math.max(1, p.quantidade) * 100)}%"></i></span>`}<b class="${mais ? 'pat-passou' : ''}"${mais ? ' title="Mais fichas do que o previsto no plano"' : ''}>${p.quantidade == null ? patQuanto(p) : `${p.com_ficha} de ${p.quantidade}`}</b></div>`
  }).join('')}</div>`
}

// Carrega uma vez por tela. Quem não tem acesso ao Patrimônio (ou sem rede) segue sem o quadro: a tela do projeto não pode parar por isso.
// A aba "Bens" do Fundo Amazônia: o que falta, os bens e a relação para a prestação de contas
async function patAbaProjeto(el, projeto) {
  const rel = await patDoProjeto(projeto)
  if (!el.isConnected) return
  if (!rel) { el.innerHTML = '<p class="mesa-nota">Os bens não carregaram, ou você não tem acesso a eles.</p>'; return }
  const compras = rel.plano.filter(p => p.comprado), t = patSoma(rel)
  el.innerHTML = `<section class="card pat-cx"><h2>O que foi comprado e o que tem ficha</h2>${compras.length ? patPlanoHTML(compras, false) : '<p>Nenhuma compra de bens concluída neste projeto.</p>'}</section>
    <section class="card pat-cx"><div class="pat-lista-cab"><h2>Bens do projeto</h2>${rel.bens.length ? `<span class="pat-baixar">${[['xlsx', 'Excel'], ['pdf', 'PDF']].map(([f, r]) => `<button type="button" class="btn btn-sm btn-secondary" data-relacao="${f}">${bico('download')} ${r}</button>`).join('')}</span>` : ''}</div>
      ${rel.bens.length ? `<p class="pat-meta">${t.texto}, ${patBRL(t.valor)}. ${t.tambem}</p><div class="table-wrap"><table><thead><tr><th>Número</th><th>Bem</th><th>Item</th><th>Situação</th><th>Onde está</th></tr></thead><tbody>${rel.bens.map(b => `<tr><td><a class="pat-lk" href="patrimonio.html?item=${encodeURIComponent(b.id)}">${esc(b.codigo)}</a></td><td>${esc(patNome(b))}</td>
        <td>${b.compra && b.compra.projeto === projeto ? esc(b.compra.item || '') : 'Usado pelo projeto'}</td><td>${PAT_SITUACAO[b.situacao].rotulo}</td><td>${esc([b.setor, b.local].filter(Boolean).join(', '))}</td></tr>`).join('')}</tbody></table></div>` : `<p>Nenhum bem com ficha ainda. ${rel.gere ? '<a class="pat-lk" href="patrimonio.html">Cadastrar pela nota fiscal</a>' : 'O cadastro é feito por quem cuida do patrimônio.'}</p>`}</section>`
  el.querySelectorAll('[data-relacao]').forEach(b => b.addEventListener('click', () => patBaixarRelacao(b, projeto, b.dataset.relacao)))
}

const _patRel = {}
async function patDoProjeto(projeto) {
  if (_patRel[projeto]) return _patRel[projeto]
  const { data, error } = await db.rpc('pat_relacao', { p_projeto: projeto })
  if (error) { console.warn('[patrimonio]', error.message); return null }
  return (_patRel[projeto] = data)
}
const patBensDoItem = (rel, item) => rel.bens.filter(b => b.compra && b.compra.projeto === rel.projeto.codigo && b.compra.item === item)
// Lista curta para a ficha do item ou da demanda
function patBensHTML(rel, item) {
  const l = patBensDoItem(rel, item), p = rel.plano.find(x => x.item === item), falta = p ? patFalta(p) : 0
  if (!l.length && !falta) return ''
  return `<h3>Bens${p && p.quantidade != null ? ` (${l.length} de ${p.quantidade})` : l.length ? ` (${l.length})` : ''}</h3>${l.length ? `<ul class="pat-bens-item">${l.map(b => `<li><a class="pat-lk" href="patrimonio.html?item=${encodeURIComponent(b.id)}">${esc(patNome(b))}</a><span class="pat-meta">${esc([b.codigo, b.responsavel ? 'com ' + b.responsavel.nome : PAT_SITUACAO[b.situacao].rotulo.toLowerCase(), b.local].filter(Boolean).join(', '))}</span></li>`).join('')}</ul>` : ''}
    ${falta ? `<p><a class="btn btn-secondary" href="patrimonio.html?${rel.gere ? 'cadastrar' : 'item'}=${encodeURIComponent(rel.gere ? `${p.projeto}:${p.item}` : patIdPlano(p))}">${rel.gere ? 'Cadastrar os bens deste item' : 'Ainda sem ficha: ver no Patrimônio'}</a></p>` : ''}`
}
