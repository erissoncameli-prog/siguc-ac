// Frota — Manutenção: defeitos comunicados no app, ordens de serviço e revisões programadas numa lista só, agrupada pelo que fazer.
// Lista, filtros e detalhe são da peça comum (js/lista-detalhe.js). O que muda no veículo e na revisão quando a ordem é concluída
// é o banco que faz (gatilho frota_os_sync_veiculo, migration 157).

const FMN = { defeitos: [], ordens: [], planos: [], veiculos: [], sugestoes: [], lista: [], edita: false, tela: null }

const FMN_PASSOS = {
  defeito:  { rotulo: 'Defeito comunicado',  curto: 'Defeitos',       dica: 'O motorista avisou', urgente: true },
  vencida:  { rotulo: 'Revisão atrasada',    curto: 'Atrasadas',      dica: 'Passou da hora', urgente: true },
  oficina:  { rotulo: 'Na oficina',          curto: 'Na oficina',     dica: 'Ordem de serviço aberta' },
  proxima:  { rotulo: 'Revisão chegando',    curto: 'Chegando',       dica: 'Marque com a oficina' },
  dia:      { rotulo: 'Revisões em dia',     curto: 'Em dia' },
  feito:    { rotulo: 'Serviços encerrados', curto: 'Encerrados' },
}
const FMN_TIPO = { defeito: { rotulo: 'Defeito comunicado' }, ordem: { rotulo: 'Ordem de serviço' }, revisao: { rotulo: 'Revisão programada' } }
const FMN_OS_TIPO = { corretiva: 'Conserto', preventiva: 'Revisão' }
const FMN_OS_STATUS = { aberta: 'Aberta', em_andamento: 'Em andamento', concluida: 'Concluída', cancelada: 'Cancelada' }
const fmnAberta = o => o.status === 'aberta' || o.status === 'em_andamento'

// ── Regras (puras) ──────────────────────────────────────────────────
// Revisão: 'vencido' | 'proximo' (últimos 10% do uso ou 15 dias) | 'ok'
function fmnSituacao(p) {
  const uso = p.restante_uso, dias = p.restante_dias
  if ((uso != null && uso <= 0) || (dias != null && dias <= 0)) return 'vencido'
  if ((uso != null && uso <= p.intervalo_km * 0.1) || (dias != null && dias <= 15)) return 'proximo'
  return 'ok'
}
function fmnPrazo(p) {
  const s = fmnSituacao(p), un = frmUn(p.medidor), uso = p.restante_uso, dias = p.restante_dias
  if (s === 'vencido') return `Atrasada ${uso != null && uso <= 0 ? `${formatNum(Math.abs(uso), 0)} ${un}` : frmQtd(Math.abs(dias), 'dia', 'dias')}`
  if (s === 'proximo') return `Faltam ${uso != null && uso <= p.intervalo_km * 0.1 ? `${formatNum(uso, 0)} ${un}` : frmQtd(dias, 'dia', 'dias')}`
  return 'Em dia'
}
// As três origens viram itens iguais. Revisão com ordem aberta já está sendo cuidada: não aparece como atrasada.
function fmnJuntar(defeitos, ordens, planos) {
  const abertas = new Map(ordens.filter(o => fmnAberta(o) && o.plano_id).map(o => [o.plano_id, o]))
  return [
    ...defeitos.map(d => ({ id: 'd:' + d.id, tipo: 'defeito', passo: 'defeito', vez: Date.parse(d.criado_em), d })),
    ...ordens.map(d => ({ id: 'o:' + d.id, tipo: 'ordem', passo: fmnAberta(d) ? 'oficina' : 'feito', vez: (fmnAberta(d) ? 1 : -1) * Date.parse(d.data_conclusao || d.data_abertura || d.criado_em), d })),
    ...planos.map(d => ({ id: 'p:' + d.id, tipo: 'revisao', ordem: abertas.get(d.id) || null, passo: abertas.has(d.id) ? 'oficina' : { vencido: 'vencida', proximo: 'proxima', ok: 'dia' }[fmnSituacao(d)], vez: d.restante_dias ?? 9999, d })),
  ]
}
function fmnGasto(ordens, dias = 30, agora = Date.now()) {
  return ordens.filter(o => o.status === 'concluida' && o.data_conclusao && Date.parse(o.data_conclusao + 'T12:00:00') >= agora - dias * 864e5).reduce((s, o) => s + (Number(o.custo_total) || 0), 0)
}

