// ── App Frota — motorista: Início com a viagem no centro e etapas da saída e da chegada ──────────
// Carregado por pages/frota-app.html, que guarda o estado (_viagens, _motorista, _abastecimentos).
// Regras (o que projetar, o que bloquear, o que é leitura estranha): js/frota-campo.js.
// Guardar e enviar: fRegistrarAcao (js/frota-sync.js). Aqui só tela.
//
// Nada desta tela depende de sinal, e nada do que foi digitado se perde: cada etapa salva o rascunho
// no aparelho a cada toque.

// ── Aviso curto do app: acima da barra, no lugar do toast de computador ────────────────────────
// eslint-disable-next-line no-func-assign
toast = function (msg, tipo = 'info') {
  let el = document.getElementById('fm-aviso')
  if (!el) {
    el = document.createElement('div')
    el.id = 'fm-aviso'; el.setAttribute('role', 'status')
    document.body.appendChild(el)
  }
  el.className = `fm-aviso ${tipo}`
  el.textContent = msg
  clearTimeout(el._t)
  el._t = setTimeout(() => el.remove(), Math.max(3200, String(msg).length * 60))
}
// Ao abrir outra tela o aviso da ação anterior sai: ele cobria o título da etapa.
const fmTirarAviso = () => document.getElementById('fm-aviso')?.remove()

// ── Folha que sobe do pé da tela ───────────────────────────────────────────────────────────────
// Fecha tocando fora, puxando a alça, no X e no Esc. `fechar` é a função da própria folha.
function fmPrepararFolha(ov, fechar) {
  if (ov._folha) return
  ov._folha = true
  const card = ov.querySelector('.modal')
  const alca = document.createElement('div')
  alca.className = 'fm-alca'
  card.prepend(alca)
  ov.addEventListener('click', e => { if (e.target === ov) fechar() })
  let y0 = null, y = 0
  const area = [alca, card.querySelector('.modal-header')].filter(Boolean)
  area.forEach(a => {
    a.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; y0 = e.clientY; y = 0; a.setPointerCapture(e.pointerId) })
    a.addEventListener('pointermove', e => { if (y0 == null) return; y = Math.max(0, e.clientY - y0); card.style.transform = y ? `translateY(${y}px)` : '' })
    const soltar = () => { if (y0 == null) return; y0 = null; card.style.transform = ''; if (y > 90) fechar() }
    a.addEventListener('pointerup', soltar); a.addEventListener('pointercancel', soltar)
  })
}

