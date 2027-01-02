// ── Sigabio — PRADA: regras (prefixo `prd`) ─────────────────────────────
// Fonte ÚNICA das contas e das regras do Projeto de Recomposição de Áreas Degradadas e/ou Alteradas.
// Funções puras: não tocam na tela nem na rede. A tela, o Word e os testes leem daqui.
//
// De onde vem cada regra:
//   Lidos no texto publicado pela SEMA em 01/01/2027:
//     Decreto AC 9.025/2018 — adesão, conteúdo do PRADA, métodos, prazos, automonitoramento
//     Lei AC 3.349/2017     — PRA-Acre
//     Catálogo de SAFs do Acre, 2ª edição (SEMAPI/GIZ, 2022) — os 12 modelos e as densidades
//   Citados, mas NÃO relidos na fonte (o planalto.gov.br não abre daqui) — conferir antes de usar para valer:
//     Lei 12.651/2012, arts. 4º, 12, 15, 61-A, 61-B, 66 e 67; Decreto 7.830/2012, art. 19
// O que NÃO tem fonte oficial é parâmetro de trabalho e a tela diz isso (PRD_PARAMETROS).

const PRD_PARAMETROS = { replantio: 10, espPlantio: [3, 2], espMisto: [5, 4], cercaMHa: 400, fios: 5 }

const PRD_TIPOS = {
  APP_CURSO: { nome: 'APP de curso d\'água', grupo: 'APP' },
  APP_NASCENTE: { nome: 'APP de nascente', grupo: 'APP' },
  APP_LAGO: { nome: 'APP de lago ou lagoa', grupo: 'APP' },
  RL: { nome: 'Reserva Legal', grupo: 'RL' },
  UR: { nome: 'Uso restrito (25° a 45°)', grupo: 'RL' },   // segue as regras da RL (Decreto 9.025, art. 11)
}
const PRD_PERIODO = { AC: 'Consolidada (até 22/07/2008)', AA: 'Aberta depois de 22/07/2008' }
const PRD_SITUACAO = {
  limpo: { nome: 'Pasto limpo', nota: 'menos de 1.500 nativas por hectare com 0,5 m ou mais; o capim predomina' },
  sujo: { nome: 'Pasto sujo', nota: '1.500 nativas por hectare ou mais, disputando espaço com o capim' },
  fina: { nome: 'Capoeira fina', nota: 'vegetação secundária inicial, quase sem capim' },
  media: { nome: 'Capoeira média', nota: 'vegetação secundária média, adensada, com serapilheira' },
}
const PRD_TERRENO = { firme: 'Terra firme', baixada: 'Baixada' }
const PRD_METODO = {
  regeneracao: { nome: 'Condução da regeneração natural', app: 'art. 7º, I', rl: 'arts. 8º, II, e 9º' },
  plantio: { nome: 'Plantio de nativas', app: 'art. 7º, II', rl: 'art. 8º, I' },
  misto: { nome: 'Plantio de nativas com regeneração', app: 'art. 7º, III', rl: 'art. 8º, I e II' },
  saf: { nome: 'Sistema agroflorestal', app: 'art. 7º, IV', rl: 'art. 8º, § 2º' },
}

// Origem: classificação deste protótipo, a conferir com a Lista de Espécies da Resolução Conjunta CEMACT/CFE/CEDRFS 01/2018.
// 'conferir' = nativa do Brasil, com ocorrência natural no Acre a confirmar. 'anual' = lavoura, fica fora da conta de mudas.
const PRD_ESPECIES = {
  'Abacaxi': ['Ananas comosus', 'conferir'], 'Açaí solteiro': ['Euterpe precatoria', 'nativa'], 'Açaí touceira': ['Euterpe oleracea', 'conferir'],
  'Araçá-boi': ['Eugenia stipitata', 'nativa'], 'Árvore de dossel': ['espécie a escolher', 'nativa'], 'Árvore de PFNM': ['espécie a escolher', 'nativa'],
  'Árvore leguminosa': ['espécie a escolher', 'nativa'], 'Banana': ['Musa sp.', 'exotica'], 'Cacau': ['Theobroma cacao', 'nativa'],
  'Cacau ou cupuaçu': ['Theobroma spp.', 'conferir'], 'Café': ['Coffea spp.', 'exotica'], 'Castanheira': ['Bertholletia excelsa', 'nativa'],
  'Cultura anual de baixada': ['espécie a escolher', 'anual'], 'Cupuaçu': ['Theobroma grandiflorum', 'conferir'], 'Ingá': ['Inga spp.', 'nativa'],
  'Palmeira de baixada': ['espécie a escolher', 'nativa'], 'Pupunha': ['Bactris gasipaes', 'nativa'], 'Seringueira': ['Hevea brasiliensis', 'nativa'],
  'Urucum': ['Bixa orellana', 'nativa'], 'Nativas diversas': ['lista a definir', 'nativa'],
}

