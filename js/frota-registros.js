// ── App Frota — motorista: abastecer, avisar defeito e sair sem viagem marcada ───────────────
// Guardar e enviar é sempre por fRegistrarAcao (js/frota-sync.js). O digitado fica em rascunho por 24 h.

// ── Sair sem viagem marcada ──
let _rascNova = null, _veiculosDisponiveisAgora = [], _folhaNova = null
async function abrirAvulsa() {
  const emViagem = _viagens.find(v => fvStatus(v) === 'em_andamento')
  if (emViagem) {
    const ok = await fmPerguntar({ titulo: 'Você está em viagem', ok: 'Concluir viagem', texto: `Conclua a viagem para ${emViagem.destino} antes de sair em outra.` })
    if (ok) concluirViagem(emViagem.id)
    return
  }
  _folhaNova = fmFolha({
    titulo: 'Sair sem viagem marcada',
    corpo: `<div id="nv-form"><p class="fm-nota" id="nv-rascunho" hidden>Continuando de onde você parou.</p>
      <p class="fm-texto fraco">Só para saída urgente. Ela começa na hora, e o setor de transporte fica sabendo.</p>
      <label class="fm-campo">Veículo<select id="nv-veiculo" onchange="ajustarLabelMedidaNV()"><option value="">Buscando...</option></select></label>
      <label class="fm-campo">Para onde<input id="nv-destino" autocomplete="off" placeholder="Ex.: Sede da UC, Xapuri"></label>
      <label class="fm-campo">Motivo<textarea id="nv-finalidade" rows="2"></textarea></label>
      <label class="fm-campo"><span id="nv-medida-label">Hodômetro na saída (km)</span><input id="nv-medida" inputmode="decimal" autocomplete="off" oninput="ajustarLabelMedidaNV()"></label>
      <p class="fm-texto fraco" id="nv-medida-aviso"></p>
      <label class="fm-campo">Tanque<select id="nv-combustivel"><option value="">Escolha</option>${ET_TANQUE.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label></div>`,
    botoes: '<button class="fca-pri" id="btn-abrir-nv" data-a="iniciar">Iniciar viagem</button>',
    aoTocar: a => { if (a === 'iniciar') confirmarNovaViagemDireta() },
    aoFechar: () => { if (_rascNova) _rascNova.salvar() },
  })
  await carregarVeiculosDisponiveisAgora()
  const form = document.getElementById('nv-form')
  if (!form) return
  _rascNova = fmRascunhoLigar(form, () => 'avulsa', ['nv-veiculo', 'nv-destino', 'nv-finalidade', 'nv-medida', 'nv-combustivel'])
  document.getElementById('nv-rascunho').hidden = !await _rascNova.restaurar()
  ajustarLabelMedidaNV()
}

// Dedicados ficam de fora da viagem direta (autosserviço): só entram via
// aprovação da gestão. Servidor também bloqueia (migration 186).
function fmConsultaDisponiveis() {
  return db.from('frota_veiculos').select('id,placa,modelo,medidor,hodometro_km,horimetro_horas')
    .eq('ativo', true).eq('status', 'disponivel').eq('dedicado_setor', false).order('placa')
}
// A última leitura pode ter sido feita neste aparelho e ainda não ter subido.
async function fmComLeituras(veiculos) {
  const m = fcpLeituras((await fOfflineListarAcoes()).filter(a => a.status !== 'confirmado'), _viagens)
  return (veiculos || []).map(v => {
    const campo = v.medidor === 'horimetro' ? 'horimetro_horas' : 'hodometro_km'
    return m[v.id] == null ? v : { ...v, [campo]: Math.max(Number(v[campo]) || 0, m[v.id]) }
  })
}
function fmTextoLeitura(txt, veic) {
  if (!veic) return ''
  return fcpAvaliarLeitura(txt, veic.medidor === 'horimetro' ? veic.horimetro_horas : veic.hodometro_km, veic.medidor).texto
}

async function carregarVeiculosDisponiveisAgora() {
  let data
  try {
    if (!navigator.onLine) throw new Error('offline')
    const r = await _fComLimite(fmConsultaDisponiveis(), 8e3)
    if (r.error) throw r.error
    data = r.data || []
    await fOfflineSetConfig('veiculos_cache', data)
  } catch (e) {
    data = await fOfflineGetConfig('veiculos_cache') || []
  }
  _veiculosDisponiveisAgora = await fmComLeituras(data)
  const sel = document.getElementById('nv-veiculo')
  if (!sel) return
  sel.innerHTML = _veiculosDisponiveisAgora.length
    ? '<option value="">Escolha</option>' + _veiculosDisponiveisAgora.map(v => `<option value="${v.id}">${esc(v.placa)}, ${esc(v.modelo)}</option>`).join('')
    : '<option value="">Nenhum veículo livre agora</option>'
}