// Folha montada na hora. `aoTocar(acao)` recebe o data-a do botão tocado.
function fmFolha({ titulo, corpo, botoes = '', aoTocar, aoFechar }) {
  fmTirarAviso()
  const ov = document.createElement('div')
  ov.className = 'modal-overlay fm-folha aberto'
  ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
    <div class="modal-header"><div class="modal-title">${esc(titulo)}</div><button class="modal-close" data-a="fechar" aria-label="Fechar">${bico('x')}</button></div>
    <div class="modal-body">${corpo}</div>${botoes ? `<div class="modal-footer">${botoes}</div>` : ''}</div>`
  document.body.appendChild(ov)
  const antes = document.activeElement
  const fechar = () => { ov.remove(); if (aoFechar) aoFechar(); if (antes && antes.focus && document.contains(antes)) antes.focus() }
  fmPrepararFolha(ov, fechar)
  ov.addEventListener('click', e => {
    const b = e.target.closest('[data-a]')
    if (!b) return
    if (b.dataset.a === 'fechar') return fechar()
    if (aoTocar) aoTocar(b.dataset.a, { ov, fechar, botao: b })
  })
  const foco = ov.querySelector('[data-foco]') || ov.querySelector('.modal-close')
  if (foco) foco.focus({ preventScroll: true })
  return { ov, fechar }
}

function fmPerguntar({ titulo, texto, ok = 'Continuar', cancelar = 'Voltar', perigo = false }) {
  return new Promise(res => {
    let resposta = false
    fmFolha({
      titulo, corpo: `<p class="fm-texto">${esc(texto)}</p>`,
      botoes: `<button class="btn btn-secondary" data-a="fechar">${esc(cancelar)}</button><button class="btn ${perigo ? 'btn-perigo' : 'btn-primary'}" data-a="ok">${esc(ok)}</button>`,
      aoTocar: (a, { fechar }) => { if (a === 'ok') { resposta = true; fechar() } },
      aoFechar: () => res(resposta),
    })
  })
}

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return
  const folhas = document.querySelectorAll('.modal-overlay.fm-folha.aberto')
  if (folhas.length) { const x = folhas[folhas.length - 1].querySelector('.modal-close'); if (x) x.click() }
  else if (_et) etVoltar()
})

// ── Faixa "Sem sinal" ──────────────────────────────────────────────────────────────────────────
// navigator.onLine mente quando há Wi-Fi sem internet: a última consulta que caiu também conta.
let _fmUltimaCaiu = false
function fmMostrarRede(caiu) {
  if (caiu != null) _fmUltimaCaiu = caiu
  const sem = !navigator.onLine || _fmUltimaCaiu
  document.querySelectorAll('.fm-rede').forEach(el => { el.hidden = !sem })
}
window.addEventListener('online', () => fmMostrarRede(false))
window.addEventListener('offline', () => fmMostrarRede())

// ── Início ─────────────────────────────────────────────────────────────────────────────────────
const placaHTML = p => p ? `<span class="fin-placa" aria-label="Placa ${esc(p)}"><b>BRASIL</b><span>${esc(p)}</span></span>` : ''
const fmPrimeiroNome = n => String(n || '').trim().split(/\s+/)[0] || ''
function fmPassageirosTexto(v) {
  const n = fpDaViagem(v).length || Number(v.passageiros) || 0
  return n ? `${n} passageiro${n > 1 ? 's' : ''}` : ''
}
function fmQuandoViagem(v) {
  if (fvStatus(v) === 'em_andamento') {
    // O retorno da avulsa é preenchido pelo sistema, não é um combinado.
    if (v.aberta_direto) return 'Saída sem viagem marcada'
    return `${fvVencida(v) ? 'Era para voltar' : 'Volta'} ${fcpQuando(v.data_retorno_prevista)}`
  }
  return [`${new Date(v.data_saida_prevista) < new Date() ? 'Era para sair' : 'Sai'} ${fcpQuando(v.data_saida_prevista)}`, fmPassageirosTexto(v)].filter(Boolean).join(', ')
}

function fmLinhaViagem(v) {
  const d = new Date(v.data_saida_prevista)
  const curso = fvStatus(v) === 'em_andamento'
  return `<button type="button" class="fin-ln" onclick="fmDetalheViagem('${v.id}')">
    <span class="fin-dia">${d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}<b>${d.getDate()}</b></span>
    <span class="fin-m"><b>${esc(v.destino)}</b><span>${curso ? 'Em viagem' : fcpHora(v.data_saida_prevista)}${v.veiculo_modelo ? `, ${esc(v.veiculo_modelo)}` : ''}</span></span>
    ${bico('chevron-right')}</button>`
}

function renderFmInicio() {
  const { centro: v, depois } = fcpCentro(_viagens)
  const curso = !!v && fvStatus(v) === 'em_andamento'
  const ola = curso && v.checkout_em
    ? `Em viagem desde ${fcpDia(v.checkout_em) === 'hoje' ? fcpHora(v.checkout_em) : fcpQuando(v.checkout_em)}`
    : `${fmSaudacao()}, ${esc(fmPrimeiroNome(_motorista.nome))}`
  const html = `
    <section class="fin-heroi${curso ? ' curso' : ''}" aria-label="${curso ? 'Viagem em andamento' : 'Próxima viagem'}">
      <div class="fin-topo"><span>${ola}</span>
        <div class="avatar-foto-wrap" id="fm-foto-wrap" onclick="avatarFotoClicar('fm-foto')" role="button" tabindex="0" aria-label="Ver ou trocar foto">
          <div class="avatar-foto" id="fm-foto-img">${iniciais(_motorista.nome)}</div></div></div>
      ${v ? `
        <div class="fin-veic">${placaHTML(v.veiculo_placa)}<span>${esc(v.veiculo_modelo || '')}</span></div>
        <h1>${esc(v.destino)}</h1>
        <p class="${curso && fvAtrasada(v) && !v.aberta_direto ? 'atrasada' : ''}">${esc(fmQuandoViagem(v))}</p>
        <button type="button" class="fca-pri" data-guia="viagem" onclick="${curso ? 'concluirViagem' : 'iniciarViagem'}('${v.id}')">${curso ? 'Concluir viagem' : 'Iniciar viagem'}</button>
        <button type="button" class="fin-mais" onclick="fmDetalheViagem('${v.id}')">Ver detalhes</button>`
      : `
        <h1>Nenhuma viagem marcada</h1>
        <p>Quando o setor de transporte marcar uma, ela aparece aqui.</p>
        <button type="button" class="fca-pri" onclick="motoristaAba('nova')">Sair sem viagem marcada</button>`}
    </section>
    <div class="fin-corpo">
      <div id="fin-recusas"></div>
      <div class="fin-acoes">
        <button type="button" class="fin-ac" data-guia="abastecer" onclick="abrirAbastecimento(null)">${bico('fuel')}<span>Abastecer</span></button>
        <button type="button" class="fin-ac" data-guia="defeito" onclick="abrirDefeito(null)">${bico('wrench')}<span>Avisar defeito</span></button>
      </div>
      <div id="fin-fila"></div>
      ${depois.length ? `<h2 class="fin-tl">Depois desta</h2>${depois.slice(0, 3).map(fmLinhaViagem).join('')}` : ''}
    </div>`
  // O refresh de fundo chega a cada 45 s: sem mudança, a tela não é refeita embaixo do dedo.
  const el = document.getElementById('fm-conteudo')
  if (el._inicio === html && el.querySelector('.fin-heroi')) { fmPintarFila(); fmPintarAvatarMotorista(); return }
  el.innerHTML = html; el._inicio = html
  fmRegistrarAvatarMotorista()
  fmPintarAvatarMotorista()
  fmPintarFila()
}

// O que está guardado e o que foi recusado. Fora do render para não piscar a tela a cada envio.
const FM_ACAO_NOME = { checkout: 'A saída', checkin: 'A chegada', abrir_direta: 'A viagem', abastecimento: 'O abastecimento', defeito: 'O aviso de defeito' }
const FM_ACAO_MASC = { abastecimento: true, defeito: true }
function fmTituloRecusa(a) {
  const v = _viagens.find(x => x.id === fcpViagemDa(a))
  const destino = v ? ` (${v.destino})` : ''
  return `${FM_ACAO_NOME[a.tipo] || 'O registro'}${FCP_TIPOS_VIAGEM.includes(a.tipo) ? destino : ''} não foi ${FM_ACAO_MASC[a.tipo] ? 'aceito' : 'aceita'}`
}
async function fmPintarFila() {
  const acoes = (await fOfflineListarAcoes()).filter(a => a.status !== 'confirmado')
  const rec = document.getElementById('fin-recusas'), fila = document.getElementById('fin-fila')
  if (!rec || !fila) return
  const recusadas = acoes.filter(a => a.erro)
  rec.innerHTML = recusadas.map(a => `<button type="button" class="fin-recusa" onclick="fmResolverRecusa('${a.uuid_cliente}')">
    ${bico('alert-triangle')}<span class="fin-m"><b>${esc(fmTituloRecusa(a))}</b><span>${esc(a.erro)}</span></span><em>Resolver</em></button>`).join('')
  const n = acoes.length - recusadas.length
  fila.innerHTML = n ? `<button type="button" class="fin-guardado" onclick="motoristaAba('config')">${bico('clock')}
    <span>${n} registro${n > 1 ? 's' : ''} guardado${n > 1 ? 's' : ''} no celular. ${navigator.onLine && !_fmUltimaCaiu ? 'Enviando.' : 'Vai sozinho quando houver sinal.'}</span></button>` : ''
}

function renderFmSolicitacoes() {
  const g = fvAgrupar(_viagens)
  const bloco = (t, l) => l.length ? `<h2 class="fin-tl">${t}</h2>${l.map(fmLinhaViagem).join('')}` : ''
  document.getElementById('fm-conteudo').innerHTML = g.andamento.length + g.futura.length
    ? `<div>${bloco('Em viagem', g.andamento)}${bloco('Próximas', g.futura)}</div>`
    : `<div class="fin-vazio">Nenhuma viagem marcada para você.</div>`
}

// ── Detalhe da viagem, com o botão da vez ──────────────────────────────────────────────────────
function fmDetalheViagem(id) {
  const v = _viagens.find(x => x.id === id)
  if (!v) return
  const st = fvStatus(v)
  const linha = (rot, val) => val ? `<div class="fin-det"><span>${rot}</span><div>${val}</div></div>` : ''
  const un = v.veiculo_medidor === 'horimetro' ? 'h' : 'km'
  const saida = v.km_saida ?? v.horas_saida
  fmFolha({
    titulo: v.destino,
    corpo: [
      linha('Situação', `<b>${esc(vLabel(v))}</b>${v.aberta_direto ? ', sem viagem marcada' : ''}`),
      linha('Saída', st === 'em_andamento' && v.checkout_em ? `${fcpQuando(v.checkout_em)}${saida != null ? `, com ${formatNum(saida, saida % 1 ? 1 : 0)} ${un}` : ''}` : fcpQuando(v.data_saida_prevista)),
      v.aberta_direto ? '' : linha('Retorno', fcpQuando(v.data_retorno_prevista)),
      linha('Veículo', `${esc(v.veiculo_modelo || '')} ${v.veiculo_placa ? `(${esc(v.veiculo_placa)})` : ''}`),
      linha('Motivo', esc(v.finalidade || '')),
      linha('Pedida por', v.solicitante_nome ? `${esc(v.solicitante_nome)}${v.solicitante_telefone ? `<br>${fmLinkWhatsapp(v.solicitante_telefone)}` : ''}` : ''),
      linha('Passageiros', fpDaViagem(v).length ? fpResumoHTML(v) : fmPassageirosTexto(v)),
    ].join(''),
    botoes: st === 'aprovada' ? '<button class="fca-pri" data-a="iniciar">Iniciar viagem</button>'
      : st === 'em_andamento' ? '<button class="fca-pri" data-a="concluir">Concluir viagem</button>' : '',
    aoTocar: (a, { fechar }) => { fechar(); if (a === 'iniciar') iniciarViagem(id); else if (a === 'concluir') concluirViagem(id) },
  })
}

// ── Registro que o servidor não aceitou ────────────────────────────────────────────────────────
async function fmResolverRecusa(uuid) {
  const todas = await fOfflineListarAcoes()
  const a = todas.find(x => x.uuid_cliente === uuid)
  if (!a) return
  const leitura = fcpErroDeLeitura(a.erro) && a.payload.p_medida != null
  const presos = fcpDependentes(a, todas)
  const depois = async () => { await fmReprojetar(); atualizarBadgePendentesSync(); renderFilaFrota(); fSyncRodar() }
  fmFolha({
    titulo: fmTituloRecusa(a),
    corpo: `<p class="fm-texto">${esc(a.erro || 'O servidor não aceitou o registro.')}</p>
      <p class="fm-texto fraco">Feito ${fcpQuando(fcpQuandoFoi(a))}. A hora não muda se você corrigir.</p>
      ${leitura ? `<label class="fm-campo">Leitura do painel<input id="rc-medida" data-foco inputmode="decimal" autocomplete="off" value="${esc(String(a.payload.p_medida).replace('.', ','))}"></label>
        <p class="fm-texto fraco">Se o painel mostra mesmo esse número, a última leitura do sistema pode estar errada: ligue para o setor de transporte e tente de novo depois.</p>` : ''}
      ${presos.length ? `<p class="fm-texto fraco">${presos.length} registro${presos.length > 1 ? 's' : ''} desta viagem ${presos.length > 1 ? 'esperam' : 'espera'} por este.</p>` : ''}
      <button type="button" class="fm-apagar" data-a="apagar">Apagar este registro</button>`,
    botoes: `<button class="fca-pri" data-a="tentar">${leitura ? 'Corrigir e enviar' : 'Tentar de novo'}</button>`,
    aoTocar: async (ac, { ov, fechar }) => {
      if (ac === 'tentar') {
        let medida = null
        if (leitura) {
          medida = fcpNumero(ov.querySelector('#rc-medida').value)
          if (medida == null) { toast('Digite o número do painel.', 'error'); return }
        }
        fechar(); await fOfflineReenfileirar(uuid, medida); await depois()
      } else if (ac === 'apagar') {
        const n = presos.length
        if (!await fmPerguntar({ titulo: 'Apagar o registro?', ok: 'Apagar', perigo: true,
          texto: `Ele não chega ao setor de transporte e não dá para recuperar.${n ? ` Os outros ${n > 1 ? `${n} registros` : 'registro'} desta viagem também ${n > 1 ? 'são apagados' : 'é apagado'}.` : ''}` })) return
        for (const x of [a, ...presos]) await fOfflineDescartar(x.uuid_cliente)
        fechar(); toast('Registro apagado.'); await depois()
      }
    },
  })
}

// ═══ Etapas da saída e da chegada ══════════════════════════════════════════════════════════════
// saída:   conferir → medidor → pronto        chegada: conferir → medidor → volta
// "conferir" só existe se o catálogo tiver item para o veículo e o momento.
let _checklistCatalogo = []
async function carregarChecklistCatalogo() {
  try {
    if (!navigator.onLine) throw new Error('offline')
    const { data, error } = await _fComLimite(db.from('frota_checklist_itens')
      .select('id,ordem,item,descricao,tipos_veiculo,na_saida,na_chegada,critico')
      .eq('ativo', true).order('ordem'), 10e3)
    if (error) throw error
    _checklistCatalogo = data || []
    await fOfflineSetConfig('checklist_cache', _checklistCatalogo)
  } catch (e) {
    _checklistCatalogo = (await fOfflineGetConfig('checklist_cache')) || []
  }
}
// tipos_veiculo nulo ou vazio = vale para qualquer tipo.
function clItensAplicaveis(viagem, momento) {
  const tipo = viagem?.veiculo_tipo
  return _checklistCatalogo
    .filter(i => (momento === 'saida' ? i.na_saida : i.na_chegada))
    .filter(i => !i.tipos_veiculo || !i.tipos_veiculo.length || (tipo && i.tipos_veiculo.includes(tipo)))
    .sort((a, b) => (a.ordem ?? 100) - (b.ordem ?? 100))
}

const ET_TANQUE = [[10, 'Reserva'], [25, '1/4'], [50, '1/2'], [75, '3/4'], [100, 'Cheio']]
let _et = null, _etGuardarT = null

function iniciarViagem(id) { return etAbrir('saida', id) }
function concluirViagem(id) { return etAbrir('chegada', id) }

async function etAbrir(tipo, id) {
  const v = _viagens.find(x => x.id === id)
  if (!v) return
  const outra = tipo === 'saida' && _viagens.find(x => x.id !== id && fvStatus(x) === 'em_andamento')
  if (outra) { toast(`Conclua primeiro a viagem para ${outra.destino}.`, 'warning'); return }
  // Itens nascem EM BRANCO: já vinham todos aprovados, e bastava tocar em Continuar.
  const itens = clItensAplicaveis(v, tipo).map(i => ({
    item_id: i.id, item_nome: i.item, ordem: i.ordem, critico: !!i.critico, descricao: i.descricao, conforme: null, observacao: '', foto: null,
  }))
  _et = { tipo, v, itens, passos: [...(itens.length ? ['conferir'] : []), 'medidor', tipo === 'saida' ? 'pronto' : 'volta'],
    i: 0, obsCk: '', leitura: '', tanque: null, dano: null, danoTxt: '', obs: '', erro: '', gps: null }
  const r = await fRascunhoLer(etNome())
  if (r) {
    itens.forEach(it => { const x = (r.itens || []).find(y => y.item_id === it.item_id); if (x) Object.assign(it, { conforme: x.conforme, observacao: x.observacao, foto: x.foto }) })
    ;['obsCk', 'leitura', 'tanque', 'dano', 'danoTxt', 'obs'].forEach(k => { if (r[k] != null) _et[k] = r[k] })
    _et.retomado = itens.some(i => i.conforme != null) || !!_et.leitura
  }
  fmTirarAviso()
  const el = document.createElement('div')
  el.id = 'fm-etapas'; el.className = 'fet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true')
  el.innerHTML = '<div class="fm-rede" hidden>Sem sinal. Pode usar normalmente.</div><div class="fet-tela"></div><input type="file" accept="image/*" capture="environment" hidden>'
  document.getElementById('fm-etapas')?.remove()
  document.body.appendChild(el)
  document.body.classList.add('fet-aberta')
  el.addEventListener('click', etToque)
  el.addEventListener('input', etDigitar)
  el.addEventListener('keydown', etTeclado)
  el.querySelector('input[type=file]').addEventListener('change', etFoto)
  fmMostrarRede()
  etDesenhar('avancar')
}

const etNome = () => `${_et.tipo}:${_et.v.id}`
const etPasso = () => _et.passos[_et.i]
function etGuardar(ja) {
  clearTimeout(_etGuardarT)
  const nome = etNome()
  const { itens, obsCk, leitura, tanque, dano, danoTxt, obs } = _et
  const dados = { itens: itens.map(({ item_id, conforme, observacao, foto }) => ({ item_id, conforme, observacao, foto })), obsCk, leitura, tanque, dano, danoTxt, obs }
  if (ja) return fRascunhoSalvar(nome, dados)
  _etGuardarT = setTimeout(() => fRascunhoSalvar(nome, dados), 250)
}
function etFechar() {
  clearTimeout(_etGuardarT)
  _et = null
  document.getElementById('fm-etapas')?.remove()
  document.body.classList.remove('fet-aberta')
}
function etVoltar() {
  if (!_et || _et.enviando) return
  if (_et.i === 0) { etGuardar(true); etFechar(); return }
  _et.i--; _et.erro = ''; etDesenhar('voltar')
}

// ── Desenho ────────────────────────────────────────────────────────────────────────────────────
const ET_TITULO = {
  conferir: () => `Conferir ${_et.v.veiculo_modelo ? esc(_et.v.veiculo_modelo) : 'o veículo'}`,
  medidor: () => (_et.v.veiculo_medidor === 'horimetro' ? 'Horímetro' : 'Hodômetro') + (_et.tipo === 'saida' ? '' : ' na chegada'),
  pronto: () => 'Tudo pronto', volta: () => 'Como foi a volta',
}
function etDesenhar(sentido) {
  const tela = document.querySelector('#fm-etapas .fet-tela')
  if (!tela || !_et) return
  const p = etPasso()
  tela.className = `fet-tela${sentido ? ' ' + sentido : ''}`
  void tela.offsetWidth
  tela.innerHTML = `
    <header class="fet-bar"><button type="button" data-a="voltar" aria-label="Voltar">${bico('chevron-left')}</button><h1 tabindex="-1">${ET_TITULO[p]()}</h1></header>
    <div class="fet-pas" aria-label="Etapa ${_et.i + 1} de ${_et.passos.length}">${_et.passos.map((_, i) => `<i class="${i <= _et.i ? 'on' : ''}"></i>`).join('')}</div>
    <div class="fet-rol">
      ${_et.erro ? `<p class="fet-nota erro" role="alert">${esc(_et.erro)}</p>` : ''}
      ${_et.retomado ? `<p class="fet-nota">Continuando de onde você parou. <button type="button" data-a="recomecar">Começar de novo</button></p>` : ''}
      ${ET_CORPO[p]()}</div>
    <footer class="fet-pe">${ET_PE[p]()}</footer>`
  if (sentido) tela.querySelector('h1').focus({ preventScroll: true })
  if (p === 'pronto') etLigarDeslize()
  if (p === 'pronto' || p === 'volta') etPedirGps()
}
// GPS já vai sendo lido enquanto a pessoa confere a última tela; leitura com mais de 2 min é refeita.
function etPedirGps() {
  if (_et.gps && Date.now() - _et.gpsEm < 120000) return _et.gps
  _et.gpsEm = Date.now()
  return (_et.gps = fmObterGpsSeAtivo('captura_viagens').catch(() => null))
}

const ET_CORPO = {
  conferir: () => `${_et.itens.map((r, i) => `<div class="fet-it" data-i="${i}">${etItemHTML(i)}</div>`).join('')}
    <label class="fm-campo">Observações<textarea data-campo="obsCk" rows="2" placeholder="Se quiser contar mais alguma coisa">${esc(_et.obsCk)}</textarea></label>`,
  medidor: () => {
    const av = etAvaliar()
    return `<div class="fet-vis"><output aria-live="polite">${etLeituraTexto()}</output><div class="fet-av ${av.nivel}">${esc(av.texto)}</div></div>
      <div class="fet-tec">${[1, 2, 3, 4, 5, 6, 7, 8, 9, ',', 0].map(n => `<button type="button" data-a="t:${n}">${n}</button>`).join('')}<button type="button" data-a="t:x" aria-label="Apagar">${bico('backspace')}</button></div>
      <div class="fet-tq"><span id="et-tq-r">Tanque</span><div role="group" aria-labelledby="et-tq-r">${ET_TANQUE.map(([v, n]) => `<button type="button" data-a="tq:${v}" aria-pressed="${_et.tanque === v}">${n}</button>`).join('')}</div></div>`
  },
  pronto: () => {
    const v = _et.v, ruins = _et.itens.filter(i => i.conforme === false), pax = fpDaViagem(v)
    const falta = (new Date(v.data_saida_prevista) - Date.now()) / 3600e3
    return `<div class="fet-via">${placaHTML(v.veiculo_placa)}<h2>${esc(v.destino)}</h2></div>
      ${falta > 6 ? `<p class="fet-nota aviso">Esta viagem está marcada para ${fcpQuando(v.data_saida_prevista)}.</p>` : ''}
      ${ruins.some(i => i.critico) ? `<p class="fet-nota erro">Defeito em item de segurança: ${esc(ruins.filter(i => i.critico).map(i => i.item_nome).join(', '))}. Ligue para o setor de transporte antes de sair.</p>` : ''}
      <div class="fet-ln"><b>${etLeituraTexto()} ${v.veiculo_medidor === 'horimetro' ? 'h' : 'km'}</b><span>Tanque: ${(ET_TANQUE.find(t => t[0] === _et.tanque) || [])[1]}</span></div>
      ${_et.itens.length ? `<div class="fet-ln"><b>${ruins.length ? `${ruins.length} defeito${ruins.length > 1 ? 's' : ''}` : 'Sem defeitos'}</b><span>${ruins.length ? 'O setor de transporte será avisado' : `${_et.itens.length} itens conferidos`}</span></div>` : ''}
      ${pax.length || v.passageiros ? `<div class="fet-ln"><b>${pax.length ? 'Confira quem vai' : fmPassageirosTexto(v)}</b>${pax.length ? fpResumoHTML(v) : ''}</div>` : ''}`
  },
  volta: () => {
    const v = _et.v, s = v.veiculo_medidor === 'horimetro' ? v.horas_saida : v.km_saida, n = fcpNumero(_et.leitura)
    const d = s != null && n != null ? Math.round((n - s) * 10) / 10 : null
    return `${d != null ? `<div class="fet-ln"><b>${formatNum(d, d % 1 ? 1 : 0)} ${v.veiculo_medidor === 'horimetro' ? 'horas de uso' : 'km rodados'}</b><span>${esc(v.destino)}</span></div>` : ''}
      <div class="fet-per"><span id="et-dano-r">O veículo voltou com algum dano?</span><div role="group" aria-labelledby="et-dano-r">
        <button type="button" data-a="dano:0" aria-pressed="${_et.dano === false}">Não</button><button type="button" data-a="dano:1" aria-pressed="${_et.dano === true}">Sim</button></div></div>
      ${_et.dano ? `<label class="fm-campo">O que aconteceu<textarea data-campo="danoTxt" rows="3" placeholder="Ex.: vidro trincado do lado direito">${esc(_et.danoTxt)}</textarea></label>
        <p class="fm-texto fraco">O veículo vai para a manutenção.</p>` : ''}
      <label class="fm-campo">Observações da viagem<textarea data-campo="obs" rows="2" placeholder="Se quiser contar algo">${esc(_et.obs)}</textarea></label>`
  },
}
function etItemHTML(i) {
  const r = _et.itens[i]
  return `<div class="fet-it-l"><span class="fet-it-m"><b>${esc(r.item_nome)}</b>${r.descricao ? `<small>${esc(r.descricao)}</small>` : ''}</span>
      <button type="button" class="ok" data-a="ok:${i}" aria-pressed="${r.conforme === true}" aria-label="${esc(r.item_nome)} em ordem">${bico('check')}</button>
      <button type="button" class="nok" data-a="nok:${i}" aria-pressed="${r.conforme === false}" aria-label="${esc(r.item_nome)} com defeito">${bico('alert-triangle')}</button></div>
    ${r.conforme === false ? `<div class="fet-it-p"><input data-campo="item:${i}" value="${esc(r.observacao)}" placeholder="O que há de errado?" aria-label="O que há de errado em ${esc(r.item_nome)}">
      ${r.foto ? `<img src="${r.foto}" alt="Foto do defeito">` : ''}<button type="button" data-a="foto:${i}">${bico('camera')} ${r.foto ? 'Trocar' : 'Foto'}</button></div>` : ''}`
}

const ET_PE = {
  conferir: () => {
    const f = _et.itens.filter(i => i.conforme == null).length
    return `<button type="button" class="fca-pri" data-a="seguir" ${f ? 'disabled' : ''}>${f ? (f > 1 ? `Faltam ${f} itens` : 'Falta 1 item') : 'Continuar'}</button>`
  },
  medidor: () => {
    const av = etAvaliar(), ok = av.nivel === 'boa' || av.nivel === 'alta'
    return `<button type="button" class="fca-pri" data-a="seguir" ${ok && _et.tanque != null ? '' : 'disabled'}>${ok && _et.tanque == null ? 'Marque o tanque' : av.nivel === 'alta' ? 'Está certo, continuar' : 'Continuar'}</button>`
  },
  pronto: () => _et.enviando ? '<button type="button" class="fca-pri" disabled>Registrando</button>'
    : `<div class="fet-des"><span>Deslize para sair</span><button type="button" aria-label="Iniciar viagem">${bico('chevron-right')}</button></div>`,
  volta: () => `<button type="button" class="fca-pri" data-a="concluir" ${_et.dano == null || _et.enviando ? 'disabled' : ''}>${_et.enviando ? 'Registrando' : _et.dano == null ? 'Responda sobre o dano' : 'Concluir viagem'}</button>`,
}

function etUltimaLeitura() {
  const v = _et.v, h = v.veiculo_medidor === 'horimetro'
  if (_et.tipo === 'chegada') return h ? v.horas_saida : v.km_saida
  return h ? v.veiculo_horimetro_horas : v.veiculo_hodometro_km
}
const etAvaliar = () => fcpAvaliarLeitura(_et.leitura, etUltimaLeitura(), _et.v.veiculo_medidor)
function etLeituraTexto() {
  if (!_et.leitura) return '—'
  const [i, d] = _et.leitura.split(',')
  return Number(i).toLocaleString('pt-BR') + (d != null ? ',' + d : '')
}
// Só o visor e o rodapé mudam: redesenhar o teclado a cada toque engoliria toques rápidos.
function etPintarLeitura() {
  const av = etAvaliar(), el = document.querySelector('#fm-etapas .fet-vis')
  el.querySelector('output').textContent = etLeituraTexto()
  const m = el.querySelector('.fet-av'); m.className = `fet-av ${av.nivel}`; m.textContent = av.texto
  etPintarPe()
}
function etPintarPe() { document.querySelector('#fm-etapas .fet-pe').innerHTML = ET_PE[etPasso()]() }

// ── Toques ─────────────────────────────────────────────────────────────────────────────────────
function etTecla(k) {
  let t = _et.leitura
  if (k === 'x') t = t.slice(0, -1)
  else if (k === ',') { if (t && !t.includes(',')) t += ',' }
  else if (t.includes(',') ? t.split(',')[1].length < 1 : t.length < 7) t = (t + k).replace(/^0+(?=\d)/, '')
  _et.leitura = t
  etPintarLeitura(); etGuardar()
}
function etTeclado(e) {
  if (!_et || etPasso() !== 'medidor' || e.ctrlKey || e.metaKey) return
  if (/^\d$/.test(e.key)) etTecla(e.key)
  else if (e.key === ',' || e.key === '.') etTecla(',')
  else if (e.key === 'Backspace') { e.preventDefault(); etTecla('x') }
}
function etDigitar(e) {
  const c = e.target.dataset.campo
  if (!c || !_et) return
  if (c.startsWith('item:')) _et.itens[+c.slice(5)].observacao = e.target.value
  else _et[c] = e.target.value
  etGuardar()
}
function etToque(e) {
  const b = e.target.closest('[data-a]')
  if (!b || !_et || _et.enviando) return
  const [a, x] = b.dataset.a.split(':')
  if (a === 'voltar') return etVoltar()
  if (a === 't') return etTecla(x)
  if (a === 'seguir') return etSeguir()
  if (a === 'concluir') return etConfirmar()
  if (a === 'ok' || a === 'nok') {
    const it = _et.itens[+x]
    it.conforme = a === 'ok'
    if (it.conforme) { it.observacao = ''; it.foto = null }
    const el = document.querySelector(`#fm-etapas .fet-it[data-i="${x}"]`)
    el.innerHTML = etItemHTML(+x)
    ;(it.conforme ? el.querySelector('.ok') : el.querySelector('.fet-it-p input')).focus({ preventScroll: true })
    etPintarPe()
  }
  if (a === 'foto') { _et.fotoDe = +x; const inp = document.querySelector('#fm-etapas input[type=file]'); inp.value = ''; inp.click(); return }
  if (a === 'tq') {
    _et.tanque = +x
    b.parentElement.querySelectorAll('button').forEach(o => o.setAttribute('aria-pressed', o === b))
    etPintarPe()
  }
  if (a === 'dano') { _et.dano = x === '1'; if (!_et.dano) _et.danoTxt = ''; etDesenhar() }
  if (a === 'recomecar') {
    const { tipo, v } = _et
    fRascunhoApagar(etNome()).then(() => { etFechar(); etAbrir(tipo, v.id) })
    return
  }
  etGuardar()
}
function etSeguir() {
  if (etPasso() === 'conferir') {
    const s = _et.itens.findIndex(i => i.conforme === false && !i.observacao.trim())
    if (s >= 0) {
      toast(`Conte o que há de errado: ${_et.itens[s].item_nome}.`, 'warning')
      document.querySelector(`#fm-etapas .fet-it[data-i="${s}"] input`).focus()
      return
    }
  }
  _et.retomado = false; _et.erro = ''
  _et.i++; etGuardar(); etDesenhar('avancar')
}
// base64 na captura: em iPhone o Blob perde a validade em segundo plano antes do envio.
async function etFoto(e) {
  const file = e.target.files?.[0], i = _et?.fotoDe
  if (!file || i == null) return
  const foto = (typeof otimizarFoto === 'function') ? await otimizarFoto(file) : file
  const r = new FileReader()
  r.onload = () => {
    if (!_et || !_et.itens[i]) return
    _et.itens[i].foto = r.result
    document.querySelector(`#fm-etapas .fet-it[data-i="${i}"]`).innerHTML = etItemHTML(i)
    etGuardar()
  }
  r.readAsDataURL(foto)
}

