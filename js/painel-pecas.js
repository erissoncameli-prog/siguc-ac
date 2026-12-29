// Peças dos painéis com números: cartão, número grande, barras deitadas, colunas por mês e barra dividida. Prefixo re (nasceram no Painel de
// reuniões); estilo em css/reunioes.css. Usadas pelo Painel de reuniões e pelo dos Chamados de TI. Depois de js/config.js e js/reunioes.js.
// São HTML com texto: o número está sempre escrito, a barra só compara, e o leitor de tela lê tudo sem tabela à parte.

const reCaixa = (titulo, sub, html, id) => `<section class="card re-cx"${id ? ` id="${id}"` : ''}><h3>${titulo}</h3>${sub ? `<p class="re-sub">${sub}</p>` : ''}${html}</section>`
const reKpi = (valor, rotulo, sub) => `<div class="kpi-card neutro"><div class="kpi-valor">${valor}</div><div class="kpi-label">${rotulo}</div>${sub ? `<div class="kpi-sub">${sub}</div>` : ''}</div>`
// barra deitada, com o número ao lado: o texto diz tudo, a barra só compara
const reLinha = (nome, n, max, pct) => `<span class="re-nome">${esc(nome)}</span><span class="re-trilho" aria-hidden="true"><i style="width:${max ? (n || 0) / max * 100 : 0}%"></i></span><b>${n == null ? '—' : n + (pct ? '%' : '')}</b>`
const reBarras = l => { const m = Math.max(1, ...l.map(x => x.n)); return `<ul class="re-barras">${l.map(x => `<li>${reLinha(x.nome, x.n, m)}</li>`).join('')}</ul>` }
// max: a mesma escala em dois gráficos lado a lado
const reColunas = (l, k, max) => { const m = max || Math.max(1, ...l.map(c => c[k])); return `<ul class="re-colunas">${l.map(c => `<li><b>${c[k]}</b><i aria-hidden="true" style="height:${Math.round(c[k] / m * 80)}px"></i><span>${c.rotulo}${c.ano ? `<br>${c.ano}` : ''}</span></li>`).join('')}</ul>` }
const reLegenda = l => `<ul class="re-legenda">${l.map(([c, r]) => `<li><i class="re-${c}"></i>${r}</li>`).join('')}</ul>`
// partes: [classe, nome, n]. Na fatia fina o número não cabe: fica no título e no texto para leitor de tela.
function rePilha(rotulo, partes, pct, nota) {
  const t = reuSoma(partes, p => p[2]), txt = p => pct ? reuPct(p[2], t) + '%' : String(p[2])
  return `<li><span class="re-nome">${esc(rotulo)}</span>${t ? `<span class="re-pilha" aria-hidden="true">${partes.filter(p => p[2]).map(p => `<i class="re-${p[0]}" style="flex-grow:${p[2]}" title="${p[1]}: ${p[2]}${pct ? ` (${txt(p)})` : ''}">${p[2] / t >= (pct ? .16 : .1) ? txt(p) : ''}</i>`).join('')}</span><span class="imt-so-leitor">${partes.filter(p => p[2]).map(p => `${p[1]}: ${txt(p)}`).join(', ')}</span>` : `<span class="re-vazio">${nota}</span>`}</li>`
}
