// Contratos — rótulos, frases e leitura do que se digita, sem tela (migration 484). Prefixo ctr. Testável em Node.
// As contas (usado, saldo, ritmo, quando acaba) são do banco (_ct_itens); aqui só viram frase. O que a pessoa não pode ver nem chega.

const CTR_TIPO = {
  consumo: { rotulo: 'Vai sendo usado', dica: 'Água, papel, combustível. O que importa é o saldo.' },
  mensal: { rotulo: 'Todo mês', dica: 'Limpeza, internet, aluguel. O que importa é não deixar vencer.' },
  unica: { rotulo: 'Entrega única', dica: 'Veículo, computadores, obra, estudo. O que importa é o prazo de entrega.' },
}
const CTR_PAPEL = { gestor: 'Gestor(a)', gestor_sub: 'Gestor(a) substituto(a)', fiscal: 'Fiscal', fiscal_sub: 'Fiscal substituto(a)' }
const CTR_DOC = { contrato: 'Contrato', aditivo: 'Termo aditivo', portaria: 'Portaria', ordem: 'Ordem de fornecimento', empenho: 'Empenho', nota: 'Nota fiscal', foto: 'Foto', outro: 'Outro' }
const CTR_ARQUIVOS = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', csv: 'text/csv', zip: 'application/zip', doc: 'application/msword', xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}
const CTR_MB = 25
const CTR_FALTA = { fiscal: 'quem fiscaliza', gestor: 'quem é o gestor', objeto: 'o objeto', inicio: 'o início', fim: 'o fim', valor: 'o valor', quem_paga: 'quem paga', itens: 'os itens', usado: 'quanto já foi usado', entrega_ate: 'o prazo de entrega' }
// Antecedência do aviso de vigência (a mesma da rotina do banco, ct_rotina; o teste compara)
const CTR_JANELA = 120

