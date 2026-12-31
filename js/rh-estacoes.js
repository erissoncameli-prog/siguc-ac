// Plataformas de Coleta: estações de nível de rio e chuva. Prefixo rhe. Lista e ficha na peça comum (js/cadastro.js).
// A situação da cota vem pronta do banco (vw_rh_estacoes_detalhe). Estação sem cota nunca aparece como "Normal": ninguém sabe dizer.

const RHE = { estacoes: [], dia: [], T: null, abas: null, mapa: null, edita: false, serie: null }
const RHE_VELHA = 36   // horas sem leitura para a estação contar como parada
const RHE_SIT = {
  inundacao: { rotulo: 'Inundação', dica: 'Rio acima da cota', urgente: true }, alerta: { rotulo: 'Alerta', dica: 'Rio acima da cota', urgente: true }, atencao: { rotulo: 'Atenção', dica: 'Rio acima da cota', urgente: true },
  parada: { rotulo: 'Parou de mandar', dica: `Mais de ${RHE_VELHA} horas sem leitura` }, normal: { rotulo: 'Normal' }, semcota: { rotulo: 'Sem cota de cheia', dica: 'Não dá para dizer se está normal' },
  muda: { rotulo: 'Nunca mandou leitura' }, fora: { rotulo: 'Fora de uso' },
}
const RHE_COR = { inundacao: 'erro', alerta: 'erro', atencao: 'alerta', parada: 'alerta', normal: 'feito', semcota: 'neutro', muda: 'neutro', fora: 'neutro' }

// ── Regras ──────────────────────────────────────────────────────────
const rheHoras = e => (Date.now() - new Date(e.ultima_leitura)) / 36e5
const rheSit = e => !e.ativo ? 'fora' : !e.ultima_leitura ? 'muda' : rheHoras(e) > RHE_VELHA ? 'parada' : e.situacao_cota || 'semcota'
const rheOnde = e => e.lat == null || e.lng == null ? null : [e.lat, e.lng]
const rheSemCota = e => e.cota_atencao_cm == null && e.cota_alerta_cm == null && e.cota_inundacao_cm == null
const rheUsados = k => () => RHE.estacoes.map(e => e[k])
const rheSub = e => [e.codigo_ana, e.rio, e.municipio].filter(Boolean).join(' · ')

const rheDef = {
  campos: {
    situacao: { titulo: 'Situação', valor: rheSit, opcoes: RHE_SIT },
    rio: { titulo: 'Rio', valor: e => e.rio || 'nao', nome: e => e.rio || 'Rio não informado' }, bacia: { titulo: 'Bacia', todos: 'Todas', valor: e => e.bacia || 'nao', nome: e => e.bacia || 'Não informada' },
    tipo: { titulo: 'O que mede', valor: e => e.tipo, nome: e => RH_TIPO_LABEL[e.tipo] || e.tipo },
  },
  marcas: { cota: { rotulo: 'Sem cota de cheia', vale: rheSemCota }, lugar: { rotulo: 'Sem lugar no mapa', vale: e => !rheOnde(e) }, semrio: { rotulo: 'Sem o rio informado', vale: e => !e.rio } },
  texto: e => [e.nome, e.codigo_ana, e.codigo_operadora, e.rio, e.bacia, e.municipio, e.operadora].join(' '), antiga: e => !e.ativo,
}