const fmnDef = {
  campos: {
    passo: { titulo: 'O que fazer', valor: x => x.passo, opcoes: FMN_PASSOS },
    tipo: { titulo: 'O que é', valor: x => x.tipo, opcoes: FMN_TIPO, todos: 'Tudo' },
    veiculo: { titulo: 'Veículo', valor: x => x.d.veiculo_id, nome: x => frmVeiculo(x.d), todos: 'Todos' },
  },
  texto: ({ d }) => [d.codigo, d.codigo_fornecedor, d.placa, d.modelo, d.veiculo_placa, d.veiculo_modelo, d.descricao, d.item, d.oficina, d.motorista_nome].join(' '),
  antiga: x => x.passo === 'feito' && Date.now() + x.vez > 90 * 864e5,
  ordenar: l => [...l].sort((a, b) => a.vez - b.vez),
}

// ── Carga ───────────────────────────────────────────────────────────
async function fmnIniciar() {
  const p = await frmPagina(() => gerarLayout('Frota — Manutenção', 'frota-manutencao'), 'ver', () =>
    '<div class="imt-alto"><p class="imt-sub" id="fmn-frase"></p><div id="fmn-acoes"></div></div><div id="fmn-falha" role="alert"></div><div id="fmn-lista"></div>')
  if (!p) return
  FMN.edita = p.edita
  const T = FMN.tela = imtCriar({
    id: 'fmn', ficha: 'fmn-ficha', el: document.getElementById('fmn-lista'), acoes: document.getElementById('fmn-acoes'), chave: 'siguc_frota_manutencao_tela', eu: () => p.usuario.id,
    def: fmnDef, lista: () => FMN.lista, vaziaInteira: true, agrupar: { passo: 'O que fazer', veiculo: 'Veículo' },
    textos: {
      lista: 'Lista da manutenção', buscar: 'Buscar veículo, serviço ou oficina…', buscarRotulo: 'Buscar na manutenção', detalhe: 'Detalhe da manutenção', todos: 'Tudo',
      semFiltro: 'Nada com esses filtros.', escolha: 'Escolha um item na lista.', detalheVazio: '', naoAchou: 'Item não encontrado.',
      vazia: () => 'Nenhum defeito, ordem de serviço ou revisão por aqui.',
      antigas: (n, aberto) => aberto ? 'Esconder os serviços antigos' : `Ver os encerrados há mais de 90 dias (${n})`,
    },
    topoAcoes: estreita => !FMN.edita ? '' : estreita
      ? `<button type="button" class="imt-cab-b" data-fmn="plano" aria-label="Programar revisão">${bico('clock')}</button><button type="button" class="imt-cab-b" data-fmn="os" aria-label="Nova ordem de serviço">${bico('plus')}</button>`
      : `<button type="button" class="btn btn-secondary" data-fmn="plano">${bico('clock')} Programar revisão</button><button type="button" class="btn btn-primary" data-fmn="os">${bico('plus')} Nova ordem de serviço</button>`,
    linha: fmnLinha, buscar: fmnBuscar, cabeca: x => x.tipo === 'ordem' ? x.d.codigo || 'Ordem de serviço' : FMN_TIPO[x.tipo].rotulo, topo: fmnTopo, passo: fmnProximo, corpo: fmnCorpo, acao: fmnAcao, aoDesenhar: frotaAssinarFotos,
    clique: ev => { const b = ev.target.closest('[data-fmn]'); if (!b) return; if (b.dataset.fmn === 'os') fmnJanelaOS(); else fmnJanelaPlano() },
    aoAbrir: id => frmEndereco({ item: id }), aoFechar: () => frmEndereco({ item: '' }),
  })
  await fmnCarregar(frmLerEndereco().item)
  db.from('frota_sugestoes').select('tipo,valor').order('uso_count', { ascending: false }).then(r => { FMN.sugestoes = r.data || [] })
}

