// Todos os projetos — tela da mesa (migration 481). Prefixo prj. Lista e ficha em js/lista-detalhe.js, formulários em js/cadastro.js, contas e frases em js/projetos.js.
// Fundo Amazônia e ASL aparecem aqui só para leitura: o que é deles se muda na tela deles.

const PRJ = { d: null, contas: null, tela: null, abas: null, ano: null, projeto: '' }
const prjRpc = (nome, dados) => db.rpc(nome, dados).then(r => r.error ? { ...r, error: { ...r.error, message: String(r.error.message || r.error).replace(/^projetos:\s*/, '') } } : r)
const prjHoje = () => PRJ.d.hoje
const prjGere = () => !!PRJ.d.eu.gere
const prjNum = v => v == null ? '' : formatBRL(v)
const prjPessoas = () => (PRJ.contas || []).map(u => [u.id, u.setor ? `${u.nome}, ${u.setor}` : u.nome])
const prjLk = (texto, acao, v) => `<button type="button" class="prj-lk" data-imt-acao="${acao}" data-v="${esc(v)}">${esc(texto)}</button>`

async function prjIniciar() {
  if (!await carregarUsuario()) { location.href = '../index.html'; return }
  const casca = miolo => cadMontar(gerarLayout('Todos os projetos', 'projetos'), miolo)
  casca(skeletonBlocoHTML(8))
  const { data, error } = await prjRpc('prj_dados')
  if (error) { casca(`<p class="alert alert-danger">${esc(error.message)}</p>`); return }
  PRJ.d = data
  const le = data.projetos.some(p => p.papel !== 'resumo')
  casca(imtAbasHTML('prj', 'O que ver', [{ id: 'geral', rotulo: 'Visão geral', icone: 'layers' }, { id: 'fichas', rotulo: 'Fichas', icone: 'list' }, ...(le ? [{ id: 'prazos', rotulo: 'Prazos', icone: 'clock' }] : [])]))
  PRJ.tela = cadTela({
    id: 'prjl', el: document.getElementById('prj-fichas'), acoes: document.getElementById('prj-acoes'), chave: 'siguc_projetos_tela', eu: data.eu.id, um: 'projeto', varios: 'projetos', fichaLarga: true,
    def: prjDef(prjHoje), lista: () => PRJ.d.projetos, agrupar: { vez: 'O que fazer', situacao: 'Situação', setor: 'Setor', responsavel: 'Quem responde' }, buscar: 'Buscar projeto…',
    antigas: (n, aberto) => aberto ? 'Esconder os encerrados' : `Mostrar ${prjQtd(n, 'encerrado', 'encerrados')}`,
    novo: prjGere() && { rotulo: 'Cadastrar projeto', abrir: prjNovo },
    linha: d => { const s = prjSelo(d, prjHoje()); return { nome: d.nome, titulo: d.nome, meta: esc(d.financiador || ''), sit: s[0], nivel: s[1], extra: esc(d.responsavel || '') } },
    completar: d => prjRpc('prj_detalhe', { p_codigo: d.id }),
    titulo: d => d.nome, sub: d => esc([d.financiador, prjSitNome(d)].filter(Boolean).join(' · ')), sit: d => ['vencido', 'perto'].includes(prjVez(d, prjHoje())) ? prjSelo(d, prjHoje()) : null,
    passo: d => prjPasso(d, prjHoje()), corpo: prjCorpo, acao: prjAcao,
  })
  PRJ.abas = imtAbas(document.querySelector('.fade-in'), (id, perguntar) => {
    if (perguntar) return PRJ.tela.podeDescartar()
    PRJ.tela.mostrar(id === 'fichas')
    if (id !== 'fichas') imtEndereco({ item: '' })
    prjGeral(); prjPrazos()
  })
  document.querySelector('.fade-in').addEventListener('click', ev => { const b = ev.target.closest('[data-prj-abrir]'); if (b) prjAbrir(b.dataset.prjAbrir); else if (ev.target.closest('[data-prj-novo]')) prjNovo() })
  const { ver, item } = imtLerEndereco()
  await PRJ.abas.ir(item ? 'fichas' : ver)
  prjTopo()
  if (item && data.projetos.some(p => p.id === item && p.situacao === 'encerrado')) PRJ.tela.filtro.todas = true
  PRJ.tela.desenhar(item)
  if (item) imtEndereco({ item })
}
async function prjAbrir(id) {
  if (!await PRJ.abas.ir('fichas')) return
  if (PRJ.d.projetos.some(p => p.id === id && p.situacao === 'encerrado')) { PRJ.tela.filtro.todas = true; PRJ.tela.pintar() }
  PRJ.tela.abrir(id)
}
function prjTopo() {
  document.getElementById('prj-frase').textContent = prjFrase(PRJ.d, prjHoje())
  imtContar('prj-n-prazos', PRJ.d.prazos.filter(p => prjDias(p.data, prjHoje()) < 0).length, 'Prazos vencidos')
}
// Depois de gravar: relê tudo e o mesmo projeto, sem voltar ao topo
async function prjReler(id) {
  const { data, error } = await prjRpc('prj_dados')
  if (error) { toast('Salvo, mas a lista não atualizou. Recarregue a página.', 'warning'); return }
  PRJ.d = data
  if (id && data.projetos.some(p => p.id === id && p.situacao === 'encerrado')) PRJ.tela.filtro.todas = true
  prjTopo(); PRJ.tela.pintar(); prjGeral(); prjPrazos()
  if (id) await PRJ.tela.abrir(id, { manter: true })
}
async function prjCarregarContas() {
  if (PRJ.contas) return true
  const { data, error } = await prjRpc('prj_contas')
  if (error) { toast('A lista de pessoas não carregou. Tente de novo.', 'error'); return false }
  PRJ.contas = data
  return true
}

