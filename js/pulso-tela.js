// Pulso da Equipe — tela da mesa (migrations 447 e 449). Prefixo pu. Lista e ficha na peça comum (js/lista-detalhe.js); rótulos e
// leitura em js/pulso.js; perguntas e convidados em js/pulso-editar.js; QR em js/qr-projetar.js; arquivos em js/pulso-exportar.js.
// Quem cria, vê e muda o quê é decidido no banco (_pulso_papel): a tela só deixa de oferecer o que ele recusaria.

const PU = { lista: [], tela: null, abas: null, cria: false }
const puRpc = (nome, dados) => db.rpc('pulso_' + nome, dados).then(r => r.error ? { ...r, error: { ...r.error, message: String(r.error.message || r.error).replace(/^pulso:\s*/, '') } } : r)

async function puIniciar() {
  const usuario = await carregarUsuario()
  if (!usuario) { location.href = '../index.html'; return }
  const nivel = (appState.permissoes || {}).pulso
  document.getElementById('app').innerHTML = `${gerarLayout('Pulso da Equipe', 'pulso')}<div class="fade-in">${nivel === 'sem_acesso' ? '<p class="alert alert-danger">Seu acesso não inclui o Pulso da Equipe. Para responder a um questionário, use o QR Code.</p>'
    : imtAbasHTML('pu', 'O que ver', [{ id: 'lista', rotulo: 'Questionários', icone: 'clipboard' }, { id: 'evolucao', rotulo: 'Evolução', icone: 'bar-chart' }])}</div></div></div></div>`
  carregarLogosSidebar()
  if (nivel === 'sem_acesso') return
  PU.cria = nivel !== 'visualizar'
  PU.tela = imtCriar({
    id: 'pul', ficha: 'pu-ficha', el: document.getElementById('pu-lista'), acoes: document.getElementById('pu-acoes'), chave: 'siguc_pulso_tela', eu: () => usuario.id,
    def: pulDef, lista: () => PU.lista, fichaLarga: true, vaziaInteira: true, agrupar: { situacao: 'Situação', papel: 'De quem', setor: 'Setor' },
    textos: {
      lista: 'Lista de questionários', buscar: 'Buscar questionário…', buscarRotulo: 'Buscar questionário', detalhe: 'Questionário', todos: 'Todos',
      semFiltro: 'Nenhum questionário com esses filtros.', escolha: 'Escolha um questionário na lista.', detalheVazio: '', naoAchou: 'Questionário não encontrado ou fora do seu acesso.',
      vazia: () => PU.cria ? 'Nenhum questionário ainda. Crie o primeiro e mostre o QR Code na próxima reunião: cada pessoa responde pelo celular em 2 minutos, sem se identificar.'
        : 'Nenhum questionário por aqui. Eles aparecem quando alguém do seu setor cria um.',
    },
    topoAcoes: estreita => (estreita ? '' : PU.lista.length ? `<button type="button" class="btn btn-secondary" data-pu="planilha">${bico('download')} Lista em planilha</button>` : '')
      + (!PU.cria ? '' : estreita ? `<button type="button" class="imt-cab-b" data-pu="novo" aria-label="Novo questionário">${bico('plus')}</button>` : `<button type="button" class="btn btn-primary" data-pu="novo">${bico('plus')} Novo questionário</button>`),
    linha: d => ({ titulo: d.titulo, meta: [d.autor, d.do_setor && d.do_setor.sigla, formatData(d.criado_em)].filter(Boolean).map(esc).join(' · '), sit: pulQtd(d.n, 'resposta', 'respostas'), nivel: d.aberto ? 'info' : d.liberado ? 'feito' : 'neutro',
      extra: d.indices && d.indices.comprometimento != null ? `Comprometimento ${d.indices.comprometimento}` : d.aberto && d.fecha_em ? `Até ${imtDataHora(d.fecha_em)}` : '' }),
    buscar: id => puRpc('detalhe', { p_ciclo: id }), cabeca: () => 'Questionário', topo: puTopo, passo: puPasso, corpo: puCorpo,
    acao: (a, d, b) => PU_ACOES[a](d, b),
    clique: ev => {
      const b = ev.target.closest('[data-pu]')
      if (b) ({ novo: () => puNovo(), planilha: () => pueLista(b) })[b.dataset.pu]()
    },
    aoAbrir: id => imtEndereco({ item: id }), aoFechar: () => imtEndereco({ item: '' }),
  })
  PU.abas = imtAbas(document.querySelector('.fade-in'), (id, perguntar) => {
    if (perguntar) return PU.tela.podeDescartar()
    PU.tela.mostrar(id === 'lista')
    if (id === 'evolucao') puEvolucao()
  })
  const { ver, item } = imtLerEndereco()
  await PU.abas.ir(item ? 'lista' : ver)
  await puCarregar(item)
}

