// Frota — o que as telas de mesa em colunas têm em comum (sobre js/lista-detalhe.js). Prefixo frm. Não vai para o app de campo.

// Sem js/fotos-privadas.js (publicação pela metade, cache) a tela abre sem as fotos, em vez de não abrir.
window.frotaFotoAttr = window.frotaFotoAttr || function () { return '' }
window.frotaAssinarFotos = window.frotaAssinarFotos || function () {}

// ── Texto ───────────────────────────────────────────────────────────
// O nome formatDataHora é o que js/frota-viagens-status.js espera (fvRecebidoDepois).
function formatDataHora(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
}
const _frm2 = n => String(n).padStart(2, '0')
// Dia e hora DO COMPUTADOR: toISOString() dá o dia seguinte depois das 19h no Acre.
const frmDia = (d = new Date()) => `${d.getFullYear()}-${_frm2(d.getMonth() + 1)}-${_frm2(d.getDate())}`
const frmDiaHora = d => `${frmDia(d)}T${_frm2(d.getHours())}:${_frm2(d.getMinutes())}`
const frmQtd = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
const frmNum = v => String(v ?? '').trim() === '' ? null : parseFloat(v)
const frmUn = medidor => medidor === 'horimetro' ? 'h' : 'km'
const frmVeiculo = d => [d.modelo || d.veiculo_modelo, d.placa || d.veiculo_placa].filter(Boolean).join(' · ') || 'Sem veículo'
const frmRot = (id, rotulo, opc) => `<label class="imt-rot" for="${id}">${rotulo}${opc ? ' <span class="imt-opc">(opcional)</span>' : ''}</label>`

// ── Ligações para fora ──────────────────────────────────────────────
// Onde o aparelho do motorista estava: só aparece aqui, nunca no app.
const frmMapa = (lat, lng) => lat == null || lng == null ? '' : ` <a class="frm-link" href="https://www.google.com/maps?q=${Number(lat)},${Number(lng)}" target="_blank" rel="noopener">Ver no mapa</a>`
function frmWhats(telefone) {
  const n = String(telefone || '').replace(/\D/g, '')
  return n ? `https://wa.me/${n.length <= 11 ? '55' + n : n}` : ''
}
const frmTelefone = tel => frmWhats(tel) ? `<a class="frm-link" href="${frmWhats(tel)}" target="_blank" rel="noopener">${esc(tel)}</a>` : ''

// Fotos grandes, para conferir sem abrir outra janela. Bucket privado: quem desenha chama frotaAssinarFotos depois.
function frmFotos(lista) {
  const l = lista.filter(([, url]) => url)
  return l.length ? `<div class="frm-fotos">${l.map(([nome, url]) => `<figure><a ${frotaFotoAttr(url)} target="_blank" rel="noopener" aria-label="Abrir em tamanho real: ${esc(nome)}"><img ${frotaFotoAttr(url)} alt="${esc(nome)}"></a><figcaption>${esc(nome)}</figcaption></figure>`).join('')}</div>` : ''
}

// ── Página ──────────────────────────────────────────────────────────
// Confere a conta e o nível na Frota e desenha a página. Devolve { usuario, edita } ou null, quando não dá para seguir.
// `casca` = () => gerarLayout('…', '…'), escrito na própria tela; `exige` = 'editar' | 'ver' | '' (aberta a todos).
async function frmPagina(casca, exige, html) {
  const usuario = await carregarUsuario()
  if (!usuario) { location.href = '../index.html'; return null }
  const { data: nivel, error } = exige ? await db.rpc('nivel_efetivo', { p_usuario: usuario.id, p_modulo_chave: 'frota' }) : {}
  const edita = nivel === 'editar', pode = !exige || edita || (exige === 'ver' && nivel && nivel !== 'sem_acesso')
  const falta = error ? 'Não foi possível conferir o seu acesso. Confira a internet e abra a tela de novo.'
    : exige === 'editar' ? 'Esta tela é só do setor de transporte.' : 'Você não tem acesso à Frota.'
  document.getElementById('app').innerHTML = `${casca()}<div class="fade-in">${pode ? html(edita) : `<p class="frm-negado">${falta}</p>`}</div></div></div></div>`
  carregarLogosSidebar()
  return pode ? { usuario, edita } : null
}

