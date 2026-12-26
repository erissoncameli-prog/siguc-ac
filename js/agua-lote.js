// ── SIGUC Qualidade da Água — laudos em lote ──────────────────
// O laboratório manda um PDF com vários laudos. Aqui ele entra de uma vez: o SIGUC lê a data e o lugar de cada página,
// sugere a coleta, a pessoa confere a lista e abre um laudo depois do outro na ficha (js/agua-ficha.js), que grava só a
// página daquela coleta. Nada é gravado nesta janela.

let _lote = null
const _lt = id => document.getElementById('lt-' + id)

// coletas = as que esperam laudo (vw_agua_coletas_detalhe)
async function aguaLoteAbrir({ coletas, aoSalvar }) {
  const l = _lote = { coletas, aoSalvar, folhas: [], lendo: false }
  if (!document.getElementById('lote')) {
    const el = document.createElement('div')
    el.id = 'lote'
    el.className = 'modal-overlay'
    el.innerHTML = `<div class="modal aq-modal-760">
      <div class="modal-header"><div class="modal-title">Laudos recebidos do laboratório</div>
        <button type="button" class="modal-close" onclick="aguaLoteFechar()" aria-label="Fechar">${bico('x')}</button></div>
      <div class="modal-body">
        <div class="grid-2">
          <div class="form-group"><label class="form-label" for="lt-lab">Laboratório</label><select class="form-control" id="lt-lab"></select></div>
          <div class="form-group"><label class="form-label" for="lt-arquivos">Arquivos em PDF</label>
            <input type="file" id="lt-arquivos" accept="application/pdf" multiple onchange="_loteLer()">
            <div class="form-hint">Pode ser um PDF com vários laudos, um por página.</div></div>
        </div>
        <div id="lt-status" role="status" class="aq-contexto"></div>
        <div id="lt-lista"></div>
      </div>
      <div class="modal-footer"><button type="button" class="btn btn-secondary" onclick="aguaLoteFechar()">Cancelar</button>
        <button type="button" class="btn btn-primary" id="lt-comecar" onclick="_loteComecar()" disabled>Conferir os laudos</button></div>
    </div>`
    document.body.appendChild(el)
  }
  _lt('arquivos').value = ''
  _lt('status').textContent = _lt('lista').innerHTML = ''
  _loteContar()
  document.getElementById('lote').classList.add('aberto')
  l.base = await _fichaPegarBase()
  if (l !== _lote) return
  if (!l.base) { _lt('status').textContent = 'Os laboratórios não carregaram. Confira a internet, feche e abra de novo.'; return }
  const ativos = l.base.labs.filter(x => x.ativo)
  _lt('lab').innerHTML = aguaLabsHTML(l.base.labs, null)
  if (ativos.length === 1) _lt('lab').value = ativos[0].id
}
function aguaLoteFechar() { document.getElementById('lote').classList.remove('aberto'); _lote = null }

async function _loteLer() {
  const l = _lote, arquivos = [..._lt('arquivos').files], lab = _lt('lab').value
  if (!arquivos.length || l.lendo || !l.base) return
  if (!lab) { toast('Escolha o laboratório antes.', 'error'); _lt('arquivos').value = ''; return }
  if (!l.coletas.length) { _lt('status').textContent = 'Nenhuma coleta está esperando laudo.'; return }
  const vale = () => l === _lote
  l.lendo = true
  l.folhas = []
  _lt('lista').innerHTML = ''
  _loteContar()
  try {
    const template = await aguaGabarito(lab)
    if (!vale()) return
    if (!template) { _lt('status').textContent = 'Este laboratório não tem modelo de leitura. Abra cada coleta na fila e digite os valores olhando o papel.'; return }
    for (const arquivo of arquivos) {
      const folhas = await aguaLaudoLerLote(arquivo, { template, continuar: vale,
        onPagina: (n, de) => { if (vale()) _lt('status').textContent = `Lendo ${arquivo.name}: página ${n} de ${de}…` } })
      if (!vale() || !folhas) return
      l.folhas.push(...folhas.map(f => ({ ...f, arquivo })))
    }
    l.folhas = aguaLaudoSugerir(l.folhas, l.coletas, l.base.pontos)
    const achou = l.folhas.filter(f => f.sugerida).length
    _lt('status').textContent = `${l.folhas.length === 1 ? '1 página lida' : l.folhas.length + ' páginas lidas'}. ${achou ? `Achei a coleta de ${achou}.` : 'Não reconheci nenhuma coleta.'} Confira a lista.`
    _loteListar()
  } catch (e) {
    console.warn('[lote]', e)
    if (vale()) _lt('status').textContent = 'Não consegui ler o arquivo. Confira se é o PDF do laboratório e tente de novo.'
  } finally { l.lendo = false; if (vale()) _lt('arquivos').value = '' }
}

const _loteNome = c => `${c.ponto_nome}, ${aguaCampoTexto('data_coleta', c.data_coleta)}${c.codigo_amostra ? ' (' + c.codigo_amostra + ')' : ''}`

function _loteListar() {
  const l = _lote
  _lt('lista').innerHTML = l.folhas.map((f, i) => `<div class="aq-lote-lin">
      <strong>Página ${f.pagina}</strong>
      <div class="aq-lote-papel">${['data_coleta', 'procedencia'].map(k => f.recortes[k] ? `<img src="${f.recortes[k]}" alt="${k === 'data_coleta' ? 'Data' : 'Lugar'} no papel: ${esc(f.lido[k] || 'ilegível')}">` : '').join('')}</div>
      <div><select class="form-control" aria-label="Coleta da página ${f.pagina}" onchange="_loteEscolheu(${i}, this.value)">
        <option value="">Nenhuma: não lançar</option>${l.coletas.map(c => `<option value="${esc(c.id)}"${c.id === f.sugerida ? ' selected' : ''}>${esc(_loteNome(c))}</option>`).join('')}</select>
        <small class="${f.nivel === 'confere' ? 'aq-ok-txt' : 'aq-alerta-txt'}">${f.nivel === 'confere' ? 'a data e o lugar conferem' : f.nivel === 'escolhida' ? 'escolhida por você'
          : f.sugerida ? 'confirme: parte saiu ilegível' : 'nenhuma coleta esperando laudo com esta data e este lugar'}</small></div>
    </div>`).join('')
  _loteContar()
}
function _loteEscolheu(i, id) {
  const { folhas } = _lote
  folhas.forEach((f, j) => { if (j !== i && id && f.sugerida === id) Object.assign(f, { sugerida: null, nivel: null }) })   // uma coleta, um laudo
  Object.assign(folhas[i], { sugerida: id || null, nivel: id ? 'escolhida' : null })
  _loteListar()
}
function _loteContar() {
  const n = _lote.folhas.filter(f => f.sugerida).length
  _lt('comecar').disabled = !n
  _lt('comecar').textContent = n > 1 ? `Conferir os ${n} laudos` : 'Conferir o laudo'
}
function _loteComecar() {
  const { folhas, aoSalvar } = _lote
  const lista = folhas.filter(f => f.sugerida).map(f => ({ id: f.sugerida, arquivo: f.arquivo, pagina: f.pagina }))
  aguaLoteFechar()
  return aguaFichaAbrir(lista[0], { lista, aoSalvar, lote: true })
}