// [espécie, plantas por hectare]; a mesma espécie em duas linhas de plantio já vem somada.
const PRD_SAFS = [
  { id: '01A', onde: ['firme'], areas: ['RL', 'APP'], sit: ['limpo', 'sujo'], dens: 2455, plantas: [['Abacaxi', 1363], ['Açaí touceira', 608], ['Café', 227], ['Árvore de dossel', 75], ['Seringueira', 182]] },
  { id: '01B', onde: ['baixada'], areas: ['APP'], sit: [], dens: 1332, plantas: [['Açaí touceira', 444], ['Árvore de dossel', 111], ['Cultura anual de baixada', 333], ['Açaí solteiro', 111], ['Cacau ou cupuaçu', 111], ['Seringueira', 222]] },
  { id: '02', onde: ['firme'], areas: ['RL', 'APP'], sit: ['limpo', 'sujo'], dens: 1458, plantas: [['Açaí solteiro', 625], ['Banana', 417], ['Árvore leguminosa', 208], ['Árvore de dossel', 208]] },
  { id: '03', onde: ['firme'], areas: ['RL', 'APP'], sit: ['limpo', 'sujo'], dens: 1561, plantas: [['Banana', 833], ['Açaí solteiro', 416], ['Árvore de dossel', 156], ['Árvore de PFNM', 156]] },
  { id: '04', onde: ['firme'], areas: ['RL', 'APP'], sit: ['limpo', 'sujo'], dens: 1728, plantas: [['Açaí solteiro', 852], ['Banana', 417], ['Castanheira', 42], ['Seringueira', 417]] },
  { id: '05A', onde: ['baixada'], areas: ['APP'], sit: ['limpo', 'sujo'], dens: 2423, plantas: [['Açaí touceira', 303], ['Banana', 682], ['Ingá', 227], ['Árvore de dossel', 227], ['Cacau', 227], ['Palmeira de baixada', 454], ['Seringueira', 303]] },
  { id: '05B', onde: ['firme'], areas: ['RL', 'APP'], sit: ['limpo', 'sujo'], dens: 2423, plantas: [['Açaí touceira', 303], ['Banana', 682], ['Ingá', 227], ['Árvore de dossel', 227], ['Cupuaçu', 227], ['Pupunha', 454], ['Seringueira', 303]] },
  { id: '06', onde: ['baixada'], areas: ['APP'], sit: ['limpo', 'sujo'], dens: 1112, plantas: [['Cacau', 278], ['Árvore de dossel', 278], ['Ingá', 139], ['Árvore de PFNM', 139], ['Banana', 278]] },
  { id: '07', onde: ['firme'], areas: ['RL', 'APP'], sit: ['limpo', 'sujo'], dens: 2000, plantas: [['Banana', 800], ['Açaí touceira', 200], ['Árvore de PFNM', 200], ['Café', 800]] },
  { id: '08', onde: ['firme', 'baixada'], areas: ['RL', 'APP'], sit: ['limpo', 'sujo'], dens: 1800, plantas: [['Banana', 500], ['Açaí solteiro', 500], ['Cacau ou cupuaçu', 120], ['Araçá-boi', 120], ['Árvore de dossel', 120], ['Ingá', 120], ['Urucum', 120], ['Seringueira', 200]] },
  { id: '09A', onde: ['firme'], areas: ['RL'], sit: ['fina'], dens: 1222, plantas: [['Árvore de dossel', 55], ['Árvore de PFNM', 56], ['Banana', 667], ['Cacau', 222], ['Cupuaçu', 222]] },
  // o catálogo indica "capoeira fina" no quadro e descreve "capoeira média" na observação: aceitam-se as duas
  { id: '09B', onde: ['firme', 'baixada'], areas: ['RL', 'APP'], sit: ['fina', 'media'], dens: 555, plantas: [['Árvore de dossel', 55], ['Árvore de PFNM', 56], ['Cacau', 222], ['Cupuaçu', 222]] },
]
const prdSaf = id => PRD_SAFS.find(s => s.id === id) || null
const prdSafNome = s => `SAF ${s.id}: ${s.plantas.map(p => p[0].toLowerCase().replace('pfnm', 'PFNM')).join(', ')}`
// Parte das plantas que é exótica. A lei limita a ÁREA com exóticas a 50%: isto é só um sinal para conferir.
function prdExoticas(s) {
  const t = s.plantas.filter(p => PRD_ESPECIES[p[0]][1] !== 'anual').reduce((a, p) => a + p[1], 0)
  return s.plantas.filter(p => PRD_ESPECIES[p[0]][1] === 'exotica').reduce((a, p) => a + p[1], 0) / t * 100
}

