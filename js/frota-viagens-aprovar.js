// Frota — aprovar uma viagem: formulário dentro da ficha da Agenda de Viagens (js/frota-viagens-tela.js).
// Quantos veículos o grupo precisa, quem está livre e o motorista da vez são respostas do banco (migrations 156, 190 e 242).
// Par obrigatório no app: abrirAprovar/confirmarAprovar em js/frota-gestor.js. Regra nova entra nos dois.

const FVA_STATUS = { disponivel: 'disponível', em_viagem: 'em viagem', em_manutencao: 'na oficina', cedido: 'cedido', baixado: 'baixado' }
let _fva = null   // aprovação aberta: { v, j, livres, liberar, linhas, escala, vez }

const _fvaEl = s => _fva.j.el.querySelector('#ap-' + s)
const _fvaVale = a => a === _fva && a.j.el.isConnected      // a pessoa pode ter fechado ou aberto outra enquanto o banco respondia
const _fvaVeiculo = id => FVG.veiculos.find(x => x.id === id)

function _fvaMotoristas(escolhido) {
  const vale = d => !d || new Date(d + 'T23:59:59') >= new Date()
  return `<option value="">Escolha…</option>${FVG.motoristas.map(m => {
    const apto = vale(m.cnh_validade) && vale(m.habilitacao_fluvial_validade)
    return `<option value="${esc(m.id)}"${m.id === escolhido ? ' selected' : ''}${apto ? '' : ' disabled'}>${esc(m.nome)}${apto ? '' : ' (habilitação vencida)'}</option>`
  }).join('')}`
}
// Livres primeiro. Veículo só de um setor fica travado até a gestão liberar para esta viagem.
function _fvaVeiculos(escolhido) {
  const a = _fva, l = FVG.veiculos.map(x => {
    const livre = a.livres.has(x.id), preso = x.dedicado_setor && !a.liberar
    const nota = preso ? `só do setor ${(x.setor && x.setor.sigla) || ''}` : livre ? (x.dedicado_setor ? 'liberado' : '') : FVA_STATUS[x.status] === 'disponível' ? 'com outra viagem' : FVA_STATUS[x.status] || x.status
    return { x, pode: livre && !preso, nota }
  }).sort((p, q) => q.pode - p.pode)
  return `<option value="">Escolha…</option>${l.map(({ x, pode, nota }) => `<option value="${esc(x.id)}"${x.id === escolhido ? ' selected' : ''}${pode ? '' : ' disabled'}>${esc(x.placa)} · ${esc(x.modelo)}${x.capacidade_passageiros ? `, leva ${x.capacidade_passageiros}` : ''}${nota ? ` (${esc(nota.trim())})` : ''}</option>`).join('')}`
}
const _fvaLivres = async a => {
  const { data, error } = await db.rpc('frota_veiculos_disponiveis', { p_inicio: a.v.data_saida_prevista, p_fim: a.v.data_retorno_prevista, p_incluir_dedicados: a.liberar })
  if (!error) a.livres = new Set((data || []).map(x => x.id))
  return error
}

