// Pulso da Equipe — criar, mudar título e prazo, perguntas, quem pode mudar e o que se espera. Depois de js/pulso-tela.js.

// ── Novo, ou repetir um que já existe ───────────────────────────────
const _puDadosCampos = (d = {}) => `${imtRot('pu-esperados', 'Quantas pessoas devem responder', true)}<input id="pu-esperados" class="form-control imt-curto" type="number" min="1" max="1000" inputmode="numeric" value="${d.esperados || ''}">
  ${imtRot('pu-prazo', 'Encerrar sozinho em', true)}<input id="pu-prazo" class="form-control" type="datetime-local" min="${imtDiaHora(new Date())}" value="${d.fecha_em ? imtDiaHora(new Date(d.fecha_em)) : ''}">
  <p class="imt-mt"><label class="imt-check"><input type="checkbox" id="pu-setor"${d.pergunta_setor === false ? '' : ' checked'}> Perguntar em qual setor a pessoa trabalha</label></p>`
const _puLerDados = r => {
  const v = id => r.querySelector('#' + id).value, prazo = v('pu-prazo')
  return { p_titulo: v('pu-titulo').trim(), p_setor: r.querySelector('#pu-setor').checked, p_esperados: v('pu-esperados') ? parseInt(v('pu-esperados'), 10) : null, p_fecha_em: prazo ? new Date(prazo).toISOString() : null }
}

function puNovo(origem) {
  const mes = new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  const j = imtJanela(origem ? 'Repetir com as mesmas perguntas' : 'Novo questionário', `
    ${imtRot('pu-titulo', 'Título')}<input id="pu-titulo" class="form-control" maxlength="120" value="${esc(`Pulso de ${mes}`)}">
    ${origem || !PU.lista.length ? '' : `${imtRot('pu-copiar', 'Perguntas')}<select id="pu-copiar" class="form-control"><option value="">As 7 perguntas do modelo</option>${PU.lista.map(d => `<option value="${esc(d.id)}">As mesmas de “${esc(d.titulo)}”</option>`).join('')}</select>`}
    ${_puDadosCampos()}
    <p class="imt-nota">Você pode mudar tudo até a 1ª resposta chegar. O resultado fica à vista do seu setor e do Super Admin, com todas as respostas juntas.</p>`, 'Criar', 520)
  j.ok.addEventListener('click', async () => {
    let novo
    if (await imtGravar(j.ok, async () => { const r = await puRpc('criar', { ..._puLerDados(j.el), p_copiar_de: origem ? origem.id : (j.el.querySelector('#pu-copiar') || {}).value || null }); novo = r.data; return r }, 'Questionário criado.')) {
      j.fechar(); await PU.abas.ir('lista'); PU.tela.filtrar({}); puCarregar(novo)
    }
  })
}

function puDados(d) {
  const j = PU.tela.formulario('Título e prazo', `${imtRot('pu-titulo', 'Título')}<input id="pu-titulo" class="form-control" maxlength="120" value="${esc(d.titulo)}">${_puDadosCampos(d)}`, 'Salvar')
  j.ok.addEventListener('click', async () => { if (await imtGravar(j.ok, () => puRpc('alterar', { p_ciclo: d.id, ..._puLerDados(j.el) }), 'Salvo.')) { j.fechar(); puCarregar(d.id) } })
}