function ajustarLabelMedidaNV() {
  const v = _veiculosDisponiveisAgora.find(x => x.id === document.getElementById('nv-veiculo')?.value)
  const label = document.getElementById('nv-medida-label')
  if (!label) return
  label.textContent = v?.medidor === 'horimetro' ? 'Horímetro na saída (horas)' : 'Hodômetro na saída (km)'
  document.getElementById('nv-medida-aviso').textContent = fmTextoLeitura(document.getElementById('nv-medida').value, v)
}

async function confirmarNovaViagemDireta() {
  const val = id => document.getElementById(id).value.trim()
  const veiculo_id = val('nv-veiculo'), destino = val('nv-destino'), finalidade = val('nv-finalidade')
  const medida = fcpNumero(val('nv-medida'))
  if (!veiculo_id || !destino || !finalidade) { toast('Escolha o veículo e diga o destino e o motivo.', 'error'); return }
  if (medida == null) { toast('Digite o número do painel.', 'error'); return }
  if (!val('nv-combustivel')) { toast('Marque quanto há no tanque.', 'error'); return }
  const veic = _veiculosDisponiveisAgora.find(x => x.id === veiculo_id)
  const ultima = veic?.medidor === 'horimetro' ? veic?.horimetro_horas : veic?.hodometro_km
  if (!fmChecarMedidaMinima(medida, ultima, veic?.medidor)) return
  const agora = new Date().toISOString()
  const restaurar = btnEspera(document.getElementById('btn-abrir-nv'))
  const gps = await fmObterGpsSeAtivo('captura_viagens')
  // O uuid é a chave do reenvio E o id da viagem (migration 406): dá para
  // abastecer e concluir antes de o servidor saber dela.
  const r = await fRegistrarAcao('abrir_direta', {
    p_veiculo_id: veiculo_id, p_destino: destino, p_finalidade: finalidade,
    p_medida: medida, p_combustivel_pct: parseInt(val('nv-combustivel')), p_ocorrido_em: agora,
    p_uuid_cliente: _fUuid(), p_lat: gps?.lat ?? null, p_lng: gps?.lng ?? null,
  })
  restaurar()
  if (r.situacao === 'recusado' || r.situacao === 'perdido') { toast(r.erro || 'Não deu para iniciar a viagem.', 'error'); return }
  await _rascNova.apagar()
  _rascNova = null
  _folhaNova.fechar()
  await fmReprojetar()
  fmAba('inicio')
  fmConfirmou(`Viagem iniciada às ${fcpHora(agora)}.${r.situacao === 'guardado' ? ' Guardada no celular.' : ''}`)
  if (r.situacao === 'enviado') fmAtualizarMotorista()
}

// ── Trava de medidor: alerta e bloqueia se a leitura for menor que a
// última conhecida. Só feedback rápido — quem garante de verdade é a
// validação equivalente no servidor (migration 192), que vale mesmo
// se o registro for enfileirado offline e sincronizado depois.
function fmChecarMedidaMinima(medida, ultima, medidor) {
  if (ultima == null) return true
  if (medida < ultima) {
    const unidade = medidor === 'horimetro' ? 'horímetro' : 'hodômetro'
    toast(`Confira o ${unidade}: ${formatNum(medida, medida % 1 ? 1 : 0)} é menor que a última leitura deste veículo (${formatNum(ultima, ultima % 1 ? 1 : 0)}).`, 'error')
    return false
  }
  return true
}

// ── Abastecimento (evento físico registrado pelo motorista; a
// gestão valida e vincula ao contrato depois, na mesa) ───────────
let _abastViagemId = null
let _abastVeiculos = []
let _abastFotos = { cupom: null, hodometro: null }

// Trava de veículo (defesa em 2 camadas — a outra é a RPC, migration
// 180/406). _viagens já traz a saída feita sem sinal (fmReprojetar).
function fmViagemAtivaDoMotorista() {
  return _viagens.find(v => fvStatus(v) === 'em_andamento') || null
}

const AB_CAMPOS = ['ab-veiculo', 'ab-medida', 'ab-litros', 'ab-preco', 'ab-valor', 'ab-tanque-cheio', 'ab-posto', 'ab-obs']
let _rascAbast = null
function abPintarFoto(qual) {
  const f = _abastFotos[qual]
  document.getElementById(`ab-foto-${qual}-preview`).innerHTML = f ? `<img src="${f}" alt="Foto tirada" style="max-width:120px;max-height:120px;border-radius:12px;display:block">` : ''
  document.querySelector(`#ab-foto-${qual}-btn .fm-foto-btn-label`).textContent = f ? 'Trocar foto' : 'Tirar foto'
}