async function fvaAbrir(v) {
  if (fvVencida(v)) { toast('A volta prevista já passou: este pedido não pode mais ser aprovado. Peça um novo a quem solicitou.', 'error'); return }
  const temDedicado = FVG.veiculos.some(x => x.dedicado_setor)
  const j = FVG.tela.formulario('Aprovar a viagem', `
    <div id="ap-alerta-necessidades">${fpAlertaNecessidadesHTML(v)}</div>
    <div id="ap-alerta-passageiros" class="frm-aviso alerta" hidden></div>
    <div id="ap-escala-box" class="frm-vez" hidden></div>
    <div id="ap-modo-unico">
      ${frmRot('ap-veiculo', 'Veículo')}<select class="form-control" id="ap-veiculo" disabled><option value="">Vendo quais estão livres…</option></select>
      <p id="ap-aviso-veiculo" class="frm-campo-erro" role="alert" hidden></p>
      ${frmRot('ap-motorista', 'Motorista')}<select class="form-control" id="ap-motorista"></select>
      <button type="button" class="btn btn-sm btn-secondary imt-mt" id="ap-dividir">Dividir em mais de um veículo</button>
    </div>
    <div id="ap-modo-multiplo" hidden>
      <p class="imt-nota" role="status">Distribuídos <strong id="ap-total-alocado">0</strong> de ${v.passageiros || 0}.</p>
      <div id="ap-linhas"></div>
      <div class="imt-docs"><button type="button" class="btn btn-sm btn-secondary" id="ap-mais">Mais um veículo</button><button type="button" class="btn btn-sm btn-secondary" id="ap-um">Voltar para um só</button></div>
    </div>
    ${temDedicado ? `<div id="ap-dedicado-box"><label class="imt-check imt-mt"><input type="checkbox" id="ap-liberar-dedicado"> Liberar um veículo que é só de um setor</label>
      <div id="ap-justif-linha" hidden>${frmRot('ap-justif-dedicado', 'Por que liberar')}<textarea class="form-control" id="ap-justif-dedicado" rows="2"></textarea><p class="imt-nota">Fica registrado na viagem, com o seu nome.</p></div></div>` : ''}`, 'Aprovar')
  j.ok.id = 'btn-confirmar-aprovar'
  const a = _fva = { v, j, livres: new Set(), liberar: false, linhas: [], escala: [], multiplo: false }
  _fvaEl('motorista').innerHTML = _fvaMotoristas()
  _fvaEl('veiculo').addEventListener('change', _fvaCapacidade)
  _fvaEl('dividir').addEventListener('click', () => _fvaDividir(a))
  _fvaEl('mais').addEventListener('click', () => { a.linhas.push({ veiculo_id: null, motorista_id: null, passageiros: 0 }); _fvaLinhas() })
  _fvaEl('um').addEventListener('click', () => _fvaModo(false))
  _fvaEl('linhas').addEventListener('input', ev => {
    const { campo, i } = ev.target.dataset
    if (!campo) return
    a.linhas[i][campo] = campo === 'passageiros' ? parseInt(ev.target.value, 10) || 0 : ev.target.value || null
    _fvaSoma()
  })
  _fvaEl('linhas').addEventListener('click', ev => { const b = ev.target.closest('[data-tirar]'); if (b) { fpRemoverLinhaComPassageiros(a.linhas, +b.dataset.tirar); _fvaLinhas() } })
  if (temDedicado) _fvaEl('liberar-dedicado').addEventListener('change', async ev => {
    a.liberar = ev.target.checked
    _fvaEl('justif-linha').hidden = !a.liberar
    await _fvaLivres(a)
    if (!_fvaVale(a)) return
    if (a.multiplo) _fvaLinhas(); else _fvaEl('veiculo').innerHTML = _fvaVeiculos(_fvaEl('veiculo').value)
  })
  j.ok.addEventListener('click', () => _fvaConfirmar(a))

  _fvaEscala(a)
  const erro = await _fvaLivres(a)
  if (!_fvaVale(a)) return
  const sel = _fvaEl('veiculo'), aviso = _fvaEl('aviso-veiculo')
  if (erro) { aviso.hidden = false; aviso.textContent = 'Não foi possível ver quais veículos estão livres. Cancele e tente de novo.'; sel.innerHTML = '<option value="">Sem resposta</option>'; return }
  sel.innerHTML = _fvaVeiculos()
  sel.disabled = false
  if (!a.livres.size) { aviso.hidden = false; aviso.textContent = 'Nenhum veículo livre nesse período: todos estão com viagem ou na oficina.' }
  // Quantos veículos o grupo precisa é o banco que diz. Dois ou mais: já abre dividido.
  const { data } = await db.rpc('frota_sugerir_alocacao', { p_viagem_id: v.id })
  if (!_fvaVale(a) || !data || data.length < 2) return
  const alerta = _fvaEl('alerta-passageiros')
  alerta.innerHTML = fpAvisoDivisaoHTML(data.length, v.passageiros || 0, data.reduce((s, x) => s + (x.capacidade_passageiros || 0), 0), !!v.intermunicipal)
  alerta.hidden = !alerta.innerHTML
  _fvaDividir(a, data)
}

function _fvaCapacidade() {
  const x = _fvaVeiculo(_fvaEl('veiculo').value), n = _fva.v.passageiros || 0, e = _fvaEl('aviso-veiculo')
  const passa = x && x.capacidade_passageiros && n > x.capacidade_passageiros
  e.hidden = !passa
  if (passa) e.textContent = `Este veículo leva ${x.capacidade_passageiros} e a viagem tem ${n}. Escolha outro ou divida.`
}