// ── Perguntas ───────────────────────────────────────────────────────
// A lista vive em `l`; cada mudança de estrutura (mover, tirar, trocar o tipo) lê o que está escrito e desenha de novo.
function puEditarPerguntas(d) {
  let l = d.perguntas.map(q => ({ ...q }))
  const j = PU.tela.formulario('Perguntas', '<p>As pessoas respondem nesta ordem. Depois da 1ª resposta, nada aqui muda.</p><div id="pu-ed"></div>', 'Salvar as perguntas')
  const onde = j.el.querySelector('#pu-ed')
  const marca = (i, campo, rotulo, on) => `<label class="imt-check"><input type="checkbox" data-c="${campo}"${on ? ' checked' : ''}> ${rotulo}</label>`
  const cartao = (q, i) => `<fieldset class="pu-ed" data-i="${i}"><legend>Pergunta ${i + 1}</legend>
    <div class="pu-ed-bts"><button type="button" class="btn btn-sm btn-ghost" data-ed="subir" aria-label="Subir a pergunta ${i + 1}"${i ? '' : ' disabled'}>${bico('chevron-up')}</button><button type="button" class="btn btn-sm btn-ghost" data-ed="descer" aria-label="Descer a pergunta ${i + 1}"${i < l.length - 1 ? '' : ' disabled'}>${bico('chevron-down')}</button><button type="button" class="btn btn-sm btn-ghost" data-ed="tirar" aria-label="Tirar a pergunta ${i + 1}"${l.length > 1 ? '' : ' disabled'}>${bico('trash')}</button></div>
    ${imtRot(`pu-t${i}`, 'O que perguntar')}<textarea id="pu-t${i}" class="form-control" data-c="texto" rows="2" maxlength="300">${esc(q.texto)}</textarea>
    <div class="pu-ed-2"><div>${imtRot(`pu-k${i}`, 'Como responde')}<select id="pu-k${i}" class="form-control" data-c="tipo">${Object.entries(PUL_TIPOS).map(([k, r]) => `<option value="${k}"${q.tipo === k ? ' selected' : ''}>${r}</option>`).join('')}</select></div>
      <div>${imtRot(`pu-m${i}`, 'Nome curto, para o resultado')}<input id="pu-m${i}" class="form-control" data-c="tema" maxlength="40" value="${esc(q.tema)}"></div></div>
    ${q.tipo === 'escolha' ? `${imtRot(`pu-o${i}`, 'Opções, uma por linha')}<textarea id="pu-o${i}" class="form-control" data-c="opcoes" rows="4">${esc((q.opcoes || []).join('\n'))}</textarea><p class="imt-nota imt-alerta" data-risco${pulRisco(q) ? '' : ' hidden'}>Pergunta sobre a própria pessoa pode mostrar quem respondeu, mesmo sem nome. Prefira não usar.</p>` : ''}
    <p class="pu-ed-marcas">${marca(i, 'obrigatoria', 'Obrigatória', q.obrigatoria)}${q.tipo === 'escala' ? marca(i, 'indice', 'Conta no comprometimento', q.indice) + marca(i, 'invertida', 'Concordar é ruim', q.invertida) : ''}</p></fieldset>`
  const linhas = t => t.split('\n').map(x => x.trim()).filter(Boolean)
  const ler = () => onde.querySelectorAll('.pu-ed').forEach(f => f.querySelectorAll('[data-c]').forEach(c => { l[+f.dataset.i][c.dataset.c] = c.type === 'checkbox' ? c.checked : c.dataset.c === 'opcoes' ? linhas(c.value) : c.value }))
  const desenhar = foco => {
    onde.innerHTML = `${l.map(cartao).join('')}<div class="imt-docs"><button type="button" class="btn btn-sm btn-secondary" data-ed="mais"${l.length < 40 ? '' : ' disabled'}>${bico('plus')} Nova pergunta</button><button type="button" class="btn btn-sm btn-secondary" data-ed="modelo">${bico('refresh-cw')} Voltar às 7 do modelo</button></div>`
    const alvo = foco && onde.querySelector(foco)
    if (alvo) { alvo.focus(); alvo.scrollIntoView({ block: 'nearest' }) }
  }
  const mudou = () => onde.dispatchEvent(new Event('input', { bubbles: true }))   // avisa a ficha: há algo não salvo
  onde.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-ed]')
    if (!b) return
    ler()
    const f = b.closest('.pu-ed'), i = f ? +f.dataset.i : -1, a = b.dataset.ed
    if (a === 'subir' || a === 'descer') { const k = a === 'subir' ? i - 1 : i + 1;[l[i], l[k]] = [l[k], l[i]]; desenhar(`[data-i="${k}"] [data-ed="${a}"]:not(:disabled), [data-i="${k}"] textarea`) }
    else if (a === 'tirar') { l.splice(i, 1); desenhar(`[data-i="${Math.min(i, l.length - 1)}"] textarea`) }
    else if (a === 'mais') { l.push({ chave: 'p' + Date.now().toString(36), tipo: 'escala', tema: '', texto: '', obrigatoria: true, indice: true, invertida: false }); desenhar(`[data-i="${l.length - 1}"] textarea`) }
    else {
      if (!(await sigucConfirmar({ titulo: 'Voltar às 7 perguntas do modelo?', texto: 'As perguntas escritas aqui serão trocadas.', ok: 'Trocar', cancelar: 'Voltar' }))) return
      const volta = btnEspera(b), { data, error } = await puRpc('perguntas_padrao')
      volta()
      if (error) { toast(error.message, 'error'); return }
      l = data; desenhar('textarea')
    }
    mudou()
  })
  onde.addEventListener('change', ev => {
    if (ev.target.dataset.c !== 'tipo') return
    ler()
    const i = +ev.target.closest('.pu-ed').dataset.i, q = l[i]
    if (q.tipo === 'escolha' && !(q.opcoes || []).length) q.opcoes = ['Sim', 'Não']
    if (q.tipo === 'escala') { q.indice ??= true; q.invertida ??= false }
    if (q.tipo === 'texto') q.obrigatoria = false
    desenhar(`#pu-k${i}`)
  })
  onde.addEventListener('input', ev => {
    const f = ev.target.closest('.pu-ed'), r = f && f.querySelector('[data-risco]')
    if (r) { ler(); r.hidden = !pulRisco(l[+f.dataset.i]) }
  })
  desenhar()
  j.ok.addEventListener('click', async () => {
    ler()
    const p = l.map(({ chave, tipo, tema, texto, obrigatoria, indice, invertida, opcoes }) => ({ chave, tipo, tema, texto, obrigatoria, ...(tipo === 'escala' ? { indice, invertida } : tipo === 'escolha' ? { opcoes } : {}) }))
    if (await imtGravar(j.ok, () => puRpc('salvar_perguntas', { p_ciclo: d.id, p_perguntas: p }), 'Perguntas salvas.')) { j.fechar(); puCarregar(d.id) }
  })
}

