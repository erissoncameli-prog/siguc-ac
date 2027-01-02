// Quadro de pessoal: trazer a lista de uma planilha (com o vínculo) e enviar várias fotos de uma vez. Prefixo srv.
// Tudo por função do banco (migration 481); as regras são de lá, aqui só se confere antes, para a pessoa ver o que vai acontecer.

// ── Regras puras ────────────────────────────────────────────────────
const _srvChave = t => imtNorm(t).replace(/\s+/g, ' ').trim()
const _srvLimpa = t => imtNorm(t).replace(/[^a-z0-9]+/g, ' ').trim()
const _srvMiudas = ['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'a', 'o', 'para', 'com']
const _srvSiglas = ['ti', 'rh', 'uc', 'ucs', 'sig', 'dima', 'daf', 'ceo']
// "MARIA DA SILVA" → "Maria da Silva". Nome já escrito com maiúsculas e minúsculas fica como veio.
function srvNome(t) {
  const s = String(t ?? '').replace(/\s+/g, ' ').trim()
  if (s !== s.toUpperCase() && s !== s.toLowerCase()) return s
  return s.toLowerCase().split(' ').map((p, i) => i && _srvMiudas.includes(p) ? p : _srvSiglas.includes(p) ? p.toUpperCase() : p.replace(/(^|[-'’(/])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())).join(' ')
}

// O título da coluna diz o que ela é. A ordem importa: "Cargo de chefia" é chefia, "Nome da empresa" é empresa.
const SRV_COLUNAS = [
  ['cpf', /^cpf|\bcpf\b/], ['matricula', /matricula/], ['vinculo', /vinculo|regime/], ['empresa', /empresa|contratada/], ['contrato', /contrato/], ['posto', /posto/],
  ['orgao', /orgao|cedente/], ['instituicao', /instituicao|faculdade|escola/], ['processo', /processo seletivo|edital/], ['simbolo', /simbolo/], ['ato', /ato de|nomeacao|decreto/],
  ['chefia', /chefia|chefe/], ['prazo', /prazo|termino|^fim|vencimento|ate quando/], ['desde', /desde|admissao|entrada|inicio|ingresso|exercicio/],
  ['cargo', /cargo (efetivo|do concurso|em comissao)/], ['setor', /setor|lota(ç|c)|unidade|divisao|departamento|local de trabalho/],
  ['nome', /^nome|^servidor|^colaborador|^funcionari|^pessoa/], ['funcao', /^func|ocupac|atividade/], ['cargo', /cargo|func/],
]
function srvTitulos(linha) {
  const r = {}
  linha.forEach((c, i) => { const t = _srvLimpa(c), k = t && t.length < 40 && SRV_COLUNAS.find(([k, x]) => r[k] === undefined && x.test(t)); if (k) r[k[0]] = i })
  // só uma coluna de cargo: é ela que aparece no organograma, como função
  if (r.funcao === undefined && r.cargo !== undefined) r.funcao = r.cargo
  return r.nome !== undefined && r.setor !== undefined ? r : null
}
// O que está escrito na coluna Vínculo → o tipo do cadastro. Não reconheceu: null, e a pessoa entra sem o vínculo.
const SRV_VINCULOS = [['comissionado', /comiss/], ['terceirizado', /terceir/], ['cedido', /cedid|disposicao|requisit/], ['temporario', /temporari|seletivo|provisori/], ['estagiario', /estagi/], ['bolsista', /bolsi|consult/], ['efetivo', /efetiv|estatut|concurs|quadro permanente/], ['outro', /volunt|outro/]]
const srvVinculo = t => { const x = _srvLimpa(t), a = x && SRV_VINCULOS.find(([, r]) => r.test(x)); return a ? a[0] : null }
// Data do Excel, dd/mm/aaaa ou aaaa-mm-dd → aaaa-mm-dd
function srvData(v) {
  if (v instanceof Date) return isNaN(v) ? '' : v.toISOString().slice(0, 10)
  const t = String(v ?? '').trim(), m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t), iso = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : t.slice(0, 10), d = new Date(iso + 'T00:00:00Z')
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !isNaN(d) && d.toISOString().slice(0, 10) === iso ? iso : ''
}
const _srvSim = v => /^(s|sim|x|1|true|verdadeiro|chefe|chefia|titular)$/.test(_srvLimpa(v))
// abas: [[linhas]] (cada linha, uma lista de células). Usa a primeira aba que tem título de nome e de setor.
function srvLer(abas) {
  for (const linhas of abas) {
    const i = linhas.slice(0, 25).findIndex(l => srvTitulos(l))
    if (i < 0) continue
    const t = srvTitulos(linhas[i]), v = (l, k) => t[k] === undefined || l[t[k]] instanceof Date ? '' : String(l[t[k]] ?? '').replace(/\s+/g, ' ').trim()
    const pessoas = linhas.slice(i + 1).map((l, n) => {
      const cpf = v(l, 'cpf').replace(/\D/g, '')
      return { linha: i + n + 2, nome: srvNome(v(l, 'nome')), funcao: srvNome(v(l, 'funcao')), setor: v(l, 'setor'), chefia: _srvSim(v(l, 'chefia')), cpf: cpf.length > 7 ? cpf.padStart(11, '0') : cpf,   // o Excel come os zeros da frente
        vinculo: v(l, 'vinculo'), contrato: v(l, 'contrato'), empresa: v(l, 'empresa'), posto: v(l, 'posto'), desde: t.desde === undefined ? '' : srvData(l[t.desde]), prazo: t.prazo === undefined ? '' : srvData(l[t.prazo]),
        dados: Object.fromEntries([['cargo', srvNome(v(l, 'cargo'))], ...['matricula', 'simbolo', 'ato', 'orgao', 'instituicao', 'processo'].map(k => [k, v(l, k)])].filter(x => x[1])) }
    })
    return { pessoas: pessoas.filter(p => p.nome.length > 2), temFuncao: t.funcao !== undefined, temChefia: t.chefia !== undefined }
  }
  return null
}
// Texto CSV → linhas. Aceita ; ou , ou tabulação, aspas e quebra de linha dentro das aspas.
function srvCsv(texto) {
  const s = texto.replace(/^\uFEFF/, ''), l1 = s.split(/\r?\n/)[0] || '', sep = [';', '\t', ','].sort((a, b) => l1.split(b).length - l1.split(a).length)[0], linhas = [[]]
  let c = '', aspas = false
  for (let i = 0; i < s.length; i++) {
    const x = s[i]
    if (aspas) { if (x !== '"') c += x; else if (s[i + 1] === '"') { c += x; i++ } else aspas = false }
    else if (x === '"' && !c) aspas = true
    else if (x === sep) { linhas[linhas.length - 1].push(c); c = '' }
    else if (x === '\n') { linhas[linhas.length - 1].push(c.replace(/\r$/, '')); c = ''; linhas.push([]) }
    else c += x
  }
  linhas[linhas.length - 1].push(c)
  return linhas.filter(l => l.some(x => x.trim()))
}
// Sigla, nome ou nome antigo, sozinhos ou juntos ("DAF - Diretoria de…"). Na dúvida, não adivinha: devolve null e a tela pergunta.
function srvSetor(texto, setores) {
  const vale = setores.filter(s => s.ativo && s.tipo !== 'colegiado'), partes = [texto, ...String(texto).split(/\s[-–—]\s|[/()|]/)].map(_srvLimpa).filter(Boolean)
  for (const de of [s => [s.sigla, s.nome], s => s.anteriores || []]) for (const p of partes) {
    const l = vale.filter(s => de(s).some(x => _srvLimpa(x) === p))
    if (l.length === 1) return l[0].id
  }
  return null
}
// O posto do contrato, pelo número do contrato (ou pela empresa) e pelo nome do posto. Na dúvida, null: a pessoa entra sem o posto e fica cobrada na lista.
function srvPosto(p, contratos) {
  const num = t => _srvLimpa(t).replace(/^(contrato|n|no|numero)\s+/, ''), k = num(p.contrato), e = _srvLimpa(p.empresa), q = _srvLimpa(p.posto)
  const c = contratos.filter(x => (k || e) && (!k || num(x.numero) === k) && (!e || _srvLimpa(x.empresa).includes(e) || e.includes(_srvLimpa(x.empresa)))), l = c.length === 1 ? c[0].postos.filter(x => x.ativo) : []
  const um = q ? l.filter(x => _srvLimpa(x.nome) === q) : l
  return um.length === 1 ? um[0].id : null
}
// O que vai acontecer com cada linha. quadro: [{ id, nome, funcao, unidade_id, chefia, conta_ativa, ativo, tipo, tem_cpf }]; tipos: o que cada vínculo pede; contratos: os do cadastro;
// chefias: { setor: nome de quem já chefia com conta }; mapa: o que a pessoa respondeu para os setores não reconhecidos.
const SRV_VAI = {
  sem_setor: ['Falta dizer o setor', 'erro'], repetida: ['Repetida na planilha: fica fora', 'neutro'],
  novo: ['Entra', 'feito'], muda: ['Atualiza', 'info'], conta: ['Tem conta, e nada a acrescentar', 'neutro'], igual: ['Já está assim', 'neutro'],
}
function srvConferir(pessoas, { setores, quadro, tipos = [], contratos = [], chefias = {} }, mapa = {}, temFuncao = true, temChefia = true) {
  const vistas = new Set(), chefe = {}, sigla = id => (setores.find(s => s.id === id) || {}).sigla || '—', cpfs = new Set()
  const porNome = new Map(); quadro.filter(s => s.ativo).forEach(s => { const k = _srvChave(s.nome); porNome.set(k, [...(porNome.get(k) || []), s]) })
  // vínculo e CPF: o que entra e o que fica de fora, dito na tela
  const mais = (p, s) => {
    const nota = [], r = {}, tipo = srvVinculo(p.vinculo), t = tipos.find(x => x.codigo === tipo), novo = !(s && s.tipo)
    if (p.cpf) { if (!pesCpfOk(p.cpf)) nota.push('o CPF não confere: entra sem ele'); else if (cpfs.has(p.cpf)) nota.push('CPF repetido na planilha: entra sem ele'); else { cpfs.add(p.cpf); if (!(s && s.tem_cpf)) r.cpf = p.cpf } }
    if (p.vinculo && !t) nota.push(`não reconheci o vínculo "${p.vinculo}": entra sem ele`)
    else if (t && s && s.tipo && s.tipo !== tipo) nota.push('tem outro vínculo no cadastro: mude pela ficha')
    else if (t) {
      const dados = Object.fromEntries(Object.entries(p.dados).filter(([k]) => t.campos.some(c => c.k === k))), posto = tipo === 'terceirizado' ? srvPosto(p, contratos) : null, obr = t.campos.filter(c => c.obr && !dados[c.k])
      if (tipo === 'outro') dados.qual = p.vinculo
      if (obr.length && tipo !== 'outro' && novo) nota.push(`falta ${obr.map(c => c.r.toLowerCase()).join(' e ')}: entra sem o vínculo`)
      else {
        if (tipo === 'terceirizado' && !posto) nota.push('não achei o posto no cadastro de contratos: fica para completar')
        if (novo || posto || p.desde || p.prazo || Object.keys(dados).length) r.vinculo = { tipo, desde: p.desde || null, previsto_ate: t.prazo && p.prazo ? p.prazo : null, posto_id: posto, dados }
      }
    }
    return { r, nota, tem: [r.vinculo ? (novo ? t.nome.toLowerCase() : 'completa o vínculo') : '', r.cpf ? 'CPF' : ''].filter(Boolean) }
  }
  return pessoas.map(p => {
    const k = _srvChave(p.nome), setor = srvSetor(p.setor, setores) || mapa[_srvLimpa(p.setor)] || null, r = { linha: p.linha, nome: p.nome, funcao: p.funcao, setor: p.setor, chefia: p.chefia, unidade_id: setor }, iguais = porNome.get(k) || []
    // quem tem conta: nome, função, setor e chefia vêm dela; daqui só entram o vínculo e o CPF
    const conta = iguais.filter(s => s.conta_ativa).length === 1 && iguais.find(s => s.conta_ativa && (iguais.length === 1 || (s.setores || []).includes(setor)))
    if (conta) {
      if (vistas.has('conta' + conta.id)) return { ...r, vai: 'repetida' }
      vistas.add('conta' + conta.id)
      const m = mais(p, conta), base = { ...r, id: conta.id, conta: true, funcao: conta.funcao, chefia: false, unidade_id: (conta.setores || [])[0] || setor, ...m.r }
      return { ...base, vai: m.tem.length ? 'muda' : 'conta', nota: [...(m.tem.length ? ['tem conta: ' + m.tem.join(', ')] : []), ...m.nota].join('; ') }
    }
    if (vistas.has(k + setor)) return { ...r, vai: 'repetida' }
    if (!setor) return { ...r, vai: 'sem_setor' }
    vistas.add(k + setor)
    const s = iguais.find(x => !x.conta_ativa && x.unidade_id === setor) || (iguais.length === 1 && !iguais[0].conta_ativa ? iguais[0] : null)
    if (s) r.id = s.id
    if (!temFuncao || (s && !p.funcao)) r.funcao = s ? s.funcao : ''
    if (!temChefia) r.chefia = !!(s && s.chefia && s.unidade_id === setor)
    const outra = chefias[setor] || (quadro.find(x => x.ativo && x.chefia && x.unidade_id === setor && x.id !== r.id && !pessoas.some(q => temChefia && !q.chefia && _srvChave(q.nome) === _srvChave(x.nome))) || {}).nome || chefe[setor]
    // um setor, uma chefia: a pessoa entra, sem a marca
    const semMarca = r.chefia && outra ? `sem a chefia: já é ${outra}` : ''
    if (semMarca) r.chefia = false
    if (r.chefia) chefe[setor] = p.nome
    const m = mais(p, s)
    Object.assign(r, m.r)
    if (!s) return { ...r, vai: 'novo', nota: [m.tem.join(', '), semMarca, ...m.nota].filter(Boolean).join('; ') }
    const nota = [s.unidade_id !== setor ? `sai de ${sigla(s.unidade_id)}` : '', (s.funcao || '') !== (r.funcao || '') ? 'função' : '', s.chefia !== r.chefia ? (r.chefia ? 'passa a chefiar' : 'deixa de chefiar') : '', s.nome !== p.nome ? 'nome' : '', ...m.tem].filter(Boolean).join(', ')
    return { ...r, vai: nota ? 'muda' : 'igual', nota: [nota, semMarca, ...m.nota].filter(Boolean).join('; ') }
  })
}
// Arquivo "Maria Silva - DAF.jpg" → a pessoa. Exige dois nomes iguais, com o primeiro, e uma pessoa só: foto trocada é pior que foto sem dono.
const _srvFora = ['foto', 'fotos', 'img', 'image', 'imagem', 'sema', 'perfil', 'copia', 'cópia', 'whatsapp', 'at', 'pm', 'am', 'jpg', 'jpeg', 'png', ..._srvMiudas]
const _srvPalavras = t => _srvLimpa(t).split(' ').filter(p => /^[a-z]{2,}$/.test(p) && !_srvFora.includes(p))
function srvFotoDe(arquivo, gente) {
  const a = _srvPalavras(arquivo.replace(/\.[^.]+$/, ''))
  const l = gente.map(g => { const n = _srvPalavras(g.nome); return { g, n: a.includes(n[0]) ? n.filter(x => a.includes(x)).length : 0 } }).filter(x => x.n > 1).sort((x, y) => y.n - x.n)
  return l.length && (l.length === 1 || l[0].n > l[1].n) ? l[0].g : null
}

// ── Foto de quem não tem conta ──────────────────────────────────────
const srvAutorizou = () => sigucConfirmar({ titulo: 'A pessoa autorizou?', texto: 'A foto aparece no organograma para quem usa o Sigabio. Ela é opcional: envie só com a autorização da pessoa.', ok: 'Autorizou, enviar' })
async function srvApagarArquivo(url) {
  if ((await fotoApagar(url)).error) toast('A foto saiu do organograma, mas o arquivo antigo não foi apagado. Avise quem cuida do sistema.', 'warning')
}
async function srvEnviarFoto(s, p) {
  let antes = null
  const r = await fotoGuardar('servidores', `${s.id}/${Date.now()}`, p, async url => { const x = await pesRpc('servidor_foto', { p_id: s.id, p_url: url, p_autorizou: true }); antes = x.data; return x })
  if (!r.error) await srvApagarArquivo(antes)
  return r
}

// ── Planilha ────────────────────────────────────────────────────────
async function srvAbasDoArquivo(arq) {
  const dados = await arq.arrayBuffer()
  if (!/\.xlsx$/i.test(arq.name)) {
    let t = new TextDecoder('utf-8').decode(dados)
    if (t.includes('\uFFFD')) t = new TextDecoder('windows-1252').decode(dados)   // CSV salvo pelo Excel antigo
    return [srvCsv(t)]
  }
  await arqLibs('xlsx')
  const wb = new ExcelJS.Workbook(), cel = v => v == null ? '' : typeof v !== 'object' || v instanceof Date ? v : v.richText ? v.richText.map(t => t.text).join('') : 'result' in v ? cel(v.result) : 'text' in v ? cel(v.text) : ''
  await wb.xlsx.load(dados)
  return wb.worksheets.map(ws => { const l = []; ws.eachRow(r => l.push(Array.from(r.values).slice(1).map(cel))); return l })
}
async function srvModelo(botao) {
  const volta = btnEspera(botao)
  try {
    await arqLibs('xlsx')
    const wb = new ExcelJS.Workbook()
    arqAba(wb, 'Pessoas', [['Nome', 34], ['CPF', 18], ['Função', 24], ['Setor', 12], ['Chefia', 10], ['Vínculo', 18], ['Cargo efetivo', 24], ['Matrícula', 14], ['Símbolo', 12], ['Desde', 14], ['Prazo', 14], ['Empresa', 24], ['Contrato', 14], ['Posto', 22], ['Órgão de origem', 20], ['Instituição de ensino', 22]],
      [['Exemplo da Silva', '', 'Engenheira florestal', 'DEUC', '', 'Efetivo', 'Engenheira', '000-0', '', '02/01/2020', '', '', '', '', '', ''], ['Outro Exemplo', '', 'Copeira', 'DAF', '', 'Terceirizado', '', '', '', '01/03/2026', '', 'Empresa Exemplo', '10/2026', 'Copeira', '', ''], ['Terceiro Exemplo', '', 'Apoio', 'DAF', 'sim', 'Comissionado', '', '', 'X-1', '05/01/2026', '', '', '', '', '', '']])
    arqAba(wb, 'Siglas dos setores', [['Sigla', 18], ['Setor', 70]], PES.q.setores.filter(s => s.ativo && s.tipo !== 'colegiado').sort((a, b) => a.sigla.localeCompare(b.sigla, 'pt-BR')).map(s => [s.sigla, s.nome]))
    arqAba(wb, 'Vínculos aceitos', [['Vínculo', 28], ['O que preencher', 80]], PES.q.tipos.map(t => [t.nome, [t.codigo === 'terceirizado' ? 'Empresa, Contrato e Posto' : t.campos.map(c => c.r).join(', '), t.prazo].filter(Boolean).join(', ')]))
    arqBaixar(await wb.xlsx.writeBuffer(), 'sigabio-modelo-pessoal.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  } catch (e) { toast('O modelo não foi montado: ' + e.message, 'error') } finally { volta() }
}
function srvContexto() {
  const chefias = {}
  PES.q.pessoas.filter(p => p.ativo && p.conta_ativa).forEach(p => p.chefias.forEach(id => { chefias[id] = p.nome }))
  return { setores: PES.q.setores, quadro: PES.q.pessoas, tipos: PES.q.tipos, contratos: PES.contratos, chefias }
}
function srvPlanilha() {
  let lido = null, linhas = []
  const mapa = {}, ctx = srvContexto()
  const j = imtJanela('Trazer planilha do pessoal', `<p class="imt-nota imt-nota-1">Excel (.xlsx) ou CSV, com uma pessoa por linha e os títulos <b>Nome</b> e <b>Setor</b>. Também leio CPF, função, chefia, vínculo, cargo, matrícula, símbolo, datas, empresa, contrato e posto. Telefone, endereço e salário não são lidos. Cadastre antes os contratos, para os terceirizados já entrarem no posto.</p>
    <div class="srv-arq"><label class="btn btn-secondary" for="srv-arq">${bico('upload')} Escolher o arquivo</label><input type="file" id="srv-arq" class="srv-esconde" accept=".xlsx,.csv,.txt"><button type="button" class="btn btn-secondary" id="srv-modelo">${bico('download')} Baixar um modelo</button></div>
    <div id="srv-previa" role="status"></div>`, 'Gravar', 960, { soConsulta: true })
  const cx = j.el.querySelector('#srv-previa')
  j.ok.disabled = true
  const vale = () => linhas.filter(l => ['novo', 'muda'].includes(l.vai))
  const desenhar = () => {
    linhas = srvConferir(lido.pessoas, ctx, mapa, lido.temFuncao, lido.temChefia)
    const n = v => linhas.filter(l => l.vai === v).length, ordem = Object.keys(SRV_VAI), faltam = new Map()
    linhas.forEach(l => { if (!l.conta && !srvSetor(l.setor, ctx.setores)) faltam.set(_srvLimpa(l.setor), l.setor) })
    const quantas = k => lido.pessoas.filter(p => _srvLimpa(p.setor) === k).length, ops = pesOpSetores()
    cx.innerHTML = `<p class="srv-resumo">${[`<b>${imtQtd(n('novo'), 'pessoa nova', 'pessoas novas')}</b>`, n('muda') && imtQtd(n('muda'), 'muda', 'mudam'), n('igual') && imtQtd(n('igual'), 'já está assim', 'já estão assim'), n('conta') + n('repetida') && imtQtd(n('conta') + n('repetida'), 'fica fora', 'ficam fora'), n('sem_setor') && `<span class="imt-erro">${imtQtd(n('sem_setor'), 'pessoa sem setor', 'pessoas sem setor')}</span>`].filter(Boolean).join(' · ')}</p>
      ${faltam.size ? `<fieldset class="srv-faltam"><legend>Não reconheci ${faltam.size === 1 ? 'este setor' : 'estes setores'}. Diga qual é:</legend>${[...faltam].map(([k, t], i) => `<div><label for="srv-de-${i}"><b>${esc(t || 'Sem setor escrito')}</b> <small>${imtQtd(quantas(k), 'pessoa', 'pessoas')}</small></label><select class="form-control" id="srv-de-${i}" data-srv-de="${esc(k)}"><option value="">Não gravar estas pessoas</option>${ops.map(([v, r]) => `<option value="${esc(v)}"${mapa[k] === v ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select></div>`).join('')}</fieldset>` : ''}
      <div class="table-wrap srv-tab"><table><thead><tr><th>Nome</th><th>Função</th><th>Setor</th><th>O que acontece</th></tr></thead><tbody>${[...linhas].sort((a, b) => ordem.indexOf(a.vai) - ordem.indexOf(b.vai) || a.linha - b.linha).map(l =>
        `<tr><td>${esc(l.nome)}${l.chefia ? ' <small>chefia</small>' : ''}</td><td>${esc(l.funcao || '—')}</td><td>${esc(l.unidade_id ? (pesSetor(l.unidade_id) || {}).sigla || '—' : l.setor || '—')}</td><td><span class="imt-${SRV_VAI[l.vai][1]}">${SRV_VAI[l.vai][0]}</span>${l.nota ? `<small>${esc(l.nota)}</small>` : ''}</td></tr>`).join('')}</tbody></table></div>`
    const g = vale().length
    j.ok.disabled = !g; j.ok.textContent = g ? `Gravar ${imtQtd(g, 'pessoa', 'pessoas')}` : 'Gravar'
  }
  j.el.querySelector('#srv-modelo').addEventListener('click', ev => srvModelo(ev.currentTarget))
  cx.addEventListener('change', ev => { const k = ev.target.dataset.srvDe; if (k === undefined) return; mapa[k] = ev.target.value; const id = ev.target.id; desenhar(); const f = document.getElementById(id); if (f) f.focus() })
  j.el.querySelector('#srv-arq').addEventListener('change', async ev => {
    const arq = ev.target.files[0]
    if (!arq) return
    j.ok.disabled = true; cx.innerHTML = skeletonBlocoHTML(5)
    try {
      if (/\.xls$/i.test(arq.name)) throw new Error('Este é o formato antigo do Excel. Abra e salve como .xlsx ou CSV.')
      lido = srvLer(await srvAbasDoArquivo(arq))
      if (!lido) throw new Error('Não achei os títulos Nome e Setor. Confira a planilha ou use o modelo.')
      if (!lido.pessoas.length) throw new Error('Achei os títulos, mas nenhuma pessoa embaixo deles.')
      if (lido.pessoas.length > 1000) throw new Error('São mais de 1.000 linhas. Divida a planilha.')
      desenhar()
    } catch (e) { cx.innerHTML = `<p class="alert alert-danger">${esc(e.message || 'O arquivo não abriu.')}</p>` }
    ev.target.value = ''
  })
  j.ok.addEventListener('click', async () => {
    const l = vale().map(({ id, nome, funcao, unidade_id, chefia, cpf, vinculo, conta }) => ({ ...(id ? { id } : {}), nome, ...(conta ? {} : { funcao, unidade_id, chefia }), ...(cpf ? { cpf } : {}), ...(vinculo ? { vinculo } : {}) }))
    if (!(await imtGravar(j.ok, () => pesRpc('pessoal_importar', { p_linhas: l }), `Pronto: ${imtQtd(l.length, 'pessoa gravada', 'pessoas gravadas')}.`))) return
    j.fechar(); pesCarregar()
  })
}

// ── Várias fotos ────────────────────────────────────────────────────
// Serve também para quem tem conta e ainda não pôs foto: vai para o perfil da pessoa, como em Usuários.
// A foto de quem tem conta só o Super Admin troca.
function srvGente() {
  return PES.q.pessoas.filter(p => p.ativo && (!p.conta_ativa || PES.q.admin)).map(p => ({ v: p.id, id: p.conta_ativa ? p.usuario_id : p.id, conta: p.conta_ativa, nome: p.nome, sigla: pesSiglas(p), foto: p.foto })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}
function srvFotos() {
  const gente = srvGente(), fotos = []
  const j = imtJanela('Várias fotos de uma vez', `<p class="imt-nota imt-nota-1">Dê a cada arquivo o nome da pessoa (<b>Maria Silva.jpg</b>) e eu ligo sozinho. Quando não tiver certeza, eu pergunto.</p>
    <div class="srv-arq"><label class="btn btn-secondary" for="srv-fotos">${bico('camera')} Escolher as fotos</label><input type="file" id="srv-fotos" class="srv-esconde" accept="image/*" multiple></div>
    <p class="srv-resumo" id="srv-f-resumo" role="status"></p><div class="srv-fotos" id="srv-f-lista"></div>
    <label class="imt-check srv-ok" hidden><input type="checkbox" id="srv-f-ok"> <span>Todas as pessoas destas fotos autorizaram o uso no organograma.</span></label>`, 'Enviar', 760)
  const q = s => j.el.querySelector(s), pessoa = f => gente.find(g => g.v === f.de), prontas = () => fotos.filter(f => f.de && !f.foi)
  const repetida = f => f.de && fotos.some(x => x !== f && x.de === f.de && !x.foi)
  const conta = () => {
    const l = prontas(), rep = l.some(repetida), falta = fotos.filter(f => !f.de && !f.erro && !f.foi).length
    q('#srv-f-resumo').textContent = fotos.length ? [imtQtd(l.length, 'foto pronta', 'fotos prontas'), falta ? `${falta} sem pessoa: ${falta === 1 ? 'não vai' : 'não vão'}` : '', rep ? 'há duas fotos para a mesma pessoa' : ''].filter(Boolean).join(' · ') : ''
    q('.srv-ok').hidden = !fotos.length
    j.ok.disabled = !l.length || rep || !q('#srv-f-ok').checked; j.ok.textContent = l.length ? `Enviar ${imtQtd(l.length, 'foto', 'fotos')}` : 'Enviar'
    fotos.forEach((f, i) => { const e = q(`[data-srv-foto="${i}"]`), p = pessoa(f); if (!e) return
      e.className = f.foi ? 'foi' : ''
      e.querySelector('p').textContent = f.erro || (f.foi ? 'Enviada' : repetida(f) ? 'Esta pessoa já está em outra foto' : p && p.foto ? 'Troca a foto que já existe' : f.de && f.achei === f.de ? 'Reconheci pelo nome do arquivo' : f.de ? '' : f.tinha ? `${f.tinha} já tem foto. Escolha o nome para trocar.` : 'De quem é esta foto?')
      e.querySelector('p').classList.toggle('imt-erro', !!f.erro || !!repetida(f)); if (f.foi) e.querySelectorAll('select, button').forEach(x => { x.disabled = true }) })
  }
  const desenhar = () => { q('#srv-f-lista').innerHTML = fotos.map((f, i) => `<div data-srv-foto="${i}">${f.url ? `<img src="${f.url}" alt="">` : '<span class="srv-sem"></span>'}<div><small>${esc(f.nome)}</small><select class="form-control" aria-label="Pessoa da foto ${esc(f.nome)}"${f.pacote ? '' : ' disabled'}><option value="">Ninguém: não enviar</option>${gente.map(g => `<option value="${esc(g.v)}"${g.v === f.de ? ' selected' : ''}>${esc(g.nome)} (${esc(g.sigla)})${g.foto ? ' · já tem foto' : ''}</option>`).join('')}</select><p></p>${f.pacote ? `<button type="button" class="btn btn-sm btn-secondary" data-srv-ajustar="${i}" aria-label="Ajustar a posição da foto ${esc(f.nome)}">Ajustar posição</button>` : ''}</div></div>`).join(''); conta() }
  const enquadrar = (f, p) => { f.pacote = p; if (f.url) URL.revokeObjectURL(f.url); f.url = URL.createObjectURL(p.foto) }
  j.ok.disabled = true
  q('#srv-fotos').addEventListener('change', async ev => {
    const novos = [...ev.target.files]
    ev.target.value = ''
    q('#srv-f-resumo').textContent = 'Abrindo as fotos…'
    for (const arq of novos.slice(0, 200 - fotos.length)) {
      const lida = await fotoDeArquivo(arq), leu = !lida.erro, g = leu && srvFotoDe(arq.name, gente)
      // quem já tem foto não é trocado sozinho: a pessoa pode ter escolhido a dela
      const de = g && !g.foto ? g.v : ''
      const f = { nome: arq.name, pacote: null, url: '', de, achei: de, tinha: g && g.foto ? g.nome : '', erro: lida.erro || '' }
      if (leu) enquadrar(f, await fotoPacote(lida))
      fotos.push(f)
    }
    desenhar()
  })
  q('#srv-f-lista').addEventListener('change', ev => { const f = fotos[ev.target.closest('[data-srv-foto]').dataset.srvFoto]; f.de = ev.target.value; f.erro = ''; conta() })
  q('#srv-f-lista').addEventListener('click', async ev => {
    const b = ev.target.closest('[data-srv-ajustar]'), i = b && b.dataset.srvAjustar, f = b && fotos[i]
    if (!f || f.foi) return
    const p = await fotoAjustar(await fotoDePacote(f.pacote), { nome: (pessoa(f) || {}).nome })
    if (!p) return
    enquadrar(f, p)
    q(`[data-srv-foto="${i}"] img`).src = f.url
  })
  q('#srv-f-ok').addEventListener('change', conta)
  j.ok.addEventListener('click', async () => {
    const l = prontas(), volta = btnEspera(j.ok)
    let feitas = 0
    const fila = [...l], um = async () => { for (let f; (f = fila.shift());) {
      const p = pessoa(f), r = await Promise.resolve(p.conta ? cadFotoDaConta(p.id, f.pacote, p.foto) : srvEnviarFoto(p, f.pacote)).catch(e => ({ error: e }))
      if (r.error) f.erro = 'Não foi: ' + (r.error.message || r.error); else { f.foi = true; f.erro = ''; feitas++ }
      q('#srv-f-resumo').textContent = `Enviando: ${feitas} de ${l.length}`
    } }
    await Promise.all([um(), um(), um()])
    volta(); conta()
    if (feitas) { j.salvo(); pesCarregar() }
    if (feitas === l.length) { toast(`Pronto: ${imtQtd(feitas, 'foto enviada', 'fotos enviadas')}.`, 'success'); fotos.forEach(f => f.url && URL.revokeObjectURL(f.url)); j.fechar() }
    else toast(`${imtQtd(l.length - feitas, 'foto não foi enviada', 'fotos não foram enviadas')}. Veja o motivo em cada uma e tente de novo.`, 'error')
  })
}