// ── Motorista da vez (só viagem entre municípios) ───────────────────
// Rodízio: quem está há mais tempo sem viajar. É sugestão; a pessoa escolhe quem quiser.
async function _fvaEscala(a) {
  const { v } = a
  if (!v.intermunicipal) return
  const { data, error } = await db.rpc('frota_sugerir_motorista_escala', { p_cidade_origem: v.cidade_origem, p_cidade_destino: v.cidade_destino, p_inicio: v.data_saida_prevista, p_fim: v.data_retorno_prevista, p_passageiros: v.passageiros || null })
  if (error || !_fvaVale(a)) return
  const cx = _fvaEl('escala-box')
  cx.hidden = false
  a.escala = data || []
  if (!a.escala.length) { cx.textContent = 'Nenhum motorista do rodízio pode nesse período. Escolha pela lista.'; return }
  const vez = a.escala.find(x => x.sugerido) || a.escala[0]
  if (!_fvaEl('motorista').value) _fvaEl('motorista').innerHTML = _fvaMotoristas(vez.motorista_id)
  if (a.multiplo) { _fvaDaVez(a); _fvaLinhas() }
  const foto = (x, t) => typeof fwAvatarMotorista === 'function' ? fwAvatarMotorista(x.foto_url, x.nome, t) : ''
  cx.innerHTML = `<div class="frm-vez-quem">${foto(vez, 48)}<div><strong>Motorista da vez: ${esc(vez.nome)}</strong><br><span class="imt-meta">${vez.ultima_viagem ? 'Está há mais tempo sem viajar entre municípios.' : 'Ainda não fez viagem entre municípios.'} Você pode trocar.</span></div></div>
    ${a.escala.length > 1 ? `<details><summary>Ver a fila</summary><ol class="frm-fila">${a.escala.map(x => `<li>${esc(x.nome)} <span class="imt-meta">${x.ultima_viagem ? `última em ${new Date(x.ultima_viagem).toLocaleDateString('pt-BR')}` : 'nunca viajou'} · ${frmQtd(x.total_viagens || 0, 'viagem', 'viagens')}</span></li>`).join('')}</ol></details>` : ''}`
  frotaAssinarFotos(cx)
}
function _fvaDaVez(a) {
  const s = a.escala.filter(x => x.sugerido)
  a.linhas.forEach((l, i) => { if (!l.motorista_id && s[i]) l.motorista_id = s[i].motorista_id })
}

// ── Mais de um veículo ──────────────────────────────────────────────
function _fvaModo(multiplo) {
  _fva.multiplo = multiplo
  _fvaEl('modo-unico').hidden = multiplo
  _fvaEl('modo-multiplo').hidden = !multiplo
  if (!multiplo) { _fva.linhas = []; _fvaEl('alerta-passageiros').hidden = true; _fvaCapacidade() }
}
async function _fvaDividir(a, sugestoes) {
  if (!sugestoes) ({ data: sugestoes } = await db.rpc('frota_sugerir_alocacao', { p_viagem_id: a.v.id }))
  if (!_fvaVale(a)) return
  // Dentro do município não há rodízio: o sistema reparte as pessoas, mas quem escolhe o veículo é a gestão.
  a.linhas = sugestoes && sugestoes.length ? sugestoes.map(s => ({ veiculo_id: a.v.intermunicipal ? s.veiculo_id : null, motorista_id: null, passageiros: s.passageiros_sugeridos })) : fpLinhasVazias(a.v.passageiros || 1)
  if (a.linhas.length === 1) a.linhas.push({ veiculo_id: null, motorista_id: null, passageiros: 0 })
  fpDistribuirLinhas(a.linhas, a.v)
  _fvaDaVez(a)
  _fvaModo(true)
  _fvaLinhas()
}
// Chamada pelos nomes dos passageiros (fpChipsLinhaHTML, js/frota-passageiros.js)
function fvaMover(passageiro, para) { fpMoverPassageiro(_fva.linhas, passageiro, para); _fvaLinhas() }
function _fvaLinhas() {
  const { linhas, v } = _fva
  _fvaEl('linhas').innerHTML = linhas.map((l, i) => `<fieldset class="frm-aloc"><legend class="imt-rot">Veículo ${i + 1}</legend>
      <select class="form-control" data-campo="veiculo_id" data-i="${i}" aria-label="Veículo ${i + 1}">${_fvaVeiculos(l.veiculo_id)}</select>
      <select class="form-control" data-campo="motorista_id" data-i="${i}" aria-label="Motorista do veículo ${i + 1}">${_fvaMotoristas(l.motorista_id)}</select>
      <div class="frm-aloc-pe"><label class="imt-check">Pessoas <input class="form-control" type="number" min="1" max="99" value="${l.passageiros || ''}" data-campo="passageiros" data-i="${i}"></label>${linhas.length > 1 ? `<button type="button" class="btn btn-sm btn-secondary" data-tirar="${i}">Tirar</button>` : ''}</div>
      <p class="frm-campo-erro" id="ap-cap-${i}" hidden></p>${fpChipsLinhaHTML(linhas, i, v, 'fvaMover')}</fieldset>`).join('')
  _fvaSoma()
}
// Sem refazer as linhas: o campo perderia o cursor no meio da digitação. Passar da capacidade avisa, nunca impede.
function _fvaSoma() {
  const { linhas, v } = _fva, n = linhas.reduce((s, l) => s + (l.passageiros || 0), 0), t = _fvaEl('total-alocado')
  t.textContent = n
  t.className = n === (v.passageiros || 0) ? 'imt-feito' : 'imt-erro'
  linhas.forEach((l, i) => {
    const x = _fvaVeiculo(l.veiculo_id), cap = x && x.capacidade_passageiros, e = _fvaEl('cap-' + i)
    e.hidden = !cap || (l.passageiros || 0) <= cap
    if (!e.hidden) e.textContent = `Este veículo leva ${cap}. Aqui há ${l.passageiros}.`
  })
}