const prdGrupo = a => PRD_TIPOS[a.tipo].grupo
const prdNum = v => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isFinite(n) ? n : 0 }
const prdF = (n, c = 2) => Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })
const prdInt = n => Math.round(n || 0).toLocaleString('pt-BR')
const prdPequena = im => prdNum(im.mf) > 0 && prdNum(im.mf) <= 4
const prdFamiliar = im => prdPequena(im) && !!im.familiar

// ── Datas (sempre texto AAAA-MM-DD, sem fuso) ───────────────────────────
function prdSomaAnos(iso, n) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); if (!m) return ''
  const a = +m[1] + n, bis = (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0
  return `${a}-${m[2]}-${m[2] === '02' && m[3] === '29' && !bis ? '28' : m[3]}`
}
const prdDataBR = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : '' }

// ── Faixa de APP: cheia (art. 4º) e mínima a recompor em área consolidada (art. 61-A) ──
function prdFaixaApp({ tipo, largura, mf, consolidada }) {
  const L = prdNum(largura), m = prdNum(mf)
  if (tipo === 'APP_NASCENTE') return { cheia: 50, minima: consolidada ? 15 : 50, base: consolidada ? 'Lei 12.651/2012, art. 61-A, § 5º' : 'Lei 12.651/2012, art. 4º, IV' }
  if (tipo === 'APP_LAGO') {   // largura = superfície em hectares
    const cheia = L <= 20 ? 50 : 100
    return { cheia, minima: consolidada ? (m <= 1 ? 5 : m <= 2 ? 8 : m <= 4 ? 15 : 30) : cheia, base: consolidada ? 'Lei 12.651/2012, art. 61-A, § 6º' : 'Lei 12.651/2012, art. 4º, II, a' }
  }
  const cheia = L < 10 ? 30 : L <= 50 ? 50 : L <= 200 ? 100 : L <= 600 ? 200 : 500
  if (!consolidada) return { cheia, minima: cheia, base: 'Lei 12.651/2012, art. 4º, I' }
  if (m <= 4) return { cheia, minima: m <= 1 ? 5 : m <= 2 ? 8 : 15, base: `Lei 12.651/2012, art. 61-A, § ${m <= 1 ? '1º' : m <= 2 ? '2º' : '3º'}` }
  if (m <= 10 && L <= 10) return { cheia, minima: 20, base: 'Decreto 7.830/2012, art. 19, § 4º, I' }
  return { cheia, minima: Math.min(100, Math.max(30, L / 2)), base: 'Decreto 7.830/2012, art. 19, § 4º, II' }
}
// Teto do art. 61-B: soma das APPs (faixa do art. 61-A) limitada a uma parte do imóvel
const prdTeto61B = im => { const m = prdNum(im.mf), a = prdNum(im.area); return m > 0 && m <= 2 ? a * .1 : m > 0 && m <= 4 ? a * .2 : null }