async function fmnCarregar(item) {
  const [ve, de, os, pl] = await Promise.all([
    db.from('frota_veiculos').select('id,placa,modelo,medidor,hodometro_km,horimetro_horas').eq('ativo', true).order('placa'),
    db.from('vw_frota_comunicados_manutencao').select('*').eq('status', 'pendente').order('criado_em', { ascending: false }),
    frmTudo(() => db.from('vw_frota_os_detalhe').select('*').order('data_abertura', { ascending: false }).order('id')),
    db.from('vw_frota_manutencoes_pendentes').select('*').order('placa'),
  ])
  if (!ve.error) FMN.veiculos = ve.data || []
  if (!de.error) FMN.defeitos = de.data || []
  if (!os.error) FMN.ordens = os.data || []
  if (!pl.error) FMN.planos = pl.data || []
  // Uma parte que falha é dita na tela: lista curta não pode parecer "não há defeito".
  const falhas = [[de, 'Os defeitos comunicados'], [os, 'As ordens de serviço'], [pl, 'As revisões programadas']].filter(([r]) => r.error)
  document.getElementById('fmn-falha').innerHTML = falhas.map(([r, nome]) => `<p class="frm-aviso erro">${nome} não carregaram. Atualize a página. <span class="frm-sub">${esc(r.error.message)}</span></p>`).join('')
  FMN.lista = fmnJuntar(FMN.defeitos, FMN.ordens, FMN.planos)
  const n = passo => FMN.lista.filter(x => x.passo === passo).length
  document.getElementById('fmn-frase').textContent = [frmQtd(FMN.ordens.filter(fmnAberta).length, 'ordem aberta', 'ordens abertas'), frmQtd(n('vencida'), 'revisão atrasada', 'revisões atrasadas'), `${formatBRL(fmnGasto(FMN.ordens))} gastos nos últimos 30 dias`].join(' · ')
  FMN.tela.desenhar(item)
}

// ── Lista e detalhe ─────────────────────────────────────────────────
function fmnSit(x) {
  const { d } = x
  if (x.tipo === 'defeito') return ['Defeito comunicado', 'erro']
  if (x.tipo === 'ordem') return [FMN_OS_STATUS[d.status] || d.status, { aberta: 'alerta', em_andamento: 'info', concluida: 'feito' }[d.status] || 'neutro']
  if (x.ordem) return ['Ordem aberta', 'info']
  return [fmnPrazo(d), { vencida: 'erro', proxima: 'alerta', dia: 'feito' }[x.passo]]
}
const fmnCurto = (t, n = 80) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s }
function fmnLinha(x) {
  const { d } = x, [sit, nivel] = fmnSit(x)
  return { titulo: frmVeiculo(d), meta: esc(fmnCurto(x.tipo === 'revisao' ? d.item : d.descricao)), sit, nivel,
    extra: x.tipo === 'defeito' ? esc(formatDataHora(d.criado_em)) : x.tipo === 'ordem' ? (Number(d.custo_total) ? formatBRL(d.custo_total) : esc(formatData(d.data_abertura))) : 'Revisão programada' }
}

// As peças só vêm quando a ordem é aberta. Sem elas, editar fica travado: salvar apagaria as que já existem.
async function fmnBuscar(id) {
  const x = FMN.lista.find(i => i.id === id)
  if (!x || x.tipo !== 'ordem') return { data: x || null }
  const { data, error } = await db.from('frota_os_itens').select('*').eq('os_id', x.d.id).order('criado_em')
  return { data: { ...x, itens: error ? null : (data || []) } }
}

function fmnTopo(x) {
  const { d } = x, [sit, nivel] = fmnSit(x)
  const meta = x.tipo === 'defeito' ? `${esc(d.motorista_nome || 'Motorista')} · ${esc(formatDataHora(d.criado_em))}` : x.tipo === 'ordem' ? `${esc(FMN_OS_TIPO[d.tipo] || '')} · aberta em ${esc(formatData(d.data_abertura))}` : esc(d.item)
  return `<header class="imt-det-topo"><h4 class="imt-det-tit">${esc(frmVeiculo(d))}</h4><p class="imt-meta">${meta}</p><p class="imt-det-sit imt-${nivel}">${esc(sit)}</p>
    ${x.tipo === 'revisao' ? '' : `<p class="imt-desc">${esc(d.descricao)}</p>`}</header>`
}

function fmnProximo(x) {
  const pode = (texto, acao, rotulo) => FMN.edita ? { texto, acao, rotulo } : { texto }
  if (x.tipo === 'defeito') return pode('Abra uma ordem de serviço para começar o conserto. Os dados já vão preenchidos.', 'abrir-os', 'Abrir ordem de serviço')
  if (x.tipo === 'ordem') return fmnAberta(x.d) ? pode('O veículo fica fora da agenda até a ordem ser concluída.', 'concluir', 'Concluir a ordem') : null
  if (x.ordem) return { texto: `Já existe uma ordem aberta para esta revisão: ${x.ordem.codigo || ''}.`, acao: 'ver-ordem', rotulo: 'Abrir a ordem' }
  if (x.passo === 'dia') return null
  return pode(x.passo === 'vencida' ? 'Passou da hora. Abra uma ordem de serviço para fazer a revisão.' : 'Está chegando. Combine com a oficina e abra a ordem de serviço.', 'abrir-os', 'Abrir ordem de serviço')
}