async function puCarregar(item) {
  const { data, error } = await puRpc('lista')
  if (error) { PU.tela.erro(`Os questionários não carregaram: ${esc(error.message)}`); return }
  PU.lista = data || []
  const abertos = PU.lista.filter(d => d.aberto).length
  document.getElementById('pu-frase').textContent = abertos ? pulQtd(abertos, 'questionário recebendo respostas agora.', 'questionários recebendo respostas agora.') : 'Questionário curto e sem identificação sobre como a equipe está trabalhando.'
  PU.tela.desenhar(item)
  if (PU.abas.atual === 'evolucao') puEvolucao()
}

// ── Ficha ───────────────────────────────────────────────────────────
function puTopo(d) {
  return `<header class="imt-det-topo"><h4 class="imt-det-tit">${esc(d.titulo)}</h4><p class="imt-meta">${esc(d.autor || 'Sem autor')}${d.do_setor ? ` · <span title="${esc(d.do_setor.nome)}">${esc(d.do_setor.sigla)}</span>` : ''} · criado em ${formatData(d.criado_em)}</p>
    <p class="imt-det-sit imt-${d.aberto ? 'info' : d.liberado ? 'feito' : 'neutro'}">${d.aberto ? `Recebendo respostas${d.fecha_em ? ` até ${imtDataHora(d.fecha_em)}` : ''}` : `Encerrado em ${imtDataHora(d.encerrado_em)}${d.liberado ? '' : ', sem resultado'}`}</p></header>`
}

function puPasso(d) {
  const muda = pulMuda(d), cuida = pulCuida(d)
  if (d.liberado) return { texto: cuida ? 'Mostre o resultado à equipe em até 48 horas e combinem até 3 mudanças.' : 'É o resultado do seu setor, com todas as respostas juntas.', acao: 'baixar', rotulo: 'Baixar o resultado' }
  if (!d.aberto) return { texto: `${d.n ? `Só ${pulQtd(d.n, 'pessoa respondeu', 'pessoas responderam')}` : 'Ninguém respondeu'}. O resultado precisa de ${PUL_MINIMO} respostas, para ninguém ser identificado.`, ...(cuida ? { acao: 'reabrir', rotulo: 'Reabrir' } : {}) }
  if (d.n >= PUL_MINIMO) return { texto: `${pulQtd(d.n, 'pessoa já respondeu', 'pessoas já responderam')}. O resultado aparece quando ${cuida ? 'você' : d.autor || 'quem criou'} encerrar.`, ...(cuida ? { acao: 'encerrar', rotulo: 'Encerrar e ver o resultado' } : { acao: 'qr', rotulo: 'Mostrar o QR Code' }) }
  return { texto: d.n ? `${pulQtd(d.n, 'pessoa respondeu', 'pessoas responderam')}. ${pulQtd(PUL_MINIMO - d.n, 'resposta falta', 'respostas faltam')} para haver resultado.`
    : `Mostre o QR Code na reunião: a equipe aponta a câmera e responde.${muda ? ' Confira as perguntas antes, porque elas travam na 1ª resposta.' : ''}`, acao: 'qr', rotulo: 'Mostrar o QR Code' }
}