// Arrastar evita saída por toque sem querer. Teclado e leitor de tela ativam o botão normalmente.
function etLigarDeslize() {
  const d = document.querySelector('#fm-etapas .fet-des')
  if (!d) return
  const b = d.querySelector('button')
  let x0 = null, x = 0, arrastou = false
  const max = () => d.clientWidth - b.offsetWidth - 12
  b.addEventListener('pointerdown', e => { x0 = e.clientX; x = 0; arrastou = false; b.setPointerCapture(e.pointerId) })
  b.addEventListener('pointermove', e => {
    if (x0 == null) return
    x = Math.max(0, Math.min(max(), e.clientX - x0)); if (x > 4) arrastou = true
    b.style.transform = `translateX(${x}px)`; d.style.setProperty('--p', x / max())
  })
  const soltar = () => {
    if (x0 == null) return
    x0 = null
    if (x > max() * 0.8) { etConfirmar(); return }
    b.style.transform = ''; d.style.removeProperty('--p')
    if (!arrastou) toast('Arraste o botão até o fim.')
  }
  b.addEventListener('pointerup', soltar); b.addEventListener('pointercancel', soltar)
  // Clique sem ponteiro (Enter, Espaço, TalkBack) vem com detail 0.
  b.addEventListener('click', e => { if (e.detail === 0) etConfirmar() })
}