function fmnCorpo(x) {
  const { d } = x, un = frmUn(d.medidor), bt = (a, r, mais = '') => `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="${a}"${mais}>${r}</button>`
  const outras = b => FMN.edita && b ? imtSec('Outras ações', `<div class="imt-docs frm-nota-1">${b}</div>`) : ''
  if (x.tipo === 'defeito') return imtSec('Fotos', frmFotos((d.fotos_urls || []).map((u, i) => [`Foto ${i + 1}`, u])) || '<p class="imt-nota frm-nota-1">O motorista não enviou fotos.</p>') + outras(bt('descartar', 'Descartar o aviso'))
  if (x.tipo === 'revisao') {
    const cada = [d.intervalo_km != null ? `${formatNum(d.intervalo_km, 0)} ${un}` : '', d.intervalo_meses != null ? frmQtd(d.intervalo_meses, 'mês', 'meses') : ''].filter(Boolean).join(' ou ')
    const ultima = [d.ultima_execucao_km != null ? `${formatNum(d.ultima_execucao_km, 1)} ${un}` : '', d.ultima_execucao_data ? formatData(d.ultima_execucao_data) : ''].filter(Boolean).join(' · ')
    const resta = [d.restante_uso != null ? `${formatNum(d.restante_uso, 0)} ${un}` : '', d.restante_dias != null ? frmQtd(d.restante_dias, 'dia', 'dias') : ''].filter(Boolean).join(' ou ')
    return imtSec('A revisão', imtDl([['Fazer a cada', cada], ['Última vez', ultima || 'Não informada'], ['Medidor hoje', d.uso_atual != null ? `${formatNum(d.uso_atual, 1)} ${un}` : ''], ['Falta', fmnSituacao(d) === 'vencido' ? `<span class="imt-erro">${esc(fmnPrazo(d))}</span>` : resta], ['Observação', esc(d.observacoes || '')]]))
      + outras(bt('editar', 'Editar') + (x.ordem || x.passo !== 'dia' ? '' : bt('abrir-os', 'Abrir ordem de serviço')) + bt('inativar', 'Parar de lembrar'))
  }
  const plano = d.plano_id && FMN.planos.find(p => p.id === d.plano_id)
  const pecas = x.itens === null ? '<p class="imt-erro frm-nota-1">As peças não carregaram. Atualize a página antes de editar esta ordem.</p>'
    : x.itens.length ? `<ul class="frm-pecas">${x.itens.map(i => `<li><span>${esc(i.descricao)}${i.marca ? ` · ${esc(i.marca)}` : ''}<br><span class="imt-meta">${formatNum(i.quantidade, 2)} × ${formatBRL(i.valor_unitario)}</span></span><span>${formatBRL(i.quantidade * i.valor_unitario)}</span></li>`).join('')}</ul>` : ''
  return imtSec('Peças e custo', pecas + imtDl([['Peças', Number(d.custo_pecas) ? formatBRL(d.custo_pecas) : ''], ['Mão de obra', d.custo_mao_obra != null ? formatBRL(d.custo_mao_obra) : ''], ['Total', `<strong>${formatBRL(d.custo_total || 0)}</strong>`]]))
    + imtSec('O serviço', imtDl([['Oficina', esc(d.oficina || '')], ['Nº da oficina', esc(d.codigo_fornecedor || '')], ['Medidor', d.km_veiculo != null ? `${formatNum(d.km_veiculo, 1)} ${frmUn((FMN.veiculos.find(v => v.id === d.veiculo_id) || {}).medidor)}` : ''], ['Aberta em', esc(formatData(d.data_abertura))], ['Concluída em', d.data_conclusao ? esc(formatData(d.data_conclusao)) : ''], ['Revisão', plano ? esc(plano.item) : ''], ['Observação', esc(d.observacoes || '')]]))
    + outras((d.status === 'aberta' ? bt('comecar', 'O conserto começou') : '') + bt('editar', 'Editar', x.itens === null ? ' disabled' : ''))
}