// Consulta sem o corte de 1.000 linhas da API. `q` = () => a consulta, sempre com a mesma ordem.
async function frmTudo(q) {
  const tudo = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await q().range(de, de + 999)
    if (error) return { data: null, error }
    tudo.push(...(data || []))
    if (!data || data.length < 1000) return { data: tudo, error: null }
  }
}

// ── Abas, com a aba e o item no endereço (?ver= e ?item=) ───────────
const frmLerEndereco = () => Object.fromEntries(new URLSearchParams(location.search))
function frmEndereco(muda) {
  const p = new URLSearchParams(location.search)
  for (const [k, v] of Object.entries(muda)) if (v) p.set(k, v); else p.delete(k)
  const s = p.toString()
  try { history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash) } catch (_) { /* sem histórico */ }
}
// abas: [{ id, rotulo, icone }] — cada uma mostra #<pref>-<id>; o número fica em #<pref>-n-<id>
const frmAbasHTML = (pref, nome, abas) => `<div class="imt-alto"><div class="imt-modos" role="tablist" aria-label="${esc(nome)}">${abas.map(a =>
  `<button type="button" role="tab" class="imt-modo" data-modo="${a.id}" aria-controls="${pref}-${a.id}" aria-selected="false">${bico(a.icone)} ${esc(a.rotulo)}<span class="imt-modo-n" id="${pref}-n-${a.id}" hidden></span></button>`).join('')}</div>
  <p class="imt-sub" id="${pref}-frase"></p><div id="${pref}-acoes"></div></div>
  ${abas.map(a => `<div id="${pref}-${a.id}" role="tabpanel" aria-label="${esc(a.rotulo)}" hidden></div>`).join('')}`
