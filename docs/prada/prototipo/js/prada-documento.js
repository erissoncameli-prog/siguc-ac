// ── Sigabio — PRADA: minuta em Word no padrão dos documentos da SEMA, e planilha (prefixo `prw`) ──────────
// A SEMA não publica um modelo próprio de PRADA. A forma junta três peças oficiais do site dela:
//   cabeçalho, faixas cinza e parágrafos numerados ... Nota Técnica nº 18/2026/SEMA (SEI 0024148032)
//   ordem dos itens 1 a 10 .......................... Guia para Elaboração de Subprojetos do PRA (Edital 001/2020, Anexo II)
//   campos do titular, do imóvel e do técnico ....... Requerimento da IN SEMA nº 2/2025 (Anexo I) e item 1.8 do Guia
// Conteúdo mínimo: planejamento, metodologias, cronograma e insumos (Decreto 9.025/2018, art. 3º, § 1º).
// O que falta sai como campo em branco, nunca inventado. Biblioteca docx 9.19.

const PRW_ORGAO = ['ESTADO DO ACRE', 'SECRETARIA DE ESTADO DO MEIO AMBIENTE'], PRW_ENDERECO = 'Rua Benjamin Constant, Nº 856, Primeiro e segundo piso - Bairro Centro, Rio Branco/AC, CEP 69902-062', PRW_SITIO = 'www.sema.ac.gov.br'