function puCorpo(d) {
  const muda = pulMuda(d), cuida = pulCuida(d), b = (acao, icone, rotulo, quando = true) => quando ? `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="${acao}">${bico(icone)} ${rotulo}</button>` : ''
  const escalas = d.perguntas.some(q => q.tipo === 'escala')
  const lado = `<div class="imt-lado">${d.liberado ? puNumeros(d) : ''}
    ${imtSec('Sobre', imtDl([['Respostas', `${d.n}${d.esperados ? ` (${pulParticipacao(d)})` : ''}`], ['Setor', d.pergunta_setor ? 'Pergunta o setor' : 'Não pergunta'], ['Quem vê', esc([d.do_setor ? `O setor ${d.do_setor.sigla}` : d.autor, ...d.editores].filter(Boolean).join(', ')) + ' e o Super Admin']]))}
    ${imtSec('Mais opções', `<div class="imt-docs pu-opcoes">
      ${b('qr', 'qr', 'Mostrar o QR Code', d.aberto && d.n >= PUL_MINIMO && cuida)}${b('link', 'link', 'Copiar o link', d.aberto)}
      ${b('perguntas', 'list', 'Mudar as perguntas', d.n === 0 && muda)}${b('editar', 'edit', 'Título e prazo', d.n === 0 && muda)}
      ${b('expectativa', 'target', d.minha_expectativa ? 'Mudar o que eu espero' : 'Registrar o que eu espero', !d.liberado && escalas && cuida)}
      ${b('editores', 'users', 'Quem pode mudar', cuida && d.papel !== 'coeditor')}${b('repetir', 'refresh-cw', 'Repetir com as mesmas perguntas', PU.cria)}
      ${b('encerrar', 'check', 'Encerrar', d.aberto && d.n > 0 && d.n < PUL_MINIMO && cuida)}${b('descartar', 'trash', 'Descartar', d.n === 0 && cuida)}</div>`)}</div>`
  if (!d.liberado) return `${lado}<div class="imt-resto">${imtSec(pulQtd(d.perguntas.length, 'pergunta', 'perguntas'), `<ol class="pu-perguntas">${d.perguntas.map(q => `<li>${esc(q.texto)} <span class="imt-meta">${esc(PUL_TIPOS[q.tipo])}${q.obrigatoria ? '' : ', opcional'}</span></li>`).join('')}</ol>`)}</div>`
  return `${lado}<div class="imt-resto">${imtSec('O que cada pergunta mostrou', puPerguntas(d))}</div>
    <div class="pu-inteira">${d.pergunta_setor ? imtSec('Por setor', puSetores(d)) : ''}${puComentarios(d)}
    ${imtSec('Como conversar com a equipe', '<ol class="pu-perguntas"><li>Mostre o resultado inteiro, também o que incomoda.</li><li>Pergunte o que mais surpreendeu, e ouça antes de explicar.</li><li>Escolham juntos até 3 mudanças, cada uma com responsável e prazo.</li><li>Repita o questionário em 2 ou 3 meses e compare.</li></ol><p class="imt-nota">Nunca pergunte quem respondeu o quê.</p>')}</div>`
}

const puKpi = (rotulo, valor, sub) => `<div class="kpi-card neutro"><div class="kpi-label">${rotulo}</div><div class="kpi-valor">${valor}</div><div class="kpi-sub">${sub}</div></div>`
function puNumeros(d) {
  const g = d.geral, l = pulLeitura(d)
  return `<section class="imt-sec"><h4>Resultado</h4><div class="pu-kpis">
    ${g.comprometimento == null ? '' : puKpi('Comprometimento', g.comprometimento, 'de 0 a 100: quanto concordam com as frases')}
    ${g.sintonia == null ? '' : puKpi('Sintonia', g.sintonia, 'de 0 a 100: quanto as respostas se parecem')}
    ${g.enps == null ? '' : puKpi('Recomendaria', pulSinal(g.enps), 'de −100 a +100: notas 9 e 10 menos notas 0 a 6')}
    ${puKpi('Respostas', d.n, esc(pulParticipacao(d)))}</div>
    ${l ? `<p class="pu-leitura"><b>${esc(l.titulo)}.</b> ${esc(l.texto)}</p>${l.pontos ? `<p class="imt-nota">${esc(l.pontos)}</p>` : ''}` : ''}</section>`
}