// ── Registro ───────────────────────────────────────────────────────────────────────────────────
function etInspecao() {
  if (!_et.itens.length) return null
  return {
    observacoes: _et.obsCk.trim() || null,
    itens: _et.itens.map(r => ({ item_id: r.item_id, item_nome: r.item_nome, ordem: r.ordem, critico: r.critico, conforme: r.conforme !== false, observacao: r.observacao.trim() || null, foto_url: null })),
  }
}
// Fotos indexadas pela posição do item, para o envio casar a URL de volta.
function etFotos() {
  const f = {}
  _et.itens.forEach((r, i) => { if (r.foto) f[i] = r.foto })
  return Object.keys(f).length ? { inspecao: f } : null
}

async function etConfirmar() {
  if (!_et || _et.enviando) return
  const et = _et, saida = et.tipo === 'saida'
  if (!saida && et.dano && !et.danoTxt.trim()) {
    toast('Conte o que aconteceu com o veículo.', 'warning')
    document.querySelector('#fm-etapas [data-campo="danoTxt"]').focus(); return
  }
  const agora = new Date().toISOString() // a hora do toque: nem a do GPS, nem a do envio
  et.enviando = true; etPintarPe()
  const gps = await etPedirGps()
  const payload = {
    p_viagem_id: et.v.id, p_medida: fcpNumero(et.leitura), p_combustivel_pct: et.tanque, p_ocorrido_em: agora,
    ...(saida ? {} : { p_observacoes: et.obs.trim() || null, p_avarias: et.dano ? et.danoTxt.trim() : null }),
    p_lat: gps?.lat ?? null, p_lng: gps?.lng ?? null, p_uuid_cliente: _fUuid(), p_inspecao: etInspecao(),
  }
  const rodou = saida ? null : payload.p_medida - (etUltimaLeitura() ?? payload.p_medida)
  const r = await fRegistrarAcao(saida ? 'checkout' : 'checkin', payload, etFotos())
  if (_et !== et) return
  et.enviando = false
  if (r.situacao === 'recusado' || r.situacao === 'perdido') {
    et.erro = r.erro
    if (r.situacao === 'recusado' && fcpErroDeLeitura(r.erro)) et.i = et.passos.indexOf('medidor')
    etDesenhar(); return
  }
  await fRascunhoApagar(etNome())
  etFechar()
  await fmReprojetar()
  motoristaAba('inicio')
  atualizarBadgePendentesSync()
  toast((saida ? `Viagem iniciada às ${fcpHora(agora)}.` : `Viagem concluída${rodou ? `, ${formatNum(rodou, rodou % 1 ? 1 : 0)} ${et.v.veiculo_medidor === 'horimetro' ? 'h' : 'km'}` : ''}.`)
    + (r.situacao === 'guardado' ? ' Guardada no celular.' : ''), 'success')
  if (r.situacao === 'enviado') carregarViagensMotorista(true)
}