// conf: itens da conferência (regras e mapas). As folhas de mapa entram em páginas próprias, deitadas, no tamanho exato do papel.
async function prwWord(p, { conf = prdConferir(p) } = {}) {
  const D = docx, im = p.imovel, rt = p.rt, CZ = '595959', FAIXA = 'E6E6E6', LARG = 9638, TAM = 24, t_ = v => String(v ?? '').trim()
  const preso = t => String(t).replace(/(arts?\.|§|[nN]º|Lei|Zona) (?=\d|nº)/g, '$1\u00a0').replace(/(\d) (ha|m|anos)\b/g, '$1\u00a0$2')   // não separa "§ 2º" nem "2,77 ha" na quebra da linha
  const runs = (t, o = {}) => preso(t).split(/\*\*(.+?)\*\*/g).map((s, i) => s && new D.TextRun({ text: s, ...o, ...(i % 2 ? { bold: true } : {}) })).filter(Boolean)
  const JUST = D.AlignmentType.JUSTIFIED, faixa = { type: D.ShadingType.CLEAR, fill: FAIXA, color: 'auto' }, rec = [{ type: D.TabStopType.LEFT, position: 1134 }]
  const par = (t, o = {}, r = {}) => new D.Paragraph({ alignment: JUST, spacing: { after: 120 }, children: runs(t, r), ...o })
  // numeração do padrão da SEMA: "1.  TÍTULO" em faixa cinza e "1.1.  texto". Escrita no texto, para valer igual em qualquer editor.
  let S = 0, I = 0, Q = 0, A = 0; const marca = (t, o = {}) => new D.TextRun({ ...o, children: [t, new D.Tab()] })
  const sec = t => { S++; I = 0; return new D.Paragraph({ heading: D.HeadingLevel.HEADING_1, shading: faixa, tabStops: rec, spacing: { before: 200, after: 120 }, keepNext: true, children: [marca(`${S}.`, { bold: false }), new D.TextRun(t)] }) }
  const num = (t, o = {}) => { I++; A = 0; return new D.Paragraph({ alignment: JUST, tabStops: rec, spacing: { after: 120 }, children: [marca(`${S}.${I}.`), ...runs(t)], ...o }) }
  const al = t => new D.Paragraph({ alignment: JUST, indent: { left: 1134, hanging: 425 }, tabStops: rec, spacing: { after: 60 }, children: [marca(`${String.fromCharCode(97 + A++)})`), ...runs(t)] })
  const tit = (t, o = {}) => new D.Paragraph({ heading: D.HeadingLevel.HEADING_1, shading: faixa, spacing: { before: 200, after: 120 }, keepNext: true, children: [new D.TextRun(t)], ...o })
  const quadro = t => new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { before: 80, after: 60 }, keepNext: true, children: [new D.TextRun({ text: `Quadro ${String(++Q).padStart(2, '0')} - ${t}`, size: 20 })] })
  const esp = () => new D.Paragraph({ spacing: { after: 0, line: 200, lineRule: D.LineRuleType.EXACT }, children: [] })
  const b = { style: D.BorderStyle.SINGLE, size: 4, color: '000000' }, B = { top: b, bottom: b, left: b, right: b }, M = { top: 40, bottom: 40, left: 85, right: 85 }
  const cel = (t, w, o = {}) => new D.TableCell({ width: { size: w, type: D.WidthType.DXA }, columnSpan: o.span, margins: M, verticalAlign: D.VerticalAlign.CENTER, shading: o.cab ? faixa : undefined, borders: B,
    children: [new D.Paragraph({ alignment: o.num ? D.AlignmentType.RIGHT : o.cab ? D.AlignmentType.CENTER : D.AlignmentType.LEFT, keepNext: !!(o.cab || o.junto), children: o.cru || runs(t, { size: o.tam || 20, bold: !!(o.cab || o.neg) }) })] })
  // colunas: [título, peso, é número?]
  const tab = (cols, linhas, o = {}) => { const s = cols.reduce((x, c) => x + c[1], 0), ws = cols.map(c => Math.round(LARG * c[1] / s))
    return new D.Table({ width: { size: LARG, type: D.WidthType.DXA }, columnWidths: ws, layout: D.TableLayoutType.FIXED, rows: [new D.TableRow({ tableHeader: true, cantSplit: true, children: cols.map((c, i) => cel(c[0], ws[i], { cab: true, tam: o.tam })) }),
      ...linhas.map((l, j) => new D.TableRow({ cantSplit: true, children: l.map((v, i) => cel(String(v), ws[i], { num: cols[i][2], tam: o.tam, neg: o.total && j === linhas.length - 1, junto: linhas.length <= 14 && j < linhas.length - 1 })) }))] }) }
  // formulário oficial: "Rótulo: valor" dentro da célula. Cada linha soma 12 partes: [rótulo, valor, partes]
  const form = ls => { const u = LARG / 12; return new D.Table({ width: { size: LARG, type: D.WidthType.DXA }, columnWidths: Array(12).fill(Math.round(u)), layout: D.TableLayoutType.FIXED, rows: ls.map((l, j) => new D.TableRow({ cantSplit: true, height: { value: 340, rule: D.HeightRule.ATLEAST },
    children: l.map(([r, v, n]) => cel('', Math.round(u * n), { span: n, junto: j < ls.length - 1, cru: [new D.TextRun({ text: r + ': ', size: 20, bold: true }), new D.TextRun({ text: t_(v), size: 20 })] })) })) }) }
  const fols = await prmFolhas(p), px = mm => mm / 25.4 * 96, gms = prmGms, brasao = (await prmBrasao()).bytes

  const familiar = prdFamiliar(im), rl = prdReservaLegal(im, p.areas), ins = prdInsumos(p), auto = prdAutomonitoramento(p), cena = prmCena(p), nome = t_(im.nome) || '______________________'
  const app = prdSoma(p.areas.filter(a => prdGrupo(a) === 'APP')), haRL = prdSoma(p.areas.filter(a => prdGrupo(a) === 'RL')), total = app + haRL, un = n => n === 1 ? 'módulo fiscal' : 'módulos fiscais', anos = p.areas.length ? ins.nEtapas * 2 : '____'
  const D9 = 'Decreto Estadual nº 9.025/2018', quais = f => { const v = p.areas.filter(f); return v.length === p.areas.length ? 'em todas as áreas' : 'em ' + v.map(a => a.nome || 'área sem nome').join(', ').replace(/, ([^,]*)$/, ' e $1') }
  const bar = t => new D.Paragraph({ shading: faixa, spacing: { after: 0 }, children: runs(t, { bold: true }) }), vao = () => new D.Paragraph({ spacing: { after: 0, line: 80, lineRule: D.LineRuleType.EXACT }, children: [] }), c = []

  c.push(new D.Paragraph({ spacing: { before: 60, after: 160 }, children: [new D.TextRun({ text: 'Projeto de Recomposição de Áreas Degradadas e/ou Alteradas - PRADA', bold: true, size: 26 })] }),
    bar('PROCESSO Nº ____________________________'), vao(), bar(`INTERESSADO: ${t_(im.titular).toUpperCase() || '____________________________'}`), vao(), bar('DESTINO: ESCRITÓRIO DO CAR E DO PRA-ACRE (SEMA/IMAC)'), vao())
  if (p.demo) c.push(par('**DOCUMENTO DE DEMONSTRAÇÃO. O IMÓVEL E OS NÚMEROS SÃO INVENTADOS.**', { alignment: D.AlignmentType.CENTER, spacing: { before: 120, after: 60 } }))

  c.push(sec('DESCRIÇÃO DO OBJETO'), num(`Recomposição de **${prdF(total)} ha** no imóvel rural ${nome}: ${prdF(app)} ha em Área de Preservação Permanente (APP) e ${prdF(haRL)} ha em Reserva Legal ou uso restrito.`),
    num(`Programa: Programa de Regularização Ambiental do Estado do Acre (PRA-Acre).${familiar ? ` Projeto simplificado, de pequena propriedade ou posse rural familiar (${D9}, art. 3º, § 3º).` : ''}`),
    num('Identificação do proprietário ou possuidor:', { keepNext: true }), form([[['Nome', im.titular, 8], ['CPF ou CNPJ', im.doc, 4]], [['Endereço', im.endTitular, 8], ['Bairro', im.bairro, 4]], [['Município', im.munTitular, 5], ['Telefone fixo', im.fone, 3], ['Celular', im.celular, 4]], [['E-mail', im.email, 12]]]), esp(),
    num('Informações do imóvel rural:', { keepNext: true }), form([[['Registro no CAR', im.car, 12]], [['Nome do imóvel rural', im.nome, 7], ['Município', im.municipio, 5]], [['Endereço', im.endImovel, 12]], [['Área', prdNum(im.area) ? `${prdF(prdNum(im.area))} ha` : '', 4], ['Módulos fiscais', prdNum(im.mf) ? prdF(prdNum(im.mf)) : '', 4], ['Zona do ZEE-AC', im.zona, 4]],
      ...(t_(im.assentamento) ? [[['Projeto de assentamento', im.assentamento, 12]]] : []), ...(t_(im.uc) ? [[['Unidade de conservação', im.uc, 12]]] : [])]), esp(),
    num('Responsável técnico:', { keepNext: true }), form([[['Nome', rt.nome, 8], ['CPF', rt.cpf, 4]], [['Formação profissional', rt.formacao, 5], ['Registro', rt.registro, 4], ['ART nº', rt.art, 3]], [['Endereço', rt.endereco, 8], ['Telefone', rt.fone, 4]], [['CTF (Ibama) nº', rt.ctf, 5], ['E-mail', rt.email, 7]]]), esp())

  c.push(sec('JUSTIFICATIVA'), num(`A Lei Federal nº 12.651/2012, art. 59, prevê os Programas de Regularização Ambiental nos Estados. No Acre, o programa foi instituído pela Lei Estadual nº 3.349/2017 e regulamentado pelo ${D9}.`),
    num(`O ${D9}, art. 3º, § 1º, pede que o PRADA traga o planejamento, as metodologias, o cronograma e os insumos. Neste projeto, eles estão nos itens 5, 4, 10 e 7.`))
  if (rl) c.push(num(rl.deficit > 0 ? `O imóvel tem ${prdF(rl.veg)} ha de vegetação nativa e a Reserva Legal exigida é de ${prdF(rl.exigida)} ha. O déficit estimado é de **${prdF(rl.deficit)} ha**.` : `O imóvel tem ${prdF(rl.veg)} ha de vegetação nativa, o bastante para a Reserva Legal exigida, de ${prdF(rl.exigida)} ha.`, { keepNext: true }), quadro('Situação da Reserva Legal'),
    tab([['Reserva Legal', 7], ['Hectares', 3, 1]], [['Vegetação nativa hoje', prdF(rl.veg)], ...(rl.art67 ? [['Vegetação nativa em 22/07/2008', rl.sem2008 ? 'não informada' : prdF(prdNum(im.veg2008))]] : []), [rl.art67 && !rl.sem2008 ? 'Exigida (art. 67 da Lei nº 12.651/2012)' : `Exigida (${prdF(rl.pct, 0)}% do imóvel)`, prdF(rl.exigida)], ['Déficit estimado', prdF(rl.deficit)], ['Parte do déficit fora das APPs em recomposição', prdF(rl.foraApp)]]), esp(),
    num('As APPs em recomposição contam para a Reserva Legal (art. 15 da Lei nº 12.651/2012). Os valores são estimativa e dependem da análise do CAR.'))

  c.push(sec('ÁREA GEOGRÁFICA DE ABRANGÊNCIA'), num(`O imóvel fica em ${im.municipio ? im.municipio + ', Acre' : '______________________, Acre'}${im.zona ? `, na Zona ${im.zona} do Zoneamento Ecológico-Econômico` : ''}${cena ? `, com centro em ${gms(cena.centro[1], 'N', 'S')} e ${gms(cena.centro[0], 'E', 'W')} (SIRGAS 2000)` : ''}.`),
    num(`As áreas a recompor estão no quadro abaixo${fols.length ? ' e nas folhas do Anexo I, com os mesmos códigos' : ''}.${p.areas.some(a => a.geom) ? ' As medidas foram calculadas no elipsoide do SIRGAS 2000.' : ''}`, { keepNext: true }), quadro('Áreas a recompor'),
    tab([['Código', 9], ['Área', 23], ['Tipo', 21], ['Abertura', 18], ['Situação', 18], ['Hectares', 11, 1]], [...p.areas.map((a, i) => ['A' + (i + 1), a.nome || 'Sem nome', PRD_TIPOS[a.tipo].nome, a.periodo === 'AC' ? 'Até 22/07/2008' : 'Depois de 22/07/2008', `${PRD_SITUACAO[a.sit].nome}, ${PRD_TERRENO[a.terreno].toLowerCase()}`, prdF(prdNum(a.ha), 4)]), ['Total', '', '', '', '', prdF(total, 4)]], { total: true, tam: 19 }), esp())
  const ims = [...new Map(fols.filter(f => f.img && f.qual !== 'local').map(f => [f.img.id, [f.qual === '2008' ? 'Marco de 22/07/2008' : 'Situação atual', [f.img.satelite, f.img.sensor].filter(Boolean).join(', '), prdDataBR(f.img.data) || 'não informada', `${prdF(f.img.resolucao, f.img.resolucao % 1 ? 1 : 0)} m`, f.img.fonte || 'não informada']])).values()]
  if (ims.length) c.push(num('A interpretação usou imagens de satélite georreferenciadas:', { keepNext: true }), quadro('Imagens de satélite'), tab([['Uso', 24], ['Satélite e sensor', 22], ['Data', 14], ['Pixel', 9, 1], ['Fonte', 31]], ims, { tam: 19 }), esp())

  c.push(sec('ESCOPO: METODOLOGIA DE RECOMPOSIÇÃO'))
  p.areas.forEach((a, i) => {
    const g = prdGrupo(a), m = PRD_METODO[a.metodo], s = a.metodo === 'saf' ? prdSaf(a.saf) : null, pl = prdPlantasHa(a), nm = a.nome || 'Área sem nome'
    c.push(num(`**A${i + 1} - ${nm} (${prdF(prdNum(a.ha), 4)} ha).** ${m.nome}${s ? `, modelo SAF ${s.id} do Catálogo de Sistemas Agroflorestais Indicados para o Acre, 2ª edição` : ''} (${D9}, ${g === 'APP' ? m.app : m.rl}).${t_(a.justificativa) ? ` Viabilidade da regeneração: ${t_(a.justificativa)}` : ''}${prdCarencia(a) ? ' Há carência de 3 anos para verificar a regeneração natural (art. 7º, § 2º). Se ela não se confirmar, o plantio começa no 4º ano.' : ''}`, { keepNext: !!pl.length }))
    if (pl.length) c.push(quadro(`Espécies da área A${i + 1}`), tab([['Nome vulgar', 34], ['Nome científico', 32], ['Plantas por ha', 18, 1], ['Na área', 16, 1]], pl.map(([e, d]) => [e, PRD_ESPECIES[e][0], prdInt(d), prdInt(d * prdNum(a.ha))])), esp())
  })

  // os cinco grupos de atividades do Guia (itens 4.1.1 a 4.1.5); a condução da regeneração entra quando há área com esse método
  const temCerca = a => a.cercar !== false, planta = a => a.metodo !== 'regeneracao', conduz = a => a.metodo === 'regeneracao' || a.metodo === 'misto'
  c.push(sec('DESCRIÇÃO DAS ATIVIDADES'), num('**Planejamento.**', { keepNext: true }), al('Conferir em campo e demarcar, com GNSS, as áreas do Anexo I.'))
  if (p.areas.some(planta)) c.push(al('Coletar a amostra composta de solo, com no mínimo 5 amostras simples de 0 a 30 cm por área.'), num(`**Preparo do solo**, ${quais(planta)}.`, { keepNext: true }), al('Roçar a área e controlar as formigas ao menos 15 dias antes do plantio.'), al('Abrir as covas. Onde a declividade passar de 15%, usar covas manuais de 30 cm de diâmetro e 50 cm de profundidade.'), al('Corrigir a acidez e adubar conforme a análise do solo.'))
  if (p.areas.some(temCerca)) c.push(num(`**Isolamento**, ${quais(temCerca)}.`, { keepNext: true }), al(`Cercar antes de plantar, com ${PRD_PARAMETROS.fios} fios de arame liso e colchete de acesso, para manter fora o gado e o fogo.`))
  if (p.areas.some(planta)) c.push(num(`**Plantio**, ${quais(planta)}.`, { keepNext: true }), al('Plantar as mudas e coroar num círculo de 80 cm.'), ...(p.areas.some(a => a.metodo === 'saf') ? [al('Nos sistemas agroflorestais, plantar as linhas conforme o croqui do modelo no catálogo.')] : []), al('Replantar as falhas em até 30 dias.'))
  if (p.areas.some(conduz)) c.push(num(`**Condução da regeneração natural**, ${quais(conduz)}.`, { keepNext: true }), al('Marcar os regenerantes com estacas, para não serem cortados na roçada.'), al('Controlar o capim ao redor deles, com coroamento e roçada seletiva, sem cortar as nativas.'), al('Avaliar a cada etapa. Se a regeneração falhar, apresentar ao IMAC proposta corretiva com plantio.'))
  c.push(num('**Monitoramento e manutenção.**', { keepNext: true }), al('Fazer vistoria mensal depois do plantio, para medir a mortalidade e planejar o replantio.'), al('Controlar o capim e as formigas, principalmente nos 3 primeiros anos.'))

  c.push(sec('PRODUTOS ESPERADOS'), num(`Recomposição de ${prdF(total)} ha em ${anos} anos, por etapa, conforme o item 10.`), num(`Relatório de Automonitoramento a cada 2 anos da assinatura do Termo de Compromisso Ambiental (TCA), com a descrição dos resultados, enviado pela Central do Proprietário ou Possuidor do SICAR-Acre (${D9}, art. 17).${auto.length && im.dataTca ? ` Datas: ${auto.map(x => prdDataBR(x.data)).join('; ')}.` : ''}`))

  c.push(sec('INSUMOS'))
  if (ins.total) c.push(num(`São **${prdInt(ins.total)} mudas**, já com ${prdF(prdNum(p.param.replantio), 0)}% para replantio.`, { keepNext: true }), quadro('Mudas'), tab([['Nome vulgar', 30], ['Nome científico', 30], ['1ª etapa', 14, 1], ['Total', 14, 1]], [...ins.mudas.map(x => [x.especie, x.cientifico, prdInt(x.etapas[0]), prdInt(x.total)]), ['Total', '', prdInt(ins.porEtapa[0]), prdInt(ins.total)]], { total: true }), esp())
  if (p.areas.some(a => prdPlantasHa(a).some(x => /a escolher|a definir/.test(PRD_ESPECIES[x[0]][0])))) c.push(num('As espécies "a escolher" devem ser indicadas antes do protocolo, na lista aprovada pela Resolução Conjunta CEMACT/CFE/CEDRFS nº 01/2018.'))
  c.push(num('Os outros insumos são:', { keepNext: true }), quadro('Outros insumos'), tab([['Insumo', 5], ['Quantidade', 5]], [...ins.anuais.map(x => [x.especie, `${prdInt(x.total)} plantas ou covas`]), ['Cerca de isolamento', `${prdInt(ins.cerca)} m`], [`Arame liso, ${PRD_PARAMETROS.fios} fios`, `${prdInt(ins.arame)} m`], ['Análise de solo', ins.amostras ? `${ins.amostras} ${ins.amostras === 1 ? 'amostra composta' : 'amostras compostas'} (${ins.subamostras} amostras simples)` : 'não se aplica'], ['Calcário, fósforo e NPK', 'conforme a análise do solo'], ['Isca formicida', '10 g por m² de terra solta do formigueiro, com receituário']]), esp())

  const vs = prmVertices(p), zn = cena?.zona
  c.push(sec('FORMA DE APRESENTAÇÃO E ENTREGA'), num(`O PRADA é enviado em meio digital, pela Central do Proprietário ou Possuidor do SICAR-Acre (${D9}, art. 3º, § 1º).`), num('Acompanham este projeto:', { keepNext: true }),
    ...(fols.length ? [al(`Anexo I - Mapas, em ${fols.length} folhas ${fols[0].papel};`)] : []), ...(vs.length ? [al('Anexo II - Vértices do imóvel;')] : []), al('arquivo digital com as áreas por etapa;'), al('Anotação de Responsabilidade Técnica (ART).'), num(`Depois de aprovado, o projeto integra o TCA (${D9}, art. 4º, § 2º).`))

  c.push(sec('PRAZO DE EXECUÇÃO'), num(`O prazo é de **${anos} anos**, contados da assinatura do TCA${im.dataTca ? `, prevista para ${prdDataBR(im.dataTca)}` : ''}.`), num('Na APP, no mínimo 1/5 da área a cada 2 anos, em até 10 anos. Na Reserva Legal, no mínimo 1/10 a cada 2 anos, em até 20 anos.'))
  const crs = p.areas.map(a => prdCronograma(a, im.dataTca))
  c.push(sec('CRONOGRAMA DE EXECUÇÃO'), num('Área a recompor em cada etapa, em hectares:', { keepNext: true }), quadro('Cronograma de execução'),
    tab([['Etapa', 9], ['Período', 27], ...p.areas.map((a, i) => [`A${i + 1} - ${a.nome || 'Área'}`, 64 / (p.areas.length + 1), 1]), ['Total (ha)', 64 / (p.areas.length + 1), 1]],
      Array.from({ length: ins.nEtapas }, (_, i) => { const l = crs.map(x => x[i]), d = l.find(Boolean); return [i + 1, d?.ini ? `${prdDataBR(d.ini)} a ${prdDataBR(d.fim)}` : `anos ${i * 2 + 1} e ${i * 2 + 2}`, ...l.map(e => !e ? '' : e.observa ? 'observação' : prdF(e.ha, 4)), prdF(l.reduce((s, e) => s + (e?.ha || 0), 0), 4)] }), { tam: 18 }), esp())

  c.push(sec('COMPROMISSOS'), num('Não manter atividade produtiva nas APPs em recomposição, salvo os usos que a Lei nº 12.651/2012 admite.'),
    ...(p.areas.some(a => prdGrupo(a) === 'RL' && a.periodo === 'AC') ? [num(`Na Reserva Legal aberta até 22/07/2008, a produção só continua se o TCA permitir, e para conforme o cronograma avança (${D9}, art. 8º, § 4º).`)] : []),
    ...(p.areas.some(a => prdGrupo(a) === 'RL' && a.periodo === 'AA') ? [num(`Na Reserva Legal aberta depois de 22/07/2008, não manter atividade produtiva provisória (${D9}, art. 8º, § 4º).`)] : []),
    num(`Apresentar proposta corretiva em 30 dias, se o IMAC apontar que as ações não deram resultado (${D9}, art. 18).`))
  const CEN = D.AlignmentType.CENTER, ass = (n, ...q) => [new D.Paragraph({ alignment: CEN, spacing: { before: 620 }, keepNext: true, children: [new D.TextRun('________________________________________')] }), ...[n, ...q].filter(Boolean).map((x, i, v) => new D.Paragraph({ alignment: CEN, keepNext: i < v.length - 1, children: [new D.TextRun({ text: x, bold: !i && v.length > 1 })] }))]
  c.push(new D.Paragraph({ alignment: CEN, spacing: { before: 360 }, keepNext: true, children: [new D.TextRun(`${im.municipio || '______________________'} (AC), _____ de ______________ de 20____.`)] }), ...ass(t_(im.titular), 'Proprietário ou possuidor'), ...ass(t_(rt.nome), 'Responsável técnico', t_(rt.registro)))

  const pend = conf.filter(x => x.nivel !== 'ok'), fim2 = []
  fim2.push(tit('FOLHA DE CONFERÊNCIA (RETIRAR ANTES DE PROTOCOLAR)', { pageBreakBefore: !!vs.length }), par(`${pend.length ? `${pend.length} ${pend.length === 1 ? 'ponto' : 'pontos'} para resolver ou conferir.` : 'Nada pendente nas regras conferidas.'} Esta folha não faz parte do projeto.`))
  if (pend.length) fim2.push(tab([['Nível', 14], ['O que fazer', 56], ['Base', 30]], pend.map(x => [{ erro: 'Corrigir', falta: 'Falta', atencao: 'Conferir' }[x.nivel], x.texto, x.base]), { tam: 18 }), esp())
  fim2.push(par('**Sobre a forma deste documento.** A SEMA não publica um modelo próprio de PRADA. Esta minuta usa o padrão das notas técnicas da SEMA de 2026, os itens do Guia para Elaboração de Subprojetos do PRA (Edital de Chamamento Público nº 001/2020, Anexo II) e os campos do requerimento da Instrução Normativa SEMA nº 2/2025 (Anexo I).', { spacing: { before: 160, after: 120 } }),
    par('**Antes de protocolar,** confira a Instrução Normativa IMAC nº 7, de 23/12/2026, que mudou regras do CAR e do PRADA. Este modelo ainda não considera o texto dela.'))

  // Anexo I: folhas; Anexo II: vértices, com azimute de quadrícula e distância no plano UTM
  const vert = !vs.length ? [] : [tit('ANEXO II - VÉRTICES DO IMÓVEL'), par(`Coordenadas em SIRGAS 2000, UTM fuso ${zn} S (EPSG ${prmEpsg(zn)}). P1 é o ponto de amarração. Azimutes de quadrícula e distâncias no plano UTM, no sentido horário.`),
    ...(vs.length > 400 ? [par(`O limite tem ${vs.length} vértices. A lista completa segue no arquivo digital.`)] : [tab([['Vértice', 10], ['E (m)', 15, 1], ['N (m)', 17, 1], ['Latitude', 18, 1], ['Longitude', 18, 1], ['Azimute', 12, 1], ['Distância (m)', 14, 1], ['Até', 8]], vs.map(v => [v.id, prdF(v.en[0]), prdF(v.en[1]), gms(v.ll[1], 'N', 'S', 2), gms(v.ll[0], 'E', 'W', 2), gms(v.az, '', '').trim(), prdF(v.dist), v.para]), { tam: 17 })])]
  const vazioCab = { headers: { default: new D.Header({ children: [new D.Paragraph('')] }) }, footers: { default: new D.Footer({ children: [new D.Paragraph('')] }) } }
  const folSec = []; for (const f of fols) { const T = f.papel === 'A3' ? [16838, 23811] : [11906, 16838]
    folSec.push({ properties: { page: { size: { width: T[0], height: T[1], orientation: D.PageOrientation.LANDSCAPE }, margin: { top: 567, bottom: 567, left: 567, right: 567, header: 0, footer: 0 } } }, ...vazioCab, children: [new D.Paragraph({ children: [new D.ImageRun({ type: 'jpg', data: await prmJpeg(f), transformation: { width: px(f.W), height: px(f.H) }, altText: { name: f.titulo, title: f.titulo, description: `${f.titulo}${f.denom ? `, escala 1:${f.denom}` : ''}` },
      floating: { horizontalPosition: { relative: D.HorizontalPositionRelativeFrom.PAGE, offset: 0 }, verticalPosition: { relative: D.VerticalPositionRelativeFrom.PAGE, offset: 0 }, allowOverlap: true, wrap: { type: D.TextWrappingType.NONE } } })] })] }) }
  if (fols.length) c.push(tit('ANEXO I - MAPAS', { spacing: { before: 480, after: 120 } }), par(`${fols.length} folhas em ${fols[0].papel}, nas páginas seguintes: ${fols.map(f => f.titulo.toLowerCase()).join('; ')}. Imprima a 100%, sem ajustar à página, para a escala valer.`))

  // timbre da SEMA só na primeira página, como nas notas técnicas; rodapé cinza com o nome do documento e a página
  const cen = (t, o = {}) => new D.Paragraph({ alignment: CEN, spacing: { after: 0 }, children: [new D.TextRun({ text: t, ...o })] }), rod = () => new D.Footer({ children: [new D.Paragraph({ alignment: CEN, children: [new D.TextRun({ font: 'Arial', size: 16, color: '8C8C8C', children: [`PRADA ${nome}     Minuta: só vale com as assinaturas     pg. `, D.PageNumber.CURRENT, ' de ', D.PageNumber.TOTAL_PAGES] })] })] })
  const timbre = new D.Header({ children: [new D.Paragraph({ alignment: CEN, spacing: { after: 40 }, children: [new D.ImageRun({ type: 'png', data: brasao, transformation: { width: 62, height: 60 }, altText: { name: 'Brasão', title: 'Brasão do Estado do Acre', description: 'Brasão do Estado do Acre' } })] }), ...PRW_ORGAO.map(x => cen(x, { bold: true })), cen(''), cen(PRW_ENDERECO, { size: 20 }), cen(PRW_SITIO, { size: 20 }), cen('')] })
  const simples = () => new D.Header({ children: [new D.Paragraph({ children: [] })] }), pag = { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134, header: 567, footer: 510 } }
  const doc = new D.Document({ creator: 'Sigabio', title: `PRADA ${nome}`, styles: { default: { document: { run: { font: 'Times New Roman', size: TAM } }, heading1: { run: { font: 'Times New Roman', size: TAM, bold: true, color: '000000' } } } },
    sections: [{ properties: { titlePage: true, page: pag }, headers: { first: timbre, default: simples() }, footers: { first: rod(), default: rod() }, children: c }, ...folSec, { properties: { page: pag }, headers: { default: simples() }, footers: { default: rod() }, children: [...vert, ...fim2] }] })
  return D.Packer.toBlob(doc)
}

