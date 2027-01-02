// Contratos — ler o relatório "Pagamentos de Empenhos" do SICAF (migration 485, ct_sicaf). Prefixo cts. Baixado no clique, junto do leitor do Fundo Amazônia (js/fundo-amazonia-sicaf.js),
// que só devolve resultado se a soma bater com os totais impressos. O PDF não sai do computador: vai para o banco só o pagamento de empenho ligado a contrato, sem o nome do credor.

// O SICAF corta o nome do credor em 40 letras; compara-se pelo começo, sem acento, pontuação nem "Ltda."
const _ctsNome = s => imtNorm(s || '').replace(/[^a-z0-9 ]/g, ' ').replace(/\b(ltda|me|epp|eireli|sa|s a|cia)\b/g, ' ').replace(/\s+/g, ' ').trim()
function ctsParece(credor, empresa) {
  const a = _ctsNome(credor), b = _ctsNome(empresa), n = Math.min(a.length, b.length)
  return n >= 6 && a.slice(0, n) === b.slice(0, n)
}
// Um grupo por empenho. situacao: ligado (já é de um contrato) · sugerido (uma empresa só com esse nome) · outro
function ctsGrupos(pagamentos, contratos, hoje) {
  const g = new Map(), dono = new Map(contratos.flatMap(c => (c.empenhos || []).map(e => [e, c])))
  for (const p of pagamentos) {
    const x = g.get(p.empenho) || { empenho: p.empenho, credor: p.credor, n: 0, valor: 0 }
    x.n++; x.valor += Math.round((p.valor - p.valor_anulado) * 100); g.set(p.empenho, x)
  }
  return [...g.values()].map(x => {
    const c = dono.get(x.empenho), s = c ? [] : contratos.filter(k => ctsParece(x.credor, k.empresa)), vivos = s.filter(k => !ctrEncerrado(k, hoje)), um = s.length === 1 ? s[0] : vivos.length === 1 ? vivos[0] : null
    return { ...x, valor: x.valor / 100, situacao: c ? 'ligado' : s.length ? 'sugerido' : 'outro', contrato: c ? c.id : um ? um.id : '', varios: !c && !um && s.length > 1 }
  }).sort((a, b) => ['ligado', 'sugerido', 'outro'].indexOf(a.situacao) - ['ligado', 'sugerido', 'outro'].indexOf(b.situacao) || b.valor - a.valor)
}
// O que vai para o banco: só os empenhos com contrato escolhido
function ctsPedido(rel, grupos) {
  const vao = new Map(grupos.filter(g => g.contrato).map(g => [g.empenho, g]))
  return { exercicio: rel.exercicio, fonte: rel.fonte, periodo_fim: rel.periodo_fim, arquivo: rel.arquivo, lidos: rel.pagamentos.length, ligar: Object.fromEntries([...vao.values()].filter(g => g.situacao !== 'ligado').map(g => [g.empenho, g.contrato])),
    pagamentos: rel.pagamentos.filter(p => vao.has(p.empenho)).map(p => ({ nota: p.nota, data: p.data, empenho: p.empenho, valor: p.valor, valor_anulado: p.valor_anulado })) }
}