// ── Reserva Legal ───────────────────────────────────────────────────────
// Até 4 módulos: vale a vegetação que havia em 22/07/2008 (art. 67), até o percentual do art. 12.
// A APP que está em recomposição conta para a RL (art. 15, II); por isso o que falta fora dela sai em `foraApp`.
function prdReservaLegal(im, areas = []) {
  const area = prdNum(im.area), veg = prdNum(im.vegAtual), v08 = prdNum(im.veg2008), pct = prdNum(im.pctRL) || 80
  if (!area) return null
  const art67 = prdPequena(im), cheia = area * pct / 100
  const sem2008 = art67 && String(im.veg2008 ?? '').trim() === ''
  const exigida = art67 && !sem2008 ? Math.min(cheia, v08) : cheia
  const deficit = Math.max(0, exigida - veg), app = prdSoma(areas.filter(a => prdGrupo(a) === 'APP'))
  return { pct, cheia, exigida, veg, deficit, excedente: Math.max(0, veg - exigida), foraApp: Math.max(0, deficit - app), art67, sem2008 }
}
const prdSoma = areas => areas.reduce((s, a) => s + prdNum(a.ha), 0)

// ── Cronograma (Decreto 9.025, arts. 7º e 8º) ───────────────────────────
const prdPrazo = a => prdGrupo(a) === 'APP' ? { anos: 10, etapas: 5, base: 'art. 7º, § 3º' } : { anos: 20, etapas: 10, base: 'art. 8º, § 1º' }
const prdCarencia = a => !!a.carencia && prdGrupo(a) === 'APP'
const prdMaxEtapas = a => prdPrazo(a).etapas - (prdCarencia(a) ? 1 : 0)
const prdNEtapas = a => Math.min(prdMaxEtapas(a), Math.max(1, Math.round(prdNum(a.nEtapas)) || prdMaxEtapas(a)))
// Etapas de 2 anos contadas do TCA. Partes iguais, no número de etapas escolhido; a soma fecha com a área.
// Com carência de 3 anos (art. 7º, § 2º), a 1ª etapa só isola e observa.
function prdCronograma(a, dataTca) {
  const total = prdNum(a.ha), pz = prdPrazo(a), c = prdCarencia(a) ? 1 : 0, n = prdNEtapas(a), r4 = v => Math.round(v * 1e4) / 1e4
  const out = []; let ac = 0
  for (let i = 1; i <= c + n; i++) {
    const novo = i <= c ? 0 : i === c + n ? r4(total) : r4(total * (i - c) / n)
    out.push({ n: i, ini: prdSomaAnos(dataTca, (i - 1) * 2), fim: prdSomaAnos(dataTca, i * 2), ha: r4(novo - ac), acum: novo, minimo: c ? null : r4(total * Math.min(1, i / pz.etapas)), observa: i <= c })
    ac = novo
  }
  return out
}

