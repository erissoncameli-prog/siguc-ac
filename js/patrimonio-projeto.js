// Patrimônio — os bens de um projeto, item por item. Prefixo pat. Usado em Controle de bens, Fundo Amazônia e ASL (depois de js/patrimonio.js).
// O número de cada item sai de pat_relacao (banco): nenhuma tela conta fichas por conta própria.

// Item por item: comprado × com ficha. `gere` mostra o Reabrir.
function patPlanoHTML(plano, gere) {
  const q = plano.filter(p => p.quantidade != null), tot = q.reduce((s, p) => s + p.quantidade, 0), com = q.reduce((s, p) => s + Math.min(p.com_ficha, p.quantidade), 0)
  return `<div class="pat-plano">${q.length ? `<p class="pat-plano-tit"><b>${com} de ${tot}</b> unidades compradas têm ficha</p>` : ''}${plano.map(p => {
    const falta = patFalta(p), mais = p.quantidade != null && p.com_ficha > p.quantidade
    return `<div class="pat-item"><span class="pat-item-nome">${falta ? `<a class="imt-link" href="patrimonio.html?item=${encodeURIComponent(patIdPlano(p))}">${esc(p.item)} ${esc(p.nome)}</a>` : `${esc(p.item)} ${esc(p.nome)}`}${p.fechado ? `<span class="imt-meta">Nada mais a cadastrar: ${esc(p.fechado)}${gere ? ` <button type="button" class="imt-link pat-ligacao" data-pat="reabrir" data-v="${esc(p.projeto)}|${esc(p.item)}">Reabrir</button>` : ''}</span>` : ''}</span>
      ${p.quantidade == null ? '<span></span>' : `<span class="pat-barra" aria-hidden="true"><i style="width:${Math.min(100, p.com_ficha / Math.max(1, p.quantidade) * 100)}%"></i></span>`}<b class="${mais ? 'imt-erro' : ''}"${mais ? ' title="Mais fichas do que o previsto no plano"' : ''}>${p.quantidade == null ? patQuanto(p) : `${p.com_ficha} de ${p.quantidade}`}</b></div>`
  }).join('')}</div>`
}

// Carrega uma vez por tela. Quem não tem acesso ao Patrimônio (ou sem rede) segue sem o quadro: a tela do projeto não pode parar por isso.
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
  return `<h3>Bens${p && p.quantidade != null ? ` (${l.length} de ${p.quantidade})` : l.length ? ` (${l.length})` : ''}</h3>${l.length ? `<ul class="pat-bens-item">${l.map(b => `<li><a class="imt-link" href="patrimonio.html?item=${encodeURIComponent(b.id)}">${esc(patNome(b))}</a><span class="imt-meta">${esc([b.codigo, b.responsavel ? 'com ' + b.responsavel.nome : PAT_SITUACAO[b.situacao].rotulo.toLowerCase(), b.local].filter(Boolean).join(', '))}</span></li>`).join('')}</ul>` : ''}
    ${falta ? `<p><a class="btn btn-secondary" href="patrimonio.html?${rel.gere ? 'cadastrar' : 'item'}=${encodeURIComponent(rel.gere ? `${p.projeto}:${p.item}` : patIdPlano(p))}">${rel.gere ? 'Cadastrar os bens deste item' : 'Ainda sem ficha: ver no Patrimônio'}</a></p>` : ''}`
}
