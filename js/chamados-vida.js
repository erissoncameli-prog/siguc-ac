// Chamados de TI — a vida do equipamento: conserto, dados apagados e entrega de equipamento novo. Prefixo chv. Migration 474.
// Só quem atende chega aqui. O conserto é um registro só: o do que está no Patrimônio aparece lá, e o que o gestor de lá registra aparece aqui.

const _chvData = (id, rotulo, valor = '') => `<div>${imtRot(id, rotulo)}<input id="${id}" type="date" class="form-control" value="${valor}"></div>`
const _chvRadios = (nome, l, marcado) => l.map(([k, r]) => `<label class="imt-check"><input type="radio" name="${nome}" value="${k}"${k === marcado ? ' checked' : ''}> ${r}</label>`).join('')
const chvNoPatrimonio = e => !!(e.no_patrimonio || e.bem_id)

// ── Na ficha ──
const chvGarantiaHTML = ate => { const g = chmGarantia(ate); return g ? `<span class="imt-${g.nivel}">${esc(g.texto)}</span>` : '' }
// Embaixo do nome, na ficha do chamado. Quem pediu só recebe do banco a parte da entrega.
function chvLinhas(e) {
  const f = e.entrega && CHM_ENTREGA[e.entrega.fase], g = !e.conserto && chvGarantiaHTML(e.garantia_ate)
  return [f && `<span class="imt-${f.nivel}">${f.rotulo}</span>`, e.conserto && `<span class="imt-alerta">No conserto${e.conserto.previsto_para < chmDia(new Date()) ? ', atrasado' : ''}</span>`, g].filter(Boolean).map(x => `<span class="imt-meta chv-l">${x}</span>`).join('')
}
function chvConsertosHTML(e) {
  const l = e.consertos.map(s => `<li><span><b>${esc(s.oficina)}</b><span class="imt-meta">${s.voltou_em ? `de ${chmDMA(s.saiu_em)} a ${chmDMA(s.voltou_em)}, ${s.resultado === 'consertado' ? 'consertado' : 'sem conserto possível'}` : `desde ${chmDMA(s.saiu_em)}, volta prevista para ${chmDMA(s.previsto_para)}`}${s.custo != null ? `, ${formatBRL(s.custo)}` : ''}</span><span class="chm-solucao">${esc([s.servico, s.texto].filter(Boolean).join('. '))}</span></span></li>`).join('')
  return l ? imtSec(`Consertos (${e.consertos.length})`, `<ul class="cad-itens">${l}</ul>`) : ''
}
// Só para o que guarda dados. Com alguém usando ainda não é hora, e o banco recusaria.
function chvDadosHTML(e) {
  const x = e.dados
  if (!x.guarda || (x.falta && e.dados_com)) return ''
  return imtSec('Dados gravados nele', x.falta ? `<p class="imt-nota imt-nota-1">Ainda não confirmados como apagados. Sem isso o Patrimônio não dá baixa.</p><div class="imt-docs"><button type="button" class="btn btn-sm btn-secondary" data-imt-acao="dados">${bico('check')} Confirmar que foram apagados</button></div>`
    : `<p class="imt-nota imt-nota-1"><span class="imt-feito">${CHM_DADOS_FEITO[x.como]}.</span> ${esc(x.por || 'A TI')} confirmou em ${chmDMA(x.em)}.${x.texto ? ` ${esc(x.texto)}` : ''}</p>`)
}