const ctrDia = s => s ? String(s).slice(0, 10).split('-').reverse().join('/') : ''
const ctrDias = (a, b) => Math.round((Date.parse(String(a).slice(0, 10)) - Date.parse(String(b).slice(0, 10))) / 864e5)
const ctrN = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
const ctrLista = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`
const ctrNum = (v, casas = 3) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: casas })
const ctrReais = v => 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
// A unidade é escrita no plural no contrato: "1 galão", "2 galões"
const ctrUn = (u, n) => Number(n) !== 1 ? u : u.split(' ').map(p => p.replace(/ões$/, 'ão').replace(/^meses$/, 'mês').replace(/([rz])es$/, '$1').replace(/([aeotr])s$/, '$1')).join(' ')
const ctrQtd = (i, n) => i.por_valor ? ctrReais(n) : `${ctrNum(n)} ${ctrUn(i.unidade, n)}`
// "1.234,50", "1234,5", "R$ 1.234" e "12.5" → número. Vazio → null. Não entendeu → NaN.
function ctrLer(t) {
  if (typeof t === 'number') return isFinite(t) ? t : NaN
  const s = String(t ?? '').replace(/R\$|\s/gi, '')
  if (!s) return null
  if (!/^\d[\d.,]*$/.test(s)) return NaN
  const n = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s
  return /^\d+(\.\d+)?$/.test(n) ? Number(n) : NaN
}
const ctrCnpj = v => (v || '').replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
const ctrExt = nome => (String(nome).split('.').pop() || '').toLowerCase()

const ctrNome = d => d.objeto || d.empresa
const ctrFim = d => [d.fim, d.encerrado_em].filter(Boolean).sort()[0] || ''
const ctrEncerrado = (d, h) => !!d.encerrado_em && d.encerrado_em <= h
const ctrAcabou = d => d.tipo === 'consumo' && d.itens > 0 && d.zerados === d.itens
// Saldo que pede atenção: acabou (todo ou em parte) ou acaba mais de 30 dias antes do contrato
const ctrSaldoCurto = d => d.tipo === 'consumo' && (d.zerados > 0 || !!(d.acaba && d.fim && ctrDias(d.fim, d.acaba.em) > 30))

const CTR_VEZ = {
  vencido: { rotulo: 'Venceu e não foi encerrado', curto: 'Vencido', urgente: true }, atraso: { rotulo: 'Entrega atrasada', urgente: true },
  saldo: { rotulo: 'Saldo acaba antes do contrato', curto: 'Saldo acabando' }, vence: { rotulo: `Vence nos próximos ${CTR_JANELA} dias`, curto: 'Vence logo' },
  fiscal: { rotulo: 'Sem fiscal' }, falta: { rotulo: 'Falta completar o cadastro', curto: 'Falta completar' }, ok: { rotulo: 'Em dia' }, encerrado: { rotulo: 'Encerrados' },
}
// Cada contrato fica num grupo só: o mais urgente
function ctrVez(d, h) {
  if (ctrEncerrado(d, h)) return 'encerrado'
  if (d.fim && d.fim < h) return 'vencido'
  if (d.entrega_ate && d.entrega_ate < h && (d.pct || 0) < 100) return 'atraso'
  if (ctrSaldoCurto(d)) return 'saldo'
  if (d.fim && ctrDias(d.fim, h) <= CTR_JANELA) return 'vence'
  const f = d.faltas || []
  return f.includes('fiscal') ? 'fiscal' : f.length ? 'falta' : 'ok'
}
// O saldo em poucas palavras, para a linha da lista
function ctrResta(d) {
  if (d.tipo === 'mensal' || !d.itens) return d.fim ? `até ${ctrDia(d.fim)}` : ''
  if (d.tipo === 'unica') return d.pct >= 100 ? 'Recebido' : d.pct > 0 ? `${ctrNum(d.pct, 0)}% recebido` : 'Nada recebido ainda'
  if (ctrAcabou(d)) return 'Nada a receber'
  if (d.sem_usado) return 'Saldo a confirmar'
  return d.um && !d.um.por_valor ? `${Number(d.um.saldo) === 1 ? 'Resta' : 'Restam'} ${ctrQtd(d.um, d.um.saldo)}` : `Resta ${ctrNum(100 - d.pct, 0)}%`
}
const ctrEm = n => n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`
// [texto, cor] no canto da linha
function ctrSelo(d, h) {
  const v = ctrVez(d, h)
  if (v === 'vencido') return [`Venceu há ${ctrN(-ctrDias(d.fim, h), 'dia', 'dias')}`, 'erro']
  if (v === 'atraso') return [`Atrasada há ${ctrN(-ctrDias(d.entrega_ate, h), 'dia', 'dias')}`, 'erro']
  if (v === 'saldo') return ctrAcabou(d) ? ['Saldo acabou', 'erro'] : d.zerados ? [`${ctrN(d.zerados, 'item', 'itens')} sem saldo`, 'erro'] : [`Saldo acaba ${ctrEm(ctrDias(d.acaba.em, h))}`, 'alerta']
  if (v === 'vence') return [`Vence ${ctrEm(ctrDias(d.fim, h))}`, ctrDias(d.fim, h) <= 30 ? 'erro' : 'alerta']
  return v === 'fiscal' || v === 'falta' ? [CTR_VEZ[v].curto || CTR_VEZ[v].rotulo, 'alerta'] : v === 'encerrado' ? [`Encerrado em ${ctrDia(d.encerrado_em)}`, 'neutro'] : ['Em dia', 'feito']
}