// ── Visão geral ─────────────────────────────────────────────────────
const prjBarra = a => a.pct == null ? '' : `<span class="prj-barra" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, a.pct))}%"></i></span>`
function prjGeral() {
  const el = document.getElementById('prj-geral')
  if (!el || el.hidden) return
  const h = prjHoje(), vivos = PRJ.d.projetos.filter(p => p.situacao !== 'encerrado'), fora = PRJ.d.projetos.filter(p => p.situacao === 'encerrado')
  const linha = d => {
    const a = prjAndamento(d), x = d.proximo, faltas = (d.faltas || []).length, n = x && prjDias(x.data, h)
    const prazo = d.papel === 'resumo' ? (d.fim ? `<span class="imt-meta">Vai até ${prjDia(d.fim)}</span>` : '') : x ? `<b>${esc(x.titulo)}</b><span class="${n < 0 ? 'imt-erro' : n <= 30 ? 'imt-alerta' : 'imt-meta'}">${prjPrazo(x.data, h)}, ${prjDia(x.data)}</span>` : '<span class="imt-meta">Nenhum prazo marcado</span>'
    return `<li class="card prj-linha"><div><h3><button type="button" class="prj-lk" data-prj-abrir="${esc(d.id)}">${esc(d.nome)}</button></h3><p class="imt-meta">${esc([d.financiador, prjSitNome(d)].filter(Boolean).join(' · '))}</p>${faltas ? '<p class="imt-alerta">Falta completar o cadastro</p>' : ''}</div>
      <div class="prj-anda">${prjBarra(a)}<span>${esc(a.texto)}</span></div><div class="prj-prazo">${prazo}</div></li>`
  }
  el.innerHTML = `${prjGere() ? `<div class="prj-topo"><button type="button" class="btn btn-primary" data-prj-novo>${bico('plus')} Cadastrar projeto</button></div>` : ''}<ul class="prj-geral">${vivos.map(linha).join('')}</ul>
    ${fora.length ? `<details class="prj-fora"><summary>${prjQtd(fora.length, 'projeto encerrado', 'projetos encerrados')}</summary><ul class="prj-geral">${fora.map(linha).join('')}</ul></details>` : ''}`
}