// ── Mudas ───────────────────────────────────────────────────────────────
// Plantas por hectare de uma área, conforme o método
function prdPlantasHa(a) {
  if (a.metodo === 'saf') { const s = prdSaf(a.saf); return s ? s.plantas : [] }
  if (a.metodo === 'plantio' || a.metodo === 'misto') {
    const e = a.esp && prdNum(a.esp[0]) > 0 && prdNum(a.esp[1]) > 0 ? a.esp.map(prdNum) : a.metodo === 'plantio' ? PRD_PARAMETROS.espPlantio : PRD_PARAMETROS.espMisto
    return [['Nativas diversas', Math.round(1e4 / (e[0] * e[1]))]]
  }
  return []
}
function prdInsumos(p) {
  const rep = 1 + prdNum(p.param?.replantio) / 100, mapa = new Map(), nMax = Math.max(1, ...p.areas.map(a => prdCronograma(a, p.imovel.dataTca).length))
  const anuais = new Map(); let cerca = 0, semDesenho = false
  for (const a of p.areas) {
    const cr = prdCronograma(a, p.imovel.dataTca)
    for (const [esp, dens] of prdPlantasHa(a)) {
      const alvo = PRD_ESPECIES[esp][1] === 'anual' ? anuais : mapa
      if (!alvo.has(esp)) alvo.set(esp, { especie: esp, cientifico: PRD_ESPECIES[esp][0], origem: PRD_ESPECIES[esp][1], etapas: Array(nMax).fill(0) })
      cr.forEach((e, i) => { alvo.get(esp).etapas[i] += dens * e.ha * rep })
    }
    if (a.cercar !== false) { if (a.perimetro) cerca += a.perimetro; else { cerca += PRD_PARAMETROS.cercaMHa * prdNum(a.ha); semDesenho = true } }
  }
  const fechar = m => [...m.values()].map(x => { const e = x.etapas.map(v => Math.ceil(v - 1e-6)); return { ...x, etapas: e, total: e.reduce((s, v) => s + v, 0) } }).sort((x, y) => y.total - x.total)
  const mudas = fechar(mapa), comSolo = p.areas.filter(a => a.metodo !== 'regeneracao')
  return { mudas, anuais: fechar(anuais), nEtapas: nMax, total: mudas.reduce((s, x) => s + x.total, 0), porEtapa: Array.from({ length: nMax }, (_, i) => mudas.reduce((s, x) => s + x.etapas[i], 0)),
    cerca: Math.round(cerca), arame: Math.round(cerca * PRD_PARAMETROS.fios), semDesenho, amostras: comSolo.length, subamostras: comSolo.length * 5 }
}

// Relatório de automonitoramento a cada 2 anos da assinatura do TCA (Decreto 9.025, art. 17)
function prdAutomonitoramento(p) {
  const n = Math.max(0, ...p.areas.map(a => prdCronograma(a, p.imovel.dataTca).length))
  return Array.from({ length: n }, (_, i) => ({ n: i + 1, data: prdSomaAnos(p.imovel.dataTca, (i + 1) * 2) }))
}

// Método sugerido para a situação da área. É sugestão: quem decide é o técnico, e a regeneração depende do IMAC.
function prdSugerir(a, im) {
  if (a.sit === 'media') return { metodo: 'regeneracao', porque: 'a capoeira média já está em processo de sucessão' }
  if (a.sit === 'fina') return { metodo: 'misto', porque: 'a regeneração já começou; o plantio completa as falhas' }
  if (a.sit === 'sujo') return { metodo: 'misto', porque: 'há regenerantes, mas o capim ainda compete' }
  if (prdFamiliar(im)) return { metodo: 'saf', porque: 'poucos regenerantes, e a agricultura familiar pode usar agrofloresta' }
  return { metodo: 'plantio', porque: 'poucos regenerantes para depender só da regeneração' }
}
const prdSafsIndicados = a => PRD_SAFS.filter(s => prdSafServe(s, a))
const prdSafServe = (s, a) => s.onde.includes(a.terreno) && s.areas.includes(prdGrupo(a)) && (!s.sit.length || s.sit.includes(a.sit))