async function abrirAbastecimento(viagemId) {
  const v = _viagens.find(x => x.id === viagemId) || fmViagemAtivaDoMotorista()
  _abastViagemId = v ? v.id : null
  _abastFotos = { cupom: null, hodometro: null }
  AB_CAMPOS.forEach(id => { if (id !== 'ab-tanque-cheio') document.getElementById(id).value = '' })
  document.getElementById('ab-tanque-cheio').checked = true
  document.getElementById('ab-veiculo-grupo').style.display = v ? 'none' : ''
  document.getElementById('ab-titulo').textContent = v ? `Abastecer ${v.veiculo_modelo}` : 'Abastecer'
  if (v) {
    _abastVeiculos = [{ id: v.veiculo_id, placa: v.veiculo_placa, modelo: v.veiculo_modelo, medidor: v.veiculo_medidor, hodometro_km: v.veiculo_hodometro_km, horimetro_horas: v.veiculo_horimetro_horas }]
    document.getElementById('ab-veiculo').innerHTML = `<option value="${v.veiculo_id}" selected>${esc(v.veiculo_placa)}</option>`
  } else {
    await carregarVeiculosAtivosAbastecimento()
  }
  const ov = document.getElementById('modal-abastecimento')
  if (!_rascAbast) {
    _rascAbast = fmRascunhoLigar(ov, () => `abastecer:${_abastViagemId || 'solto'}`, AB_CAMPOS, {
      ler: () => _abastFotos,
      aplicar: f => { _abastFotos = { cupom: f.cupom || null, hodometro: f.hodometro || null }; return !!(f.cupom || f.hodometro) },
    })
  }
  document.getElementById('ab-rascunho').hidden = !await _rascAbast.restaurar()
  abPintarFoto('cupom'); abPintarFoto('hodometro')
  ajustarLabelMedidaAB()
  fmAbrirFixa('modal-abastecimento', fecharModalAbastecimento)
}

function fecharModalAbastecimento() {
  if (_rascAbast) _rascAbast.salvar()
  fmEsconderFolha(document.getElementById('modal-abastecimento'))
}

async function carregarVeiculosAtivosAbastecimento() {
  let data = null
  try {
    if (!navigator.onLine) throw new Error('offline')
    // Sem viagem em andamento pra travar o veículo automaticamente,
    // ao menos tira da lista quem fisicamente não poderia estar com o
    // motorista agora (em manutenção ou baixado). RPC SECURITY DEFINER
    // (migration 183) — motorista não depende de grant no módulo
    // Frota pra listar veículos que ele pode usar.
    const r = await _fComLimite(db.rpc('frota_veiculos_ativos_abastecimento'), 8e3)
    if (r.error) throw r.error
    data = r.data || []
    await fOfflineSetConfig('veiculos_ativos_cache', data)
  } catch (e) {
    data = await fOfflineGetConfig('veiculos_ativos_cache') || []
  }
  _abastVeiculos = await fmComLeituras(data)
  const sel = document.getElementById('ab-veiculo')
  sel.innerHTML = _abastVeiculos.length
    ? '<option value="">Escolha</option>' + _abastVeiculos.map(v => `<option value="${v.id}">${esc(v.placa)}, ${esc(v.modelo)}</option>`).join('')
    : '<option value="">Nenhum veículo cadastrado</option>'
}

function ajustarLabelMedidaAB() {
  const v = _abastVeiculos.find(x => x.id === document.getElementById('ab-veiculo')?.value)
  document.getElementById('ab-medida-label').textContent = v?.medidor === 'horimetro' ? 'Horímetro (horas)' : 'Hodômetro (km)'
  document.getElementById('ab-medida-aviso').textContent = fmTextoLeitura(document.getElementById('ab-medida').value, v)
}

// Melhor esforço: só enxerga os abastecimentos deste motorista, com os que
// ainda estão no aparelho (_abastecimentos). A trava real de 120 min, que vale
// pra frota toda e mesmo offline→sync, é a do servidor (migration 192).
function fmUltimoAbastecimento(veiculoId) {
  const doVeiculo = _abastecimentos
    .filter(a => a.veiculo_id === veiculoId && a.status !== 'rejeitado')
    .sort((a, b) => new Date(b.data_hora) - new Date(a.data_hora))
  return doVeiculo[0] || null
}