// ── Rascunho das folhas com campos fixos (abastecer, defeito) e da viagem avulsa ───────────────
// `campos` = ids; `extra` guarda o que não é campo (fotos). Um rascunho por formulário.
function fmRascunhoLigar(raiz, nome, campos, extra) {
  let t
  const salvar = () => {
    clearTimeout(t)
    const dados = { campos: {}, extra: extra ? extra.ler() : null }
    campos.forEach(id => { const el = document.getElementById(id); if (el) dados.campos[id] = el.type === 'checkbox' ? el.checked : el.value })
    return fRascunhoSalvar(nome(), dados)
  }
  const agendar = () => { clearTimeout(t); t = setTimeout(salvar, 250) }
  raiz.addEventListener('input', agendar)
  raiz.addEventListener('change', agendar)
  return {
    salvar, agendar,
    async restaurar() {
      const r = await fRascunhoLer(nome())
      if (!r) return false
      let algo = false
      campos.forEach(id => {
        const el = document.getElementById(id), x = r.campos[id]
        if (!el || x == null || x === '') return
        if (el.type === 'checkbox') el.checked = x
        else if (el.tagName !== 'SELECT' || [...el.options].some(o => o.value === x)) { el.value = x; if (el.tagName !== 'SELECT') algo = true }
      })
      if (extra && r.extra) algo = extra.aplicar(r.extra) || algo
      return algo
    },
    apagar() { clearTimeout(t); return fRascunhoApagar(nome()) },
  }
}
