// Frota — o que as telas de mesa em colunas têm em comum (sobre js/lista-detalhe.js). Prefixo frm. Não vai para o app de campo.

// ── Texto ───────────────────────────────────────────────────────────
// O nome formatDataHora é o que js/frota-viagens-status.js espera (fvRecebidoDepois).
function formatDataHora(iso) { return imtDataHora(iso) }
const frmUn = medidor => medidor === 'horimetro' ? 'h' : 'km'
const frmVeiculo = d => [d.modelo || d.veiculo_modelo, d.placa || d.veiculo_placa].filter(Boolean).join(' · ') || 'Sem veículo'

// ── Ligações para fora ──────────────────────────────────────────────
// Onde o aparelho do motorista estava: só aparece aqui, nunca no app.
const frmMapa = (lat, lng) => lat == null || lng == null ? '' : ` <a class="imt-link" href="https://www.google.com/maps?q=${Number(lat)},${Number(lng)}" target="_blank" rel="noopener">Ver no mapa</a>`
function frmWhats(telefone) {
  const n = String(telefone || '').replace(/\D/g, '')
  return n ? `https://wa.me/${n.length <= 11 ? '55' + n : n}` : ''
}
const frmTelefone = tel => frmWhats(tel) ? `<a class="imt-link" href="${frmWhats(tel)}" target="_blank" rel="noopener">${esc(tel)}</a>` : ''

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
  const j = imtJanela('Localização', `<p class="imt-nota imt-nota-1">${esc(texto)}</p>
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

// ── Viagem: o que a Agenda e Minhas viagens mostram igual ───────────
// "hoje às 14:00", "amanhã às 07:00", "em 3 dias", "há 2 dias"
function frmFalta(iso, agora = new Date()) {
  const d = new Date(iso), meia = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const dias = Math.round((meia(d) - meia(agora)) / 864e5), hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  if (dias === 0) return `hoje às ${hora}`
  if (dias === 1) return `amanhã às ${hora}`
  return dias > 0 ? `em ${dias} dias` : `há ${imtQtd(-dias, 'dia', 'dias')}`
}
const frmViagem = v => [v.cidade_destino, v.destino].filter(Boolean).join(' · ') || 'Viagem'
const frmPeriodo = v => `${formatDataHora(v.data_saida_prevista)} a ${formatDataHora(v.data_retorno_prevista)}`
const frmViagemCabeca = v => `Viagem de ${new Date(v.data_saida_prevista).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`
const frmTrajeto = v => imtSec('Trajeto', imtDl([['De', esc(v.cidade_origem || 'Rio Branco')], ['Para', esc(v.cidade_destino || '')], ['Local', esc(v.destino || '')], ['Saída', esc(formatDataHora(v.data_saida_prevista))], ['Volta', esc(formatDataHora(v.data_retorno_prevista))]]))
const frmAvaria = v => v.avarias ? imtSec('Avaria', `<p class="imt-erro imt-nota-1">${esc(v.avarias)}</p>`) : ''
function frmRegistros(v) {
  if (!v.checkout_em) return ''
  const uso = (km, h) => km ? ` · ${formatNum(km)} km` : h ? ` · ${formatNum(h, 1)} h` : ''
  const linha = (em, recebido, medida, lat, lng) => em ? `${esc(formatDataHora(em))}${fvRecebidoDepois(em, recebido)}${medida}${frmMapa(lat, lng)}` : ''
  return imtSec('O que o motorista registrou', imtDl([['Saída', linha(v.checkout_em, v.checkout_recebido_em, uso(v.km_saida, v.horas_saida), v.lat_saida, v.lng_saida)],
    ['Chegada', linha(v.checkin_em, v.checkin_recebido_em, uso(v.km_chegada, v.horas_chegada), v.lat_chegada, v.lng_chegada)], ['Observação', esc(v.observacoes_checkin || '')]]))
}
