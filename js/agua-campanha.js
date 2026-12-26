// ── SIGUC Qualidade da Água — tela Campanha, folhas e avisos do app de campo ──
// Regras puras (quem falta, distância, preparo) em js/agua-campo.js; aqui só busca, guarda e desenha.
// Abre pelo que está no aparelho; o que vem do servidor entra por trás.

// ── Aviso curto, acima da barra, no lugar do toast de computador ──
// eslint-disable-next-line no-func-assign
toast = function (msg, tipo = 'info') {
  let el = document.getElementById('ag-aviso')
  if (!el) {
    el = document.createElement('div')
    el.id = 'ag-aviso'; el.setAttribute('role', 'status')
    document.body.appendChild(el)
  }
  el.className = `ag-aviso ${tipo}`
  el.textContent = msg
  clearTimeout(el._t)
  el._t = setTimeout(() => el.remove(), Math.max(3200, String(msg).length * 60))
}

// ── Folha que sobe do pé da tela ──
// aoTocar(acao, fechar, botao) recebe o clique em [data-a]; 'fechar' fecha sozinho. aoFechar roda uma vez.
function agFolha({ titulo, corpo, botoes = '', aoTocar, aoFechar }) {
  const ov = document.createElement('div'), antes = document.activeElement
  ov.className = 'ag-folha'
  ov.innerHTML = `<div class="ag-folha-caixa" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
    <div class="ag-folha-topo"><h2>${esc(titulo)}</h2><button type="button" class="btn-icon" data-a="fechar" aria-label="Fechar">${bico('x')}</button></div>
    <div class="ag-folha-corpo">${corpo}</div>${botoes ? `<div class="ag-folha-pe">${botoes}</div>` : ''}</div>`
  let aberta = true
  const fechar = () => {
    if (!aberta) return
    aberta = false
    ov.remove()
    if (aoFechar) aoFechar()
    if (antes && document.contains(antes)) antes.focus({ preventScroll: true })
  }
  ov._fechar = fechar
  ov.addEventListener('click', e => {
    if (e.target === ov) return fechar()
    const b = e.target.closest('[data-a]')
    if (b) b.dataset.a === 'fechar' ? fechar() : aoTocar?.(b.dataset.a, fechar, b)
  })
  ov.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); fechar(); return }
    if (e.key !== 'Tab') return
    const f = [...ov.querySelectorAll('button:not([disabled])')], i = f.indexOf(document.activeElement)
    if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f.at(e.shiftKey ? -1 : 0).focus() }
  })
  document.body.appendChild(ov)
  ;(ov.querySelector('[data-foco]') || ov.querySelector('button')).focus({ preventScroll: true })
  return fechar
}

// A de cima, para o botão voltar do aparelho.
const agFolhaAberta = () => [...document.querySelectorAll('.ag-folha')].at(-1) || null

// Pergunta de sim ou não. Fechar, tocar fora e voltar valem "não".
function agPerguntar({ titulo, texto, ok = 'Continuar', cancelar = 'Voltar', perigo = false }) {
  return new Promise(res => {
    let r = false
    agFolha({
      titulo, corpo: `<p>${esc(texto)}</p>`,
      botoes: `<button type="button" class="btn-sec" data-a="fechar"${perigo ? ' data-foco' : ''}>${esc(cancelar)}</button>
        <button type="button" class="${perigo ? 'btn-perigo' : 'btn-principal'}" data-a="ok"${perigo ? '' : ' data-foco'}>${esc(ok)}</button>`,
      aoTocar: (a, fechar) => { r = true; fechar() }, aoFechar: () => res(r),
    })
  })
}

// Por que faltou foto ou medição: um toque em cada. Com um item só, o toque já salva.
// Devolve { item: código }, {} se a pessoa não quis dizer, ou null se fechou para conferir.
function agPerguntarFaltas(itens, semMedir) {
  return new Promise(res => {
    let r = null
    const escolhas = {}
    const bloco = k => `<fieldset class="ag-motivos" data-item="${k}"><legend>${k === 'foto' ? 'Sem foto. Por quê?' : `Faltou medir ${esc(aJuntar(semMedir))}. Por quê?`}</legend>
      ${Object.entries(A_FALTAS[k].opcoes).map(([c, t]) => `<button type="button" class="ag-motivo" data-a="motivo" data-cod="${c}" aria-pressed="false">${esc(t)}</button>`).join('')}</fieldset>`
    agFolha({
      titulo: 'Antes de salvar', corpo: itens.map(bloco).join(''),
      botoes: '<button type="button" class="btn-sec" data-a="pular">Salvar sem dizer o motivo</button>',
      aoTocar: (a, fechar, b) => {
        if (a === 'motivo') {
          const f = b.closest('fieldset')
          f.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b))
          escolhas[f.dataset.item] = b.dataset.cod
          if (itens.some(k => !escolhas[k])) return
        }
        r = escolhas
        fechar()
      },
      aoFechar: () => res(r),
    })
  })
}