// ── Mandar para o conserto: parte do formulário "O que o chamado está esperando?" ──
const _chvPodem = d => d.equipamentos.filter(e => !e.conserto)
function chvSaidaHTML(d) {
  const l = _chvPodem(d)
  if (!l.length) return `<div id="chv-saida" hidden><p class="imt-nota">${d.equipamentos.length ? 'O equipamento deste chamado já está no conserto.' : 'Para a saída ficar na ficha do equipamento, ligue-o antes a este chamado.'}</p></div>`
  return `<div id="chv-saida" hidden><p class="imt-rot">O que vai para o conserto</p>${l.map(e => `<label class="imt-check chm-equip"><input type="checkbox" name="chv-eq" value="${esc(e.id)}"${l.length === 1 ? ' checked' : ''}><span>${esc(chmEquipNome(e))}<span class="imt-meta">${esc(chmMaiuscula(chmEquipNum(e)))}</span></span></label>`).join('')}
    <div id="chv-campos"><p class="imt-nota" id="chv-garantia" hidden></p>${imtRot('chv-oficina', 'Para onde vai')}<input id="chv-oficina" class="form-control" maxlength="120" list="chv-oficinas" autocomplete="off" placeholder="Nome da oficina ou da assistência"><datalist id="chv-oficinas">${(d.oficinas || []).map(o => `<option value="${esc(o)}"></option>`).join('')}</datalist>
    <div class="cad-grade">${_chvData('chv-saiu', 'Saiu em', imtDia())}${_chvData('chv-volta', 'Volta prevista')}</div></div></div>`
}
const _chvMarcados = r => [...r.querySelectorAll('[name=chv-eq]:checked')].map(c => c.value)
// Mostra só o que vale agora. Devolve true quando a saída vai ser registrada.
function chvSaidaPintar(r, d, assistencia) {
  const marcados = _chvMarcados(r), vai = assistencia && marcados.length > 0, campos = r.querySelector('#chv-campos'), aviso = r.querySelector('#chv-garantia')
  r.querySelector('#chv-saida').hidden = !assistencia
  if (!campos) return false
  campos.hidden = !vai
  const g = _chvPodem(d).filter(e => marcados.includes(e.id)).map(e => chmGarantia(e.garantia_ate)).find(x => x && x.id !== 'vencida'), bem = _chvPodem(d).some(e => marcados.includes(e.id) && chvNoPatrimonio(e))
  aviso.hidden = !g && !bem
  aviso.innerHTML = [g && `<b>${esc(g.texto)}.</b> Procure antes quem vendeu.`, bem && 'O gestor do patrimônio é avisado.'].filter(Boolean).join(' ')
  return vai
}
// {} = sem equipamento marcado; null = falta preencher
function chvSaidaLer(r) {
  const equipamentos = _chvMarcados(r), v = id => r.querySelector(id).value.trim()
  if (!equipamentos.length) return {}
  for (const [id, frase] of [['#chv-oficina', 'Diga para onde vai.'], ['#chv-saiu', 'Diga o dia em que saiu.'], ['#chv-volta', 'Diga quando deve voltar.']]) if (!v(id)) { toast(frase, 'warning'); r.querySelector(id).focus(); return null }
  if (v('#chv-volta') < v('#chv-saiu')) { toast('A volta não pode ser antes da saída.', 'warning'); r.querySelector('#chv-volta').focus(); return null }
  return { equipamentos, oficina: v('#chv-oficina'), saiu_em: v('#chv-saiu'), previsto_para: v('#chv-volta') }
}