function calcularValorAbastecimento() {
  const litros = fcpNumero(document.getElementById('ab-litros').value)
  const preco  = fcpNumero(document.getElementById('ab-preco').value)
  if (litros && preco) document.getElementById('ab-valor').value = (litros * preco).toFixed(2).replace('.', ',')
}

// Fotos convertidas para base64 na hora da captura — evita depender de
// Blob (que fica inválido em background em iOS/PWA) até o sync subir
// pro Storage (mesmo motivo da conversão em brigada-offline.js).
async function capturarFotoAbastecimento(input, qual) {
  const file = input.files?.[0]
  if (!file) return
  const foto = (typeof otimizarFoto === 'function') ? await otimizarFoto(file) : file
  const reader = new FileReader()
  reader.onload = () => {
    _abastFotos[qual] = reader.result
    abPintarFoto(qual)
    _rascAbast?.agendar()
  }
  reader.readAsDataURL(foto)
}

async function confirmarAbastecimento() {
  const veiculo_id = document.getElementById('ab-veiculo').value
  const num = id => fcpNumero(document.getElementById(id).value)
  const medida = num('ab-medida'), litros = num('ab-litros'), preco = num('ab-preco'), valor = num('ab-valor')
  if (!veiculo_id) { toast('Escolha o veículo.', 'error'); return }
  if (medida == null) { toast('Digite o número do painel.', 'error'); return }
  if (!litros) { toast('Diga quantos litros.', 'error'); return }
  if (!preco) { toast('Diga o preço por litro.', 'error'); return }
  if (!valor) { toast('Diga o total do cupom.', 'error'); return }

  const veic = _abastVeiculos.find(x => x.id === veiculo_id)
  const ultima = veic?.medidor === 'horimetro' ? veic?.horimetro_horas : veic?.hodometro_km
  if (!fmChecarMedidaMinima(medida, ultima, veic?.medidor)) return

  const ultimoAbast = fmUltimoAbastecimento(veiculo_id)
  if (ultimoAbast && (Date.now() - new Date(ultimoAbast.data_hora).getTime()) < 120 * 60000) {
    toast('Este veículo já tem um abastecimento registrado há menos de 2 horas.', 'error')
    return
  }

  const agora = new Date().toISOString()
  const restaurar = btnEspera(document.getElementById('btn-confirmar-abastecimento'))
  const gps = await fmObterGpsSeAtivo('captura_abastecimento')
  const r = await fRegistrarAcao('abastecimento', {
    p_veiculo_id: veiculo_id, p_medida: medida, p_litros: litros, p_preco_litro: preco,
    p_valor_total: valor, p_tanque_cheio: document.getElementById('ab-tanque-cheio').checked,
    p_viagem_id: _abastViagemId, p_posto_nome: document.getElementById('ab-posto').value.trim() || null,
    p_foto_cupom_url: null, p_foto_hodometro_url: null,
    p_observacoes: document.getElementById('ab-obs').value.trim() || null,
    p_uuid_cliente: _fUuid(), p_lat: gps?.lat ?? null, p_lng: gps?.lng ?? null, p_data_hora: agora,
  }, { ..._abastFotos })
  restaurar()
  if (r.situacao === 'recusado' || r.situacao === 'perdido') { toast(r.erro || 'Erro ao registrar abastecimento', 'error'); return }
  await _rascAbast.apagar()
  fmEsconderFolha(document.getElementById('modal-abastecimento'))
  await fmReprojetar()
  fmRepintar()
  atualizarBadgePendentesSync()
  fmConfirmou(`Abastecimento registrado.${r.situacao === 'guardado' ? ' Guardado no celular.' : ' O setor de transporte vai conferir.'}`)
}

// ── Solicitar manutenção (comunicado de defeito) ──────────────────
// O motorista só reporta — vira pendência para a gestão validar e
// abrir a Ordem de Serviço corretiva na mesa (frota-manutencao.html).
// Mesma trava de veículo do abastecimento: se há viagem em andamento,
// o defeito é reportado nela; senão, escolhe entre os veículos dele.
let _defeitoViagemId = null, _defeitoVeiculos = [], _defeitoFotos = []

// Fotos convertidas para base64 na captura (mesmo motivo do
// abastecimento: Blob fica inválido em background em iOS/PWA até o
// sync subir pro Storage). Até 5 por comunicado.
async function capturarFotoDefeito(input) {
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (_defeitoFotos.length >= 5) { toast('São no máximo 5 fotos.', 'error'); return }
  const foto = (typeof otimizarFoto === 'function') ? await otimizarFoto(file) : file
  const reader = new FileReader()
  reader.onload = () => {
    _defeitoFotos.push(reader.result)
    renderFotosDefeito()
    _rascDefeito?.agendar()
  }
  reader.readAsDataURL(foto)
}

