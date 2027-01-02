// Contratos — rótulos, frases e leitura do que se digita, sem tela (migrations 484 e 485). Prefixo ctr. Testável em Node.
// As contas (usado, saldo, ritmo, recebido, pago, limite) são do banco; aqui só viram frase. O que a pessoa não pode ver nem chega.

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
const CTR_MES = { ok: ['Feito', 'feito'], ressalva: ['Feito, com ressalva', 'alerta'], nao: ['Não foi feito', 'erro'] }
const CTR_PROBLEMA = { atraso: 'Atraso', qualidade: 'Qualidade', quantidade: 'Quantidade a menos', pessoal: 'Pessoal da empresa', documento: 'Documentação', outro: 'Outro' }
const CTR_DECISAO = { prorrogar: 'Prorrogar', comprar: 'Fazer nova compra', acabar: 'Deixar acabar' }
// Os passos da prorrogação, na ordem (os códigos são os de _ct_passos, no banco; o teste compara)
const CTR_PASSOS = {
  edital: ['O edital ou o contrato prevê a prorrogação', 'art. 107'], empresa: ['A empresa aceitou continuar, por escrito', 'art. 107'], preco: ['O preço segue vantajoso, com ateste', 'art. 107'],
  credito: ['Há crédito no orçamento', 'art. 106'], regular: ['As certidões da empresa estão em dia', 'art. 91'], juridico: ['O jurídico deu parecer sobre o termo', 'art. 53'],
}
const CTR_LEI = { 14133: 'Lei 14.133/2021, a atual', 8666: 'Lei 8.666/1993, a antiga' }
const CTR_AVALIA = { boa: 'Boa', regular: 'Regular', ruim: 'Ruim' }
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
// Endereço do contrato no site do Portal Nacional de Contratações Públicas, pelo número de controle de lá
const ctrNoPortal = c => { const m = /^(\d{14})-\d+-(\d+)\/(\d{4})$/.exec(c || ''); return m ? `https://pncp.gov.br/app/contratos/${m[1]}/${m[3]}/${+m[2]}` : '' }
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
  problema: { rotulo: 'Problema com prazo vencido', curto: 'Problema', urgente: true },
  saldo: { rotulo: 'Saldo acaba antes do contrato', curto: 'Saldo acabando' }, vence: { rotulo: `Vence nos próximos ${CTR_JANELA} dias`, curto: 'Vence logo' },
  fiscal: { rotulo: 'Sem fiscal' }, mes: { rotulo: 'Mês por conferir' }, falta: { rotulo: 'Falta completar o cadastro', curto: 'Falta completar' }, ok: { rotulo: 'Em dia' }, encerrado: { rotulo: 'Encerrados' },
}
// Cada contrato fica num grupo só: o mais urgente
function ctrVez(d, h) {
  if (ctrEncerrado(d, h)) return 'encerrado'
  if (d.fim && d.fim < h) return 'vencido'
  if (d.entrega_ate && d.entrega_ate < h && (d.pct || 0) < 100) return 'atraso'
  if (d.problema_prazo && d.problema_prazo < h) return 'problema'
  if (ctrSaldoCurto(d)) return 'saldo'
  if (d.fim && ctrDias(d.fim, h) <= CTR_JANELA) return 'vence'
  const f = d.faltas || []
  return f.includes('fiscal') ? 'fiscal' : d.meses_falta ? 'mes' : f.length ? 'falta' : 'ok'
}
// O saldo em poucas palavras, para a linha da lista
function ctrResta(d) {
  if (d.tipo === 'mensal' || !d.itens) return d.fim ? `até ${ctrDia(d.fim)}` : ''
  if (d.tipo === 'unica') return d.pct >= 100 ? 'Recebido' : d.pct > 0 ? `${ctrNum(d.pct, 0)}% recebido` : 'Nada recebido ainda'
  if (ctrAcabou(d)) return 'Nada a receber'
  if (d.sem_usado) return 'Saldo a confirmar'
  return d.um && !d.um.por_valor ? `${Number(d.um.saldo) === 1 ? 'Resta' : 'Restam'} ${ctrQtd(d.um, d.um.saldo)}` : `Resta ${ctrNum(Math.max(0, 100 - d.pct), 0)}%`
}
const CTR_NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const ctrMaiuscula = s => s.charAt(0).toUpperCase() + s.slice(1)
const ctrMes = m => `${CTR_NOMES_MES[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`
// Quantos meses o prazo novo acrescenta: de 12/02/2027 a 12/02/2028 são 12
const ctrMesesEntre = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7)) + (Number(b.slice(8, 10)) - Number(a.slice(8, 10)) > 15 ? 1 : Number(b.slice(8, 10)) - Number(a.slice(8, 10)) < -15 ? -1 : 0)
// Meses acabados, do início do contrato até hoje ou o fim, do mais novo para o mais antigo
function ctrMesesAcabados(d, h) {
  const ate = [h, d.fim, d.encerrado_em].filter(Boolean).sort()[0], r = []
  for (let [a, m] = [Number((d.inicio || h).slice(0, 4)), Number((d.inicio || h).slice(5, 7))]; r.length < 600; m === 12 ? (a++, m = 1) : m++) {
    const k = `${a}-${String(m).padStart(2, '0')}-01`, ultimo = new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10), fecha = [ultimo, d.fim, d.encerrado_em].filter(Boolean).sort()[0]
    if (k > ate || fecha >= h) break
    r.unshift(k)
  }
  return r
}
// O que uma entrega deve ao Patrimônio. [texto, cor]; nulo quando nada dela vira bem
const ctrBens = b => !b ? null : b.falta > 0 ? [`${b.falta === 1 ? 'Falta 1 ficha' : `Faltam ${b.falta} fichas`} no Patrimônio`, 'alerta'] : b.fora ? [`Não vira ficha no Patrimônio: ${b.fora}`, 'neutro'] : [`${ctrN(Number(b.com_ficha), 'bem com ficha', 'bens com ficha')} no Patrimônio`, 'feito']
const ctrEm = n => n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`
// [texto, cor] no canto da linha
function ctrSelo(d, h) {
  const v = ctrVez(d, h)
  if (v === 'vencido') return [`Venceu há ${ctrN(-ctrDias(d.fim, h), 'dia', 'dias')}`, 'erro']
  if (v === 'atraso') return [`Atrasada há ${ctrN(-ctrDias(d.entrega_ate, h), 'dia', 'dias')}`, 'erro']
  if (v === 'problema') return [`Prazo venceu há ${ctrN(-ctrDias(d.problema_prazo, h), 'dia', 'dias')}`, 'erro']
  if (v === 'mes') return [d.meses_falta > 1 ? `${d.meses_falta} meses por conferir` : `Falta conferir ${ctrMes(d.mes_falta).split(' ')[0]}`, 'alerta']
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
    marcas: { meus: { rotulo: 'Sou gestor ou fiscal', vale: d => !!d.meu }, problema: { rotulo: 'Com problema em aberto', vale: d => d.problemas > 0 }, terceirizado: { rotulo: 'De terceirização', vale: d => !!d.terceirizado }, combustivel: { rotulo: 'Combustível da frota', vale: d => !!d.combustivel } },
    texto: d => [d.numero, d.empresa, d.objeto, d.setor, ...(d.fiscais || []), ...(d.gestores || [])].filter(Boolean).join(' '),
    antiga: d => ctrEncerrado(d, hoje()),
    ordenar: l => [...l].sort((a, b) => (ctrFim(a) || '9').localeCompare(ctrFim(b) || '9') || ctrNome(a).localeCompare(ctrNome(b), 'pt-BR')),
  }
}

// Uma frase e um botão principal. Só oferece o que a pessoa pode fazer.
function ctrPasso(d, h) {
  const p = d.pode || {}, v = ctrVez(d, h), se = (pode, acao, rotulo) => pode ? { acao, rotulo } : {}, resta = (d.pct || 0) < 100
  const entregar = d.combustivel ? se(d.frota && d.frota.abre, 'frota', 'Ver os abastecimentos') : se(p.registrar && d.itens && resta, 'entregar', 'Registrar entrega')   // combustível: o uso vem da Frota
  if (v === 'encerrado') return { texto: `Encerrado em ${ctrDia(d.encerrado_em)}. Continua aqui para consulta.` }
  if (v === 'vencido') return { texto: `Venceu em ${ctrDia(d.fim)}.${p.gerir ? ' Se o termo foi assinado antes de vencer, registre. Se acabou, encerre.' : ''}`, ...se(p.gerir, 'termo', 'Registrar o termo') }
  if (v === 'atraso') return { texto: `O prazo de entrega era ${ctrDia(d.entrega_ate)}. Se já chegou, registre. Se não, cobre a empresa.`, ...(d.itens ? entregar : se(p.gerir, 'novo-item', 'Cadastrar o item')) }
  if (v === 'problema') return { texto: `O prazo de um problema era ${ctrDia(d.problema_prazo)}. Se foi resolvido, registre. Se não, cobre a empresa e dê novo prazo.`, ...se(p.registrar, 'resolver', 'Dizer como foi resolvido') }
  if (d.sem_usado && p.registrar) return { texto: 'O contrato já estava em andamento quando entrou aqui. Falta dizer quanto já foi usado; até lá, o saldo mostrado é o máximo possível.', acao: 'usado', rotulo: 'Dizer o já usado' }
  if (v === 'saldo') {
    const cabe = ctrCabe(d)
    if (ctrAcabou(d)) return { texto: `O saldo acabou. ${cabe ? `Dá para acrescentar ${cabe}, por termo aditivo. Depois disso, só com nova compra.` : 'Para receber mais, é preciso um termo aditivo ou nova compra.'}`, ...se(p.gerir, 'termo', 'Registrar termo aditivo') }
    return { texto: d.zerados ? `${ctrN(d.zerados, 'item está', 'itens estão')} sem saldo, e o contrato vai até ${ctrDia(d.fim)}.` : `Neste ritmo, ${d.itens > 1 ? `o saldo de ${d.acaba.item}` : 'o saldo'} acaba por volta de ${ctrDia(d.acaba.em)}, e o contrato vai até ${ctrDia(d.fim)}.${cabe ? ` Dá para acrescentar ${cabe}, por termo aditivo.` : ''}`, ...entregar }
  }
  if (v === 'vence') {
    const q = d.prorroga, alto = `Vence ${ctrEm(ctrDias(d.fim, h))}, ${ctrDia(d.fim)}.`, mes = d.mes_falta ? ctrMes(d.mes_falta) : '', conferir = se(p.registrar && d.meses_falta, 'mes', `Conferir ${mes}`)
    if (d.papel === 'resumo') return { texto: alto }
    if (conferir.acao && !p.gerir) return { texto: `${alto} Antes, falta conferir ${d.meses_falta > 1 ? `${d.meses_falta} meses, a começar por ${mes}` : mes}.`, ...conferir }
    if (!q) return { texto: `${alto} Falta decidir se ele continua.`, ...se(p.registrar, 'decidir', 'Decidir o que fazer') }
    if (q.decisao !== 'prorrogar') return { texto: `${alto} ${q.decisao === 'comprar' ? 'Foi decidido fazer nova compra: confira se ela fica pronta a tempo.' : 'Foi decidido deixar acabar.'}`, ...(d.tipo === 'consumo' ? entregar : conferir) }
    return { texto: `${alto} ${q.faltam ? `Para prorrogar, ${q.faltam === 1 ? 'falta 1 passo' : `faltam ${q.faltam} passos`} e o termo assinado antes de vencer.` : 'Os passos estão cumpridos. Falta o termo, assinado antes de vencer.'}`, ...(p.gerir ? { acao: 'termo', rotulo: 'Registrar o termo' } : {}) }
  }
  if (v === 'mes') return { texto: d.meses_falta > 1 ? `Há ${d.meses_falta} meses acabados sem conferência. Comece por ${ctrMes(d.mes_falta)}.` : `${ctrMaiuscula(ctrMes(d.mes_falta))} acabou. O serviço foi feito?`, ...se(p.registrar, 'mes', `Conferir ${ctrMes(d.mes_falta)}`) }
  if (v === 'fiscal') return { texto: 'Ninguém foi indicado para fiscalizar este contrato.', ...se(p.gerir, 'pessoa', 'Indicar fiscal') }
  if (v === 'falta') {
    const f = d.faltas, acao = f.includes('itens') ? ['novo-item', 'Cadastrar o item'] : f.every(x => x === 'gestor') ? ['pessoa', 'Indicar gestor'] : ['editar', 'Completar o cadastro']
    return { texto: `Falta dizer ${ctrLista(f.map(x => CTR_FALTA[x]))}.`, ...(p.gerir ? { acao: acao[0], rotulo: acao[1] } : entregar) }
  }
  if (d.papel === 'resumo') return null
  if (d.tipo === 'unica') return resta ? { texto: d.entrega_ate ? `A entrega vence ${ctrEm(ctrDias(d.entrega_ate, h))}, ${ctrDia(d.entrega_ate)}.` : 'Esperando a entrega.', ...entregar } : { texto: 'Tudo recebido.', ...se(p.gerir, 'encerrar', 'Encerrar o contrato') }
  return { texto: d.tipo === 'mensal' ? `Em dia. Vai até ${ctrDia(d.fim)}.` : `${ctrResta(d)}.`, ...(d.tipo === 'consumo' ? entregar : {}) }
}

// Quanto ainda cabe de acréscimo, em palavras, quando o contrato tem um item só: "até 300 galões (25%)"
function ctrCabe(d) {
  const i = d.lista && d.lista.length === 1 && d.lista[0], n = i && d.cresce && Math.floor(d.cresce[i.id] * (i.por_valor ? 100 : 1)) / (i.por_valor ? 100 : 1)
  return n > 0 ? `até ${ctrQtd(i, n)}${d.termos.some(t => t.anulado == null && t.acrescimo > 0) ? '' : ` (${ctrNum(d.limite.pct)}%)`}` : ''
}
// Recebido × pago. [texto, cor]. Só compara quando o banco diz que os dois lados são conhecidos por inteiro.
function ctrDinheiro(d) {
  const m = d.dinheiro, falta = []
  if (d.valor != null && m.pago > d.valor + 0.005) return [`O pago passa do valor do contrato em ${ctrReais(m.pago - d.valor)}. Confira o valor, os termos e os empenhos.`, 'erro']
  if (m.a_pagar != null) return Math.abs(m.a_pagar) < 0.005 ? ['Tudo que foi recebido está pago.', ''] : m.a_pagar > 0 ? [`${ctrReais(m.a_pagar)} recebidos e ainda não pagos.`, 'alerta'] : [`Foi pago ${ctrReais(-m.a_pagar)} a mais do que o recebido aqui. Confira as entregas e as conferências.`, 'erro']
  if (!m.sabe_antes) falta.push('quanto já tinha sido pago antes')
  if (d.tipo === 'mensal' && !m.inteiro) return ['A diferença entre recebido e pago só aparece com todos os meses conferidos aqui, desde o início do contrato.', '']
  if (!m.inteiro) falta.push( !d.itens ? 'os itens' : d.sem_usado ? 'quanto já foi usado' : 'o preço dos itens')
  return [`Para comparar recebido com pago, falta ${ctrLista(falta)}.`, '']
}
// Até onde o contrato pode ir, em frases
function ctrLimite(d) {
  const l = d.limite, r = []
  if (l.base > 0) r.push(l.pode > 0 ? `Pode crescer mais ${ctrReais(l.pode)}: o limite é ${ctrNum(l.pct)}% de ${ctrReais(l.base)}${l.cresceu > 0 ? `, e já cresceu ${ctrReais(l.cresceu)}` : ''}.` : `Já cresceu ${ctrReais(l.cresceu)}, o limite de ${ctrNum(l.pct)}%. Para mais, só nova compra.`)
  if (l.fim_max) r.push(`Se for serviço ou fornecimento contínuo, pode ir até ${ctrDia(l.fim_max)}, com ${ctrNum(l.anos)} anos.`)
  if (l.base > 0 && l.suposto) r.push('A conta supõe que não houve aditivo antes de o contrato entrar aqui. Se houve, informe o valor inicial no cadastro.')
  return r
}
// O que o termo mudou, em palavras
function ctrTermo(t) {
  return [t.fim && `fim de ${ctrDia(t.fim_antes)} para ${ctrDia(t.fim)}`, ...t.itens.map(i => `${i.item}: ${i.quantidade > 0 ? 'mais' : 'menos'} ${ctrQtd(i, Math.abs(i.quantidade))}`), t.acrescimo > 0 && `acréscimo de ${ctrReais(t.acrescimo)}`, t.supressao > 0 && `redução de ${ctrReais(t.supressao)}`,
    t.valor_prazo > 0 && `${ctrReais(t.valor_prazo)} do período novo`, t.reajuste > 0 && `reajuste de ${ctrReais(t.reajuste)}`, t.valor_mensal != null && `${ctrReais(t.valor_mensal)} por mês`].filter(Boolean).join('; ')
}
const CTR_FORA = { cresce: 'acréscimo acima do limite', encolhe: 'redução acima do limite', prazo: 'prazo acima do máximo', vencido: 'assinado depois de vencer' }

// A frase do alto da página
function ctrFrase(l, h) {
  const vivos = l.filter(d => !ctrEncerrado(d, h)), n = v => vivos.filter(d => ctrVez(d, h) === v).length, base = ctrN(vivos.length, 'contrato', 'contratos')
  if (!vivos.length) return l.length ? 'Nenhum contrato valendo hoje.' : ''
  const pede = [n('vencido') && ctrN(n('vencido'), 'vencido', 'vencidos'), n('atraso') && `${n('atraso')} com entrega atrasada`, n('problema') && `${n('problema')} com problema fora do prazo`, n('saldo') && `${n('saldo')} com saldo acabando`, n('vence') && ctrN(n('vence'), 'vence', 'vencem') + ` em até ${CTR_JANELA} dias`, n('fiscal') && `${n('fiscal')} sem fiscal`, n('mes') && `${n('mes')} com mês por conferir`].filter(Boolean)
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

if (typeof module !== 'undefined') module.exports = { CTR_TIPO, CTR_ARQUIVOS, CTR_JANELA, CTR_FALTA, ctrLer, ctrNum, ctrReais, ctrUn, ctrQtd, ctrVez, ctrSelo, ctrResta, ctrPasso, ctrFrase, ctrFaixa, ctrColar, ctrDias, ctrDef, CTR_MES, CTR_PASSOS, CTR_PROBLEMA, CTR_DECISAO, CTR_FORA, ctrMes, ctrMesesEntre, ctrMesesAcabados, ctrDinheiro, ctrLimite, ctrTermo, ctrCabe, ctrBens, ctrPaga, ctrDia, ctrN, ctrEncerrado, ctrNome, ctrMaiuscula, ctrCnpj, ctrNoPortal }