async function _fvaConfirmar(a) {
  const { v, j } = a, total = v.passageiros || 0, por = _fvaEl('justif-dedicado') ? _fvaEl('justif-dedicado').value.trim() : ''
  const escolhidos = a.multiplo ? a.linhas.map(l => l.veiculo_id) : [_fvaEl('veiculo').value]
  if (a.multiplo) {
    const n = a.linhas.reduce((s, l) => s + (l.passageiros || 0), 0)
    if (a.linhas.some(l => !l.veiculo_id || !l.motorista_id || !l.passageiros)) { toast('Em cada veículo, escolha o motorista e diga quantas pessoas vão.', 'warning'); return }
    if (n !== total) { toast(`As pessoas distribuídas (${n}) precisam somar ${total}.`, 'warning'); return }
  } else if (!escolhidos[0] || !_fvaEl('motorista').value) { toast('Escolha o veículo e o motorista.', 'warning'); return }
  if (escolhidos.some(id => (_fvaVeiculo(id) || {}).dedicado_setor)) {
    if (!a.liberar) { toast('Este veículo é só de um setor. Marque a liberação para usá-lo.', 'warning'); return }
    if (!por) { toast('Escreva por que o veículo do setor está sendo liberado.', 'warning'); _fvaEl('justif-dedicado').focus(); return }
  }
  if (a.multiplo) {
    fvgConcluir(v, j, () => db.rpc('frota_aprovar_viagem_multipla', { p_viagem_id: v.id, p_liberar_dedicado: a.liberar, p_justificativa: por || null,
      p_alocacoes: a.linhas.map(l => ({ veiculo_id: l.veiculo_id, motorista_id: l.motorista_id, passageiros: l.passageiros, passageiro_ids: l.passageiro_ids || [] })) }), `Viagem aprovada com ${a.linhas.length} veículos.`)
    return
  }
  const cap = (_fvaVeiculo(escolhidos[0]) || {}).capacidade_passageiros
  if (cap && total > cap && !await sigucConfirmar({ titulo: 'Não cabe todo mundo', texto: `Este veículo leva ${frmQtd(cap, 'passageiro', 'passageiros')} e a viagem tem ${total}.`, ok: 'Aprovar mesmo assim' })) return
  fvgConcluir(v, j, () => db.rpc('frota_aprovar_viagem', { p_viagem_id: v.id, p_veiculo_id: escolhidos[0], p_motorista_id: _fvaEl('motorista').value, p_liberar_dedicado: a.liberar, p_justificativa: por || null }), 'Viagem aprovada.')
}
