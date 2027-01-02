// Quadro de pessoal: trazer de uma planilha os contratos (com postos e valores) e as pessoas (com o vínculo), e enviar várias fotos de uma vez. Prefixo srv.
// Tudo por função do banco (migration 482); as regras são de lá, aqui só se confere antes, para a pessoa ver o que vai acontecer.

// ── Regras puras ────────────────────────────────────────────────────
const _srvChave = t => imtNorm(t).replace(/\s+/g, ' ').trim()
const _srvLimpa = t => imtNorm(t).replace(/[^a-z0-9]+/g, ' ').trim()
const _srvMiudas = ['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'a', 'o', 'para', 'com']
const _srvSiglas = ['ti', 't.i', 't.i.', 'rh', 'uc', 'ucs', 'sig', 'dima', 'daf', 'ceo', 'i', 'ii', 'iii', 'iv']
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
  ['municipio', /municipio|cidade/], ['cargo', /cargo (efetivo|do concurso|em comissao)/], ['setor', /setor|lota(ç|c)|unidade|divisao|departamento|local de trabalho/],
  ['nome', /^nome|^servidor|^colaborador|^funcionari|^pessoa/], ['funcao', /^func|ocupac|atividade/], ['cargo', /cargo|func/],
]
function _srvColunas(linha, defs) {
  const r = {}
  linha.forEach((c, i) => { const t = _srvLimpa(c), k = t && t.length < 40 && defs.find(([k, x]) => r[k] === undefined && x.test(t)); if (k) r[k[0]] = i })
  return r
}
function srvTitulos(linha) {
  const r = _srvColunas(linha, SRV_COLUNAS)
  // só uma coluna de cargo: é ela que aparece no organograma, como função
  if (r.funcao === undefined && r.cargo !== undefined) r.funcao = r.cargo
  return r.nome !== undefined && r.setor !== undefined ? r : null
}
// A tabela de contratos: uma linha por posto; empresa, número, fonte, valores e vigência podem vir só na primeira linha de cada contrato (células mescladas).
const SRV_CON = [
  ['empresa', /empresa|contratada/], ['fonte', /fonte|recurso/], ['quantidade', /quant|^qtd|vagas/], ['numero', /contrato/], ['valor_global', /valor (global|total|anual)/], ['custo', /(valor|custo).*posto|^custo/], ['valor_mensal', /mensal/],
  ['inicio', /inicio/], ['fim', /termino|^fim|vencimento|vigencia/], ['salario', /salario/], ['posto', /^posto|^funcao|^cargo/],
]
const srvTitulosCon = linha => { const r = _srvColunas(linha, SRV_CON); return [r.empresa, r.numero, r.posto].every(x => x !== undefined) && [r.custo, r.salario, r.quantidade].some(x => x !== undefined) && !linha.some(c => /^nome|^cpf/.test(_srvLimpa(c))) ? r : null }
// "015/2024", "15/2024" e "Nº 15/2024 (aditivo)" são o mesmo contrato (a mesma conta do banco, _terc_numero)
const srvNumero = t => { const m = /(\d{1,9})\s*\/\s*(\d{4})(?!\d)/.exec(String(t ?? '')); return m ? `${+m[1]}/${m[2]}` : _srvLimpa(t).replace(/^(contrato|n|no|numero)\s+/, '') }
const _srvReais = v => { const n = typeof v === 'number' ? (isFinite(v) && v >= 0 ? v.toFixed(2) : NaN) : pesValorAte(v, 1e9); return Number.isNaN(n) ? null : n }
function srvLerContratos(linhas, i) {
  const t = srvTitulosCon(linhas[i]), r = [], v = (l, k) => t[k] === undefined || l[t[k]] instanceof Date ? '' : String(l[t[k]] ?? '').replace(/\s+/g, ' ').trim(), cru = (l, k) => t[k] === undefined ? '' : l[t[k]]
  let c = null
  for (const l of linhas.slice(i + 1)) {
    if (srvTitulos(l)) break   // começou a lista de pessoas
    const numero = v(l, 'numero'), nome = v(l, 'posto'), q = { salario: _srvReais(cru(l, 'salario')), custo: _srvReais(cru(l, 'custo')), quantidade: Math.round(Number(v(l, 'quantidade'))) || null }
    if (numero && v(l, 'empresa') && (!c || srvNumero(numero) !== srvNumero(c.numero) || _srvLimpa(c.empresa) !== _srvLimpa(v(l, 'empresa')))) {
      const m = /\d{1,9}\s*\/\s*\d{4}/.exec(numero)
      r.push(c = { empresa: srvNome(v(l, 'empresa')), numero: m ? m[0].replace(/\s/g, '') : numero.slice(0, 40), observacao: m ? numero.replace(m[0], '').replace(/^\s*n[º°o.]*\s*$/i, '').trim() || null : null, fonte: v(l, 'fonte') || null,
        valor_global: _srvReais(cru(l, 'valor_global')), valor_mensal: _srvReais(cru(l, 'valor_mensal')), inicio: srvData(cru(l, 'inicio')) || null, fim: srvData(cru(l, 'fim')) || null, postos: [] })
    }
    if (!c || !nome || (q.salario == null && q.custo == null && !q.quantidade)) continue
    const posto = srvNome(nome.replace(/[.\s]+$/, m => /t\.i\.$/i.test(nome) ? m.trim() : '')), igual = c.postos.find(p => _srvLimpa(p.nome) === _srvLimpa(posto))
    if (igual) igual.quantidade += q.quantidade || 1; else c.postos.push({ nome: posto, ...q, quantidade: q.quantidade || 1 })
  }
  return r
}
// O que está escrito na coluna Vínculo → o tipo do cadastro. Não reconheceu: null, e a pessoa entra sem o vínculo.
const SRV_VINCULOS = [['comissionado', /comiss/], ['terceirizado', /terceir/], ['cedido', /cedid|disposicao|requisit/], ['temporario', /temporari|seletivo|provisori/], ['empregado', /empreg\w* publ|celetista/], ['estagiario', /estagi/], ['bolsista', /bolsi|consult/], ['efetivo', /efetiv|estatut|concurs|quadro permanente/], ['outro', /volunt|outro/]]
const srvVinculo = t => { const x = _srvLimpa(t), a = x && SRV_VINCULOS.find(([, r]) => r.test(x)); return a ? a[0] : null }
// Data do Excel, dd/mm/aaaa ou aaaa-mm-dd → aaaa-mm-dd
function srvData(v) {
  if (v instanceof Date) return isNaN(v) ? '' : v.toISOString().slice(0, 10)
  const t = String(v ?? '').trim(), m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t), iso = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : t.slice(0, 10), d = new Date(iso + 'T00:00:00Z')
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !isNaN(d) && d.toISOString().slice(0, 10) === iso ? iso : ''
}
const _srvSim = v => /^(s|sim|x|1|true|verdadeiro|chefe|chefia|titular)$/.test(_srvLimpa(v))
// abas: [[linhas]] (cada linha, uma lista de células). As duas tabelas podem estar na mesma aba. Devolve null se não achar nenhuma.
function srvLer(abas) {
  const achar = f => { for (const l of abas) { const i = l.findIndex(x => f(x)); if (i >= 0) return [l, i] } return null }, con = achar(srvTitulosCon), pes = achar(srvTitulos)
  if (!con && !pes) return null
  const r = { pessoas: [], temFuncao: false, temChefia: false, contratos: con ? srvLerContratos(...con) : [] }
  if (!pes) return r
  const [linhas, i] = pes, t = srvTitulos(linhas[i]), v = (l, k) => t[k] === undefined || l[t[k]] instanceof Date ? '' : String(l[t[k]] ?? '').replace(/\s+/g, ' ').trim(), doPosto = t.funcao === undefined && t.posto !== undefined
  r.pessoas = linhas.slice(i + 1).map((l, n) => {
    const cpf = v(l, 'cpf').replace(/\D/g, '')
    return { linha: i + n + 2, nome: srvNome(v(l, 'nome')), funcao: srvNome(v(l, doPosto ? 'posto' : 'funcao')), doPosto, setor: v(l, 'setor'), chefia: _srvSim(v(l, 'chefia')), cpf: cpf.length > 7 ? cpf.padStart(11, '0') : cpf,   // o Excel come os zeros da frente
      // sem a coluna Vínculo, quem tem contrato e posto é terceirizado
      vinculo: v(l, 'vinculo') || (t.vinculo === undefined && v(l, 'contrato') && v(l, 'posto') ? 'Terceirizado' : ''), contrato: v(l, 'contrato'), empresa: v(l, 'empresa'), posto: v(l, 'posto'), desde: t.desde === undefined ? '' : srvData(l[t.desde]), prazo: t.prazo === undefined ? '' : srvData(l[t.prazo]),
      dados: Object.fromEntries([['cargo', srvNome(v(l, 'cargo'))], ['municipio', srvNome(v(l, 'municipio'))], ...['matricula', 'simbolo', 'ato', 'orgao', 'instituicao', 'processo'].map(k => [k, v(l, k)])].filter(x => x[1])) }
  }).filter(p => p.nome.length > 2)
  r.temFuncao = doPosto || t.funcao !== undefined; r.temChefia = t.chefia !== undefined
  return r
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
// Sigla, nome ou nome antigo, sozinhos ou juntos ("DAF - Diretoria de…"). De "CIGMA/UCGEO" vale o de dentro. Na dúvida, não adivinha: devolve null e a tela pergunta.
// "SEMA - Sede" diz o prédio, não o setor: também é dúvida.
function srvSetor(texto, setores) {
  const vale = setores.filter(s => s.ativo && s.tipo !== 'colegiado'), dentro = (a, b) => { for (let x = a, n = 0; x && n < 20; n++) { if (x.id === b.id) return true; x = setores.find(s => s.id === x.pai_id) } return false }
  for (const de of [s => [s.sigla, s.nome], s => s.anteriores || []]) {
    const acha = p => { const x = _srvLimpa(p), l = x ? vale.filter(s => de(s).some(y => _srvLimpa(y) === x)) : []; return l.length === 1 ? l[0] : null }, inteiro = acha(texto)
    if (inteiro) return inteiro.id
    const l = String(texto).split(/\s[-–—]\s|[/()|]/).map(acha).filter(s => s && s.tipo !== 'secretaria'), um = l.find(s => l.every(o => dentro(s, o)))
    if (um) return um.id
  }
  return null
}
// O contrato da pessoa, pelo número ou pela empresa. Na dúvida, null.
function srvContratoDe(p, contratos) {
  const k = srvNumero(p.contrato), e = _srvLimpa(p.empresa)
  const c = contratos.filter(x => (k || e) && (!k || srvNumero(x.numero) === k) && (!e || _srvLimpa(x.empresa).includes(e) || e.includes(_srvLimpa(x.empresa))))
  return c.length === 1 ? c[0] : null
}
// O posto daquele contrato. Aceita abreviação ("Téc. em Geodesia" = "Técnico em Geodesia"; "Assist. Suporte T.I" = "Assistente de Suporte de Informática"), desde que só um sirva.
const _srvPartes = t => _srvLimpa(t).replace(/\bt i\b/g, 'ti').split(' ').map(x => x === 'informatica' ? 'ti' : x).filter(x => x && !_srvMiudas.includes(x))
function srvPostoDe(p, c, mapa = {}) {
  const l = c ? c.postos.filter(x => x.ativo !== false) : [], q = _srvLimpa(p.posto), dito = c && mapa[srvNumero(c.numero) + '|' + q]
  if (dito !== undefined && dito !== null) return l.find(x => x.id === dito) || null
  const um = x => x.length === 1 ? x[0] : null, a = _srvPartes(p.posto)
  if (!q) return um(l)
  const igual = l.filter(x => _srvLimpa(x.nome) === q)
  if (igual.length) return um(igual)
  return um(l.filter(x => { const b = _srvPartes(x.nome); return a.length && a.every(w => { const i = b.findIndex(y => y === w || (w.length > 2 && y.startsWith(w))); if (i >= 0) b.splice(i, 1); return i >= 0 }) }))
}
const srvPosto = (p, contratos, mapa) => (srvPostoDe(p, srvContratoDe(p, contratos), mapa) || {}).id || null
// O que conferir num contrato lido, em frases. pessoas: as da mesma planilha.
function srvContratoAvisos(c, pessoas = []) {
  const r = [], soma = f => c.postos.reduce((t, p) => t + f(p) * (+p.custo || 0), 0), perto = (a, b) => Math.abs(a - b) < 0.05, dele = pessoas.filter(p => srvNumero(p.contrato) === srvNumero(c.numero)).map(p => srvPostoDe(p, c))
  const todos = soma(p => p.quantidade), ocupados = soma(p => dele.filter(x => x === p).length)
  if (c.valor_mensal && todos && !perto(+c.valor_mensal, todos)) r.push(perto(+c.valor_mensal, ocupados) ? `o valor mensal é o de quem está na lista; todos os postos somam ${pesReais(todos)}` : `os postos somam ${pesReais(todos)}, e o valor mensal é ${pesReais(c.valor_mensal)}`)
  const sem = c.postos.filter(p => p.salario == null || p.custo == null)
  if (sem.length) r.push(`falta salário ou custo de ${sem.map(p => p.nome).join(', ')}`)
  // custo ÷ salário muito acima do comum do contrato quase sempre é valor repetido da linha de cima
  const razao = p => p.custo / p.salario, l = c.postos.filter(p => +p.salario && +p.custo), meio = l.flatMap(p => Array(Math.min(p.quantidade, 99)).fill(razao(p))).sort((a, b) => a - b), m = meio[Math.floor((meio.length - 1) / 2)], alto = l.filter(p => razao(p) > m * 1.35)
  if (alto.length) r.push(`custo alto para o salário: ${alto.map(p => p.nome).join(', ')}`)
  const cheio = c.postos.filter(p => dele.filter(x => x === p).length > p.quantidade)
  if (cheio.length) r.push(`mais gente que postos: ${cheio.map(p => p.nome).join(', ')}`)
  return r
}
// Comparado com o cadastro: novo, muda ou igual
function srvContratoVai(c, contratos) {
  const a = contratos.find(x => _srvLimpa(x.empresa) === _srvLimpa(c.empresa) && srvNumero(x.numero) === srvNumero(c.numero)), n = v => v == null || v === '' ? null : Number(v).toFixed(2)
  if (!a) return 'novo'
  const difere = ['fonte', 'inicio', 'fim', 'observacao'].some(k => c[k] && c[k] !== a[k]) || ['valor_global', 'valor_mensal'].some(k => n(c[k]) && n(c[k]) !== n(a[k]))
  return difere || c.postos.some(p => { const q = a.postos.find(x => x.ativo && _srvLimpa(x.nome) === _srvLimpa(p.nome)); return !q || q.quantidade !== p.quantidade || ['salario', 'custo'].some(k => n(p[k]) && n(p[k]) !== n(q[k])) }) ? 'muda' : 'igual'
}
// O que vai acontecer com cada linha. quadro: [{ id, nome, funcao, unidade_id, chefia, conta_ativa, ativo, tipo, tem_cpf }]; tipos: o que cada vínculo pede; contratos: os do cadastro;
// chefias: { setor: nome de quem já chefia com conta }; mapa: o que a pessoa respondeu: { texto do setor: id, '#linha': id só daquela linha }; postos: { 'contrato|posto': id }.
const SRV_VAI = {
  sem_setor: ['Falta dizer o setor', 'erro'], repetida: ['Repetida na planilha: fica fora', 'neutro'],
  novo: ['Entra', 'feito'], muda: ['Atualiza', 'info'], conta: ['Tem conta, e nada a acrescentar', 'neutro'], igual: ['Já está assim', 'neutro'],
}
const srvSetorDe = (p, setores, mapa) => srvSetor(p.setor, setores) || mapa['#' + p.linha] || mapa[_srvLimpa(p.setor)] || null
function srvConferir(pessoas, { setores, quadro, tipos = [], contratos = [], chefias = {} }, mapa = {}, temFuncao = true, temChefia = true, postos = {}) {
  const vistas = new Set(), chefe = {}, sigla = id => (setores.find(s => s.id === id) || {}).sigla || '—'
  // o mesmo CPF em nomes diferentes: não dá para saber de quem é, e ninguém entra com ele
  const donos = {}; pessoas.forEach(p => { if (p.cpf) (donos[p.cpf] = donos[p.cpf] || new Set()).add(_srvChave(p.nome)) })
  const porNome = new Map(); quadro.filter(s => s.ativo).forEach(s => { const k = _srvChave(s.nome); porNome.set(k, [...(porNome.get(k) || []), s]) })
  // vínculo e CPF: o que entra e o que fica de fora, dito na tela
  const mais = (p, s) => {
    const nota = [], r = {}, tipo = srvVinculo(p.vinculo), t = tipos.find(x => x.codigo === tipo), novo = !(s && s.tipo)
    if (p.cpf) { if (!pesCpfOk(p.cpf)) nota.push('o CPF não confere: entra sem ele'); else if (donos[p.cpf].size > 1) nota.push(`o mesmo CPF está em ${donos[p.cpf].size} pessoas da planilha: entra sem ele`); else if (!(s && s.tem_cpf)) r.cpf = p.cpf }
    if (p.vinculo && !t) nota.push(`não reconheci o vínculo "${p.vinculo}": entra sem ele`)
    else if (t && s && s.tipo && s.tipo !== tipo) nota.push('tem outro vínculo no cadastro: mude pela ficha')
    else if (t) {
      const dados = Object.fromEntries(Object.entries(p.dados).filter(([k]) => t.campos.some(c => c.k === k))), posto = tipo === 'terceirizado' ? srvPosto(p, contratos, postos) : null, obr = t.campos.filter(c => c.obr && !dados[c.k])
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
    const k = _srvChave(p.nome), setor = srvSetorDe(p, setores, mapa), r = { linha: p.linha, nome: p.nome, funcao: p.funcao, setor: p.setor, chefia: p.chefia, unidade_id: setor }, iguais = porNome.get(k) || []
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
    // a função saiu do posto: fica a que já está no cadastro; senão, o nome do posto como está no contrato
    if (p.doPosto) r.funcao = (s && s.funcao) || (srvPostoDe(p, srvContratoDe(p, contratos), postos) || { nome: p.funcao }).nome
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
  return wb.worksheets.map(ws => { const l = []; ws.eachRow({ includeEmpty: true }, r => l.push(Array.from(r.values || []).slice(1).map(cel))); return l })
}
async function srvModelo(botao) {
  const volta = btnEspera(botao)
  try {
    await arqLibs('xlsx')
    const wb = new ExcelJS.Workbook()
    arqAba(wb, 'Pessoas', [['Nome', 34], ['CPF', 18], ['Função', 24], ['Setor', 12], ['Chefia', 10], ['Vínculo', 18], ['Cargo efetivo', 24], ['Matrícula', 14], ['Símbolo', 12], ['Desde', 14], ['Prazo', 14], ['Empresa', 24], ['Contrato', 14], ['Posto', 22], ['Órgão de origem', 20], ['Instituição de ensino', 22]],
      [['Exemplo da Silva', '', 'Engenheira florestal', 'DEUC', '', 'Efetivo', 'Engenheira', '000-0', '', '02/01/2020', '', '', '', '', '', ''], ['Outro Exemplo', '', 'Copeira', 'DAF', '', 'Terceirizado', '', '', '', '01/03/2026', '', 'Empresa Exemplo', '10/2026', 'Copeira', '', ''], ['Terceiro Exemplo', '', 'Apoio', 'DAF', 'sim', 'Comissionado', '', '', 'X-1', '05/01/2026', '', '', '', '', '', '']])
    arqAba(wb, 'Contratos', [['Empresa', 26], ['Nº do contrato', 16], ['Fonte', 20], ['Valor global', 16], ['Valor mensal', 16], ['Início', 14], ['Término', 14], ['Posto', 26], ['Custo do posto', 16], ['Salário', 14], ['Quantidade', 12]],
      [['Empresa Exemplo', '10/2026', 'Tesouro Estadual', '108.000,00', '9.000,00', '01/03/2026', '28/02/2027', 'Copeira', '4.000,00', '1.800,00', 1], ['', '', '', '', '', '', '', 'Servente', '2.500,00', '1.100,00', 2]])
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
  let lido = null, linhas = [], ctx = srvContexto(), passo = ''
  const mapa = {}, postos = {}
  const j = imtJanela('Trazer planilha', `<p class="imt-nota imt-nota-1">Excel (.xlsx) ou CSV. Leio duas tabelas, juntas ou separadas: a de <b>pessoas</b> (títulos Nome e Setor ou Lotação) e a de <b>contratos</b> (Empresa, Contrato, Posto, Salário e Custo). Nada é gravado antes de você conferir. Telefone, endereço e quem indicou a pessoa não são lidos.</p>
    <div class="srv-arq"><label class="btn btn-secondary" for="srv-arq">${bico('upload')} Escolher o arquivo</label><input type="file" id="srv-arq" class="srv-esconde" accept=".xlsx,.csv,.txt"><button type="button" class="btn btn-secondary" id="srv-modelo">${bico('download')} Baixar um modelo</button></div>
    <div id="srv-previa" role="status"></div>`, 'Gravar', 960, { soConsulta: true })
  const cx = j.el.querySelector('#srv-previa')
  j.ok.disabled = true
  const vale = () => linhas.filter(l => ['novo', 'muda'].includes(l.vai)), vao = () => lido.contratos.filter(c => srvContratoVai(c, ctx.contratos) !== 'igual')

  // 1º passo, se houver contrato novo ou mudado: eles entram antes, para cada pessoa já achar o posto
  const desenharContratos = () => {
    passo = 'contratos'
    const l = lido.contratos, n = vao().length, SIT = { novo: ['Entra', 'feito'], muda: ['Atualiza', 'info'], igual: ['Já está assim', 'neutro'] }
    cx.innerHTML = `<h4 class="srv-passo">${lido.pessoas.length ? '1 de 2 · ' : ''}Contratos</h4><p class="srv-resumo"><b>${imtQtd(l.length, 'contrato', 'contratos')}</b> e ${imtQtd(l.reduce((t, c) => t + c.postos.length, 0), 'posto', 'postos')}${lido.pessoas.length ? `. Depois de gravar, aparecem as ${lido.pessoas.length} pessoas` : ''}.</p>
      <div class="table-wrap srv-tab srv-con"><table><thead><tr><th>Contrato</th><th>Postos</th><th>O que acontece</th></tr></thead><tbody>${l.map(c => { const s = SIT[srvContratoVai(c, ctx.contratos)], av = srvContratoAvisos(c, lido.pessoas)
        return `<tr><td><b>${esc(c.numero)}</b><small>${esc([c.empresa, c.fonte, c.fim && 'até ' + pesDia(c.fim)].filter(Boolean).join(' · '))}</small></td><td>${c.postos.map(p => `<span class="srv-posto">${p.quantidade} × ${esc(p.nome)}<small>salário ${esc(pesReais(p.salario) || '—')} · custo ${esc(pesReais(p.custo) || '—')}</small></span>`).join('') || 'Nenhum'}</td>
          <td><span class="imt-${s[1]}">${s[0]}</span>${av.map(a => `<small class="imt-alerta">Confira: ${esc(a)}</small>`).join('')}</td></tr>` }).join('')}</tbody></table></div>`
    j.ok.disabled = false; j.ok.textContent = `Gravar ${imtQtd(n, 'contrato', 'contratos')}`
  }
  const desenhar = () => {
    passo = 'pessoas'
    linhas = srvConferir(lido.pessoas, ctx, mapa, lido.temFuncao, lido.temChefia, postos)
    const n = v => linhas.filter(l => l.vai === v).length, ordem = Object.keys(SRV_VAI), faltam = new Map(), semPosto = new Map()
    const pergunta = l => !l.conta && !srvSetor(l.setor, ctx.setores)
    linhas.forEach(l => { if (pergunta(l)) faltam.set(_srvLimpa(l.setor), l.setor) })
    lido.pessoas.forEach(p => { const c = srvVinculo(p.vinculo) === 'terceirizado' && p.posto && srvContratoDe(p, ctx.contratos); if (c && c.postos.some(x => x.ativo) && !srvPostoDe(p, c)) { const k = srvNumero(c.numero) + '|' + _srvLimpa(p.posto), x = semPosto.get(k); semPosto.set(k, { c, posto: p.posto, n: x ? x.n + 1 : 1 }) } })
    const quantas = k => lido.pessoas.filter(p => _srvLimpa(p.setor) === k).length, ops = pesOpSetores(), lista = (l, v) => l.map(([x, r]) => `<option value="${esc(x)}"${v === x ? ' selected' : ''}>${esc(r)}</option>`).join('')
    cx.innerHTML = `${lido.contratos.length ? `<h4 class="srv-passo">2 de 2 · Pessoas</h4>` : ''}<p class="srv-resumo">${[`<b>${imtQtd(n('novo'), 'pessoa nova', 'pessoas novas')}</b>`, n('muda') && imtQtd(n('muda'), 'muda', 'mudam'), n('igual') && imtQtd(n('igual'), 'já está assim', 'já estão assim'), n('conta') + n('repetida') && imtQtd(n('conta') + n('repetida'), 'fica fora', 'ficam fora'), n('sem_setor') && `<span class="imt-erro">${imtQtd(n('sem_setor'), 'pessoa sem setor', 'pessoas sem setor')}</span>`].filter(Boolean).join(' · ')}</p>
      ${faltam.size ? `<fieldset class="srv-faltam"><legend>Não reconheci ${faltam.size === 1 ? 'este setor' : 'estes setores'}. Diga qual é:</legend><p class="imt-nota">Se o mesmo nome vale para setores diferentes, escolha um aqui e mude as exceções na lista abaixo, pessoa por pessoa.</p>${[...faltam].map(([k, t], i) => `<div><label for="srv-de-${i}"><b>${esc(t || 'Sem setor escrito')}</b> <small>${imtQtd(quantas(k), 'pessoa', 'pessoas')}</small></label><select class="form-control" id="srv-de-${i}" data-srv-de="${esc(k)}"><option value="">Não gravar estas pessoas</option>${lista(ops, mapa[k])}</select></div>`).join('')}</fieldset>` : ''}
      ${semPosto.size ? `<fieldset class="srv-faltam"><legend>Não achei ${semPosto.size === 1 ? 'este posto' : 'estes postos'} no contrato. Diga qual é:</legend>${[...semPosto].map(([k, x], i) => `<div><label for="srv-po-${i}"><b>${esc(srvNome(x.posto))}</b> <small>contrato ${esc(x.c.numero)} · ${imtQtd(x.n, 'pessoa', 'pessoas')}</small></label><select class="form-control" id="srv-po-${i}" data-srv-po="${esc(k)}"><option value="">Entrar sem o posto</option>${lista(x.c.postos.filter(p => p.ativo).map(p => [p.id, [p.nome, p.jornada].filter(Boolean).join(', ')]), postos[k])}</select></div>`).join('')}</fieldset>` : ''}
      <div class="table-wrap srv-tab"><table><thead><tr><th>Nome</th><th>Função</th><th>Setor</th><th>O que acontece</th></tr></thead><tbody>${[...linhas].sort((a, b) => ordem.indexOf(a.vai) - ordem.indexOf(b.vai) || a.linha - b.linha).map(l =>
        `<tr><td>${esc(l.nome)}${l.chefia ? ' <small>chefia</small>' : ''}</td><td>${esc(l.funcao || '—')}</td><td>${pergunta(l) && l.vai !== 'repetida' ? `<select class="form-control" id="srv-li-${l.linha}" data-srv-li="${l.linha}" aria-label="Setor de ${esc(l.nome)}"><option value="">${esc(mapa[_srvLimpa(l.setor)] ? 'Como no alto' : 'Escolha…')}</option>${lista(ops, l.unidade_id)}</select>` : esc(l.unidade_id ? (pesSetor(l.unidade_id) || {}).sigla || '—' : l.setor || '—')}</td><td><span class="imt-${SRV_VAI[l.vai][1]}">${SRV_VAI[l.vai][0]}</span>${l.nota ? `<small>${esc(l.nota)}</small>` : ''}</td></tr>`).join('')}</tbody></table></div>`
    const g = vale().length
    j.ok.disabled = !g; j.ok.textContent = g ? `Gravar ${imtQtd(g, 'pessoa', 'pessoas')}` : 'Gravar'
  }
  j.el.querySelector('#srv-modelo').addEventListener('click', ev => srvModelo(ev.currentTarget))
  cx.addEventListener('change', ev => {
    const d = ev.target.dataset, v = ev.target.value, id = ev.target.id, rola = (cx.querySelector('.srv-tab') || {}).scrollTop
    if (d.srvDe !== undefined) mapa[d.srvDe] = v; else if (d.srvPo !== undefined) postos[d.srvPo] = v || null; else if (d.srvLi !== undefined) mapa['#' + d.srvLi] = v; else return
    desenhar()
    const f = document.getElementById(id); if (f) f.focus(); cx.querySelector('.srv-tab').scrollTop = rola
  })
  j.el.querySelector('#srv-arq').addEventListener('change', async ev => {
    const arq = ev.target.files[0]
    if (!arq) return
    j.ok.disabled = true; cx.innerHTML = skeletonBlocoHTML(5)
    try {
      if (/\.xls$/i.test(arq.name)) throw new Error('Este é o formato antigo do Excel. Abra e salve como .xlsx ou CSV.')
      lido = srvLer(await srvAbasDoArquivo(arq))
      if (!lido) throw new Error('Não achei os títulos Nome e Setor, nem uma tabela de contratos. Confira a planilha ou use o modelo.')
      if (!lido.pessoas.length && !lido.contratos.length) throw new Error('Achei os títulos, mas nada embaixo deles.')
      if (lido.pessoas.length > 1000) throw new Error('São mais de 1.000 linhas. Divida a planilha.')
      if (lido.contratos.length > 200) throw new Error('São mais de 200 contratos. Divida a planilha.')
      if (vao().length) desenharContratos()
      else if (lido.pessoas.length) desenhar()
      else { cx.innerHTML = '<p class="alert alert-info">Os contratos desta planilha já estão no cadastro, iguais.</p>'; j.ok.disabled = true }
    } catch (e) { cx.innerHTML = `<p class="alert alert-danger">${esc(e.message || 'O arquivo não abriu.')}</p>` }
    ev.target.value = ''
  })
  j.ok.addEventListener('click', async () => {
    if (passo === 'contratos') {
      const l = vao()
      if (!(await imtGravar(j.ok, () => pesRpc('pessoal_importar_contratos', { p: l }), `Pronto: ${imtQtd(l.length, 'contrato gravado', 'contratos gravados')}.`))) return
      await pesCarregar(); ctx = srvContexto()
      if (!lido.pessoas.length) { j.fechar(); return }
      desenhar(); cx.scrollIntoView({ block: 'nearest' })
      return
    }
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
