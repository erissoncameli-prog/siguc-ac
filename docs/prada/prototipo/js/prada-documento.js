// ── Sigabio — PRADA: minuta em Word e planilha (prefixo `prw`) ──────────
// Conteúdo mínimo do PRADA: planejamento, metodologias, cronograma e insumos (Decreto 9.025/2018, art. 3º, § 1º).
// O que falta sai como linha em branco, nunca inventado. Biblioteca docx 9.19.

const PRW_PLANTAR = ['Coletar a amostra composta de solo, com no mínimo 5 amostras simples de 0 a 30 cm por área.', 'Roçar a área e controlar as formigas ao menos 15 dias antes do plantio.', 'Abrir as covas. Onde a declividade passar de 15%, usar covas manuais de 30 cm de diâmetro e 50 cm de profundidade.', 'Corrigir e adubar conforme a análise do solo, plantar, coroar num círculo de 80 cm e replantar as falhas em até 30 dias.']
const PRW_CONDUZIR = ['Controlar o capim ao redor dos regenerantes, com coroamento e roçada seletiva, sem cortar as nativas.', 'Marcar os regenerantes com estacas, para não serem cortados na roçada.']

// conf: itens da conferência (regras e mapas). As folhas de mapa entram em páginas próprias, deitadas, no tamanho exato do papel.
async function prwWord(p, { conf = prdConferir(p) } = {}) {
  const D = docx, im = p.imovel, C = '1D5A3C', CZ = '56655C', br = v => String(v ?? '').trim() || '______________________'
  const runs = (t, o = {}) => String(t).split(/\*\*(.+?)\*\*/g).map((s, i) => s && new D.TextRun({ text: s, ...o, ...(i % 2 ? { bold: true } : {}) })).filter(Boolean)
  const par = (t, o = {}, r = {}) => new D.Paragraph({ spacing: { after: 120, line: 288 }, children: runs(t, r), ...o })
  const tit = t => new D.Paragraph({ heading: D.HeadingLevel.HEADING_1, spacing: { before: 320, after: 120 }, keepNext: true, children: [new D.TextRun(t)] })
  const sub = t => new D.Paragraph({ heading: D.HeadingLevel.HEADING_2, spacing: { before: 200, after: 80 }, keepNext: true, children: [new D.TextRun(t)] })
  const item = t => new D.Paragraph({ numbering: { reference: 'itens', level: 0 }, spacing: { after: 60, line: 276 }, children: runs(t) })
  const nota = t => par(t, {}, { size: 18, color: CZ })
  const b = { style: D.BorderStyle.SINGLE, size: 4, color: 'C9D3CC' }, nb = { style: D.BorderStyle.NONE, size: 0, color: 'FFFFFF' }, LARG = 9638
  const cel = (t, w, o = {}) => new D.TableCell({ width: { size: w, type: D.WidthType.DXA }, margins: { top: 60, bottom: 60, left: 90, right: 90 }, verticalAlign: D.VerticalAlign.CENTER, shading: o.cab ? { type: D.ShadingType.CLEAR, fill: 'E9EDEA', color: 'auto' } : undefined,
    borders: { top: b, bottom: b, left: nb, right: nb }, children: [new D.Paragraph({ alignment: o.num ? D.AlignmentType.RIGHT : D.AlignmentType.LEFT, keepNext: !!(o.cab || o.junto), children: runs(t, { size: o.tam || 19, bold: !!(o.cab || o.neg) }) })] })
  // colunas: [título, peso, é número?]
  const tab = (cols, linhas, o = {}) => { const s = cols.reduce((x, c) => x + c[1], 0), ws = cols.map(c => Math.round(LARG * c[1] / s))
    return new D.Table({ width: { size: LARG, type: D.WidthType.DXA }, columnWidths: ws, layout: D.TableLayoutType.FIXED, rows: [...(o.semCab ? [] : [new D.TableRow({ tableHeader: true, cantSplit: true, children: cols.map((c, i) => cel(c[0], ws[i], { cab: true, num: c[2], tam: o.tam })) })]),
      ...linhas.map((l, j) => new D.TableRow({ cantSplit: true, children: l.map((v, i) => cel(String(v), ws[i], { num: cols[i][2], tam: o.tam, neg: (o.semCab && i === 0) || (o.total && j === linhas.length - 1), junto: linhas.length <= 14 && j < linhas.length - 1 })) }))] }) }
  const ficha = l => tab([['', 3], ['', 7]], l, { semCab: true }), esp = () => new D.Paragraph({ spacing: { after: 60 }, children: [] })
  const fols = await prmFolhas(p), px = mm => mm / 25.4 * 96, gms = prmGms

  const familiar = prdFamiliar(im), rl = prdReservaLegal(im, p.areas), ins = prdInsumos(p), auto = prdAutomonitoramento(p), fim = auto.at(-1)?.data
  const app = prdSoma(p.areas.filter(a => prdGrupo(a) === 'APP')), haRL = prdSoma(p.areas.filter(a => prdGrupo(a) === 'RL')), un = n => n === 1 ? 'módulo fiscal' : 'módulos fiscais'
  const c = []
  c.push(new D.Paragraph({ alignment: D.AlignmentType.LEFT, spacing: { after: 40 }, children: [new D.TextRun({ text: 'Projeto de Recomposição de Áreas Degradadas e/ou Alteradas', bold: true, size: 34, color: C })] }),
    par(`PRADA${familiar ? ' simplificado, pequena propriedade ou posse rural familiar' : ''}. Programa de Regularização Ambiental do Estado do Acre (PRA-Acre).`, { spacing: { after: 200 } }, { size: 22, color: CZ }))
  if (p.demo) c.push(par('**Documento de demonstração. O imóvel e os números são inventados.**'))

  c.push(tit('1. Imóvel e titular'), ficha([['Imóvel', br(im.nome)], ['Titular', br(im.titular)], ['CPF ou CNPJ', br('')], ['Endereço e telefone', br('')], ['Inscrição no CAR', br(im.car)], ['Município', im.municipio ? im.municipio + ', Acre' : br('')],
    ...(im.assentamento ? [['Projeto de assentamento', im.assentamento]] : []), ['Área do imóvel', `${prdF(prdNum(im.area))} ha, ${prdF(prdNum(im.mf))} ${un(prdNum(im.mf))}`], ['Zona do ZEE-AC', im.zona ? 'Zona ' + im.zona : br('')], ...(im.uc ? [['Unidade de conservação', im.uc]] : []),
    ['Responsável técnico', br(p.rt.nome)], ['Registro profissional e ART', [p.rt.registro, p.rt.art && 'ART ' + p.rt.art].filter(Boolean).join(', ') || br('')]]), esp())

  c.push(tit('2. Situação ambiental'), par(`O projeto trata de **${prdF(app + haRL)} ha** a recompor: ${prdF(app)} ha em Área de Preservação Permanente e ${prdF(haRL)} ha em Reserva Legal ou uso restrito.`))
  if (rl) c.push(tab([['Reserva Legal', 7], ['Hectares', 3, 1]], [['Vegetação nativa hoje', prdF(rl.veg)], ...(rl.art67 ? [['Vegetação nativa em 22/07/2008', rl.sem2008 ? 'não informada' : prdF(prdNum(im.veg2008))]] : []), [rl.art67 && !rl.sem2008 ? 'Reserva Legal exigida (art. 67 da Lei 12.651/2012)' : `Reserva Legal exigida (${prdF(rl.pct, 0)}% do imóvel)`, prdF(rl.exigida)], ['Déficit estimado', prdF(rl.deficit)], ['Parte do déficit fora das APPs em recomposição', prdF(rl.foraApp)]]),
    nota('As APPs em recomposição contam para a Reserva Legal (art. 15 da Lei 12.651/2012). Os valores são estimativa e dependem da análise do CAR.'))

  c.push(tit('3. Áreas a recompor'), tab([['Área', 26], ['Tipo', 22], ['Abertura', 20], ['Situação', 20], ['Hectares', 12, 1]], [...p.areas.map(a => [a.nome || 'Sem nome', PRD_TIPOS[a.tipo].nome, a.periodo === 'AC' ? 'Até 22/07/2008' : 'Depois de 22/07/2008', `${PRD_SITUACAO[a.sit].nome}, ${PRD_TERRENO[a.terreno].toLowerCase()}`, prdF(a.ha, 4)]), ['Total', '', '', '', prdF(app + haRL, 4)]], { total: true }), esp())
  if (fols.length) c.push(par(`As áreas aparecem nas folhas do Anexo I com os códigos ${p.areas.map((a, i) => a.geom && `A${i + 1} (${a.nome || 'sem nome'})`).filter(Boolean).join(', ')}. Áreas calculadas no elipsoide do SIRGAS 2000.`))
  const ims = [...new Map(fols.filter(f => f.img && f.qual !== 'local').map(f => [f.img.id, [f.qual === '2008' ? 'Marco de 22/07/2008' : 'Situação atual', [f.img.satelite, f.img.sensor].filter(Boolean).join(', '), prdDataBR(f.img.data) || 'não informada', `${prdF(f.img.resolucao, f.img.resolucao % 1 ? 1 : 0)} m`, f.img.fonte || 'não informada']])).values()]
  if (ims.length) c.push(sub('Imagens de satélite usadas'), tab([['Uso', 24], ['Satélite e sensor', 22], ['Data', 14], ['Pixel', 9, 1], ['Fonte', 31]], ims), esp())

  c.push(tit('4. Metodologia'))
  for (const a of p.areas) {
    const g = prdGrupo(a), m = PRD_METODO[a.metodo], s = a.metodo === 'saf' ? prdSaf(a.saf) : null, pl = prdPlantasHa(a)
    c.push(sub(`${a.nome || 'Área sem nome'} (${prdF(a.ha, 4)} ha)`), par(`**${m.nome}**${s ? `, modelo SAF ${s.id} do Catálogo de Sistemas Agroflorestais Indicados para o Acre, 2ª edição` : ''}. Base: Decreto Estadual nº 9.025/2018, ${g === 'APP' ? m.app : m.rl}.`, { keepNext: !!pl.length }))
    if (String(a.justificativa || '').trim()) c.push(par(`Viabilidade da regeneração: ${a.justificativa.trim()}`))
    if (prdCarencia(a)) c.push(par('Carência de 3 anos para verificar a regeneração natural (Decreto 9.025/2018, art. 7º, § 2º). Se ela não se confirmar, o plantio começa no 4º ano.'))
    if (pl.length) c.push(tab([['Espécie', 34], ['Nome científico', 34], ['Plantas por hectare', 18, 1], ['Na área', 14, 1]], pl.map(([e, d]) => [e, PRD_ESPECIES[e][0], prdInt(d), prdInt(d * prdNum(a.ha))])), esp())
  }
  // as operações são as mesmas em todas as áreas: uma lista só, com as áreas a que cada parte se aplica
  const quais = f => { const v = p.areas.filter(f); return v.length === p.areas.length ? 'todas as áreas' : v.map(a => a.nome || 'área sem nome').join(', ') }
  const temCerca = a => a.cercar !== false, planta = a => a.metodo !== 'regeneracao', conduz = a => a.metodo === 'regeneracao' || a.metodo === 'misto'
  if (p.areas.some(temCerca)) c.push(sub(`Isolamento: ${quais(temCerca)}`), item(`Cercar antes de plantar, com ${PRD_PARAMETROS.fios} fios de arame liso e colchete de acesso, para tirar o gado e o fogo.`))
  if (p.areas.some(planta)) c.push(sub(`Plantio: ${quais(planta)}`), ...PRW_PLANTAR.map(item), ...(p.areas.some(a => a.metodo === 'saf') ? [item('Nos sistemas agroflorestais, plantar as linhas conforme o croqui do modelo no catálogo.')] : []))
  if (p.areas.some(conduz)) c.push(sub(`Condução da regeneração: ${quais(conduz)}`), ...PRW_CONDUZIR.map(item), item('Avaliar a cada etapa. Se a regeneração falhar, apresentar ao IMAC proposta corretiva com plantio.'))

  c.push(tit('5. Cronograma'), par(`Prazos contados da assinatura do TCA${im.dataTca ? `, prevista para ${prdDataBR(im.dataTca)}` : ''}. Na APP, no mínimo 1/5 a cada 2 anos, em até 10 anos. Na Reserva Legal, no mínimo 1/10 a cada 2 anos, em até 20 anos.`, { keepNext: true }))
  const nE = ins.nEtapas, crs = p.areas.map(a => prdCronograma(a, im.dataTca))
  c.push(tab([['Etapa', 9], ['Período', 27], ...p.areas.map(a => [a.nome || 'Área', 64 / (p.areas.length + 1), 1]), ['Total (ha)', 64 / (p.areas.length + 1), 1]],
    Array.from({ length: nE }, (_, i) => { const l = crs.map(x => x[i]), d = l.find(Boolean); return [i + 1, d?.ini ? `${prdDataBR(d.ini)} a ${prdDataBR(d.fim)}` : `anos ${i * 2 + 1} e ${i * 2 + 2}`, ...l.map(e => !e ? '' : e.observa ? 'observação' : prdF(e.ha, 4)), prdF(l.reduce((s, e) => s + (e?.ha || 0), 0), 4)] }), { tam: 17 }), esp())

  c.push(tit('6. Insumos'))
  if (ins.total) c.push(par(`São **${prdInt(ins.total)} mudas**, já com ${prdF(prdNum(p.param.replantio), 0)}% para replantio.`), tab([['Espécie', 30], ['Nome científico', 30], ['1ª etapa', 14, 1], ['Total', 14, 1]], [...ins.mudas.map(x => [x.especie, x.cientifico, prdInt(x.etapas[0]), prdInt(x.total)]), ['Total', '', prdInt(ins.porEtapa[0]), prdInt(ins.total)]], { total: true }), esp())
  c.push(tab([['Outros insumos', 5], ['Quantidade', 5]], [...ins.anuais.map(x => [x.especie, `${prdInt(x.total)} plantas ou covas`]), ['Cerca de isolamento', `${prdInt(ins.cerca)} m`], [`Arame liso, ${PRD_PARAMETROS.fios} fios`, `${prdInt(ins.arame)} m`], ['Análise de solo', ins.amostras ? `${ins.amostras} ${ins.amostras === 1 ? 'amostra composta' : 'amostras compostas'} (${ins.subamostras} amostras simples)` : 'não se aplica'], ['Calcário, fósforo e NPK', 'conforme a análise do solo'], ['Isca formicida', '10 g por m² de terra solta do formigueiro, com receituário']]), esp())
  if (p.areas.some(a => prdPlantasHa(a).some(x => /a escolher|a definir/.test(PRD_ESPECIES[x[0]][0])))) c.push(nota('As espécies "a escolher" devem ser indicadas antes do protocolo, na lista aprovada pela Resolução Conjunta CEMACT/CFE/CEDRFS nº 01/2018.'))

  c.push(tit('7. Manutenção e acompanhamento'), item('Vistoria mensal depois do plantio, para medir a mortalidade e planejar o replantio.'), item('Controle do capim e das formigas, principalmente nos 3 primeiros anos.'), item('Relatório de automonitoramento ao IMAC a cada 2 anos da assinatura do TCA (Decreto 9.025/2018, art. 17).'))
  if (auto.length && im.dataTca) c.push(par(`Datas dos relatórios: ${auto.map(x => prdDataBR(x.data)).join('; ')}.`))

  c.push(tit('8. Compromissos'), item('Não manter atividade produtiva nas APPs em recomposição, salvo os usos que a Lei 12.651/2012 admite.'),
    ...(p.areas.some(a => prdGrupo(a) === 'RL' && a.periodo === 'AC') ? [item('Na Reserva Legal aberta até 22/07/2008, a produção só continua se o TCA permitir, e para conforme o cronograma avança (Decreto 9.025/2018, art. 8º, § 4º).')] : []),
    ...(p.areas.some(a => prdGrupo(a) === 'RL' && a.periodo === 'AA') ? [item('Na Reserva Legal aberta depois de 22/07/2008, não manter atividade produtiva provisória (Decreto 9.025/2018, art. 8º, § 4º).')] : []),
    item('Apresentar proposta corretiva em 30 dias, se o IMAC apontar que as ações não deram resultado (art. 18).'), item('Este projeto integra o Termo de Compromisso Ambiental depois de aprovado (art. 4º, § 2º).'))
  const ass = t => [new D.Paragraph({ spacing: { before: 700 }, keepNext: true, children: [new D.TextRun('_______________________________________________')] }), par(t)]
  c.push(new D.Paragraph({ spacing: { before: 400 }, keepNext: true, children: [new D.TextRun(`${im.municipio || '______________________'}, Acre, ____ de ______________ de ______.`)] }), ...ass(p.imovel.titular ? `${p.imovel.titular}, titular` : 'Titular'), ...ass(p.rt.nome ? `${p.rt.nome}, responsável técnico${p.rt.registro ? ', ' + p.rt.registro : ''}` : 'Responsável técnico'))

  const pend = conf.filter(x => x.nivel !== 'ok')
  const fim2 = []; fim2.push(new D.Paragraph({ pageBreakBefore: !!p.geo?.limite, heading: D.HeadingLevel.HEADING_1, spacing: { after: 120 }, children: [new D.TextRun('Folha de conferência (retirar antes de protocolar)')] }), par(`${pend.length ? `${pend.length} ${pend.length === 1 ? 'ponto' : 'pontos'} para resolver ou conferir.` : 'Nada pendente nas regras conferidas.'} Esta folha não faz parte do projeto.`))
  if (pend.length) fim2.push(tab([['Nível', 14], ['O que fazer', 56], ['Base', 30]], pend.map(x => [{ erro: 'Corrigir', falta: 'Falta', atencao: 'Conferir' }[x.nivel], x.texto, x.base]), { tam: 17 }))

  // Anexo I: folhas; Anexo II: vértices, com azimute de quadrícula e distância no plano UTM
  const vs = prmVertices(p), zn = prmCena(p)?.zona, vert = !vs.length ? [] : [tit('Anexo II. Vértices do imóvel'), par(`Coordenadas em SIRGAS 2000, UTM fuso ${zn} S (EPSG ${prmEpsg(zn)}). P1 é o ponto de amarração. Azimutes de quadrícula e distâncias no plano UTM, no sentido horário.`),
    ...(vs.length > 400 ? [par(`O limite tem ${vs.length} vértices. A lista completa segue no arquivo digital.`)] : [tab([['Vértice', 10], ['E (m)', 16, 1], ['N (m)', 17, 1], ['Latitude', 18, 1], ['Longitude', 18, 1], ['Azimute', 12, 1], ['Distância (m)', 14, 1], ['Até', 8]], vs.map(v => [v.id, prdF(v.en[0]), prdF(v.en[1]), gms(v.ll[1], 'N', 'S', 2), gms(v.ll[0], 'E', 'W', 2), gms(v.az, '', '').trim(), prdF(v.dist), v.para]), { tam: 16 })])]
  const vazioCab = { headers: { default: new D.Header({ children: [new D.Paragraph('')] }) }, footers: { default: new D.Footer({ children: [new D.Paragraph('')] }) } }
  const folSec = []; for (const f of fols) { const A = f.papel === 'A3' ? [16838, 23811] : [11906, 16838]
    folSec.push({ properties: { page: { size: { width: A[0], height: A[1], orientation: D.PageOrientation.LANDSCAPE }, margin: { top: 567, bottom: 567, left: 567, right: 567, header: 0, footer: 0 } } }, ...vazioCab, children: [new D.Paragraph({ children: [new D.ImageRun({ type: 'jpg', data: await prmJpeg(f), transformation: { width: px(f.W), height: px(f.H) }, altText: { name: f.titulo, title: f.titulo, description: `${f.titulo}${f.denom ? `, escala 1:${f.denom}` : ''}` },
      floating: { horizontalPosition: { relative: D.HorizontalPositionRelativeFrom.PAGE, offset: 0 }, verticalPosition: { relative: D.VerticalPositionRelativeFrom.PAGE, offset: 0 }, allowOverlap: true, wrap: { type: D.TextWrappingType.NONE } } })] })] }) }
  if (fols.length) c.push(tit('Anexo I. Mapas'), par(`${fols.length} folhas em ${fols[0].papel}, nas páginas seguintes: ${fols.map(f => f.titulo.toLowerCase()).join('; ')}. Imprima a 100%, sem ajustar à página, para a escala valer.`))
  const doc = new D.Document({ creator: 'Sigabio', title: 'PRADA ' + (im.nome || ''), styles: { default: { document: { run: { font: 'Arial', size: 21 } }, heading1: { run: { font: 'Arial', size: 26, bold: true, color: C } }, heading2: { run: { font: 'Arial', size: 22, bold: true, color: '14211A' } } } },
    numbering: { config: [{ reference: 'itens', levels: [{ level: 0, format: D.LevelFormat.BULLET, text: '•', alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 400, hanging: 240 } } } }] }] },
    sections: (() => { const pag = { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134, header: 708, footer: 708 } }
      const cabRod = { headers: { default: new D.Header({ children: [new D.Paragraph({ children: [new D.TextRun({ text: 'MINUTA gerada pelo protótipo do PRADA. Sem valor até a assinatura do responsável técnico.', size: 16, color: '7A1A12' })] })] }) },
        footers: { default: new D.Footer({ children: [new D.Paragraph({ alignment: D.AlignmentType.RIGHT, children: [new D.TextRun({ size: 16, color: CZ, children: [(im.nome || 'Imóvel') + ', página ', D.PageNumber.CURRENT, ' de ', D.PageNumber.TOTAL_PAGES] })] })] }) } }
      return [{ properties: { page: pag }, ...cabRod, children: c }, ...folSec, { properties: { page: pag }, ...cabRod, children: [...vert, ...fim2] }] })() })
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