// Barra em partes; cada parte diz o que é no title, e o conjunto no aria-label
function puPilha(partes) {
  const total = partes.reduce((s, p) => s + p[1], 0), txt = partes.map(([r, n]) => `${r}: ${n} (${pulPct(n, total)}%)`)
  return `<div class="pu-pilha" role="img" aria-label="${esc(txt.join('; '))}">${partes.map(([, n, cor], i) => n ? `<i class="pu-c${cor}" style="flex-grow:${n}" title="${esc(txt[i])}">${n / total >= .1 ? pulPct(n, total) + '%' : ''}</i>` : '').join('')}</div>`
}
function puPerguntas(d) {
  const temEscala = d.perguntas.some(q => q.tipo === 'escala')
  return `${temEscala ? `<ul class="pu-legenda">${PUL_ESCALA.map((t, i) => `<li><i class="pu-c${i + 1}"></i>${t}</li>`).join('')}</ul>` : ''}${d.perguntas.map((q, i) => {
    const m = d.geral.por_pergunta[q.chave] || {}, esperado = d.expectativa && d.expectativa[q.chave]
    let info, corpo = ''
    if (q.tipo === 'texto') { info = `${pulQtd(m.n || 0, 'comentário', 'comentários')}, mais abaixo` }
    else if (!m.n) info = 'Ninguém respondeu'
    else if (q.tipo === 'escala') {
      info = `Média <b>${pulNum(m.media)}</b> de 5 · ${pulDispersao(m.dispersao)}${esperado == null ? '' : ` · esperavam <b>${pulNum(esperado)}</b>`}${q.invertida ? ' · aqui, concordar é ruim' : ''}`
      corpo = puPilha(m.conta.map((n, k) => [PUL_ESCALA[k], n, k + 1]))
    } else if (q.tipo === 'nps') {
      const p = pulPartesNota(m.conta)
      info = `Nota média <b>${pulNum(m.media)}</b> · ${p.map(([r, n]) => `${r}: ${n}`).join(' · ')}`
      corpo = puPilha(p.map(([r, n, cor]) => ['Notas ' + r, n, cor]))
    } else {
      info = pulQtd(m.n, 'resposta', 'respostas')
      corpo = `<div class="pu-opcs">${q.opcoes.map((o, k) => `<div><span>${esc(o)}</span><span class="pu-trilho"><i style="width:${pulPct(m.conta[k], m.n)}%"></i></span><b>${pulPct(m.conta[k], m.n)}% (${m.conta[k]})</b></div>`).join('')}</div>`
    }
    return `<article class="pu-q"><h5>${i + 1}. ${esc(q.texto)}</h5>${corpo}<p class="imt-meta">${info}</p></article>`
  }).join('')}`
}

function puSetores(d) {
  const escalas = d.perguntas.filter(q => q.tipo === 'escala')
  if (!d.por_setor.length) return `<p class="imt-nota">Não dá para separar por setor: seria preciso ter pelo menos um com ${PUL_MINIMO} respostas sem expor os outros.</p>`
  return `<div class="table-wrap"><table class="pu-tab"><thead><tr><th>Setor</th><th>Respostas</th><th>Comprometimento</th><th>Sintonia</th>${escalas.map(q => `<th>${esc(q.tema)}</th>`).join('')}</tr></thead><tbody>${d.por_setor.map(s => {
    const n = pulSetor(d, s.setor)
    return `<tr><th scope="row" title="${esc(n.nome)}">${esc(n.curto)}</th><td>${s.n}</td><td>${s.comprometimento ?? '—'}</td><td>${s.sintonia ?? '—'}</td>${escalas.map(q => `<td>${pulNum((s.por_pergunta[q.chave] || {}).media)}</td>`).join('')}</tr>`
  }).join('')}</tbody></table></div><p class="imt-nota">Nas perguntas, a média vai de 1 a 5. Setor com menos de ${PUL_MINIMO} respostas entra em “Demais setores”.</p>`
}
const puComentarios = d => d.perguntas.filter(q => q.tipo === 'texto').map(q => {
  const l = (d.textos || {})[q.chave] || []
  return imtSec(`${q.tema} (${l.length})`, `<p class="imt-meta">${esc(q.texto)}</p>${l.length ? `<ul class="pu-coment">${l.map(t => `<li>${esc(t)}</li>`).join('')}</ul><p class="imt-nota">Fora de ordem e sem o setor de quem escreveu.</p>` : '<p class="imt-nota">Nenhum comentário.</p>'}`)
}).join('')