// ── Quem pode mudar ──────────────────────────────────────────────────
async function puEditores(d) {
  const { data, error } = await puRpc('editores_ver', { p_ciclo: d.id })
  if (error || !data || !data.pode) { toast(error ? error.message : 'Você não pode mudar essa lista.', 'error'); return }
  const tem = new Set(data.editores.map(p => p.id)), pessoas = [...data.pessoas].sort((a, b) => tem.has(b.id) - tem.has(a.id))
  const j = PU.tela.formulario('Quem pode mudar', `<p>${d.do_setor ? 'O setor já vê o questionário e o resultado. ' : ''}Escolha até ${data.maximo} pessoas para mudar as perguntas e encerrar também. Quem é de outro setor passa a ver. Cada uma recebe um aviso no sino.</p>
    <div class="pu-pessoas" role="group" aria-label="Pessoas">${pessoas.map(p => `<label class="imt-check"><input type="checkbox" value="${esc(p.id)}"${tem.has(p.id) ? ' checked' : ''}> ${esc(p.nome)}</label>`).join('')}</div><p class="imt-nota" role="status" id="pu-quantas"></p>`, 'Salvar')
  const marcadas = () => [...j.el.querySelectorAll('.pu-pessoas input:checked')].map(i => i.value)
  const contar = () => { const n = marcadas().length; j.el.querySelector('#pu-quantas').textContent = `${n} de ${data.maximo}`; j.el.querySelectorAll('.pu-pessoas input:not(:checked)').forEach(i => { i.disabled = n >= data.maximo }) }
  j.el.addEventListener('change', contar); contar()
  j.ok.addEventListener('click', async () => { if (await imtGravar(j.ok, () => puRpc('editores_salvar', { p_ciclo: d.id, p_pessoas: marcadas() }), 'Salvo.')) { j.fechar(); puCarregar(d.id) } })
}

// ── O que eu espero ─────────────────────────────────────────────────
function puExpectativa(d) {
  const v = d.minha_expectativa || {}, valores = Array.from({ length: 9 }, (_, i) => 1 + i / 2)
  const j = PU.tela.formulario('O que eu espero', `<p>Que média você acha que a equipe vai dar, de 1 (discordo) a 5 (concordo)? Comparar com o resultado costuma render a melhor conversa.</p>
    ${d.perguntas.filter(q => q.tipo === 'escala').map((q, i) => `${imtRot('pu-e' + i, esc(q.texto))}<select id="pu-e${i}" class="form-control imt-curto" data-e="${esc(q.chave)}"><option value="">Não sei</option>${valores.map(n => `<option value="${n}"${+v[q.chave] === n ? ' selected' : ''}>${pulNum(n)}</option>`).join('')}</select>`).join('')}`, 'Salvar')
  j.ok.addEventListener('click', async () => {
    const valoresNovos = Object.fromEntries([...j.el.querySelectorAll('[data-e]')].filter(s => s.value).map(s => [s.dataset.e, +s.value]))
    if (await imtGravar(j.ok, () => puRpc('salvar_expectativa', { p_ciclo: d.id, p_valores: valoresNovos }), 'Salvo.')) { j.fechar(); puCarregar(d.id) }
  })
}