// ── Prazos de todos os projetos ─────────────────────────────────────
function prjPrazos() {
  const el = document.getElementById('prj-prazos')
  if (!el || el.hidden) return
  const h = prjHoje(), nomes = [...new Map(PRJ.d.prazos.map(p => [p.projeto, p.projeto_nome]))].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')), l = PRJ.d.prazos.filter(p => !PRJ.projeto || p.projeto === PRJ.projeto)
  el.innerHTML = `${nomes.length > 1 ? `<div class="prj-topo"><label class="imt-rot" for="prj-de">Projeto</label><select class="form-control" id="prj-de"><option value="">Todos</option>${nomes.map(([v, r]) => `<option value="${esc(v)}"${v === PRJ.projeto ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select></div>` : ''}
    ${prjFaixas(l, h).map(([nome, itens]) => `<section class="card prj-faixa"><h3>${nome} <span class="imt-meta">${itens.length}</span></h3><ul class="prj-prazos">${itens.map(p => `<li><span class="prj-data">${prjDia(p.data)}</span>
      <span><button type="button" class="prj-lk" data-prj-abrir="${esc(p.projeto)}">${esc(p.titulo)}</button><span class="imt-meta">${esc([p.projeto_nome, p.responsavel].filter(Boolean).join(' · '))}</span></span><span class="${nome === 'Vencidos' ? 'imt-erro' : 'imt-meta'}">${prjPrazo(p.data, h)}</span></li>`).join('')}</ul></section>`).join('') || '<p class="mesa-nota">Nenhum prazo em aberto.</p>'}`
  const s = document.getElementById('prj-de')
  if (s) s.addEventListener('change', () => { PRJ.projeto = s.value; prjPrazos(); document.getElementById('prj-de').focus() })
}

// ── Ficha ───────────────────────────────────────────────────────────
const prjVigencia = d => d.inicio && d.fim ? `${prjDia(d.inicio)} a ${prjDia(d.fim)}` : d.fim ? `até ${prjDia(d.fim)}` : d.inicio ? `desde ${prjDia(d.inicio)}` : ''
function prjItensHTML(d) {
  const metas = prjMetas(d), p = d.pode.editar, anos = prjAnos(d)
  if (metas && !anos.includes(PRJ.ano)) PRJ.ano = (d.andamento || {}).ano || anos[0] || null
  const l = d.itens.filter(i => !metas || i.ano === PRJ.ano), h = prjHoje(), prox = anos.length && anos[0] + 1
  const linha = i => {
    const s = prjItemSit(d, i), nome = [i.codigo, i.nome].filter(Boolean).join(' '), aberto = ['nao_iniciada', 'andamento'].includes(i.situacao), atraso = aberto && i.prazo && i.prazo < h
    const sub = [i.concluido_em ? `em ${prjDia(i.concluido_em)}` : i.prazo && aberto ? `até ${prjDia(i.prazo)}` : '', prjNum(i.valor), i.responsavel].filter(Boolean).map(esc).join(' · ')
    return `<li class="${i.situacao === 'cancelada' ? 'fora' : ''}"><span>${p ? prjLk(nome, 'item', i.id) : `<b>${esc(nome)}</b>`}${sub ? `<span class="imt-meta">${sub}</span>` : ''}${i.observacao ? `<span class="imt-meta cad-texto">${esc(i.observacao)}</span>` : ''}</span>
      <span class="cad-dir imt-${atraso ? 'erro' : s[1]}">${atraso ? `Atrasada, ${esc(s[0].toLowerCase())}` : esc(s[0])}${i.nota != null ? `, ${prjNota(i.nota)}` : ''}</span></li>`
  }
  const a = prjAndamento(d), soma = l.reduce((t, i) => t + (i.situacao === 'cancelada' ? 0 : Number(i.valor || 0)), 0)
  return imtSec(metas ? 'Metas' : 'Entregas', `${metas && anos.length > 1 ? `<div class="prj-anos" role="group" aria-label="Ano das metas">${anos.map(x => `<button type="button" class="mesa-chip${x === PRJ.ano ? ' on' : ''}" aria-pressed="${x === PRJ.ano}" data-imt-acao="ano" data-v="${x}">${x}</button>`).join('')}</div>` : ''}
    ${l.length ? `<div class="prj-anda">${!metas || PRJ.ano === (d.andamento || {}).ano ? `${prjBarra(a)}<span>${esc(a.texto)}</span>` : ''}</div><ul class="cad-itens prj-itens">${l.map(linha).join('')}</ul>${soma ? `<p class="imt-nota">Soma: ${prjNum(soma)}${d.valor ? `, de ${prjNum(d.valor)} do projeto` : ''}.</p>` : ''}` : `<p class="imt-nota imt-nota-1">${metas ? 'Nenhuma meta cadastrada.' : 'Nenhuma entrega cadastrada.'}</p>`}
    ${p ? `<div class="imt-docs">${cadBtn('novo-item', `${bico('plus')} ${metas ? 'Nova meta' : 'Nova entrega'}`)}${cadBtn('colar', 'Cadastrar várias')}${metas && prox ? cadBtn('copiar', `Copiar as de ${anos[0]} para ${prox}`) : ''}</div>` : ''}`)
}
function prjPrazosHTML(d) {
  const p = d.pode.editar, h = prjHoje(), abertos = d.prazos.filter(x => !x.concluido_em), feitos = d.prazos.filter(x => x.concluido_em)
  const quando = x => `<span class="${prjDias(x.data, h) < 0 ? 'imt-erro' : ''}">${prjDia(x.data)}, ${prjPrazo(x.data, h)}</span>`
  const l = [...abertos.map(x => ({ data: x.data, h: `<li><span>${p ? prjLk(x.titulo, 'prazo', x.id) : `<b>${esc(x.titulo)}</b>`}<span class="imt-meta">${quando(x)}${x.todo_ano ? ' · todo ano' : ''}${x.responsavel ? ' · ' + esc(x.responsavel) : ''}</span>${x.observacao ? `<span class="imt-meta cad-texto">${esc(x.observacao)}</span>` : ''}</span>${p ? `<span class="cad-dir">${cadBtn('cumprir', 'Cumprido', ` data-v="${esc(x.id)}" aria-label="Marcar como cumprido: ${esc(x.titulo)}"`)}</span>` : ''}</li>` })),
    ...d.de_la.map(x => ({ data: x.data, h: `<li><span><b>${esc(x.titulo)}</b><span class="imt-meta">${quando(x)}</span></span></li>` }))].sort((a, b) => a.data.localeCompare(b.data))
  return imtSec('Prazos', `${l.length ? `<ul class="cad-itens">${l.map(x => x.h).join('')}</ul>` : '<p class="imt-nota imt-nota-1">Nenhum prazo em aberto.</p>'}${d.de_la.length ? '<p class="imt-nota">Os que não têm botão se mudam na tela do projeto.</p>' : ''}
    ${p ? `<div class="imt-docs">${cadBtn('prazo', `${bico('plus')} Novo prazo`)}</div>` : ''}
    ${feitos.length ? `<details class="prj-fora"><summary>${prjQtd(feitos.length, 'prazo cumprido', 'prazos cumpridos')}</summary><ul class="cad-itens">${feitos.map(x => `<li><span><b>${esc(x.titulo)}</b><span class="imt-meta">Era ${prjDia(x.data)}, cumprido em ${prjDia(x.concluido_em)}</span></span></li>`).join('')}</ul></details>` : ''}`)
}
function prjCorpo(d) {
  const p = d.pode, conta = imtDl([['Financiador', esc(d.financiador || '')], ['Instrumento', esc(d.contrato || '')], ['Processo SEI', esc(d.sei || '')], ['Valor', prjNum(d.valor)], ['Vigência', prjVigencia(d)], ['Setor', esc(d.setor || '')], ['Quem responde', esc(d.responsavel || '')], ['Como se mede', d.medida === 'tela' ? '' : PRJ_MEDIDA[d.medida]], ['Objetivo', d.objetivo ? `<span class="cad-texto">${esc(d.objetivo)}</span>` : '']])
  if (d.papel === 'resumo') return `<div class="imt-resto">${imtSec('O projeto', conta + (d.andamento ? `<div class="prj-anda imt-mt">${prjBarra(prjAndamento(d))}<span>${esc(prjAndamento(d).texto)}</span></div>` : ''))}<p class="mesa-nota prj-so">Valores, entregas, prazos e documentos aparecem para quem cuida do projeto, para o setor dele e para a chefia.</p></div>`
  const la = d.medida === 'tela' && imtSec('Andamento', `<div class="prj-anda">${prjBarra(prjAndamento(d))}<span>${esc(prjAndamento(d).texto)}</span></div><p class="imt-nota">${d.tela ? 'Os números vêm da tela do projeto, na hora. É lá que eles se mudam.' : 'Este projeto tem uma tela própria, que não está liberada para você.'}</p>`)
  const pessoas = imtSec('Equipe', `${d.pessoas.length ? `<ul class="cad-itens">${d.pessoas.map(x => `<li><span><b>${esc(x.nome)}</b><span class="imt-meta">${x.papel === 'cuida' ? 'Cuida do projeto' : 'Acompanha'}</span></span>${p.gerir ? `<span class="cad-dir">${cadBtn('tirar-pessoa', 'Tirar', ` data-v="${esc(x.id)}" aria-label="Tirar ${esc(x.nome)} da equipe"`)}</span>` : ''}</li>`).join('')}</ul>` : `<p class="imt-nota imt-nota-1">${d.responsavel ? 'Só quem responde, por enquanto.' : 'Ninguém ainda.'}</p>`}${p.gerir ? `<div class="imt-docs">${cadBtn('pessoa', `${bico('plus')} Incluir pessoa`)}</div>` : ''}`)
  const docs = imtSec('Documentos', `${d.arquivos.length ? `<ul class="cad-itens">${d.arquivos.map(a => `<li><span>${prjLk(a.nome, 'abrir-doc', a.caminho)}<span class="imt-meta">${esc(PRJ_DOC[a.tipo])} · ${imtDataHora(a.em)}${a.por ? ' · ' + esc(a.por) : ''}</span></span>${p.editar ? `<span class="cad-dir">${cadBtn('tirar-doc', 'Tirar', ` data-v="${esc(a.id)}" aria-label="Tirar o documento ${esc(a.nome)}"`)}</span>` : ''}</li>`).join('')}</ul>` : '<p class="imt-nota imt-nota-1">Nenhum documento guardado.</p>'}${p.editar ? `<div class="imt-docs">${cadBtn('doc', `${bico('upload')} Guardar documento`)}</div>` : ''}`)
  const contratos = prjContratosHTML(d)
  const mais = (d.contratos && !contratos) || d.bens || d.reunioes ? imtSec('No resto do Sigabio', `<div class="imt-docs">${d.contratos && !contratos ? cadLink(`contratos.html?projeto=${encodeURIComponent(d.id)}`, prjQtd(d.contratos, 'contrato', 'contratos')) : ''}${d.bens ? d.ve_bens ? cadLink(`patrimonio.html?projeto=${encodeURIComponent(d.id)}`, prjQtd(d.bens, 'bem no Patrimônio', 'bens no Patrimônio')) : `<span class="imt-meta">${prjQtd(d.bens, 'bem no Patrimônio', 'bens no Patrimônio')}</span>` : ''}${d.reunioes ? cadLink(`tarefas.html?ver=reunioes&projeto=${encodeURIComponent(d.nome)}`, prjQtd(d.reunioes, 'reunião', 'reuniões')) : ''}</div>`) : ''
  const hist = d.historico.length ? imtSec('Histórico', `<ol class="imt-evs">${d.historico.slice(0, 8).map(prjEvento).join('')}</ol>${d.historico.length > 8 ? `<details class="prj-fora"><summary>Ver os anteriores</summary><ol class="imt-evs">${d.historico.slice(8).map(prjEvento).join('')}</ol></details>` : ''}`) : ''
  return `<div class="imt-resto">${la || prjItensHTML(d)}${prjPrazosHTML(d)}${contratos}</div><div class="imt-lado">${imtSec('O projeto', conta + (p.editar ? `<div class="imt-docs">${cadBtn('editar', `${bico('edit')} Mudar o cadastro`)}</div>` : ''))}${pessoas}${docs}${mais}${hist}</div>`
}
// Os contratos que o projeto paga. Valor e pago só chegam de quem vê o contrato por inteiro (_ct_papel, no banco).
function prjContratosHTML(d) {
  const l = d.lista_contratos || []
  if (!l.length) return ''
  const abre = l.some(c => c.valor !== undefined), valor = l.reduce((s, c) => s + Number(c.valor || 0), 0), pago = l.reduce((s, c) => s + Number(c.pago || 0), 0), dividido = l.some(c => c.dividido), parcial = l.some(c => c.parcial)
  const linha = c => `<li><span><a class="prj-lk" href="contratos.html?item=${encodeURIComponent(c.id)}">${esc(c.objeto || c.empresa)}</a><span class="imt-meta">${esc([c.objeto && c.empresa, c.numero, c.encerrado_em ? `encerrado em ${prjDia(c.encerrado_em)}` : c.fim && `até ${prjDia(c.fim)}`].filter(Boolean).join(' · '))}</span>${c.valor === undefined ? '' : `<span class="imt-meta">${esc([c.valor == null ? 'sem valor informado' : `contrato de ${prjNum(c.valor)}`, `pago ${prjNum(c.pago)}${c.parcial ? ', incompleto' : ''}`, c.dividido && 'outro recurso também paga'].filter(Boolean).join(' · '))}</span>`}</span></li>`
  return imtSec('Contratos que ele paga', `${abre && l.length > 1 ? `<p class="imt-nota imt-nota-1">${prjQtd(l.length, 'contrato', 'contratos')}, ${prjNum(valor)} no total. Pagos ${prjNum(pago)} até hoje${parcial ? ', com pagamento que não diz quem pagou' : ''}.</p>` : ''}<ul class="cad-itens">${l.slice(0, 8).map(linha).join('')}</ul>${l.length > 8 ? `<details class="prj-fora"><summary>Ver os outros (${l.length - 8})</summary><ul class="cad-itens">${l.slice(8).map(linha).join('')}</ul></details>` : ''}
    ${abre && dividido ? '<p class="imt-nota">O valor é do contrato inteiro. O pago é só a parte deste projeto.</p>' : ''}<div class="imt-docs">${cadLink(`contratos.html?projeto=${encodeURIComponent(d.id)}`, 'Ver em Contratos')}${abre ? cadLink(`contratos.html?projeto=${encodeURIComponent(d.id)}&baixar=1`, `${bico('download')} Baixar para a prestação de contas`) : ''}</div>`)
}
const prjEvento = e => `<li class="imt-ev"><div class="imt-ev-quando">${imtDataHora(e.em)} · ${esc(e.quem)}</div><div class="imt-ev-txt">${esc(e.texto)}${e.motivo ? `. Motivo: ${esc(e.motivo)}` : ''}</div></li>`

// ── Formulários ─────────────────────────────────────────────────────
const prjSoGere = () => prjGere() ? '' : 'Só quem gere os projetos muda.'
const prjCampoPessoa = (r, mais) => ({ k: 'responsavel_id', r, t: 'escolha', vazio: 'Ninguém', ops: prjPessoas, atual: d => d.responsavel || 'Pessoa de antes', ...mais })
const PRJ_CAMPOS = [
  { k: 'nome', r: 'Nome', obr: true, largo: true, trava: d => d ? prjSoGere() : '' },
  { k: 'financiador', r: 'Financiador' }, { k: 'situacao', r: 'Situação', t: 'escolha', vazio: 'Não informada', ops: Object.entries(PRJ_SIT) },
  { k: 'medida', r: 'Como se mede', t: 'escolha', obr: true, novo: 'entregas', largo: true, ops: Object.entries(PRJ_MEDIDA), trava: d => !d ? '' : d.medida === 'tela' ? 'Este projeto se mede na tela dele.' : (d.itens || []).length ? 'Já há entregas ou metas cadastradas, por isso não muda mais.' : prjSoGere(), atual: () => 'Na tela do projeto', dica: 'Entregas: itens do plano, com prazo e valor. Metas: o que o financiador cobra e certifica a cada ano.' },
  { k: 'inicio', r: 'Início', t: 'data' }, { k: 'fim', r: 'Fim', t: 'data', confere: (v, dados) => v && dados.inicio && v < dados.inicio ? 'O fim vem depois do início.' : '' },
  prjCampoPessoa('Quem responde', { trava: d => d ? prjSoGere() : '', dica: 'Recebe os avisos de prazo no sino.' }),
  { k: 'setor_id', r: 'Setor', t: 'escolha', vazio: 'Nenhum', ops: () => (PRJ.d.setores || []).map(s => [s.id, s.sigla ? `${s.sigla}, ${s.nome}` : s.nome]), atual: d => d.setor || 'Setor de antes', trava: d => d ? prjSoGere() : '' },
  { k: 'contrato', r: 'Número do instrumento', so: 'editar', dica: 'Convênio, contrato ou termo.' }, { k: 'sei', r: 'Processo no SEI', so: 'editar' },
  { k: 'valor', r: 'Valor total (R$)', t: 'numero', passo: '0.01', min: 0, so: 'editar', confere: v => v < 0 ? 'Confira o valor.' : '' },
  { k: 'objetivo', r: 'Objetivo', t: 'area', so: 'editar', confere: v => v && v.length > 1500 ? 'O objetivo vai até 1.500 letras.' : '' },
]
async function prjNovo() {
  if (!await prjCarregarContas()) return
  cadAbrir({ T: PRJ.tela, titulo: 'Cadastrar projeto', campos: PRJ_CAMPOS, pref: 'pjn', rotulo: 'Cadastrar', certo: 'Projeto cadastrado. Agora complete a ficha.',
    gravar: async v => { const { data, error } = await prjRpc('prj_salvar', { p_codigo: null, p: v }); return { id: data, error } }, fim: async id => { await prjReler(); prjAbrir(id) } })
}
// Para atualizar, a situação vem primeiro: é o que quase sempre muda
function prjCamposItem(d, i) {
  const metas = prjMetas(d), fim = s => ['concluida', 'certificada', 'nao_atingida'].includes(s), sits = Object.entries(PRJ_ITEM[metas ? 'metas' : 'entregas']).map(([k, [r]]) => [k, r])
  const quem = [{ k: 'codigo', r: 'Número', ph: '1.2', confere: v => v && v.length > 20 ? 'O número vai até 20 letras.' : '' }, { k: 'nome', r: metas ? 'Meta' : 'Entrega', obr: true, largo: true, confere: v => v.length < 3 || v.length > 300 ? 'Escreva de 3 a 300 letras.' : '' }]
  const como = [
    { k: 'situacao', r: 'Situação', t: 'escolha', obr: true, novo: 'nao_iniciada', ops: sits }, { k: 'concluido_em', r: metas ? 'Quando' : 'Concluída em', t: 'data', se: ['situacao', fim], dica: 'Vazio vale hoje.', confere: v => v && v > prjHoje() ? 'A data não pode ser no futuro.' : '' },
    ...(metas ? [{ k: 'nota', r: 'Nota (%)', t: 'numero', passo: '0.01', min: 0, max: 100, se: ['situacao', s => ['certificada', 'nao_atingida'].includes(s)], confere: v => v != null && (v < 0 || v > 100) ? 'A nota vai de 0 a 100%.' : '' }] : []),
    { k: 'prazo', r: 'Prazo', t: 'data' }, { k: 'valor', r: 'Valor (R$)', t: 'numero', passo: '0.01', min: 0, confere: v => v < 0 ? 'Confira o valor.' : '' }, prjCampoPessoa('Responsável'), { k: 'observacao', r: 'Observação', t: 'area', linhas: 2 },
  ]
  return i ? [...como, ...quem] : [...(metas ? [{ k: 'ano', r: 'Ano', t: 'numero', passo: 1, min: 2000, max: 2100, obr: true, novo: PRJ.ano || Number(prjHoje().slice(0, 4)) }] : []), ...quem, ...como]
}
const PRJ_CAMPOS_PRAZO = () => [
  { k: 'titulo', r: 'O que precisa ser feito', obr: true, largo: true, ph: 'Enviar o relatório do ano', confere: v => v.length < 3 || v.length > 160 ? 'Escreva de 3 a 160 letras.' : '' }, { k: 'data', r: 'Até quando', t: 'data', obr: true }, prjCampoPessoa('Responsável', { dica: 'Recebe o aviso junto com quem responde pelo projeto.' }),
  { k: 'todo_ano', r: 'Repete todo ano', t: 'sim', largo: true, dica: 'Ao cumprir, o do ano seguinte já fica marcado.' }, { k: 'observacao', r: 'Observação', t: 'area', linhas: 2 },
]
function prjMotivo(d, titulo, frase, rotulo, chamada, certo) {
  cadAbrir({ T: PRJ.tela, dentro: true, titulo, rotulo, perigo: true, pref: 'pjm', certo, antes: `<p class="imt-nota imt-nota-1">${esc(frase)}</p>`, campos: [{ k: 'motivo', r: 'Por quê', obr: true, largo: true, confere: v => v.length < 5 ? 'Explique em poucas palavras.' : '' }], gravar: v => chamada(v.motivo), fim: () => prjReler(d.id) })
}
const prjTirar = (acao, id, r) => `<p class="prj-tirar">${prjLk(r, acao, id)}</p>`
function prjItem(d, i) {
  const o = prjMetas(d) ? 'meta' : 'entrega'
  cadAbrir({ T: PRJ.tela, dentro: true, d: i, titulo: i ? `Atualizar a ${o}` : `Nova ${o}`, campos: prjCamposItem(d, i), pref: 'pji', certo: `${o === 'meta' ? 'Meta' : 'Entrega'} salva.`, antes: i ? prjTirar('tirar-item', i.id, `Tirar esta ${o} da lista`) : '',
    gravar: v => { if (v.ano) PRJ.ano = v.ano; return prjRpc('prj_item_salvar', { p_id: i ? i.id : null, p_projeto: d.id, p: v, p_versao: i ? i.versao : null }) }, fim: () => prjReler(d.id) })
}
function prjColar(d) {
  const metas = prjMetas(d), campos = [...(metas ? [{ k: 'ano', r: 'Ano das metas', t: 'numero', passo: 1, min: 2000, max: 2100, obr: true, novo: PRJ.ano || Number(prjHoje().slice(0, 4)) }] : []),
    { k: 'linhas', r: metas ? 'Metas, uma por linha' : 'Entregas, uma por linha', t: 'area', linhas: 8, obr: true, ph: metas ? 'I.1 Integração de dados\nI.2 Capacitação' : '1.1 Comprar drones\n1.2 Capacitar as equipes', dica: 'Pode copiar do plano e colar aqui. O número no começo da linha é separado do nome. Linha repetida é pulada.' }]
  let n = 0
  cadAbrir({ T: PRJ.tela, dentro: true, titulo: metas ? 'Cadastrar várias metas' : 'Cadastrar várias entregas', campos, pref: 'pjc', rotulo: 'Cadastrar',
    gravar: async v => { const r = await prjRpc('prj_itens_colar', { p_projeto: d.id, p_ano: v.ano || null, p_linhas: v.linhas.split('\n') }); n = r.data; if (v.ano && !r.error) PRJ.ano = v.ano; return r.error ? r : { aviso: n ? '' : 'Nada novo: todas já estavam cadastradas.' } }, certo: metas ? 'Metas cadastradas.' : 'Entregas cadastradas.', fim: () => prjReler(d.id) })
}
function prjPrazoForm(d, p) {
  cadAbrir({ T: PRJ.tela, dentro: true, d: p, titulo: p ? 'Mudar o prazo' : 'Novo prazo', campos: PRJ_CAMPOS_PRAZO(), pref: 'pjp', certo: 'Prazo salvo. O aviso sai no sino 60, 30, 7 e 1 dia antes.', antes: p ? prjTirar('tirar-prazo', p.id, 'Tirar este prazo da lista') : '',
    gravar: v => prjRpc('prj_prazo_salvar', { p_id: p ? p.id : null, p_projeto: d.id, p: v }), fim: () => prjReler(d.id) })
}
function prjCumprir(d, p) {
  cadAbrir({ T: PRJ.tela, dentro: true, titulo: p.titulo, pref: 'pjf', rotulo: 'Marcar como cumprido', antes: p.todo_ano ? `<p class="imt-nota imt-nota-1">Repete todo ano: o próximo fica para ${prjDia(`${Number(p.data.slice(0, 4)) + 1}${p.data.slice(4)}`)}.</p>` : '',
    campos: [{ k: 'em', r: 'Cumprido em', t: 'data', obr: true, novo: prjHoje(), confere: v => v > prjHoje() ? 'A data não pode ser no futuro.' : '' }], certo: 'Prazo cumprido.',
    gravar: v => prjRpc('prj_prazo_concluir', { p_id: p.id, p_em: v.em }), fim: () => prjReler(d.id) })
}
function prjDoc(d) {
  cadAbrir({ T: PRJ.tela, dentro: true, titulo: 'Guardar documento', pref: 'pjd', rotulo: 'Guardar', certo: 'Documento guardado.', campos: [{ k: 'tipo', r: 'Que documento é', t: 'escolha', obr: true, largo: true, ops: Object.entries(PRJ_DOC) }],
    antes: `<label class="imt-rot" for="prj-arq">Arquivo</label><input class="form-control" type="file" id="prj-arq" accept="${Object.keys(PRJ_ARQUIVOS).map(x => '.' + x).join(',')}"><p class="imt-nota">PDF, Word, Excel, PowerPoint, imagem ou ZIP, até ${PRJ_MB} MB.</p>`,
    gravar: async v => {
      const f = document.getElementById('prj-arq').files[0], ext = f ? prjExt(f.name) : ''
      const erro = !f ? 'escolha o arquivo.' : !PRJ_ARQUIVOS[ext] ? 'esse tipo de arquivo não é aceito.' : f.size > PRJ_MB * 1048576 ? `o arquivo passa de ${PRJ_MB} MB.` : !f.size ? 'o arquivo está vazio.' : ''
      if (erro) return { error: erro }
      const caminho = `${d.id}/${crypto.randomUUID()}.${ext}`, { error } = await db.storage.from('projetos').upload(caminho, f, { contentType: PRJ_ARQUIVOS[ext], upsert: false })
      return error ? { error: 'o arquivo não foi enviado. Confira a internet e tente de novo.' } : prjRpc('prj_arquivo_guardar', { p_projeto: d.id, p_caminho: caminho, p_nome: f.name, p_tipo: v.tipo })
    }, fim: () => prjReler(d.id) })
}
async function prjAbrirDoc(caminho, b) {
  const volta = btnEspera(b), aba = window.open('', '_blank')   // antes do await: depois dele o navegador bloqueia a aba nova
  const { data, error } = await db.storage.from('projetos').createSignedUrl(caminho, 300)
  volta()
  if (error || !data) { if (aba) aba.close(); toast('O arquivo não abriu. Tente de novo.', 'error'); return }
  if (aba) { aba.opener = null; aba.location.replace(data.signedUrl) } else location.assign(data.signedUrl)
}
const prjEquipe = (d, muda) => { const l = muda(d.pessoas.map(x => [x.id, x.papel])), de = p => l.filter(x => x[1] === p).map(x => x[0]); return prjRpc('prj_pessoas_salvar', { p_codigo: d.id, p_cuida: de('cuida'), p_acompanha: de('acompanha') }) }
function prjPessoa(d) {
  const ja = d.pessoas.map(x => x.id)
  cadAbrir({ T: PRJ.tela, dentro: true, titulo: 'Incluir pessoa', pref: 'pjq', rotulo: 'Incluir', certo: 'Pessoa incluída. Ela foi avisada no sino.',
    campos: [{ k: 'pessoa', r: 'Pessoa', t: 'escolha', obr: true, ops: () => prjPessoas().filter(([id]) => !ja.includes(id)) }, { k: 'papel', r: 'O que faz', t: 'escolha', obr: true, novo: 'cuida', ops: [['cuida', 'Cuida: muda entregas, prazos e documentos'], ['acompanha', 'Acompanha: só lê']] }],
    gravar: v => prjEquipe(d, l => [...l, [v.pessoa, v.papel]]), fim: () => prjReler(d.id) })
}

async function prjAcao(nome, d, b) {
  const v = b.dataset.v, item = id => d.itens.find(i => i.id === id), prazo = id => d.prazos.find(p => p.id === id)
  if (nome === 'tela') { location.href = `${d.tela}.html`; return }
  if (nome === 'abrir-doc') { prjAbrirDoc(v, b); return }
  if (nome === 'ano') { PRJ.ano = Number(v); PRJ.tela.abrir(d.id, { manter: true }); return }
  if (['editar', 'item', 'novo-item', 'prazo', 'pessoa'].includes(nome) && !await prjCarregarContas()) return
  const A = {
    editar: () => cadAbrir({ T: PRJ.tela, d: d, titulo: 'Mudar o cadastro', campos: PRJ_CAMPOS, pref: 'pje', gravar: x => prjRpc('prj_salvar', { p_codigo: d.id, p: x, p_versao: d.versao }), fim: () => prjReler(d.id) }),
    item: () => prjItem(d, item(v || d.proximo.id)), 'novo-item': () => prjItem(d), colar: () => prjColar(d),
    copiar: async () => { const de = prjAnos(d)[0]; if (await imtGravar(b, () => prjRpc('prj_metas_copiar', { p_projeto: d.id, p_de: de, p_para: de + 1 }), `Metas de ${de + 1} criadas. Confira os prazos.`)) { PRJ.ano = de + 1; prjReler(d.id) } },
    prazo: () => prjPrazoForm(d, v && prazo(v)), cumprir: () => prjCumprir(d, prazo(v || d.proximo.id)),
    'tirar-item': () => prjMotivo(d, 'Tirar da lista', `${item(v).nome}. Sai da conta do andamento e continua no histórico.`, 'Tirar', m => prjRpc('prj_item_tirar', { p_id: v, p_motivo: m }), 'Saiu da lista.'),
    'tirar-prazo': () => prjMotivo(d, 'Tirar o prazo', `${prazo(v).titulo}. Não avisa mais.`, 'Tirar', m => prjRpc('prj_prazo_tirar', { p_id: v, p_motivo: m }), 'Prazo tirado.'),
    doc: () => prjDoc(d), 'tirar-doc': () => prjMotivo(d, 'Tirar o documento', `${d.arquivos.find(a => a.id === v).nome}. Ninguém mais abre por aqui.`, 'Tirar', m => prjRpc('prj_arquivo_tirar', { p_id: v, p_motivo: m }), 'Documento tirado.'),
    pessoa: () => prjPessoa(d),
    'tirar-pessoa': async () => { const x = d.pessoas.find(y => y.id === v); if (await sigucConfirmar({ titulo: `Tirar ${x.nome} da equipe?`, texto: 'A pessoa deixa de ver os valores, os prazos e os documentos do projeto, a não ser que seja do setor dele ou da chefia.', ok: 'Tirar', perigo: true }) && await imtGravar(b, () => prjEquipe(d, l => l.filter(y => y[0] !== v)), 'Pessoa tirada da equipe.')) prjReler(d.id) },
  }
  if (A[nome]) A[nome]()
}