// ── Voltou do conserto: igual na ficha do chamado e na do equipamento ──
function chvVoltouForm(T, l, fim) {
  const j = T.formulario('Registrar a volta do conserto', `${l.length > 1 ? `${imtRot('chv-qual', 'Qual voltou')}<select id="chv-qual" class="form-control">${l.map(e => `<option value="${esc(e.id)}">${esc(chmEquipNome(e))}, ${esc(chmEquipNum(e))}</option>`).join('')}</select>` : ''}
    <div class="chm-escolha" role="radiogroup" aria-label="Como voltou">${_chvRadios('chv-res', [['consertado', 'Consertado'], ['sem_conserto', 'Não tem conserto, ou não compensa']])}</div>
    <div class="cad-grade">${_chvData('chv-dia', 'Voltou em', imtDia())}<div id="chv-cond">${imtRot('chv-condicao', 'Estado do equipamento')}<select id="chv-condicao" class="form-control"><option value="">Escolha…</option>${Object.entries(CHM_CONDICAO).map(([k, r]) => `<option value="${k}">${r}</option>`).join('')}</select></div>
    <div>${imtRot('chv-custo', 'Quanto custou (R$)', true)}<input id="chv-custo" type="number" min="0" step="0.01" inputmode="decimal" class="form-control"></div></div>
    ${imtRot('chv-texto', 'O que foi feito', true)}<textarea id="chv-texto" class="form-control" rows="2" maxlength="500"></textarea><p class="imt-nota" id="chv-nota"></p>`, 'Registrar a volta')
  const v = id => (j.el.querySelector(id) || {}).value || '', qual = () => l.find(e => e.id === v('#chv-qual')) || l[0]
  const pintar = () => {
    const r = j.el.querySelector('[name=chv-res]:checked'), bem = chvNoPatrimonio(qual())
    j.el.querySelector('#chv-cond').hidden = !bem
    j.el.querySelector('#chv-nota').textContent = [r && r.value === 'sem_conserto' && 'O equipamento passa a "Fora de uso".', bem && 'O gestor do patrimônio é avisado.', qual().conserto && qual().conserto.chamado_id && 'O prazo do chamado volta a contar.'].filter(Boolean).join(' ')
  }
  j.el.addEventListener('change', pintar); pintar()
  j.ok.addEventListener('click', async () => {
    const r = j.el.querySelector('[name=chv-res]:checked'), bem = chvNoPatrimonio(qual())
    if (!r) { toast('Diga como voltou.', 'warning'); j.el.querySelector('[name=chv-res]').focus(); return }
    if (bem && !v('#chv-condicao')) { toast('Diga em que estado voltou.', 'warning'); j.el.querySelector('#chv-condicao').focus(); return }
    if (await imtGravar(j.ok, () => chmRpc('chamado_conserto_voltar', { p_equipamento: qual().id, p: { resultado: r.value, voltou_em: v('#chv-dia'), condicao: bem ? v('#chv-condicao') : null, custo: v('#chv-custo'), texto: v('#chv-texto') } }), 'Volta registrada.')) { j.fechar(); fim() }
  })
}

// ── Os dados foram apagados ──
function chvDadosForm(T, e, fim) {
  const j = T.formulario('Confirmar que os dados foram apagados', `<p class="imt-nota imt-nota-1">${esc(chmEquipNome(e))}, ${esc(chmEquipNum(e))}. Fica registrado com o seu nome e a data de hoje.</p><div class="chm-escolha" role="radiogroup" aria-label="O que foi feito">${_chvRadios('chv-como', Object.entries(CHM_DADOS))}</div>
    <div id="chv-rot">${imtRot('chv-texto', 'Como foi feito', true)}</div><textarea id="chv-texto" class="form-control" rows="2" maxlength="300"></textarea>`, 'Confirmar')
  const como = () => (j.el.querySelector('[name=chv-como]:checked') || {}).value
  j.el.addEventListener('change', () => { j.el.querySelector('#chv-rot').innerHTML = como() === 'sem_dados' ? imtRot('chv-texto', 'Por que não há dados') : imtRot('chv-texto', 'Como foi feito', true) })
  j.ok.addEventListener('click', async () => {
    if (!como()) { toast('Diga o que foi feito.', 'warning'); j.el.querySelector('[name=chv-como]').focus(); return }
    if (await imtGravar(j.ok, () => chmRpc('chamado_equipamento_dados', { p_id: e.id, p_como: como(), p_texto: j.el.querySelector('#chv-texto').value }), 'Confirmado. O Patrimônio já pode dar baixa.')) { j.fechar(); fim() }
  })
}