// ── Ações ───────────────────────────────────────────────────────────
// UPDATE recusado pelas regras de acesso volta sem erro e sem linha: conferir sempre o que voltou.
async function fmnMudar(tabela, id, dados) {
  const { data, error } = await db.from(tabela).update(dados).eq('id', id).select('id')
  return { error: error || (data && data.length ? null : { message: 'você não pode mudar este registro.' }) }
}
async function fmnAcao(acao, x, botao) {
  const T = FMN.tela, { d } = x
  if (acao === 'ver-ordem') { T.abrir('o:' + x.ordem.id); return }
  if (acao === 'editar') { if (x.tipo === 'ordem') fmnJanelaOS(d, x.itens); else fmnJanelaPlano(d); return }
  if (acao === 'abrir-os') {
    if (x.tipo === 'defeito') fmnJanelaOS({ veiculo_id: d.veiculo_id, tipo: 'corretiva', descricao: d.descricao }, [], d)
    else fmnJanelaOS({ veiculo_id: d.veiculo_id, tipo: 'preventiva', plano_id: d.id, descricao: d.item }, [])
    return
  }
  if (acao === 'comecar') { if (await frmGravar(botao, () => fmnMudar('frota_ordens_servico', d.id, { status: 'em_andamento' }), 'Ordem em andamento.')) fmnCarregar(x.id); return }
  if (acao === 'inativar') {
    if (!await sigucConfirmar({ titulo: 'Parar de lembrar desta revisão?', texto: 'O SIGUC deixa de avisar sobre ela. As ordens de serviço já feitas continuam guardadas.', ok: 'Parar de lembrar', perigo: true })) return
    if (await frmGravar(botao, () => fmnMudar('frota_planos_manutencao', d.id, { ativo: false }), 'Revisão retirada.')) fmnCarregar()
    return
  }
  if (acao === 'descartar') {
    const j = T.formulario('Descartar o aviso', `${frmRot('fmn-motivo', 'Motivo', true)}<textarea class="form-control" id="fmn-motivo" rows="3"></textarea><p class="imt-nota">Use para aviso repetido ou defeito já resolvido.</p>`, 'Descartar', true)
    j.ok.addEventListener('click', async () => {
      if (!await frmGravar(j.ok, () => fmnMudar('frota_comunicados_manutencao', d.id, { status: 'descartado', motivo_descarte: j.el.querySelector('#fmn-motivo').value.trim() || null, validado_por: appState.usuario.id, validado_em: new Date().toISOString() }), 'Aviso descartado.')) return
      const proximo = frmSeguinte(T, x.id)
      j.fechar(); T.fechar(); fmnCarregar(proximo === x.id ? null : proximo)
    })
    return
  }
  // concluir
  const un = (FMN.veiculos.find(v => v.id === d.veiculo_id) || {}).medidor
  const j = T.formulario('Concluir a ordem', `<div class="imt-2col"><div>${frmRot('fmn-fim', 'Ficou pronto em')}<input class="form-control" id="fmn-fim" type="date" value="${esc(d.data_conclusao || frmDia())}"></div>
      <div>${frmRot('fmn-uso', un === 'horimetro' ? 'Horímetro (horas)' : 'Hodômetro (km)', true)}<input class="form-control" id="fmn-uso" type="number" min="0" step="0.1" value="${d.km_veiculo ?? ''}"></div></div>
      ${frmRot('fmn-mao', 'Mão de obra, em R$', true)}<input class="form-control" id="fmn-mao" type="number" min="0" step="0.01" value="${d.custo_mao_obra ?? ''}">
      <p class="imt-nota">O veículo volta para a agenda.${d.plano_id ? ' A próxima revisão passa a contar daqui.' : ''} Falta lançar peça? Use Editar antes de concluir.</p>`, 'Concluir')
  j.ok.addEventListener('click', async () => {
    const v = s => j.el.querySelector('#fmn-' + s).value
    if (!v('fim')) { toast('Informe quando ficou pronto.', 'warning'); return }
    if (!await frmGravar(j.ok, () => fmnMudar('frota_ordens_servico', d.id, { status: 'concluida', data_conclusao: v('fim'), km_veiculo: frmNum(v('uso')), custo_mao_obra: frmNum(v('mao')) }), 'Ordem concluída.')) return
    j.fechar()
    fmnCarregar(x.id)
  })
}