function ctsAbrir() {
  let rel = null, grupos = [], busca = ''
  const contratos = [...CTR.d.contratos].sort((a, b) => ctrEncerrado(a, ctrHoje()) - ctrEncerrado(b, ctrHoje()) || a.empresa.localeCompare(b.empresa, 'pt-BR')), nome = c => `${c.empresa}, ${c.numero}`
  const j = imtJanela('Ler o SICAF', `<p class="imt-nota imt-nota-1">Escolha o PDF do relatório <b>Pagamentos de Empenhos</b>, um por fonte de recurso. Ele é lido aqui mesmo, no seu computador: só o pagamento de contrato vai para o Sigabio.</p>
    <div class="ctp-arq"><label class="btn btn-secondary" for="cts-arq">${bico('upload')} Escolher o PDF</label><input type="file" id="cts-arq" class="ctp-esconde" accept=".pdf"></div><div id="cts-previa" role="status"></div>`, 'Gravar', 940, { soConsulta: true })
  const cx = j.el.querySelector('#cts-previa')
  j.ok.disabled = true
  const opcoes = g => `<option value="">Não é de contrato cadastrado</option>${contratos.map(c => `<option value="${esc(c.id)}"${c.id === g.contrato ? ' selected' : ''}>${esc(nome(c))}</option>`).join('')}`
  const linha = g => `<tr${g.contrato ? '' : ' class="fora"'}><td><b>${esc(g.credor)}</b><small>Empenho ${esc(g.empenho)}</small></td><td>${ctrN(g.n, 'pagamento', 'pagamentos')}<small>${ctrReais(g.valor)}</small></td>
    <td>${g.situacao === 'ligado' ? `${esc(nome(contratos.find(c => c.id === g.contrato)))}<small>Já ligado</small>` : `<select class="form-control" id="cts-${g.empenho.replace('/', '-')}" data-cts="${esc(g.empenho)}" aria-label="Contrato do empenho ${esc(g.empenho)}">${opcoes(g)}</select>${g.situacao === 'sugerido' ? `<small class="imt-alerta">${g.varios ? 'A empresa tem mais de um contrato: escolha' : 'Sugerido pelo nome da empresa: confira'}</small>` : ''}`}</td></tr>`
  const tabela = l => `<div class="table-wrap ctp-tab"><table><thead><tr><th>Quem recebeu</th><th>Pago</th><th>Contrato</th></tr></thead><tbody>${l.map(linha).join('')}</tbody></table></div>`
  const contar = () => { const v = grupos.filter(g => g.contrato), n = v.reduce((t, g) => t + g.n, 0); j.ok.disabled = !n; j.ok.textContent = n ? `Gravar ${ctrN(n, 'pagamento', 'pagamentos')}` : 'Gravar' }
  const outros = () => { const l = grupos.filter(g => g.situacao === 'outro' && (!busca || imtNorm(`${g.credor} ${g.empenho}`).includes(busca))); return l.length ? tabela(l.slice(0, 40)) + (l.length > 40 ? `<p class="imt-nota">Mostrando 40 de ${l.length}. Use a busca.</p>` : '') : '<p class="imt-nota">Nada com esse nome.</p>' }
  const desenhar = () => {
    const perto = grupos.filter(g => g.situacao !== 'outro'), resto = grupos.length - perto.length
    cx.innerHTML = `<p class="ctp-resumo">Relatório de ${rel.exercicio}, fonte ${esc(rel.fonte)}, até ${ctrDia(rel.periodo_fim)}: <b>${ctrN(rel.pagamentos.length, 'pagamento', 'pagamentos')}</b>, ${ctrReais(rel.total_liquido)}. A soma bate com a do relatório.</p>
      ${perto.length ? tabela(perto) : '<p class="imt-nota imt-nota-1">Nenhum empenho ligado, nem empresa com o nome de um contrato cadastrado.</p>'}
      ${resto ? `<details class="ctr-mais" id="cts-outros"${perto.length ? '' : ' open'}><summary>Outros empenhos do relatório (${resto})</summary><div><p class="imt-nota imt-nota-1">Diárias, folha e quem não tem contrato cadastrado. Nada deles é guardado, a não ser que você escolha o contrato.</p>${imtRot('cts-busca', 'Achar pelo nome ou pelo empenho')}<input class="form-control" id="cts-busca" type="search" autocomplete="off"><div id="cts-lista">${outros()}</div></div></details>` : ''}`
    contar()
  }
  cx.addEventListener('input', ev => { if (ev.target.id === 'cts-busca') { busca = imtNorm(ev.target.value).trim(); cx.querySelector('#cts-lista').innerHTML = outros() } })
  cx.addEventListener('change', ev => { const g = ev.target.dataset.cts && grupos.find(x => x.empenho === ev.target.dataset.cts); if (g) { g.contrato = ev.target.value; ev.target.closest('tr').classList.toggle('fora', !g.contrato); contar() } })
  j.el.querySelector('#cts-arq').addEventListener('change', async ev => {
    const arq = ev.target.files[0]
    if (!arq) return
    j.ok.disabled = true; cx.innerHTML = skeletonBlocoHTML(5)
    try { rel = await famLerSicafPdf(arq); grupos = ctsGrupos(rel.pagamentos, CTR.d.contratos, ctrHoje()); busca = ''; desenhar() } catch (e) { rel = null; cx.innerHTML = `<p class="alert alert-danger">${esc(e.message || 'O arquivo não abriu.')}</p>` }
    ev.target.value = ''
  })
  j.ok.addEventListener('click', async () => {
    const volta = btnEspera(j.ok), { data: r, error } = await ctrRpc('ct_sicaf', { p: ctsPedido(rel, grupos) })
    volta()
    if (error) { toast('Não foi salvo: ' + error.message, 'error'); return }
    j.fechar(); ctrReler(CTR.tela.sel)
    const novidade = [r.novos && ctrN(r.novos, 'pagamento novo', 'pagamentos novos'), r.mudaram && ctrN(r.mudaram, 'corrigido', 'corrigidos')].filter(Boolean)
    toast(novidade.length ? `SICAF lido: ${ctrLista(novidade)}.` : 'SICAF lido. Nada de novo desde a última leitura.', 'success')
    if (r.fora.length) sigucAviso({ titulo: 'Pagamentos que sumiram do relatório', texto: `${ctrN(r.fora.length, 'nota estava', 'notas estavam')} aqui e não ${r.fora.length === 1 ? 'veio' : 'vieram'} desta vez: ${r.fora.slice(0, 8).join(', ')}. Nada foi apagado. Confira no SICAF se ${r.fora.length === 1 ? 'foi anulada' : 'foram anuladas'}.` })
  })
}
if (typeof module !== 'undefined') module.exports = { ctsParece, ctsGrupos, ctsPedido }
