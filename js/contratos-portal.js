// Contratos: os que a Secretaria publicou no Portal Nacional de Contratações Públicas (migration 488, ct_portal_lista e ct_portal_trazer). Prefixo cpo. Baixado no clique de "Portal nacional".
// Quem pergunta ao portal é a rotina de toda segunda-feira (scripts/contratos_portal.py); aqui a pessoa confere o que ela achou e traz. Nada entra no cadastro sozinho.
// O portal não mostra termo aditivo: contrato que "venceu" lá pode ter sido prorrogado, e só entra com a data que a pessoa informar.

// O objeto do portal começa sempre igual ("Contratação de empresa especializada para…") e é comprido. O nome curto é sugestão: a pessoa muda na hora.
const _cpoComeco = [
  /^(o )?(presente )?(instrumento|contrato|termo)( de contrato)? tem (por|como) (objeto|objetivo)( a| o)?:? /i, /^objeto:? /i, /^contrata[cç][aã]o sob.demanda d[aeo]s? /i,
  /^(a )?contrata[cç][aã]o (d[aeo]s? )?((uma )?empresas?|pessoa jur[ií]dica|institui[cç][aã]o)( de engenharia)?( especializad[ao]s?)?,? ?/i, /^contrata[cç][aã]o (d[aeo]s? )?/i,
  /^(para|na|no|em|de)( [ao])? (?=presta|produ|fornec|execu|confec|aquisi|servi|realiza|loca)/i, /^(presta[cç][aã]o|execu[cç][aã]o|realiza[cç][aã]o|(produ[cç][aã]o e )?fornecimento|aquisi[cç][aã]o)( e instala\S+)? (d[aeo]s? |para )?/i, /^(d[aeo]s? )+/i,
  /^servi[cç]os? (terceirizados? e |t[eé]cnicos )?(especializad\S+ )?(continuados? )?(d[aeo]s? |em )/i, /^materia(l|is) de consumo,? consistentes? em /i,
]
const _cpoFim = /^(com|para|incluin\w+|inclu[ií]d\w+|destinad\w+|visando|sob|em|pel[ao]s?|conforme|que|especific\w+|modelo|tendo|respectiv\w+|observad\w+|através|nos?|nas?|\d)\b/i
function cpoNome(objeto, empresa) {
  let s = String(objeto || '').replace(/\s+/g, ' ').trim()
  if (!s || _srvLimpa(s) === _srvLimpa(empresa)) return ''
  s = s.replace(/^contrata[cç][aã]o,? (sob demanda|por meio d.*?), de (?=empresa|pessoa)/i, 'Contratação de ')
  for (const r of _cpoComeco) s = s.replace(r, '')
  s = s.split(/[;:–]| - |\. | para (?:atend|aten|suprir|o atendimento|instala|o ligamento)| destinad| visando | conforme | que ter[aá] | em conformidade | a fim de | consistente/i)[0]
  // lista com vírgulas: entra o que couber, até a vírgula que já explica outra coisa; vírgula dentro de parênteses não corta
  const partes = s.split(/,(?![^(]*\))/).map(x => x.trim()).filter(Boolean)
  s = partes.shift() || ''
  for (const x of partes) { if (_cpoFim.test(x) || s.length + x.length > 76) break; s += ', ' + x }
  if (s.length > 80) s = s.slice(0, 81).replace(/\s+\S*$/, '').replace(/ (d[aeo]s?|e|ou|com|para|por|em|n[ao]s?|a|o)$/i, '')
  if (s.includes('(') && !s.includes(')')) s = s.slice(0, s.indexOf('('))
  s = s.replace(/[“”"]/g, '').replace(/[.,\s]+$/, '').trim()
  if (s === s.toUpperCase()) s = s.toLowerCase()
  return s ? s[0].toUpperCase() + s.slice(1) : ''
}
// O jeito de acompanhar que o texto sugere. Parcela igual todo mês é contrato mensal; item com quantidade é coisa que se conta.
function cpoTipo(x) {
  if (x.valor_mensal) return 'mensal'
  const o = _srvLimpa(x.objeto).slice(0, 160), t = /materia(l|is) de (consumo|limpeza|expediente)|generos (alim|de alim)/.test(o) ? 'consumo' : ctpTipo('', cpoNome(x.objeto, x.empresa) || x.objeto)
  return t !== 'mensal' ? t : x.itens ? 'consumo' : /aquisicao|fornecimento de equip/.test(o) ? 'unica' : t
}
// O contrato que é de dois lugares: mão de obra dedicada é também do Quadro de pessoal; combustível, da Frota. A marca é sugerida pelo texto e só vale no jeito de contrato que a aceita.
const CPO_MARCA = {
  mensal: { k: 'terceirizado', re: /disponibiliza\w* de mao de obra|dedicacao exclusiva/, r: 'É de terceirização: aparece também no Quadro de pessoal' },
  consumo: { k: 'combustivel', re: /combustive|gasolina|\bdiesel/, r: 'É de combustível para a frota: aparece também na Frota, e o uso vem dos abastecimentos' },
}
const cpoMarca = (x, tipo) => { const m = CPO_MARCA[tipo]; return m && m.re.test(_srvLimpa(x.objeto)) ? m : null }

async function cpoAbrir() {
  let d = null, verVencidos = false, verFora = false
  const marca = {}   // controle → { sim, nome, tipo, junto, fim }: o que a pessoa escolheu, guardado entre um desenho e outro
  const j = imtJanela('Trazer do portal nacional', '<div id="cpo" role="status"></div>', 'Trazer', 860, { soConsulta: true }), cx = j.el.querySelector('#cpo')
  j.ok.disabled = true
  const vencido = x => !x.fim || x.fim < ctrHoje(), de = x => marca[x.controle] ||= { sim: !vencido(x), nome: cpoNome(x.objeto, x.empresa), tipo: cpoTipo(x), junto: true, fim: '' }
  const ler = async () => {
    cx.innerHTML = skeletonBlocoHTML(6)
    const { data, error } = await ctrRpc('ct_portal_lista')
    if (error) { cx.innerHTML = `<p class="alert alert-danger">${esc(error.message)}</p>`; return }
    d = data; d.lista.sort((a, b) => vencido(a) - vencido(b) || (vencido(a) ? -1 : 1) * String(a.fim).localeCompare(String(b.fim))); desenhar()   // primeiro o que vence antes
  }
  const grupo = q => d.lista.filter(x => q === 'fora' ? x.fora : !x.fora && vencido(x) === (q === 'vencido')), escolhidos = () => [...grupo('vale'), ...(verVencidos ? grupo('vencido') : [])].filter(x => de(x).sim)
  const ok = () => { const n = escolhidos().length; j.ok.disabled = !n; j.ok.textContent = n ? `Trazer ${ctrN(n, 'contrato', 'contratos')}` : 'Trazer' }
  const linha = (x, fora) => {
    const m = de(x), v = vencido(x), dois = !fora && m.sim && cpoMarca(x, m.tipo), q = `${x.numero}, ${x.empresa}`, k = esc(x.controle), url = ctrNoPortal(x.controle)
    return `<li class="cpo-li${m.sim && !fora ? '' : ' fora'}" data-k="${k}">${fora ? '' : `<label class="cpo-marca"><input type="checkbox" data-cpo="sim"${m.sim ? ' checked' : ''} aria-label="Trazer o contrato ${esc(q)}"></label>`}
      <div class="cpo-corpo"><div class="cpo-campos">${fora ? `<b>${esc(m.nome || x.empresa)}</b>` : `<input type="text" class="form-control" data-cpo="nome" maxlength="200" value="${esc(m.nome)}" placeholder="O que foi contratado" aria-label="Nome curto do contrato ${esc(q)}">
        <select class="form-control" data-cpo="tipo" aria-label="Como funciona o contrato ${esc(q)}">${Object.entries(CTR_TIPO).map(([t, y]) => `<option value="${t}"${t === m.tipo ? ' selected' : ''}>${esc(y.rotulo)}</option>`).join('')}</select>`}</div>
        <p class="cpo-meta">${esc([x.numero, x.empresa].join(' · '))}</p><p class="cpo-meta">${[[x.inicio && ctrDia(x.inicio), x.fim && ctrDia(x.fim)].filter(Boolean).join(' a '), x.valor == null ? 'sem valor no portal' : ctrReais(x.valor), x.itens && ctrN(x.itens, 'item', 'itens')].filter(Boolean).map(t => `<span class="cex-linha">${esc(t)}</span>`).join(' · ')}</p>
        ${dois ? `<label class="imt-check"><input type="checkbox" data-cpo="junto"${m.junto ? ' checked' : ''}> <span>${dois.r}</span></label>` : ''}
        ${v && !fora && m.sim ? `<label class="cpo-fim">Prorrogado até <input type="date" class="form-control" data-cpo="fim" min="${ctrHoje()}" value="${esc(m.fim)}"></label>` : ''}
        <div class="cpo-pe"><details><summary>Ver o que o portal diz</summary><p>${esc(x.objeto || 'O portal não traz o objeto.')}${x.origem ? ` <span>(${esc(x.origem)})</span>` : ''}</p>${url ? `<p><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Abrir no portal nacional</a></p>` : ''}</details>
        <button type="button" class="ctr-lk" data-cpo="${fora ? 'voltar' : 'tirar'}">${fora ? 'Voltar para a lista' : 'Não é para trazer'}</button></div></div></li>`
  }
  const lista = (l, fora) => `<ul class="cpo-lista">${l.map(x => linha(x, fora)).join('')}</ul>`
  const desenhar = () => {
    const vale = grupo('vale'), venc = grupo('vencido'), fora = grupo('fora'), corpo = cx.closest('.modal-body'), rola = corpo.scrollTop, velha = d.em && ctrDias(ctrHoje(), d.em) > 10
    cx.innerHTML = `<p class="imt-nota imt-nota-1">São os contratos que a Secretaria publicou no Portal Nacional de Contratações Públicas. ${d.em ? `Última consulta em ${imtDataHora(d.em)}; repete toda segunda-feira.` : 'A primeira consulta ainda não foi feita: ela acontece na segunda-feira.'}</p>
      ${d.incompleta ? '<p class="imt-nota imt-alerta">Na última consulta o portal não respondeu a tudo: pode faltar contrato.</p>' : velha ? '<p class="imt-nota imt-alerta">A consulta está atrasada: pode faltar contrato novo.</p>' : ''}
      ${vale.length ? `<p class="ctp-resumo"><b>${ctrN(vale.length, 'contrato valendo que ainda não está aqui', 'contratos valendo que ainda não estão aqui')}</b>${d.aqui ? `; ${ctrN(d.aqui, 'já está', 'já estão')}` : ''}. Confira o nome e como cada um funciona.</p>${lista(vale)}` : d.em ? `<p class="ctp-resumo">${d.aqui ? 'Tudo o que está valendo no portal já está aqui.' : 'Nenhum contrato valendo no portal.'}</p>` : ''}
      ${venc.length ? `<label class="imt-check"><input type="checkbox" id="cpo-venc"${verVencidos ? ' checked' : ''}> <span>Mostrar ${ctrN(venc.length, 'que já venceu', 'que já venceram')} pela data do portal</span></label><p class="imt-nota">O portal não mostra termo aditivo: um deles pode ter sido prorrogado. Se foi, marque e diga até quando.</p>${verVencidos ? lista(venc) : ''}` : ''}
      ${fora.length ? `<label class="imt-check"><input type="checkbox" id="cpo-fora"${verFora ? ' checked' : ''}> <span>Mostrar ${ctrN(fora.length, 'deixado de fora', 'deixados de fora')}</span></label>${verFora ? lista(fora, true) : ''}` : ''}
      ${vale.length || venc.length ? '<p class="imt-nota">Do portal vêm número, empresa, CNPJ, vigência, valor e, em alguns, os itens. Gestor, fiscal, quem paga e o que já foi usado a ficha pergunta depois.</p>' : ''}`
    corpo.scrollTop = rola; ok()
  }
  const mexer = async (b, p, certo) => { if (await imtGravar(b, () => ctrRpc('ct_portal_trazer', { p }), certo)) { await ler(); ctrReler() } }
  cx.addEventListener('input', ev => { const c = ev.target.dataset.cpo, li = ev.target.closest('[data-k]'); if (li && (c === 'nome' || c === 'fim')) marca[li.dataset.k][c] = ev.target.value })
  cx.addEventListener('change', ev => {
    const e = ev.target, li = e.closest('[data-k]'), volta = (k, c) => { const n = cx.querySelector(`[data-k="${CSS.escape(k)}"] [data-cpo="${c}"]`); if (n) n.focus() }
    if (e.id === 'cpo-venc' || e.id === 'cpo-fora') { if (e.id === 'cpo-venc') verVencidos = e.checked; else verFora = e.checked; desenhar(); cx.querySelector('#' + e.id).focus(); return }
    if (!li) return
    const k = li.dataset.k, m = marca[k]
    if (e.dataset.cpo === 'junto') m.junto = e.checked
    if (e.dataset.cpo === 'tipo') { m.tipo = e.value; desenhar(); volta(k, 'tipo') }
    if (e.dataset.cpo === 'sim') { m.sim = e.checked; desenhar(); volta(k, e.checked && vencido(d.lista.find(x => x.controle === k)) ? 'fim' : 'sim') }
  })
  cx.addEventListener('click', ev => {
    const b = ev.target.closest('button[data-cpo]'), k = b && b.closest('[data-k]').dataset.k
    if (b) b.dataset.cpo === 'voltar' ? mexer(b, { voltar: [k] }, 'Voltou para a lista.') : mexer(b, { fora: [k] }, 'Deixado de fora. Dá para voltar atrás no fim da lista.')
  })
  j.ok.addEventListener('click', async () => {
    const l = escolhidos(), falta = l.find(x => vencido(x) && !(de(x).fim >= ctrHoje()))
    if (falta) { toast(`Diga até quando o contrato ${falta.numero} foi prorrogado.`, 'warning'); const i = cx.querySelector(`[data-k="${CSS.escape(falta.controle)}"] [data-cpo="fim"]`); if (i) i.focus(); return }
    const p = { trazer: l.map(x => { const m = de(x), dois = m.junto && cpoMarca(x, m.tipo); return { controle: x.controle, tipo: m.tipo, ...(m.nome.trim() && { objeto: m.nome.trim() }), ...(dois && { [dois.k]: true }), ...(vencido(x) && { fim: m.fim }) } }) }
    if (!await imtGravar(j.ok, () => ctrRpc('ct_portal_trazer', { p }), `Pronto: ${ctrN(l.length, 'contrato trazido', 'contratos trazidos')}. Agora indique o fiscal de cada um.`)) return
    j.fechar(); ctrReler()
  })
  await ler()
}