// ── Ações ───────────────────────────────────────────────────────────
const PU_ACOES = {
  qr: d => qrProjetar({
    link: pulLink(d), titulo: d.titulo, n: d.n, passos: ['Aponte a câmera do celular para o código.', 'Toque no endereço que aparecer.', 'Responda: leva 2 minutos e ninguém fica sabendo quem respondeu.'],
    frase: n => d.esperados ? `de ${d.esperados} pessoas já responderam` : n === 1 ? 'pessoa já respondeu' : 'pessoas já responderam',
    contar: () => puRpc('contagem', { p_ciclo: d.id }).then(r => r.data), aoFechar: n => { if (n !== d.n) puCarregar(d.id) } }),
  link: (d, b) => imtCopiar(pulLink(d), b),
  baixar: d => pueForm(d),
  editar: d => puDados(d),
  perguntas: d => puEditarPerguntas(d),
  editores: d => puEditores(d),
  expectativa: d => puExpectativa(d),
  repetir: d => puNovo(d),
  reabrir: (d, b) => puSituacao(d, 'reabrir', b, null, 'Aberto de novo.'),
  encerrar: (d, b) => puSituacao(d, 'encerrar', b, d.n >= PUL_MINIMO
    ? { titulo: 'Encerrar e ver o resultado?', texto: `Ninguém mais responde, e o resultado de ${d.n} pessoas aparece. Depois disso o questionário não reabre.`, ok: 'Encerrar' }
    : { titulo: 'Encerrar sem resultado?', texto: `Só há ${pulQtd(d.n, 'resposta', 'respostas')} e o resultado precisa de ${PUL_MINIMO}. Dá para reabrir depois.`, ok: 'Encerrar' }, 'Encerrado.'),
  descartar: (d, b) => puSituacao(d, 'descartar', b, { titulo: 'Descartar este questionário?', texto: 'Ele ainda não tem respostas. O QR Code deixa de funcionar e ele sai da lista.', ok: 'Descartar', perigo: true }, 'Descartado.'),
}
async function puSituacao(d, acao, b, pergunta, certo) {
  if (pergunta && !(await sigucConfirmar({ cancelar: 'Voltar', ...pergunta }))) return
  if (await imtGravar(b, () => puRpc('situacao', { p_ciclo: d.id, p_acao: acao }), certo)) puCarregar(acao === 'descartar' ? undefined : d.id)
}