// Planilha para abrir no Excel: cronograma e mudas por etapa
function prwCsv(p) {
  const q = v => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s }, n = (v, c) => prdF(v, c).replace(/\./g, '')
  const ins = prdInsumos(p), et = Array.from({ length: ins.nEtapas }, (_, i) => `Etapa ${i + 1}`), l = [['Cronograma (ha)'], ['Área', 'Tipo', 'Método', 'Total', ...et]]
  for (const a of p.areas) { const c = prdCronograma(a, p.imovel.dataTca); l.push([a.nome, PRD_TIPOS[a.tipo].nome, PRD_METODO[a.metodo].nome + (a.metodo === 'saf' ? ' ' + a.saf : ''), n(a.ha, 4), ...et.map((_, i) => c[i] ? n(c[i].ha, 4) : '')]) }
  l.push([], ['Mudas'], ['Espécie', 'Nome científico', 'Origem', 'Total', ...et]); for (const x of ins.mudas) l.push([x.especie, x.cientifico, { nativa: 'nativa', exotica: 'exótica', conferir: 'a conferir' }[x.origem], x.total, ...x.etapas])
  l.push(['Total', '', '', ins.total, ...ins.porEtapa])
  return '\ufeff' + l.map(r => r.map(q).join(';')).join('\r\n')
}