// ── Janelas de cadastro ─────────────────────────────────────────────
const fmnVeiculos = id => `<option value="">Escolha…</option>${FMN.veiculos.map(v => `<option value="${esc(v.id)}"${v.id === id ? ' selected' : ''}>${esc(v.placa)} · ${esc(v.modelo)}</option>`).join('')}`
const fmnOps = (o, v) => Object.entries(o).map(([k, r]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(r)}</option>`).join('')

function fmnJanelaPlano(p) {
  const j = imtJanela(p ? 'Editar a revisão' : 'Programar revisão', `${frmRot('pl-veiculo', 'Veículo')}<select class="form-control" id="pl-veiculo">${fmnVeiculos(p && p.veiculo_id)}</select>
    ${frmRot('pl-item', 'O que será feito')}<input class="form-control" id="pl-item" placeholder="Troca de óleo, revisão geral" value="${esc(p ? p.item : '')}">
    <div class="imt-2col"><div>${frmRot('pl-intervalo-uso', 'A cada quantos <span data-un>km</span>')}<input class="form-control" id="pl-intervalo-uso" type="number" min="0" step="0.1" value="${p ? p.intervalo_km ?? '' : ''}"></div>
      <div>${frmRot('pl-intervalo-meses', 'Ou a cada quantos meses')}<input class="form-control" id="pl-intervalo-meses" type="number" min="0" value="${p ? p.intervalo_meses ?? '' : ''}"></div>
      <div>${frmRot('pl-ultima-uso', 'Última vez, em <span data-un>km</span>', true)}<input class="form-control" id="pl-ultima-uso" type="number" min="0" step="0.1" value="${p ? p.ultima_execucao_km ?? '' : ''}"></div>
      <div>${frmRot('pl-ultima-data', 'Data da última vez', true)}<input class="form-control" id="pl-ultima-data" type="date" value="${esc(p ? p.ultima_execucao_data || '' : '')}"></div></div>
    <p class="imt-nota">Com os dois intervalos, vale o que chegar primeiro.</p>
    ${frmRot('pl-obs', 'Observação', true)}<textarea class="form-control" id="pl-obs" rows="2">${esc(p ? p.observacoes || '' : '')}</textarea>`, 'Salvar', 600)
  j.ok.id = 'btn-salvar-plano'
  const v = s => j.el.querySelector('#pl-' + s).value.trim()
  const unidade = () => j.el.querySelectorAll('[data-un]').forEach(e => { e.textContent = (FMN.veiculos.find(x => x.id === v('veiculo')) || {}).medidor === 'horimetro' ? 'horas' : 'km' })
  j.el.querySelector('#pl-veiculo').addEventListener('change', unidade); unidade()
  j.ok.addEventListener('click', async () => {
    if (!v('veiculo') || !v('item')) { toast('Escolha o veículo e diga o que será feito.', 'warning'); return }
    if (!v('intervalo-uso') && !v('intervalo-meses')) { toast('Diga de quanto em quanto tempo, ou de quanto em quanto uso.', 'warning'); return }
    const dados = { veiculo_id: v('veiculo'), item: v('item'), intervalo_km: frmNum(v('intervalo-uso')), intervalo_meses: v('intervalo-meses') ? parseInt(v('intervalo-meses'), 10) : null, ultima_execucao_km: frmNum(v('ultima-uso')), ultima_execucao_data: v('ultima-data') || null, observacoes: v('obs') || null }
    let id = p && p.id
    if (!await frmGravar(j.ok, async () => {
      if (p) return fmnMudar('frota_planos_manutencao', p.id, dados)
      const { data, error } = await db.from('frota_planos_manutencao').insert(dados).select('id').single()
      if (data) id = data.id
      return { error }
    }, p ? 'Revisão alterada.' : 'Revisão programada.')) return
    j.fechar()
    fmnCarregar('p:' + id)
  })
}

// o = ordem existente (com id) ou só o que já se sabe; defeito = o aviso do motorista que deu origem a ela
function fmnJanelaOS(o = {}, itensAntes = [], defeito = null) {
  const itens = itensAntes.map(i => ({ descricao: i.descricao, marca: i.marca || null, quantidade: Number(i.quantidade), valor_unitario: Number(i.valor_unitario) })), eram = JSON.stringify(itens)
  const lista = t => FMN.sugestoes.filter(s => s.tipo === t).map(s => `<option value="${esc(s.valor)}">`).join('')
  const j = imtJanela(o.id ? `Editar ${o.codigo || 'a ordem'}` : 'Nova ordem de serviço', `
    <div class="imt-2col"><div>${frmRot('os-veiculo', 'Veículo')}<select class="form-control" id="os-veiculo">${fmnVeiculos(o.veiculo_id)}</select></div>
      <div>${frmRot('os-tipo', 'O que é')}<select class="form-control" id="os-tipo">${fmnOps({ corretiva: 'Conserto (corretiva)', preventiva: 'Revisão (preventiva)' }, o.tipo || 'corretiva')}</select></div></div>
    ${frmRot('os-descricao', 'Serviço ou problema')}<textarea class="form-control" id="os-descricao" rows="2">${esc(o.descricao || '')}</textarea>
    <div id="os-plano-linha">${frmRot('os-plano', 'Revisão programada', true)}<select class="form-control" id="os-plano"></select></div>
    <div class="imt-2col"><div>${frmRot('os-oficina', 'Oficina', true)}<input class="form-control" id="os-oficina" value="${esc(o.oficina || '')}"></div>
      <div>${frmRot('os-codigo-fornecedor', 'Nº da ordem na oficina', true)}<input class="form-control" id="os-codigo-fornecedor" value="${esc(o.codigo_fornecedor || '')}"></div>
      <div>${frmRot('os-km', '<span data-un>Hodômetro (km)</span>', true)}<input class="form-control" id="os-km" type="number" min="0" step="0.1" value="${o.km_veiculo ?? ''}"></div>
      <div>${frmRot('os-status', 'Situação')}<select class="form-control" id="os-status">${fmnOps(FMN_OS_STATUS, o.status || 'aberta')}</select></div>
      <div>${frmRot('os-abertura', 'Aberta em')}<input class="form-control" id="os-abertura" type="date" value="${esc(o.data_abertura || frmDia())}"></div>
      <div>${frmRot('os-conclusao', 'Concluída em', true)}<input class="form-control" id="os-conclusao" type="date" value="${esc(o.data_conclusao || '')}"></div></div>
    <fieldset class="frm-itens"><legend class="imt-rot">Peças</legend><ul class="frm-pecas" id="os-itens-lista"></ul>
      <div class="frm-item-novo"><input class="form-control" id="oi-descricao" list="dl-pecas" placeholder="Peça" aria-label="Peça"><input class="form-control" id="oi-marca" list="dl-marcas" placeholder="Marca" aria-label="Marca">
        <input class="form-control" id="oi-qtd" type="number" min="0.01" step="0.01" value="1" aria-label="Quantidade"><input class="form-control" id="oi-valor" type="number" min="0" step="0.01" placeholder="R$ cada" aria-label="Valor de cada uma, em reais">
        <button type="button" class="btn btn-sm btn-secondary" id="oi-por">Adicionar</button></div><datalist id="dl-pecas">${lista('peca')}</datalist><datalist id="dl-marcas">${lista('marca')}</datalist></fieldset>
    ${frmRot('os-custo', 'Mão de obra, em R$', true)}<input class="form-control" id="os-custo" type="number" min="0" step="0.01" value="${o.custo_mao_obra ?? ''}">
    <p class="frm-total-linha" id="os-total" role="status"></p>
    ${frmRot('os-obs', 'Observação', true)}<textarea class="form-control" id="os-obs" rows="2">${esc(o.observacoes || '')}</textarea>`, 'Salvar', 680)
  j.ok.id = 'btn-salvar-os'
  const $ = s => j.el.querySelector('#' + s), v = s => $('os-' + s).value.trim()
  const doVeiculo = () => {
    const planos = FMN.planos.filter(p => p.veiculo_id === v('veiculo')), atual = $('os-plano').value || o.plano_id
    $('os-plano').innerHTML = `<option value="">Nenhuma</option>${planos.map(p => `<option value="${esc(p.id)}"${p.id === atual ? ' selected' : ''}>${esc(p.item)}</option>`).join('')}`
    $('os-plano-linha').hidden = !planos.length
    j.el.querySelector('[data-un]').textContent = (FMN.veiculos.find(x => x.id === v('veiculo')) || {}).medidor === 'horimetro' ? 'Horímetro (horas)' : 'Hodômetro (km)'
  }
  const pecas = () => {
    $('os-itens-lista').innerHTML = itens.map((i, n) => `<li><span>${esc(i.descricao)}${i.marca ? ` · ${esc(i.marca)}` : ''}<br><span class="imt-meta">${formatNum(i.quantidade, 2)} × ${formatBRL(i.valor_unitario)}</span></span><span>${formatBRL(i.quantidade * i.valor_unitario)}</span><button type="button" class="btn btn-sm btn-secondary" data-tirar="${n}" aria-label="Tirar ${esc(i.descricao)}">${bico('trash')}</button></li>`).join('')
    total()
  }
  const total = () => {
    const p = itens.reduce((s, i) => s + i.quantidade * i.valor_unitario, 0), m = frmNum(v('custo')) || 0
    $('os-total').innerHTML = `Peças ${formatBRL(p)} · mão de obra ${formatBRL(m)} · <strong>total ${formatBRL(p + m)}</strong>`
  }
  const porPeca = () => {
    const i = { descricao: $('oi-descricao').value.trim(), marca: $('oi-marca').value.trim() || null, quantidade: parseFloat($('oi-qtd').value), valor_unitario: parseFloat($('oi-valor').value) }
    if (!i.descricao || !i.quantidade || isNaN(i.valor_unitario)) { toast('Informe a peça, a quantidade e o valor de cada uma.', 'warning'); return false }
    itens.push(i)
    $('oi-descricao').value = $('oi-marca').value = $('oi-valor').value = ''; $('oi-qtd').value = '1'
    pecas(); $('oi-descricao').focus()
    db.rpc('frota_registrar_sugestao', { p_tipo: 'peca', p_valor: i.descricao }).then(() => {}, () => {})
    if (i.marca) db.rpc('frota_registrar_sugestao', { p_tipo: 'marca', p_valor: i.marca }).then(() => {}, () => {})
    return true
  }
  $('os-veiculo').addEventListener('change', doVeiculo)
  $('os-status').addEventListener('change', () => { if (v('status') === 'concluida' && !v('conclusao')) $('os-conclusao').value = frmDia() })
  $('os-custo').addEventListener('input', total)
  $('oi-por').addEventListener('click', porPeca)
  $('os-itens-lista').addEventListener('click', ev => { const b = ev.target.closest('[data-tirar]'); if (b) { itens.splice(+b.dataset.tirar, 1); pecas() } })
  doVeiculo(); pecas()

  // Guardado fora do clique: se cair no meio, tentar de novo continua a MESMA ordem, em vez de abrir outra.
  let id = o.id || null, pecasSalvas = false
  j.ok.addEventListener('click', async () => {
    if (!v('veiculo') || !v('descricao')) { toast('Escolha o veículo e descreva o serviço.', 'warning'); return }
    if ($('oi-descricao').value.trim() && !porPeca()) return   // peça escrita e não adicionada entra junto
    const dados = { veiculo_id: v('veiculo'), plano_id: v('plano') || null, tipo: v('tipo'), descricao: v('descricao'), oficina: v('oficina') || null, codigo_fornecedor: v('codigo-fornecedor') || null, km_veiculo: frmNum(v('km')),
      data_abertura: v('abertura') || frmDia(), data_conclusao: v('conclusao') || null, custo_mao_obra: frmNum(v('custo')), status: v('status'), observacoes: v('obs') || null }
    const certo = o.id ? 'Ordem alterada.' : 'Ordem aberta.'
    if (!await frmGravar(j.ok, async () => {
      if (id) { const r = await fmnMudar('frota_ordens_servico', id, dados); if (r.error) return r }
      else { const { data, error } = await db.from('frota_ordens_servico').insert(dados).select('id').single(); if (error) return { error }; id = data.id }
      if (!pecasSalvas || JSON.stringify(itens) !== pecasSalvas) {
        if (JSON.stringify(itens) !== eram || pecasSalvas) {
          const t = await db.from('frota_os_itens').delete().eq('os_id', id)
          if (t.error) return { error: { message: 'a ordem foi salva, mas as peças não. Tente de novo.' } }
          if (itens.length) { const { error } = await db.from('frota_os_itens').insert(itens.map(i => ({ os_id: id, ...i }))); if (error) return { error: { message: 'a ordem foi salva, mas as peças não. Tente de novo.' } } }
        }
        pecasSalvas = JSON.stringify(itens)
      }
      if (defeito) { const r = await fmnMudar('frota_comunicados_manutencao', defeito.id, { status: 'validado', os_id: id, validado_por: appState.usuario.id, validado_em: new Date().toISOString() }); if (r.error) return { error: { message: 'a ordem foi aberta, mas o aviso do motorista continua na lista. Tente de novo.' } } }
      return {}
    }, certo)) return
    j.fechar()
    if (dados.status === 'cancelada' && o.status !== 'cancelada') toast('Se o veículo já pode rodar, mude a situação dele em Veículos e Motoristas.', 'warning')
    fmnCarregar('o:' + id)
  })
}

if (typeof module !== 'undefined') module.exports = { fmnSituacao, fmnJuntar, fmnGasto, fmnDef }