// aoMudar(id) pode devolver false para não trocar (algo digitado e não salvo).
function frmAbas(raiz, aoMudar) {
  const botoes = [...raiz.querySelectorAll('.imt-modo')]
  const A = { atual: '' }
  A.ir = async id => {
    if (!botoes.some(b => b.dataset.modo === id)) id = botoes[0].dataset.modo
    if (A.atual && A.atual !== id && await aoMudar(id, true) === false) return false
    A.atual = id
    botoes.forEach(b => {
      const on = b.dataset.modo === id
      b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); document.getElementById(b.getAttribute('aria-controls')).hidden = !on
      if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
    frmEndereco({ ver: id === botoes[0].dataset.modo ? '' : id })
    aoMudar(id)
    return true
  }
  raiz.querySelector('.imt-modos').addEventListener('click', ev => { const b = ev.target.closest('[data-modo]'); if (b) A.ir(b.dataset.modo) })
  return A
}
function frmContar(id, n, titulo) {
  const e = document.getElementById(id)
  if (e) { e.hidden = !n; e.textContent = n; e.title = titulo || '' }
}

// ── Localização (migration 177) ─────────────────────────────────────
// A chave de cada assunto: captura_viagens | captura_abastecimento. O estado fica à vista no botão; a mudança, numa janela.
const FRM_GPS = { cfg: null }
async function frmGpsCarregar() { const { data } = await db.from('frota_config_gps').select('*').eq('id', 1).maybeSingle(); FRM_GPS.cfg = data }
const frmGpsLigado = coluna => FRM_GPS.cfg ? !!FRM_GPS.cfg[coluna] : true
const frmGpsBotao = (coluna, estreita) => {
  const r = `Localização ${frmGpsLigado(coluna) ? 'ligada' : 'desligada'}`
  return estreita ? `<button type="button" class="imt-cab-b" data-frm="gps" aria-label="${r}" title="${r}">${bico('pin')}</button>` : `<button type="button" class="btn btn-secondary" data-frm="gps">${bico('pin')} ${r}</button>`
}
function frmGpsJanela(coluna, texto, depois) {
  const c = FRM_GPS.cfg
  const j = imtJanela('Localização', `<p class="imt-nota frm-nota-1">${esc(texto)}</p>
    <label class="imt-check imt-mt"><input type="checkbox" id="frm-gps"${frmGpsLigado(coluna) ? ' checked' : ''}> Guardar a localização</label>
    ${c && c.atualizado_em ? `<p class="imt-nota">Última mudança: ${formatDataHora(c.atualizado_em)}</p>` : ''}`, 'Salvar', 460)
  j.ok.addEventListener('click', async () => {
    const liga = j.el.querySelector('#frm-gps').checked, volta = btnEspera(j.ok)
    const { data, error } = await db.from('frota_config_gps').update({ [coluna]: liga }).eq('id', 1).select('id')
    volta()
    if (error || !data || !data.length) { toast(`Não foi salvo: ${error ? error.message : 'você não pode mudar esta opção.'}`, 'error'); return }
    j.fechar()
    toast(liga ? 'Localização ligada.' : 'Localização desligada.', 'success')
    await frmGpsCarregar()
    depois()
  })
}

// ── Gravar ──────────────────────────────────────────────────────────
// Chama o banco e avisa. Erro mostra a frase do banco e deixa o formulário como está. Devolve true quando gravou.
async function frmGravar(botao, chamada, certo) {
  const volta = btnEspera(botao)
  let error
  try { ({ error } = await chamada()) } catch (e) { error = e } finally { volta() }
  if (error) { toast('Não foi salvo: ' + (error.message || error), 'error'); return false }
  toast(certo, 'success')
  return true
}
// Qual abrir depois de resolver este: o seguinte do mesmo grupo. Na gaveta (celular) fica no mesmo, para a pessoa ver o resultado.
function frmSeguinte(T, id) {
  if (T.gaveta) return id
  const g = T.grupos.find(x => x.id !== 'fixadas' && x.itens.some(d => d.id === id))
  if (!g) return id
  const i = g.itens.findIndex(d => d.id === id)
  return (g.itens[i + 1] || g.itens[i - 1] || { id }).id
}

// ── Viagem: o que a Agenda e Minhas viagens mostram igual ───────────
// "hoje às 14:00", "amanhã às 07:00", "em 3 dias", "há 2 dias"
function frmFalta(iso, agora = new Date()) {
  const d = new Date(iso), meia = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const dias = Math.round((meia(d) - meia(agora)) / 864e5), hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  if (dias === 0) return `hoje às ${hora}`
  if (dias === 1) return `amanhã às ${hora}`
  return dias > 0 ? `em ${dias} dias` : `há ${frmQtd(-dias, 'dia', 'dias')}`
}
const frmViagem = v => [v.cidade_destino, v.destino].filter(Boolean).join(' · ') || 'Viagem'
const frmPeriodo = v => `${formatDataHora(v.data_saida_prevista)} a ${formatDataHora(v.data_retorno_prevista)}`
const frmViagemCabeca = v => `Viagem de ${new Date(v.data_saida_prevista).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`
const frmTrajeto = v => imtSec('Trajeto', imtDl([['De', esc(v.cidade_origem || 'Rio Branco')], ['Para', esc(v.cidade_destino || '')], ['Local', esc(v.destino || '')], ['Saída', esc(formatDataHora(v.data_saida_prevista))], ['Volta', esc(formatDataHora(v.data_retorno_prevista))]]))
const frmAvaria = v => v.avarias ? imtSec('Avaria', `<p class="imt-erro frm-nota-1">${esc(v.avarias)}</p>`) : ''
function frmRegistros(v) {
  if (!v.checkout_em) return ''
  const uso = (km, h) => km ? ` · ${formatNum(km)} km` : h ? ` · ${formatNum(h, 1)} h` : ''
  const linha = (em, recebido, medida, lat, lng) => em ? `${esc(formatDataHora(em))}${fvRecebidoDepois(em, recebido)}${medida}${frmMapa(lat, lng)}` : ''
  return imtSec('O que o motorista registrou', imtDl([['Saída', linha(v.checkout_em, v.checkout_recebido_em, uso(v.km_saida, v.horas_saida), v.lat_saida, v.lng_saida)],
    ['Chegada', linha(v.checkin_em, v.checkin_recebido_em, uso(v.km_chegada, v.horas_chegada), v.lat_chegada, v.lng_chegada)], ['Observação', esc(v.observacoes_checkin || '')]]))
}