// ── Quem já foi coletado nesta campanha (de qualquer pessoa) ──
async function agBuscarColetadas() {
  if (!db) return
  const { ano, ordem } = aCampanhaDaData(aDiaLocal())
  const r = await aComPrazo(db.from('agua_coletas').select('ponto_id, data_coleta, hora_coleta, agua_campanhas!inner(ano, ordem)')
    .eq('agua_campanhas.ano', ano).eq('agua_campanhas.ordem', ordem).is('excluido_em', null), 15000)
  if (!r?.data || r.error) return   // sem resposta: fica a guardada
  App.coletadas = r.data.map(c => ({ ponto_id: c.ponto_id, data: c.data_coleta, hora: c.hora_coleta?.slice(0, 5) || null, ano, ordem }))
  await aOfflineSetConfig('coletadas', App.coletadas)
}

// ── Ponto mais perto ──
// Só depois que a pessoa toca no botão uma vez. A posição fica na memória: não é gravada nem enviada
// (é o que promete o aviso de privacidade 1.1 do app, migration 423).
const A_PERTO = 'agua_ponto_perto'
const agPosAtual = () => App.pos && Date.now() - App.pos.em < 15 * 60e3 ? App.pos : null
let _agLocalizando = false

async function agLocalizar(pediu = false) {
  let ligado = false
  try { ligado = localStorage.getItem(A_PERTO) === '1' } catch (e) { /* sem acesso */ }
  if (_agLocalizando || (!pediu && (!ligado || Date.now() - (App.pos?.em || 0) < 120e3))) return
  _agLocalizando = true
  const btn = document.getElementById('btn-perto')
  btn.disabled = true
  try {
    const g = await aComPrazo(bGpsUmaLeitura(), 20000)
    if (g) {
      App.pos = { lat: g.lat, lng: g.lng, em: Date.now() }
      try { localStorage.setItem(A_PERTO, '1') } catch (e) { /* sem acesso */ }
    } else if (pediu) toast('Não deu para achar sua posição agora. Escolha o ponto na lista.', 'warning')
  } finally { _agLocalizando = false; btn.disabled = false }
  agPintarCampanha()
}

// ── Desenho ──
let _agVerTodos = false, _agPintura = 0