function removerFotoDefeito(i) {
  _defeitoFotos.splice(i, 1)
  renderFotosDefeito()
  _rascDefeito?.agendar()
}

function renderFotosDefeito() {
  document.getElementById('df-fotos-contador').textContent = `(${_defeitoFotos.length}/5)`
  document.getElementById('df-foto-input').disabled = _defeitoFotos.length >= 5
  document.getElementById('df-foto-btn').disabled = _defeitoFotos.length >= 5
  document.getElementById('df-fotos-preview').innerHTML = _defeitoFotos.map((foto, i) => `
    <div style="position:relative">
      <img src="${foto}" style="width:64px;height:64px;object-fit:cover;border-radius:8px;display:block">
      <button type="button" onclick="removerFotoDefeito(${i})" aria-label="Tirar a foto ${i + 1}" style="position:absolute;top:-10px;right:-10px;width:30px;height:30px;border-radius:50%;border:2px solid #fff;background:#B3261E;color:#fff;font-size:14px;cursor:pointer">${bico('x')}</button>
    </div>`).join('')
}

let _rascDefeito = null
async function abrirDefeito(viagemId) {
  const v = _viagens.find(x => x.id === viagemId) || fmViagemAtivaDoMotorista()
  _defeitoViagemId = v ? v.id : null
  _defeitoFotos = []
  document.getElementById('df-descricao').value = ''
  document.getElementById('df-foto-input').value = ''
  document.getElementById('df-veiculo-grupo').style.display = v ? 'none' : ''
  document.getElementById('df-titulo').textContent = v ? `Avisar defeito: ${v.veiculo_modelo}` : 'Avisar defeito'
  if (v) {
    document.getElementById('df-veiculo').innerHTML = `<option value="${v.veiculo_id}" selected>${esc(v.veiculo_placa)}</option>`
  } else {
    // Mesma RPC do abastecimento avulso (183/184): veículo(s) do motorista,
    // com a frota ativa toda se não houver nenhum configurado.
    await carregarVeiculosAtivosAbastecimento()
    _defeitoVeiculos = _abastVeiculos
    document.getElementById('df-veiculo').innerHTML = _defeitoVeiculos.length
      ? '<option value="">Escolha</option>' + _defeitoVeiculos.map(x => `<option value="${x.id}">${esc(x.placa)}, ${esc(x.modelo)}</option>`).join('')
      : '<option value="">Nenhum veículo cadastrado</option>'
  }
  const ov = document.getElementById('modal-defeito')
  if (!_rascDefeito) {
    _rascDefeito = fmRascunhoLigar(ov, () => `defeito:${_defeitoViagemId || 'solto'}`, ['df-veiculo', 'df-descricao'], {
      ler: () => _defeitoFotos, aplicar: f => { _defeitoFotos = f || []; return !!_defeitoFotos.length },
    })
  }
  document.getElementById('df-rascunho').hidden = !await _rascDefeito.restaurar()
  renderFotosDefeito()
  fmAbrirFixa('modal-defeito', fecharDefeito)
}
function fecharDefeito() {
  if (_rascDefeito) _rascDefeito.salvar()
  fmEsconderFolha(document.getElementById('modal-defeito'))
}

async function confirmarDefeito() {
  const veiculo_id = document.getElementById('df-veiculo').value
  const descricao = document.getElementById('df-descricao').value.trim()
  if (!veiculo_id) { toast('Escolha o veículo.', 'error'); return }
  if (!descricao) { toast('Conte o que está acontecendo.', 'error'); return }
  const restaurar = btnEspera(document.getElementById('btn-confirmar-defeito'))
  const r = await fRegistrarAcao('defeito', {
    p_veiculo_id: veiculo_id, p_descricao: descricao, p_viagem_id: _defeitoViagemId, p_uuid_cliente: _fUuid(), p_fotos_urls: null,
  }, { lista: [..._defeitoFotos] })
  restaurar()
  if (r.situacao === 'recusado' || r.situacao === 'perdido') { toast(r.erro || 'Erro ao avisar o defeito', 'error'); return }
  await _rascDefeito.apagar()
  fmEsconderFolha(document.getElementById('modal-defeito'))
  fmPintarFila()
  atualizarBadgePendentesSync()
  fmConfirmou(`Defeito registrado.${r.situacao === 'guardado' ? ' Guardado no celular.' : ' O setor de transporte vai avaliar.'}`)
}