// ── Evolução ────────────────────────────────────────────────────────
function puEvolucao() {
  const el = document.getElementById('pu-evolucao'), sigla = d => d.do_setor ? d.do_setor.sigla : ''
  const com = PU.lista.filter(d => d.indices && d.indices.comprometimento != null).sort((a, b) => Date.parse(a.encerrado_em) - Date.parse(b.encerrado_em))
  // um setor por vez: juntar setores na mesma linha pareceria mudança no tempo. Começa pelo do resultado mais novo.
  const setores = [...new Set(com.map(sigla))].sort((a, b) => (!a) - (!b) || a.localeCompare(b, 'pt-BR'))
  if (!setores.includes(PU.evolucao)) PU.evolucao = com.length ? sigla(com[com.length - 1]) : ''
  const l = com.filter(d => sigla(d) === PU.evolucao).slice(-12)
  const escolha = setores.length < 2 ? '' : `<p class="pu-evol-setor"><label for="pu-evol-setor">Setor</label> <select id="pu-evol-setor" class="form-control">${setores.map(s => `<option value="${esc(s)}"${s === PU.evolucao ? ' selected' : ''}>${esc(s || 'Sem setor')}</option>`).join('')}</select></p>`
  if (l.length < 2) { el.innerHTML = `${escolha}<div class="imt-col imt-vazio"><p>A evolução aparece com 2 questionários encerrados e com resultado. ${escolha ? 'Neste setor' : 'Hoje'} ${l.length ? 'há 1' : 'não há nenhum'}.</p></div>`; puEvolucaoSetor(el); return }
  const linhas = l.map(d => `<tr><th scope="row"><button type="button" class="pu-abre" data-id="${esc(d.id)}">${esc(d.titulo)}</button></th><td>${formatData(d.encerrado_em)}</td><td>${d.n}</td><td>${d.indices.comprometimento}</td><td>${d.indices.sintonia}</td><td>${pulSinal(d.indices.enps)}</td></tr>`).reverse().join('')
  el.innerHTML = `${escolha}<section class="card pu-evol"><h3>Comprometimento e sintonia, de 0 a 100</h3><p class="imt-sub">Compare questionários com as mesmas perguntas. Para isso, use “Repetir com as mesmas perguntas”.</p><div id="pu-graf"></div>
    <div class="table-wrap"><table class="pu-tab"><thead><tr><th>Questionário</th><th>Encerrado em</th><th>Respostas</th><th>Comprometimento</th><th>Sintonia</th><th>Recomendaria</th></tr></thead><tbody>${linhas}</tbody></table></div></section>`
  el.querySelectorAll('.pu-abre').forEach(b => b.addEventListener('click', async () => { await PU.abas.ir('lista'); PU.tela.abrir(b.dataset.id) }))
  puEvolucaoSetor(el)
  const g = document.getElementById('pu-graf')
  if (PU.olho) PU.olho.disconnect()
  let w = 0
  PU.olho = new ResizeObserver(() => { const n = Math.round(g.clientWidth); if (n && Math.abs(n - w) > 8) { w = n; requestAnimationFrame(() => { g.innerHTML = graficoTecladoEnvolver(puGrafico(l, w), { rotulo: 'Comprometimento e sintonia por questionário' }) }) } })
  PU.olho.observe(g)
}
function puEvolucaoSetor(el) {
  const s = el.querySelector('#pu-evol-setor')
  if (s) s.addEventListener('change', () => { PU.evolucao = s.value; puEvolucao(); document.getElementById('pu-evol-setor').focus() })
}
// Duas linhas no mesmo eixo de 0 a 100, com o nome no fim de cada uma
function puGrafico(l, w) {
  const h = 230, e = 34, dir = w < 520 ? 20 : 128, topo = 14, pe = 34, x = i => e + i * (w - e - dir) / (l.length - 1), y = v => topo + (100 - v) * (h - topo - pe) / 100
  const series = [['comprometimento', 'Comprometimento', 'pu-l1'], ['sintonia', 'Sintonia', 'pu-l2']]
  const passo = Math.ceil(l.length / Math.max(2, Math.floor((w - e - dir) / 76)))
  let fim = series.map(([k]) => y(l[l.length - 1].indices[k]) + 4)
  if (Math.abs(fim[0] - fim[1]) < 16) fim = fim[0] <= fim[1] ? [fim[0] - 6, fim[1] + 10] : [fim[0] + 10, fim[1] - 6]
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" class="pu-svg">
    ${[0, 25, 50, 75, 100].map(v => `<line x1="${e}" x2="${w - dir}" y1="${y(v)}" y2="${y(v)}" class="pu-grade"/><text x="${e - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    ${l.map((d, i) => i % passo && i !== l.length - 1 ? '' : `<text x="${x(i)}" y="${h - 10}" text-anchor="middle">${new Date(d.encerrado_em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })}</text>`).join('')}
    ${series.map(([k, nome, cor], s) => `<polyline class="${cor}" points="${l.map((d, i) => `${x(i)},${y(d.indices[k])}`).join(' ')}"/>${w < 520 ? '' : `<text class="pu-nome" x="${w - dir + 12}" y="${fim[s]}">${nome}</text>`}`).join('')}
    ${series.map(([k, nome, cor]) => l.map((d, i) => `<circle class="${cor}" cx="${x(i)}" cy="${y(d.indices[k])}" r="5"><title>${esc(d.titulo)} (${formatData(d.encerrado_em)}) · ${nome}: ${d.indices[k]}</title></circle>`).join('')).join('')}
  </svg>${w < 520 ? '<ul class="pu-legenda"><li><i class="pu-b1"></i>Comprometimento</li><li><i class="pu-b2"></i>Sintonia</li></ul>' : ''}`
}