async function agPintarCampanha() {
  if (!App.coletor) return
  const n = ++_agPintura
  App.coletadas ??= await aOfflineGetConfig('coletadas') || []
  App.baselines ??= await aOfflineGetConfig('baselines')
  const [aparelho, rascunho, etiquetas, em] = await Promise.all([
    aOfflineListarTodos(), aOfflineGetConfig(agRascunhoChave()), aEtqContarDisponiveis(), aOfflineGetConfig('dados_em')])
  if (n !== _agPintura) return   // já há um desenho mais novo a caminho
  const dia = aDiaLocal(), el = id => document.getElementById(id)
  const p = aPainelCampanha({ pontos: App.pontos, sistema: App.coletadas, aparelho, pos: agPosAtual(), dia })

  el('home-nome').textContent = agPrimeiroNome(App.coletor)   // o servidor pode ter corrigido o nome desde a abertura
  el('home-avatar-letra').textContent = (App.coletor.nome_completo || 'C')[0].toUpperCase()
  el('cp-periodo').textContent = p.camp.rotulo
  el('cp-mes').textContent = aCampanhaMes(p.camp)
  el('cp-feitos').textContent = p.total ? `${p.feitos} de ${aPlural(p.total, 'ponto coletado', 'pontos coletados')}` : 'Lista de pontos ainda não baixada'
  const barra = el('cp-barra')
  barra.setAttribute('aria-valuemax', p.total || 1)
  barra.setAttribute('aria-valuenow', p.feitos)
  barra.firstElementChild.style.width = `${p.total ? 100 * p.feitos / p.total : 0}%`

  // Botão grande: continua o que ficou no meio, ou vai para o ponto mais perto que falta.
  const comecado = rascunho && (App.pontos || []).find(x => x.id === rascunho.campos['f-ponto'])
  el('nova-titulo').textContent = rascunho ? 'Continuar coleta' : p.perto ? `Coletar em ${p.perto.nome}` : 'Nova coleta'
  el('nova-sub').textContent = rascunho ? `${comecado ? comecado.nome + ', ' : ''}começada ${aQuandoTexto(rascunho.inicio)}`
    : p.perto ? (p.perto.dist <= 1000 ? `Você está a ${aDistanciaTexto(p.perto.dist)} do ponto` : `O mais perto de você, a ${aDistanciaTexto(p.perto.dist)}`)
    : p.total && p.feitos === p.total ? 'Todos os pontos já têm coleta nesta campanha' : 'Escolher o ponto, medir e fotografar'
  el('btn-nova-coleta').dataset.ponto = !rascunho && p.perto ? p.perto.id : ''
  el('btn-perto').hidden = !!agPosAtual() || !p.total || p.feitos === p.total

  const faltam = p.lista.filter(x => !x.coleta), curta = [...faltam.slice(0, 4), ...p.lista.filter(x => x.coleta).slice(0, 2)]
  const lista = _agVerTodos ? p.lista : curta
  el('cp-lista').hidden = !p.total
  el('cp-pontos').innerHTML = lista.map(x => `<li><button type="button" class="cp-ponto${x.coleta ? ' feito' : ''}" data-ponto="${esc(x.id)}">
      <span class="cp-marca">${x.coleta ? bico('check') : ''}</span>
      <span class="cp-nome"><strong>${esc(x.nome)}</strong><small>${esc(x.rio || '')}</small></span>
      <span class="cp-lado">${x.coleta ? `coletado ${aDiaTexto(x.coleta.data)}${x.coleta.hora ? ', ' + x.coleta.hora : ''}${x.coleta.aqui ? '<small>falta enviar</small>' : ''}` : aDistanciaTexto(x.dist)}</span></button></li>`).join('')
  const mais = el('cp-mais')
  mais.hidden = p.total <= curta.length
  mais.textContent = _agVerTodos ? 'Ver menos' : `Ver os ${p.total} pontos`
  mais.setAttribute('aria-expanded', _agVerTodos)

  // Pronto para um dia inteiro sem sinal?
  const sondas = App.equipamentos?.length ?? 0
  const { pronto, falta } = aPreparo({ pontos: p.total, faixas: Object.keys(App.baselines || {}).length, sondas: await aOfflineGetConfig('equipamentos') })
  if (n !== _agPintura) return
  el('cp-preparo').classList.toggle('falta', !pronto)
  el('cp-preparo-titulo').textContent = pronto ? 'Pronto para ir a campo' : 'Antes de ir a campo'
  el('cp-preparo-texto').textContent = pronto
    ? `${aJuntar([aPlural(p.total, 'ponto', 'pontos'), etiquetas && aPlural(etiquetas, 'etiqueta', 'etiquetas'), sondas && aPlural(sondas, 'sonda', 'sondas')].filter(Boolean))} no aparelho.${em ? ` Atualizado ${aQuandoTexto(em)}.` : ''}${etiquetas ? '' : ' Sem etiquetas reservadas, o código do frasco só sai depois do envio.'}`
    : `Falta baixar ${aJuntar(falta)}. Com internet, toque em Atualizar.`
  const acao = el('btn-preparo')
  acao.hidden = pronto && etiquetas > 0
  acao.textContent = pronto ? 'Reservar etiquetas' : 'Atualizar'
  acao.dataset.acao = pronto ? 'etiquetas' : 'atualizar'
}

// Toque num ponto da lista. Com uma coleta começada em outro, ela vem primeiro: nada se apaga calado.
async function agColetarEm(pontoId) {
  const r = await aOfflineGetConfig(agRascunhoChave())
  if (r && r.campos['f-ponto'] && r.campos['f-ponto'] !== pontoId) {
    const nome = App.pontos.find(p => p.id === r.campos['f-ponto'])?.nome || 'outro ponto'
    if (!await agPerguntar({ titulo: 'Há uma coleta começada', texto: `A coleta de ${nome} ainda não foi salva. Termine ou descarte antes de começar outra.`, ok: 'Continuar a coleta' })) return
  }
  abrirFormulario(pontoId)
}

document.addEventListener('DOMContentLoaded', () => {
  const el = id => document.getElementById(id)
  el('btn-perto').addEventListener('click', () => agLocalizar(true))
  el('cp-mais').addEventListener('click', () => { _agVerTodos = !_agVerTodos; agPintarCampanha() })
  el('cp-pontos').addEventListener('click', e => { const b = e.target.closest('[data-ponto]'); if (b) agColetarEm(b.dataset.ponto) })
  el('btn-preparo').addEventListener('click', async e => {
    if (e.currentTarget.dataset.acao === 'etiquetas') { mostrarTela('tela-config'); el('btn-reservar-codigos').scrollIntoView({ block: 'center' }); return }
    if (!await agAtualizarDados()) toast('Sem internet agora. Tente quando houver sinal.', 'warning')
  })
})