// ── Conferência ─────────────────────────────────────────────────────────
// nivel: 'erro' (contraria a regra) | 'falta' (sem isso não dá para protocolar) | 'atencao' (o técnico confere) | 'ok'
const prdCarOk = c => /^AC-?\d{7}-?[0-9A-F]{32}$/i.test(String(c || '').replace(/[.\s]/g, ''))
function prdConferir(p) {
  const r = [], im = p.imovel, add = (nivel, texto, base, onde) => r.push({ nivel, texto, base, onde })
  const D = 'Decreto 9.025/2018, '
  if (!im.car) add('falta', 'Informe o número do CAR: a inscrição é condição para aderir ao PRA-Acre.', 'Lei 3.349/2017, art. 5º, § 1º', 'imovel')
  else if (!prdCarOk(im.car)) add('erro', 'O número do CAR não está no formato do Acre (AC, 7 números e 32 caracteres).', 'SICAR', 'imovel')
  else add('ok', 'Número do CAR no formato certo. A situação da inscrição ainda precisa ser vista no SICAR.', 'Lei 3.349/2017, art. 5º, § 1º', 'imovel')
  if (!prdNum(im.area) || !prdNum(im.mf)) add('falta', 'Informe a área do imóvel e os módulos fiscais: os prazos e as faixas dependem disso.', 'Lei 12.651/2012, arts. 61-A e 67', 'imovel')
  if (!im.dataTca) add('falta', 'Informe a data prevista do TCA: os prazos contam da assinatura dele.', D + 'art. 7º, § 3º', 'imovel')
  if (!im.zona) add('atencao', 'Zona do ZEE não informada.', 'Lei 3.349/2017, art. 3º', 'imovel')
  { const f = [['titular', 'nome'], ['doc', 'CPF ou CNPJ'], ['endTitular', 'endereço']].filter(([k]) => !String(im[k] ?? '').trim()).map(x => x[1]); if (f.length) add('falta', `Dados do titular em branco: ${f.join(', ')}.`, D + 'art. 4º, § 1º, I; IN SEMA 2/2025, Anexo I', 'imovel') }
  if (!p.rt?.nome || !p.rt?.registro) add('falta', 'Informe o responsável técnico e o registro profissional.', 'Formalidade definida pelo IMAC (' + D + 'art. 3º, § 3º)', 'imovel')
  if (prdNum(im.pctRL) === 50) add('atencao', 'Reserva Legal calculada com 50%. A lei estadual fala em redução na Zona 1 "para fins de compensação ambiental": confirme com o Jurídico se vale para recompor.', 'Lei 1.904/2007, art. 40, X (redação da Lei 4.401/2024)', 'imovel')
  if (im.uc) add('atencao', 'Imóvel em unidade de conservação: o projeto segue também o Plano de Manejo.', D + 'art. 15', 'imovel')
  if (im.assentamento) add('atencao', 'Imóvel em assentamento: o TCA é firmado também com o órgão gestor.', D + 'art. 14', 'imovel')

  if (!p.areas.length) add('falta', 'Cadastre ao menos uma área a recompor.', D + 'art. 3º, § 1º', 'areas')
  if (prdNum(im.area) && prdSoma(p.areas) > prdNum(im.area) + .01) add('erro', `As áreas somam ${prdF(prdSoma(p.areas))} ha, mais do que o imóvel (${prdF(prdNum(im.area))} ha).`, 'Conta', 'areas')
  const rl = prdReservaLegal(im, p.areas), haRL = prdSoma(p.areas.filter(a => prdGrupo(a) === 'RL'))
  if (rl?.sem2008) add('falta', 'Informe a vegetação nativa que havia em 22/07/2008: no imóvel de até 4 módulos, é ela que define a Reserva Legal.', 'Lei 12.651/2012, art. 67', 'imovel')
  else if (rl && rl.foraApp > .01) {
    if (haRL + .01 < rl.foraApp) add('atencao', `Faltam ${prdF(rl.foraApp - haRL)} ha para cobrir o déficit estimado de Reserva Legal. Inclua a área ou trate o restante por compensação.`, 'Lei 12.651/2012, art. 66; IN SEMA 2/2025', 'areas')
    else add('ok', `As áreas de Reserva Legal (${prdF(haRL)} ha) cobrem o déficit estimado fora das APPs (${prdF(rl.foraApp)} ha).`, 'Lei 12.651/2012, arts. 15 e 66', 'areas')
  }
  const t61 = prdTeto61B(im), appAC = prdSoma(p.areas.filter(a => prdGrupo(a) === 'APP' && a.periodo === 'AC'))
  if (t61 != null && appAC > t61 + .01) add('atencao', `A APP consolidada a recompor (${prdF(appAC)} ha) passa do teto de ${prdF(t61)} ha para este tamanho de imóvel.`, 'Lei 12.651/2012, art. 61-B', 'areas')

  for (const a of p.areas) {
    const g = prdGrupo(a), n = a.nome || 'Área sem nome', s = a.metodo === 'saf' ? prdSaf(a.saf) : null, ad = (v, t, b) => add(v, `${n}: ${t}`, b, 'areas')
    if (!prdNum(a.ha)) { ad('falta', 'informe a área em hectares.', D + 'art. 3º, § 1º'); continue }
    if (a.metodo === 'saf' && g === 'APP' && !prdFamiliar(im)) ad('erro', 'agrofloresta com exóticas em APP só vale para pequena propriedade ou posse familiar, de até 4 módulos.', D + 'art. 7º, IV')
    if (a.metodo === 'saf' && !s) ad('falta', 'escolha o modelo de SAF.', 'Catálogo de SAFs do Acre')
    if (s && !prdSafServe(s, a)) ad('atencao', `o catálogo não indica o SAF ${s.id} para ${PRD_TERRENO[a.terreno].toLowerCase()}, ${PRD_SITUACAO[a.sit].nome.toLowerCase()} e ${g === 'APP' ? 'APP' : 'Reserva Legal'}.`, 'Catálogo de SAFs do Acre, 2ª edição')
    if (s && prdExoticas(s) > 50) ad('atencao', `${prdF(prdExoticas(s), 0)}% das plantas do SAF ${s.id} são exóticas. O limite de 50% é medido em área: confira o arranjo com o IMAC.`, D + (g === 'APP' ? 'art. 7º, IV' : 'art. 8º, § 2º, II'))
    if (a.metodo === 'regeneracao' || a.metodo === 'misto') {
      if (!String(a.justificativa || '').trim()) ad('falta', 'explique por que a regeneração é viável: o IMAC precisa constatar isso na análise.', D + (g === 'APP' ? 'art. 7º, § 1º' : 'art. 9º'))
      if (a.metodo === 'regeneracao' && a.sit === 'limpo') ad('atencao', 'pasto limpo tem poucos regenerantes. Sozinha, a regeneração pode não ser aceita.', 'Catálogo de SAFs do Acre, item 3.4')
    }
    if (a.carencia && g !== 'APP') ad('erro', 'a carência de 3 anos só existe para APP.', D + 'art. 7º, § 2º')
    if (prdCarencia(a)) ad('atencao', 'carência de 3 anos para observar a regeneração. Se não vingar, o plantio começa no 4º ano, e tudo termina em 10.', D + 'art. 7º, § 2º')
    if (g === 'RL' && a.periodo === 'AC' && prdPequena(im)) ad('atencao', 'em imóvel de até 4 módulos, a Reserva Legal aberta até 2008 pode não ter de ser recomposta.', 'Lei 12.651/2012, art. 67')
    if (a.periodo === 'AA') ad('atencao', 'aberta depois de 22/07/2008: o TCA não suspende a punição dessas infrações.', D + 'art. 19, § 2º')
    const cr = prdCronograma(a, im.dataTca || '2000-01-01')
    if (cr.some(e => e.minimo != null && e.acum + 1e-3 < e.minimo) || cr.length > prdPrazo(a).etapas) ad('erro', 'o cronograma não cumpre o mínimo a cada 2 anos.', D + prdPrazo(a).base)
  }
  if (p.areas.length && !r.some(x => x.texto.includes('cronograma não cumpre')) && im.dataTca) add('ok', 'O cronograma cumpre o mínimo a cada 2 anos: 1/5 na APP e 1/10 na Reserva Legal.', D + 'arts. 7º, § 3º, e 8º, § 1º', 'cronograma')
  const ord = { erro: 0, falta: 1, atencao: 2, ok: 3 }
  return r.map((x, i) => [x, i]).sort((x, y) => ord[x[0].nivel] - ord[y[0].nivel] || x[1] - y[1]).map(x => x[0])
}

if (typeof module !== 'undefined') module.exports = { PRD_SAFS, PRD_ESPECIES, PRD_TIPOS, PRD_METODO, prdSaf, prdExoticas, prdNum, prdF, prdSomaAnos, prdFaixaApp, prdTeto61B, prdReservaLegal, prdCronograma, prdNEtapas, prdMaxEtapas, prdInsumos, prdAutomonitoramento, prdSugerir, prdSafsIndicados, prdConferir, prdCarOk, prdPlantasHa, prdSoma, prdPrazo }