const CTR_FAIXA = [['venceu', 'Já venceram', n => n < 0], ['d30', 'Em até 30 dias', n => n <= 30], ['d120', 'De 31 a 120 dias', n => n <= 120], ['ano', 'De 121 dias a um ano', n => n <= 365], ['depois', 'Depois de um ano', () => true]]
const ctrFaixa = (d, h) => ctrFim(d) ? CTR_FAIXA.find(f => f[2](ctrDias(ctrFim(d), h)))[0] : ''
// projetos: [{ id, nome }]
const ctrPaga = (k, projetos) => k === 'sema' ? 'Recurso da Secretaria' : (projetos.find(p => p.id === k) || { nome: k }).nome
function ctrDef(hoje, projetos) {
  const faixa = Object.fromEntries(CTR_FAIXA.map(([k, r]) => [k, r]))
  return {
    campos: {
      vez: { titulo: 'O que fazer', valor: d => ctrVez(d, hoje()), opcoes: CTR_VEZ },
      vence: { titulo: 'Quando vence', valor: d => ctrFaixa(d, hoje()), nome: (d, v) => faixa[v || ctrFaixa(d, hoje())], sem: 'Sem data de fim', ordem: (a, b) => Object.keys(faixa).indexOf(a) - Object.keys(faixa).indexOf(b) },
      tipo: { titulo: 'Tipo', valor: d => d.tipo, nome: d => CTR_TIPO[d.tipo].rotulo },
      paga: { titulo: 'Quem paga', todos: 'Todos', valor: d => d.quem_paga || [], nome: (d, v) => ctrPaga(v || d.quem_paga[0], projetos()), sem: 'Não informado' },
      empresa: { titulo: 'Empresa', todos: 'Todas', valor: d => d.empresa, nome: d => d.empresa },
      fiscal: { titulo: 'Fiscal', todos: 'Todos', valor: d => d.fiscais || [], nome: (d, v) => v || d.fiscais[0], sem: 'Sem fiscal' },
      setor: { titulo: 'Setor', todos: 'Todos', valor: d => d.setor, nome: d => d.setor, sem: 'Sem setor' },
    },
    marcas: { meus: { rotulo: 'Sou gestor ou fiscal', vale: d => !!d.meu }, terceirizado: { rotulo: 'De terceirização', vale: d => !!d.terceirizado } },
    texto: d => [d.numero, d.empresa, d.objeto, d.setor, ...(d.fiscais || []), ...(d.gestores || [])].filter(Boolean).join(' '),
    antiga: d => ctrEncerrado(d, hoje()),
    ordenar: l => [...l].sort((a, b) => (ctrFim(a) || '9').localeCompare(ctrFim(b) || '9') || ctrNome(a).localeCompare(ctrNome(b), 'pt-BR')),
  }
}

// Uma frase e um botão principal. Só oferece o que a pessoa pode fazer.
function ctrPasso(d, h) {
  const p = d.pode || {}, v = ctrVez(d, h), se = (pode, acao, rotulo) => pode ? { acao, rotulo } : {}, resta = (d.pct || 0) < 100
  const entregar = se(p.registrar && d.itens && resta, 'entregar', 'Registrar entrega')
  if (v === 'encerrado') return { texto: `Encerrado em ${ctrDia(d.encerrado_em)}. Continua aqui para consulta.` }
  if (v === 'vencido') return { texto: `Venceu em ${ctrDia(d.fim)}.${p.gerir ? ' Se foi prorrogado, atualize a vigência. Se acabou, encerre.' : ''}`, ...se(p.gerir, 'vigencia', 'Atualizar a vigência') }
  if (v === 'atraso') return { texto: `O prazo de entrega era ${ctrDia(d.entrega_ate)}. Se já chegou, registre. Se não, cobre a empresa.`, ...(d.itens ? entregar : se(p.gerir, 'novo-item', 'Cadastrar o item')) }
  if (d.sem_usado && p.registrar) return { texto: 'O contrato já estava em andamento quando entrou aqui. Falta dizer quanto já foi usado; até lá, o saldo mostrado é o máximo possível.', acao: 'usado', rotulo: 'Dizer o já usado' }
  if (v === 'saldo') {
    if (ctrAcabou(d)) return { texto: 'O saldo acabou. Para receber mais, é preciso um termo aditivo ou nova compra.', ...se(p.gerir, 'encerrar', 'Encerrar o contrato') }
    return { texto: d.zerados ? `${ctrN(d.zerados, 'item está', 'itens estão')} sem saldo, e o contrato vai até ${ctrDia(d.fim)}.` : `Neste ritmo, ${d.itens > 1 ? `o saldo de ${d.acaba.item}` : 'o saldo'} acaba por volta de ${ctrDia(d.acaba.em)}, e o contrato vai até ${ctrDia(d.fim)}.`, ...entregar }
  }
  if (v === 'vence') return { texto: `Vence ${ctrEm(ctrDias(d.fim, h))}, ${ctrDia(d.fim)}. Para continuar, o termo precisa ser assinado antes de vencer.`, ...(p.gerir ? { acao: 'vigencia', rotulo: 'Registrar a prorrogação' } : entregar) }
  if (v === 'fiscal') return { texto: 'Ninguém foi indicado para fiscalizar este contrato.', ...se(p.gerir, 'pessoa', 'Indicar fiscal') }
  if (v === 'falta') {
    const f = d.faltas, acao = f.includes('itens') ? ['novo-item', 'Cadastrar o item'] : f.every(x => x === 'gestor') ? ['pessoa', 'Indicar gestor'] : ['editar', 'Completar o cadastro']
    return { texto: `Falta dizer ${ctrLista(f.map(x => CTR_FALTA[x]))}.`, ...(p.gerir ? { acao: acao[0], rotulo: acao[1] } : entregar) }
  }
  if (d.papel === 'resumo') return null
  if (d.tipo === 'unica') return resta ? { texto: d.entrega_ate ? `A entrega vence ${ctrEm(ctrDias(d.entrega_ate, h))}, ${ctrDia(d.entrega_ate)}.` : 'Esperando a entrega.', ...entregar } : { texto: 'Tudo recebido.', ...se(p.gerir, 'encerrar', 'Encerrar o contrato') }
  return { texto: d.tipo === 'mensal' ? `Em dia. Vai até ${ctrDia(d.fim)}.` : `${ctrResta(d)}.`, ...(d.tipo === 'consumo' ? entregar : {}) }
}