// ── Campos ──────────────────────────────────────────────────────────
const RHE_CHEIA = 'Cotas de cheia', RHE_SECA = 'Cotas de estiagem'
const rheCota = (sec, k, r, abaixo, frase) => ({ sec, k, r: r + ' (cm)', rf: r, t: 'numero', un: 'cm', passo: 1, confere: (v, x) => v == null ? '' : !Number.isInteger(v) ? 'A cota é um número inteiro, em centímetros.' : abaixo(v, x) ? frase : '' })
const RHE_COTAS = [
  rheCota(RHE_CHEIA, 'cota_atencao_cm', 'Atenção', () => false),
  rheCota(RHE_CHEIA, 'cota_alerta_cm', 'Alerta', (v, x) => x.cota_atencao_cm != null && v <= x.cota_atencao_cm, 'A cota de alerta precisa ser maior que a de atenção.'),
  rheCota(RHE_CHEIA, 'cota_inundacao_cm', 'Inundação', (v, x) => [x.cota_atencao_cm, x.cota_alerta_cm].some(c => c != null && v <= c), 'A cota de inundação precisa ser a maior das três.'),
  rheCota(RHE_SECA, 'cota_estiagem_alerta_cm', 'Alerta de estiagem', () => false),
  rheCota(RHE_SECA, 'cota_estiagem_alerta_maximo_cm', 'Alerta máximo de estiagem', (v, x) => x.cota_estiagem_alerta_cm != null && v > x.cota_estiagem_alerta_cm, 'O alerta máximo de estiagem não pode ser maior que o alerta: quanto menos água, menor a cota.'),
]
const RHE_NOTA_COTA = { t: 'nota', k: 'nota', r: 'Use o valor oficial, em centímetros. Sem ele, deixe em branco: o Sigabio não supõe que está normal.' }
const RHE_CAMPOS = [
  { sec: 'Estação', k: 'nome', r: 'Nome', obr: true, largo: true, ph: 'Rio Branco — Ponte Metálica', ver: false },
  { sec: 'Estação', k: 'codigo_ana', r: 'Código ANA', ph: '13600002', confere: (v, _, e) => !v ? '' : !/^\d{6,10}$/.test(v) ? 'O código da ANA tem de 6 a 10 números.' : (o => o ? `Este código já é de ${o.nome}.` : '')(RHE.estacoes.find(o => o.id !== (e && e.id) && o.codigo_ana === v)) },
  { sec: 'Estação', k: 'codigo_operadora', r: 'Código da operadora' },
  { sec: 'Estação', k: 'tipo', r: 'O que mede', t: 'escolha', obr: true, novo: 'fluviopluviometrica', ops: cadPares(RH_TIPO_LABEL) },
  { sec: 'Estação', k: 'situacao', r: 'Funcionamento', t: 'escolha', obr: true, novo: 'operante', ops: cadPares(RH_SITUACAO_LABEL) },
  { sec: 'Estação', k: 'operadora', r: 'Operadora', ph: 'ANA', sug: rheUsados('operadora') },
  { sec: 'Estação', k: 'rio', r: 'Rio', ph: 'Rio Acre', sug: rheUsados('rio'), dica: 'O relatório do dia junta as estações por este nome.' },
  { sec: 'Estação', k: 'bacia', r: 'Bacia', sug: rheUsados('bacia') },
  { sec: 'Estação', k: 'municipio', r: 'Município', sug: rheUsados('municipio') },
  { sec: 'Estação', k: 'telemetrica', r: 'Manda leitura sozinha (telemétrica)', rf: 'Telemétrica', t: 'sim' },
  { sec: 'Estação', k: 'link_fonte', r: 'Página da estação', largo: true, ph: 'https://', ver: e => /^https?:\/\//i.test(e.link_fonte || '') ? `<a href="${esc(e.link_fonte)}" target="_blank" rel="noopener noreferrer">Abrir a página da operadora</a>` : esc(e.link_fonte || '') },
  { sec: 'Estação', k: 'observacoes', r: 'Observações', t: 'area', linhas: 2 },
  { ...RHE_NOTA_COTA, sec: RHE_CHEIA }, ...RHE_COTAS,
  ...cadLugar(rheOnde, { obr: false }),
]

// ── Início ──────────────────────────────────────────────────────────
async function rheIniciar() {
  const u = await cadEntrar()
  if (!u) return
  const casca = html => cadMontar(gerarLayout('Plataformas de Coleta', 'rh-estacoes'), html)
  const { data: nivel, error } = await db.rpc('nivel_efetivo', { p_usuario: u.id, p_modulo_chave: 'bacias' })
  if (error || !nivel || nivel === 'sem_acesso') { casca(`<p class="imt-nota imt-nota-1">${error ? 'Não foi possível conferir o seu acesso. Confira a internet e abra a tela de novo.' : 'Você não tem acesso ao módulo Bacias Hidrográficas.'}</p>`); return }
  RHE.edita = nivel === 'editar'
  RHE.eu = u.id
  casca(imtAbasHTML('rhe', 'O que ver', [{ id: 'estacoes', rotulo: 'Estações', icone: 'droplet' }, { id: 'dia', rotulo: 'Rios no dia', icone: 'table' }, { id: 'mapa', rotulo: 'Mapa', icone: 'map' }]))
  RHE.T = cadTela({
    id: 'rhee', el: document.getElementById('rhe-estacoes'), acoes: document.getElementById('rhe-acoes'), chave: 'siguc_rh_estacoes_tela', eu: u.id, um: 'estação', varios: 'estações', fem: true, buscar: 'Buscar estação, rio ou código…',
    def: rheDef, lista: () => RHE.estacoes, agrupar: { situacao: 'Situação', rio: 'Rio', bacia: 'Bacia' }, fichaLarga: true, antigas: (n, a) => a ? 'Esconder as fora de uso' : `Ver as fora de uso (${n})`,
    novo: RHE.edita ? { rotulo: 'Nova estação', abrir: () => rheForm() } : null,
    mais: estreita => !RHE.edita ? '' : estreita ? `<button type="button" class="imt-cab-b" data-rhe="importar" aria-label="Importar leituras">${bico('upload')}</button>` : `<button type="button" class="btn btn-secondary" data-rhe="importar">${bico('upload')} Importar leituras</button>`,
    pe: () => `<div class="imt-pe-texto"><button type="button" class="btn btn-sm btn-secondary" data-rhe="lista">${bico('download')} Baixar esta lista</button></div>`,
    linha: e => ({ titulo: e.nome, meta: esc(rheSub(e) || 'Sem código'), sit: RHE_SIT[rheSit(e)].rotulo, nivel: RHE_COR[rheSit(e)], extra: e.nivel_atual_cm != null ? `${esc(rhNivel(e.nivel_atual_cm))}${e.variacao_24h_cm == null ? '' : ` (${esc(rhVariacao(e.variacao_24h_cm))} em 24 h)`}` : e.chuva_24h != null ? `${esc(rhChuva(e.chuva_24h))} de chuva em 24 h` : '' }),
    cabeca: e => e.codigo_ana || 'Estação', titulo: e => e.nome, sub: e => esc(rheSub(e)), sit: e => [rheFraseSit(e), RHE_COR[rheSit(e)]],
    passo: rhePasso, corpo: rheCorpo, acao: rheAcao, aoDesenhar: rheSerie,
    clique: ev => { const b = ev.target.closest('[data-rhe]'); if (b && b.dataset.rhe === 'importar') rheImportar(); else if (b) rhBaixarCsv(rhCsvEstacoes(RHE.T.grupos.flatMap(g => g.itens)), `estacoes-${imtDia(new Date())}.csv`) },
  })
  rheMontarDia()
  document.getElementById('rhe-mapa').innerHTML = '<div class="card adash rhe-cartao"><p class="imt-meta" id="rhe-mapa-frase"></p><div class="adash-mapa-wrap rhe-mapa-alto"><div id="rhe-mapa-caixa"></div></div></div>'
  RHE.abas = cadAbas({ estacoes: RHE.T }, { dia: () => { if (!RHE.leuDia) rheDia() }, mapa: rheMapa })
  const { ver, item } = imtLerEndereco()
  await RHE.abas.ir(ver)
  await rheCarregar(item)
}

async function rheCarregar(item) {
  // as cotas de estiagem não estão na view: vêm da tabela
  const [r, seca] = await Promise.all([db.from('vw_rh_estacoes_detalhe').select('*').order('nome'), db.from('rh_estacoes').select('id,cota_estiagem_alerta_cm,cota_estiagem_alerta_maximo_cm')])
  cadFalhas([[r, 'As estações'], [seca, 'As cotas de estiagem']])
  if (!r.error) { const s = Object.fromEntries((seca.data || []).map(x => [x.id, x])); RHE.estacoes = (r.data || []).map(e => ({ ...e, ...s[e.id] })) }
  RHE.semSeca = !!seca.error
  const uso = RHE.estacoes.filter(e => e.ativo), acima = uso.filter(e => RHE_SIT[rheSit(e)].urgente).length, falam = uso.filter(e => !['muda', 'parada'].includes(rheSit(e))).length
  document.getElementById('rhe-frase').textContent = uso.length ? [imtQtd(uso.length, 'estação', 'estações'), falam ? `${falam} mandando leitura` : 'nenhuma mandando leitura', acima && `${acima} acima da cota`].filter(Boolean).join(' · ') : ''
  imtContar('rhe-n-estacoes', acima, 'Rio acima da cota')
  RHE.T.desenhar(RHE.abas.atual === 'estacoes' ? item : undefined)
  if (RHE.abas.atual === 'mapa') rheMapa()
}

// ── Ficha ───────────────────────────────────────────────────────────
function rheFraseSit(e) {
  const s = rheSit(e)
  if (s === 'parada') return `Sem leitura há ${rheHoras(e) >= 48 ? imtQtd(Math.floor(rheHoras(e) / 24), 'dia', 'dias') : Math.floor(rheHoras(e)) + ' horas'}`
  return { inundacao: 'Acima da cota de inundação', alerta: 'Acima da cota de alerta', atencao: 'Acima da cota de atenção', normal: 'Abaixo das cotas de cheia', semcota: 'Sem cota cadastrada: não dá para dizer se está normal' }[s] || RHE_SIT[s].rotulo
}
function rhePasso(e) {
  if (!RHE.edita) return null
  const s = rheSit(e)
  if (s === 'fora') return { texto: 'Fora de uso: não entra no relatório do dia nem nos avisos.', acao: 'ligar', rotulo: 'Voltar a usar' }
  if (s === 'muda') return { texto: 'Nenhuma leitura chegou ainda. Dá para trazer de uma planilha da ANA ou do estado.', acao: 'importar', rotulo: 'Importar leituras' }
  if (rheSemCota(e)) return { texto: 'Sem a cota de cheia, o Sigabio não avisa quando o rio subir demais.', acao: 'cotas', rotulo: 'Informar as cotas' }
  if (s === 'parada') return { texto: `A última leitura é de ${imtDataHora(e.ultima_leitura)}. Confira com a operadora${e.operadora ? ` (${e.operadora})` : ''} ou traga uma planilha.`, acao: 'importar', rotulo: 'Importar leituras' }
  return null
}
function rheCorpo(e) {
  const s = rheSit(e), agora = e.ultima_leitura && imtDl([['Nível', esc(rhNivel(e.nivel_atual_cm))], ['Em 24 horas', e.variacao_24h_cm == null ? '' : esc(rhVariacao(e.variacao_24h_cm))], ['Vazão', e.vazao_atual_m3s == null ? '' : esc(rhVazao(e.vazao_atual_m3s))],
    ['Chuva em 24 horas', e.chuva_24h == null ? '' : esc(rhChuva(e.chuva_24h))], ['Chuva em 7 dias', e.chuva_7d == null ? '' : esc(rhChuva(e.chuva_7d))], ['Leitura de', esc(`${imtDataHora(e.ultima_leitura)}${e.ultima_origem ? ', ' + (RH_ORIGEM_LABEL[e.ultima_origem] || '').toLowerCase() : ''}`)]])
  const ll = rheOnde(e), seca = [['Alerta de estiagem', e.cota_estiagem_alerta_cm], ['Alerta máximo', e.cota_estiagem_alerta_maximo_cm]]
  return `${e.ultima_leitura ? `<div class="rhe-serie">${imtSec('Últimos 30 dias', `<div id="rhe-grafico">${skeletonBlocoHTML(4)}</div>`)}</div>` : ''}
    <div class="rhe-a">${agora ? imtSec(s === 'parada' ? 'A última leitura' : 'Agora', agora) : ''}${cadFicha(RHE_CAMPOS.filter(c => c.sec === 'Estação'), e, { titulo: 'Estação', botoes: !RHE.edita ? '' : cadBtn('editar', 'Editar') + (s === 'muda' || s === 'parada' ? '' : cadBtn('importar', 'Importar leituras')) + (e.ativo ? cadBtn('ligar', 'Tirar de uso') : '') })}</div>
    <div class="rhe-b">${imtSec(RHE_CHEIA, (rheSemCota(e) ? '<p class="imt-nota imt-nota-1">Nenhuma cadastrada.</p>' : imtDl([['Atenção', e.cota_atencao_cm], ['Alerta', e.cota_alerta_cm], ['Inundação', e.cota_inundacao_cm]].map(([r, v]) => [r, v == null ? 'Não informada' : esc(rhNivel(v))]))) + (RHE.edita ? `<div class="imt-docs">${cadBtn('cotas', 'Mudar as cotas')}</div>` : ''))}
      ${imtSec(RHE_SECA, RHE.semSeca ? '<p class="imt-erro imt-nota-1">Não carregaram.</p>' : seca.every(([, v]) => v == null) ? '<p class="imt-nota imt-nota-1">Nenhuma cadastrada.</p>' : imtDl(seca.map(([r, v]) => [r, v == null ? 'Não informada' : `abaixo de ${esc(rhNivel(v))}`])) + '<p class="imt-nota">Só para consulta: o Sigabio ainda não avisa quando o rio seca.</p>')}
      ${imtSec('Lugar', ll ? imtDl([['Latitude e longitude', cadLugarTexto(ll)], ['No mapa', cadLugarLink(ll)]]) : '<p class="imt-nota imt-nota-1">Sem lugar marcado: não aparece no mapa.</p>')}</div>`
}
// O gráfico entra depois: a ficha abre na hora e as leituras chegam por trás.
async function rheSerie() {
  const cx = document.getElementById('rhe-grafico'), e = RHE.T.det
  if (!cx || !e) return
  const desde = new Date(Date.now() - 30 * 864e5).toISOString()
  const { data, error } = await imtTudo(() => db.from('rh_medicoes').select('data_hora,nivel_cm,chuva_mm,vazao_m3s,origem').eq('estacao_id', e.id).gte('data_hora', desde).order('data_hora').order('id'))
  if (!cx.isConnected) return   // abriu outra enquanto esperava
  if (error) { cx.innerHTML = '<p class="imt-erro imt-nota-1">As leituras não carregaram. Abra a estação de novo.</p>'; return }
  RHE.serie = { e, data }
  if (!data.length) { cx.innerHTML = '<p class="imt-nota imt-nota-1">Nenhuma leitura nos últimos 30 dias.</p>'; return }
  const w = Math.round(cx.getBoundingClientRect().width) || 600
  cx.innerHTML = `${rhHidrogramaHTML(data, { cotas: { atencao: e.cota_atencao_cm, alerta: e.cota_alerta_cm, inundacao: e.cota_inundacao_cm }, width: Math.max(w, 300), height: w < 480 ? 220 : 268 })}<div class="imt-docs">${cadBtn('planilha', 'Baixar as leituras')}<span class="imt-meta">${imtQtd(data.length, 'leitura', 'leituras')}</span></div>`
}

// ── Ações ───────────────────────────────────────────────────────────
const rheGravar = (e, x) => cadTabela('rh_estacoes', e, e ? cadLugarGeom(x, rheOnde(e)) : { ...cadLugarGeom(x), criado_por: RHE.eu })
function rheForm(e, campos = RHE_CAMPOS, titulo) {
  if (e && RHE.semSeca) { toast('As cotas de estiagem não carregaram. Atualize a página antes de mudar.', 'warning'); return }
  cadAbrir({ T: RHE.T, titulo: titulo || (e ? 'Editar a estação' : 'Nova estação'), campos, d: e, pref: 'es', janela: 720, certo: e ? 'Estação atualizada.' : 'Estação cadastrada.', gravar: x => rheGravar(e, x), fim: rheCarregar,
    ligar: raiz => { if (raiz.querySelector('[data-cad="lat"]')) cadMapaLugar(raiz, 'a estação') } })
}
async function rheAcao(acao, e, botao) {
  if (acao === 'editar') rheForm(e)
  else if (acao === 'cotas') rheForm(e, [RHE_NOTA_COTA, ...RHE_COTAS].map(c => ({ ...c, sec: undefined, r: c.sec === RHE_CHEIA ? 'Cheia: ' + c.r.toLowerCase() : c.r })), 'Cotas da estação')
  else if (acao === 'importar') rheImportar(e)
  else if (acao === 'planilha') rhBaixarCsv(rhCsvMedicoes(RHE.serie.data, e.nome), `leituras-${(e.codigo_ana || e.nome).replace(/\W+/g, '-')}.csv`)
  else if (acao === 'ligar') {
    if (e.ativo && !(await sigucConfirmar({ titulo: `Tirar de uso ${e.nome}?`, texto: 'Ela deixa de entrar no relatório do dia e nos avisos. As leituras continuam guardadas.', ok: 'Tirar de uso', perigo: true }))) return
    if (await imtGravar(botao, () => cadTabela('rh_estacoes', e, { ativo: !e.ativo }), e.ativo ? 'Fora de uso.' : 'Em uso de novo.')) rheCarregar(e.id)
  }
}

// ── Importar leituras ───────────────────────────────────────────────
// O arquivo é lido e resumido antes de gravar: estação errada e número trocado aparecem aqui, não no gráfico.
function rheImportar(e) {
  if (!RHE.estacoes.length) { toast('Cadastre primeiro a estação.', 'warning'); return }
  const uso = RHE.estacoes.filter(x => x.ativo)
  const j = imtJanela('Importar leituras', `<p class="imt-nota imt-nota-1">Arquivo CSV, uma leitura por linha. Na primeira linha, o nome das colunas: <b>data</b> e <b>nível</b> (ou cota), <b>chuva</b> ou <b>vazão</b>. Nível em centímetros, chuva em milímetros. A hora é lida como hora do Acre.</p>
    ${imtRot('imp-arquivo', 'Arquivo')}<input class="form-control" type="file" id="imp-arquivo" accept=".csv,text/csv,text/plain">
    ${imtRot('imp-estacao', 'Estação')}<select class="form-control" id="imp-estacao"><option value="">Pelo código ANA que vem no arquivo</option>${uso.map(x => `<option value="${esc(x.id)}"${e && e.id === x.id ? ' selected' : ''}>${esc(x.nome)}${x.codigo_ana ? ` (${esc(x.codigo_ana)})` : ''}</option>`).join('')}</select>
    ${imtRot('imp-origem', 'De onde veio')}<select class="form-control" id="imp-origem"><option value="importacao">Planilha</option><option value="convencional">Leitura de régua</option><option value="telemetria">Telemetria</option><option value="manual">Digitada</option></select>
    <div id="imp-resumo" class="imt-mt" role="status"></div>`, 'Importar', 600)
  const $ = id => j.el.querySelector('#imp-' + id), nome = id => (RHE.estacoes.find(x => x.id === id) || {}).nome
  let texto = null, vai = []
  const conferir = () => {
    vai = []; j.ok.disabled = true
    if (texto === null) { $('resumo').innerHTML = ''; return }
    const { linhas, erros } = rhParseCsvMedicoes(texto), futuro = Date.now() + 864e5, d = rhDistribuirLeituras(linhas.filter(l => new Date(l.data_hora) <= futuro), RHE.estacoes, $('estacao').value)
    const adiante = linhas.filter(l => new Date(l.data_hora) > futuro).length, avisos = [...erros], fora = Object.keys(d.fora)
    if (adiante) avisos.push(`${imtQtd(adiante, 'linha tem', 'linhas têm')} data no futuro.`)
    if (d.vazias) avisos.push(`${imtQtd(d.vazias, 'linha está', 'linhas estão')} sem nenhum valor.`)
    if (fora.length) avisos.push(`Há leituras de ${imtQtd(fora.length, 'código que não é', 'códigos que não são')} ${$('estacao').value ? 'desta estação' : 'de nenhuma estação cadastrada'}: ${fora.slice(0, 5).join(', ')}${fora.length > 5 ? '…' : ''}.`)
    if (d.semCodigo) avisos.push('O arquivo não diz o código da estação: escolha a estação acima.')
    const faixa = (k, f) => { const v = d.leituras.map(l => l[k]).filter(x => x != null); return v.length ? `de ${f(Math.min(...v))} a ${f(Math.max(...v))}` : '' }, por = {}
    for (const l of d.leituras) por[l.estacao_id] = (por[l.estacao_id] || 0) + 1
    const n = d.leituras.length, dia = l => formatData(imtDia(new Date(l.data_hora)))
    $('resumo').innerHTML = (n ? imtSec('Confira antes de importar', imtDl([['Leituras', formatNum(n)], ['Período', `${dia(d.leituras[0])} a ${dia(d.leituras[n - 1])}`], ['Nível', esc(faixa('nivel_cm', rhNivel))], ['Chuva', esc(faixa('chuva_mm', rhChuva))], ['Vazão', esc(faixa('vazao_m3s', rhVazao))],
      ['Estação', Object.entries(por).map(([id, q]) => `${esc(nome(id))} (${formatNum(q)})`).join('<br>')]])) : '<p class="imt-erro imt-nota-1">Nada para importar.</p>') + (avisos.length ? `<ul class="imt-nota imt-alerta">${avisos.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : '')
    vai = d.leituras
    j.ok.disabled = !n
  }
  $('arquivo').addEventListener('change', async ev => { const a = ev.target.files[0]; texto = a ? await a.text() : null; conferir() })
  $('estacao').addEventListener('change', conferir)
  conferir()
  j.ok.addEventListener('click', async () => {
    const volta = btnEspera(j.ok), origem = $('origem').value
    let feitas = 0, erro = null
    try {
      // em partes: um ano de telemetria não cabe num pedido só. Repetir é seguro, a mesma hora é atualizada.
      for (let i = 0; i < vai.length && !erro; i += 1000) {
        const { data, error } = await db.rpc('rh_registrar_medicoes', { p_medicoes: vai.slice(i, i + 1000).map(l => ({ ...l, origem })) })
        if (error) erro = cadErro(error); else feitas += Number(data) || 0
      }
    } catch (e2) { erro = e2 } finally { volta() }
    if (erro) { toast(`${feitas ? `Entraram ${feitas} de ${vai.length}` : 'Nada foi importado'}: ${erro.message || erro}. Pode repetir com o mesmo arquivo.`, 'error'); if (feitas) rheCarregar(); return }
    toast(`${imtQtd(feitas, 'leitura importada', 'leituras importadas')}.`, 'success')
    j.fechar()
    RHE.leuDia = false
    rheCarregar(new Set(vai.map(l => l.estacao_id)).size === 1 ? vai[0].estacao_id : undefined)
    if (RHE.abas.atual === 'dia') rheDia()
  })
}

// ── Rios no dia ─────────────────────────────────────────────────────
// A conta é do banco (rh_relatorio_diario), por rio. O PDF e a planilha usam as mesmas linhas.
function rheMontarDia() {
  const hoje = imtDia(new Date())
  document.getElementById('rhe-dia').innerHTML = `<section class="card rhe-cartao"><div class="rhe-dia-alto"><div>${imtRot('rhe-data', 'Dia')}<input type="date" class="form-control" id="rhe-data" value="${hoje}" max="${hoje}"></div>
    <div class="imt-docs"><button type="button" class="btn btn-secondary" id="rhe-dia-pdf">${bico('file-text')} Baixar o PDF</button><button type="button" class="btn btn-secondary" id="rhe-dia-csv">${bico('table')} Baixar a planilha</button>${RHE.edita ? '<a class="btn btn-secondary" href="primeiros-cadastros.html?rever=relatorio-rios">Quem recebe</a>' : ''}</div></div>
    <div id="rhe-diario" aria-live="polite">${skeletonBlocoHTML(4)}</div></section>`
  document.getElementById('rhe-data').addEventListener('change', rheDia)
  document.getElementById('rhe-dia-pdf').addEventListener('click', ev => rhePdf(ev.currentTarget))
  document.getElementById('rhe-dia-csv').addEventListener('click', () => rhBaixarCsv(rhCsvRelatorioDiario(RHE.dia, formatData(rheData())), `rios-${rheData()}.csv`))
  document.getElementById('rhe-diario').addEventListener('click', async ev => { const b = ev.target.closest('[data-estacao]'); if (b && await RHE.abas.ir('estacoes')) RHE.T.abrir(b.dataset.estacao) })
}
const rheData = () => document.getElementById('rhe-data').value || imtDia(new Date())
async function rheDia() {
  const cx = document.getElementById('rhe-diario'), dia = rheData(), botoes = ['pdf', 'csv'].map(k => document.getElementById('rhe-dia-' + k))
  cx.innerHTML = skeletonBlocoHTML(4)
  botoes.forEach(b => { b.disabled = true })
  const { data, error } = await db.rpc('rh_relatorio_diario', { p_data: dia })
  if (dia !== rheData()) return   // trocou de dia enquanto esperava
  RHE.dia = data || []; RHE.leuDia = !error
  if (error) { cx.innerHTML = '<p class="imt-erro imt-nota-1">O dia não carregou. Confira a internet e escolha o dia de novo.</p>'; return }
  if (!RHE.dia.length) { cx.innerHTML = '<p class="imt-nota imt-nota-1">Nenhuma leitura neste dia.</p>'; return }
  botoes.forEach(b => { b.disabled = false })
  const sit = s => `<span class="imt-${RHE_COR[s] || 'neutro'}">${esc(rhCotaLabel(s))}</span>`
  cx.innerHTML = `<div class="table-wrap cad-tabela"><table><thead><tr><th>Rio</th><th>Nível médio</th><th>Mais alto</th><th>No dia</th><th>Chuva</th><th>Situação</th><th>Estações</th></tr></thead><tbody>${RHE.dia.map(l =>
    `<tr><td><b>${esc(l.rio)}</b><span class="imt-meta rhe-bloco">${esc(l.bacia || 'Bacia não informada')}</span></td><td>${esc(rhNivel(l.nivel_medio_cm))}</td><td>${esc(rhNivel(l.nivel_max_cm))}</td><td>${esc(rhVariacao(l.variacao_cm))}</td><td>${esc(rhChuva(l.chuva_total_mm))}</td><td>${sit(l.pior_situacao)}</td>
      <td>${(l.detalhe || []).map(d => `<button type="button" class="btn btn-sm btn-secondary" data-estacao="${esc(d.estacao_id)}">${esc(d.nome)}</button>`).join(' ')}</td></tr>`).join('')}</tbody></table></div>`
}
async function rhePdf(botao) {
  const volta = btnEspera(botao)
  try {
    const [cab, protocolo] = await Promise.all([getCabecalhoRelatorio('bacias'), gerarProtocolo()])
    aguaRelBaixarPdf(await rhRelMontarPdfDiario(RHE.dia, formatData(rheData()), cab, protocolo, RHE.estacoes), `rios-${rheData()}.pdf`)
  } catch (e) { toast('O PDF não foi gerado. Tente de novo.', 'error') } finally { volta() }
}

// ── Mapa ────────────────────────────────────────────────────────────
// Base de js/agua-painel.js (rios do IBGE, limite, municípios). Contorno tracejado = sem leitura recente.
function rheMapa() {
  const el = document.getElementById('rhe-mapa-caixa'), no = RHE.estacoes.filter(e => e.ativo && rheOnde(e)), falta = RHE.estacoes.filter(e => e.ativo).length - no.length
  document.getElementById('rhe-mapa-frase').textContent = `${imtQtd(no.length, 'estação no mapa', 'estações no mapa')}${falta ? `. ${falta === 1 ? '1 ainda não tem' : `${falta} ainda não têm`} o lugar marcado: em Estações, use o filtro "Sem lugar no mapa".` : '.'}`
  if (typeof L === 'undefined') { el.closest('.adash-mapa-wrap').outerHTML = '<p class="imt-erro imt-nota-1">O mapa não carregou. Atualize a página.</p>'; return }
  if (!RHE.mapa) {
    const chip = (cor, r) => `<span class="rhe-mapa-legenda-chip"><span class="adash-mapa-legenda-dot" style="background:${cor}"></span>${r}</span>`
    RHE.mapa = aguaPainelMapaBase('rhe-mapa-caixa', { referenciaSempre: true, legendaFn: () => `<div class="adash-mapa-legenda-tit">Situação da cota</div><div class="adash-mapa-legenda-linha">${['normal', 'atencao', 'alerta', 'inundacao'].map(s => chip(RH_COTA_COR[s], RH_COTA_LABEL[s])).join('')}</div>
      <div class="adash-mapa-legenda-linha rh-mt4">${chip(RH_SEM_COTA_COR, 'Sem cota cadastrada')}</div><div class="adash-mapa-legenda-linha rh-mt4"><span class="rhe-mapa-legenda-chip">Contorno tracejado: sem leitura recente</span></div>` })
    RHE.pontos = L.featureGroup().addTo(RHE.mapa.mapa)
  }
  RHE.mapa.mapa.invalidateSize()
  RHE.pontos.clearLayers()
  for (const e of no) {
    const velha = ['muda', 'parada'].includes(rheSit(e))
    L.circleMarker(rheOnde(e), { radius: 8, fillColor: velha ? RH_SEM_COTA_COR : rhCotaCor(e.situacao_cota), fillOpacity: .9, color: velha ? '#1F2937' : '#fff', weight: 2, dashArray: velha ? '3 3' : null })
      .bindTooltip(`<strong>${esc(e.nome)}</strong><br>${esc(rheFraseSit(e))}`, { direction: 'top' }).on('click', async () => { if (await RHE.abas.ir('estacoes')) RHE.T.abrir(e.id) }).addTo(RHE.pontos)
  }
  if (no.length) RHE.mapa.mapa.fitBounds(RHE.pontos.getBounds(), { padding: [28, 28], maxZoom: 9 })
}