// ── Equipamento novo: escolher entre os que estão livres ──
const CHV_MOSTRA = 40
async function chvEntregarForm(d, b) {
  const volta = b && btnEspera(b), { data, error } = await chmRpc('chamado_equipamentos')
  if (volta) volta()
  if (error) { toast('Os equipamentos não carregaram: ' + error.message, 'error'); return }
  CHE.d = data; CHE.velho = true
  const livres = data.equipamentos.filter(e => e.livre).sort((x, y) => chmEquipNome(x).localeCompare(chmEquipNome(y), 'pt-BR')), quem = esc(d.solicitante.nome)
  if (!livres.length) { sigucAviso({ titulo: 'Nenhum equipamento livre', texto: 'Livre é o que está guardado: no Patrimônio, sem termo, conserto nem baixa em andamento; no cadastro da TI, com a situação "Guardado, pronto para usar".\n\nSe falta comprar, use "Avisar que parou".' }); return }
  const j = CHM.tela.formulario(`Escolher o equipamento para ${quem}`, `${livres.length > 6 ? `${imtRot('chv-busca', 'Procurar')}<input id="chv-busca" type="search" class="form-control" autocomplete="off" placeholder="Nome, marca ou plaqueta">` : ''}<div id="chv-livres" class="chm-escolha" role="radiogroup" aria-label="Equipamentos livres"></div><p class="imt-nota" id="chv-nota"></p>`, 'Separar este')
  const busca = j.el.querySelector('#chv-busca'), lista = j.el.querySelector('#chv-livres'), nota = j.el.querySelector('#chv-nota'), este = () => livres.find(e => e.id === (j.el.querySelector('[name=chv-e]:checked') || {}).value)
  const desenhar = () => {
    const t = cheNorm(busca ? busca.value : ''), sel = (este() || {}).id, l = livres.filter(e => !t || cheNorm([e.descricao, e.marca, e.modelo, e.tombamento, e.codigo, e.serie].join(' ')).includes(t))
    lista.innerHTML = l.slice(0, CHV_MOSTRA).map(e => `<label class="imt-check chm-equip"><input type="radio" name="chv-e" value="${esc(e.id)}"${e.id === sel ? ' checked' : ''}><span>${esc(chmEquipNome(e))}<span class="imt-meta">${esc([chmMaiuscula(chmEquipNum(e)), e.local, e.bem_id ? '' : 'só no cadastro da TI'].filter(Boolean).join(' · '))}</span></span></label>`).join('')
      + (l.length > CHV_MOSTRA ? `<p class="imt-nota">e mais ${l.length - CHV_MOSTRA}. Procure pelo nome ou pela plaqueta.</p>` : l.length ? '' : '<p class="imt-nota">Nenhum livre com este nome ou número.</p>')
    dizer()
  }
  const dizer = () => { const e = este(); j.ok.textContent = e && !e.bem_id ? 'Entregar este' : 'Separar este'; nota.textContent = !e ? '' : e.bem_id ? 'O gestor do patrimônio recebe o aviso e manda o termo. O equipamento só muda de mãos quando a pessoa aceitar com a senha dela.' : 'Este não está no Patrimônio: ao confirmar, já fica no nome da pessoa.' }
  if (busca) busca.addEventListener('input', desenhar)
  lista.addEventListener('change', dizer)
  desenhar()
  j.ok.addEventListener('click', async () => {
    const e = este()
    if (!e) { toast('Escolha o equipamento.', 'warning'); return }
    if (await imtGravar(j.ok, () => chmRpc('chamado_entregar', { p_chamado: d.id, p_equipamento: e.id }), e.bem_id ? 'Separado. O gestor do patrimônio foi avisado.' : 'Entregue.')) { j.fechar(); chmReler(d.id) }
  })
}

const CHV_ACAO = {
  voltou: d => chvVoltouForm(CHM.tela, chmNoConserto(d), () => chmReler(d.id)),
  dados: d => chvDadosForm(CHM.tela, chmPorApagar(d)[0], () => chmReler(d.id)),
  entregar: chvEntregarForm,
  termo: d => location.assign(`patrimonio.html?item=${encodeURIComponent(chmSeparados(d).find(e => e.entrega.fase === 'gestor').bem_id)}`),
  'meus-bens': () => location.assign('meus-bens.html'),
}