// A frase do alto da página
function ctrFrase(l, h) {
  const vivos = l.filter(d => !ctrEncerrado(d, h)), n = v => vivos.filter(d => ctrVez(d, h) === v).length, base = ctrN(vivos.length, 'contrato', 'contratos')
  if (!vivos.length) return l.length ? 'Nenhum contrato valendo hoje.' : ''
  const pede = [n('vencido') && ctrN(n('vencido'), 'vencido', 'vencidos'), n('atraso') && `${n('atraso')} com entrega atrasada`, n('saldo') && `${n('saldo')} com saldo acabando`, n('vence') && ctrN(n('vence'), 'vence', 'vencem') + ` em até ${CTR_JANELA} dias`, n('fiscal') && `${n('fiscal')} sem fiscal`].filter(Boolean)
  return pede.length ? `${base}: ${ctrLista(pede)}.` : `${base}. Nenhum vencido nem perto de vencer.`
}

// Itens copiados do Excel: descrição, unidade, quantidade, preço e já usado, separados por tabulação ou ponto e vírgula. { itens, erros }
function ctrColar(texto) {
  const itens = [], erros = []
  String(texto || '').split(/\r?\n/).forEach((linha, n) => {
    if (!linha.trim()) return
    const c = linha.split(/\t|;/).map(x => x.trim()), curta = c.length === 2, q = ctrLer(curta ? c[1] : c[2]), preco = curta ? null : ctrLer(c[3]), usado = curta ? null : ctrLer(c[4])
    if (!itens.length && !erros.length && c.length > 1 && Number.isNaN(q) && /quant|qtd/i.test(linha)) return   // linha de título
    if (c[0].length < 2) erros.push(`Linha ${n + 1}: falta a descrição.`)
    else if (!q || Number.isNaN(q)) erros.push(`Linha ${n + 1}: não achei a quantidade de "${c[0].slice(0, 40)}".`)
    else if (Number.isNaN(preco) || Number.isNaN(usado)) erros.push(`Linha ${n + 1}: confira o preço e o já usado de "${c[0].slice(0, 40)}".`)
    else itens.push({ descricao: c[0].slice(0, 300), unidade: curta ? null : c[1] || null, quantidade: q, preco, usado_antes: usado })
  })
  return { itens, erros }
}

if (typeof module !== 'undefined') module.exports = { CTR_TIPO, CTR_ARQUIVOS, CTR_JANELA, CTR_FALTA, ctrLer, ctrNum, ctrReais, ctrUn, ctrQtd, ctrVez, ctrSelo, ctrResta, ctrPasso, ctrFrase, ctrFaixa, ctrColar, ctrDias, ctrDef }
