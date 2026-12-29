// Organograma em PDF: o desenho inteiro numa folha A3, a folha de um setor (A4) ou o caderno, uma folha por setor. Prefixo orp.
// Usa o que a tela já carregou (ORG.o) e as peças comuns: timbre, DM Sans e jsPDF. Tudo em vetor; só as fotos são imagem.
// Texto em rascunho NUNCA entra: o arquivo sai do sistema e circula.

const ORP_AREA = ['#56655C', '#8A6510', '#A94A22', '#76448A', '#1D6E46', '#1F5FBF', '#0F6B73']   // as mesmas do tema claro em css/organograma.css
const ORP_COR = { verde: [18, 58, 38], ouro: [244, 211, 94], tinta: [14, 26, 19], apoio: [86, 101, 92], linha: [190, 200, 194], fundo: [247, 249, 247], branco: [255, 255, 255] }
const ORP_M = 12

// ── Contas ──────────────────────────────────────────────────────────
// Folha própria só para quem tem o que mostrar: gente ou setores abaixo. O resto aparece na folha do setor de cima.
const orpFolhas = s => orgDentro(s).filter(x => x.tipo !== 'colegiado' && (x === s || x.equipe.length || x.chefe || x.sub || x.filhos.length))
const orpTexto = s => s.funcao && !s.rascunho ? s.funcao : ''
// Colunas do A3. Tenta vários tamanhos de coluna e fica com o que deixa as caixas maiores.
function orpQuadro(raiz, W, H) {
  const col = raiz.filhos.filter(f => f.tipo === 'colegiado'), nivel = raiz.filhos.filter(f => !col.includes(f)), n = f => orgDentro(f).length
  let melhor = null
  for (let cabem = 7; cabem <= 20; cabem++) {
    const blocos = [...nivel.map(s => ({ topo: s, cols: orgColunas(s, cabem) })), ...(col.length ? [{ topo: null, cols: [col] }] : [])]
    const colunas = blocos.reduce((t, b) => t + b.cols.length, 0), alturas = blocos.flatMap(b => b.cols.map(l => l.reduce((t, f) => t + n(f), 0) + (l.length - 1) * (b.cols.length > 1 || !b.topo ? .3 : 0) + (b.topo ? 1.35 : 0)))
    const w = (W - (blocos.length - 1) * 4 - (colunas - blocos.length) * 3 - blocos.filter(b => b.cols.length > 1).length * 4) / colunas, h = Math.min(H / Math.max(...alturas), 19), nota = Math.min(w / 44, h / 14.5)
    if (!melhor || nota > melhor.nota + .001) melhor = { blocos, w: Math.min(w, 62), h, nota }
  }
  return melhor
}

// ── Pincel ──────────────────────────────────────────────────────────
const orpRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const orpArea = s => orpRgb(ORP_AREA[s.area] || ORP_AREA[0])
const orpLetra = (pdf, tam, cor, peso = 'normal') => { pdf.setFont('DMSans', peso); pdf.setFontSize(tam); pdf.setTextColor(...cor) }
// Quebra nos espaços e depois do hífen; palavra maior que a linha é partida
function orpQuebra(pdf, texto, largura) {
  const l = ['']
  for (let t of String(texto || '').split(/(?<=[ -])/)) {
    if (pdf.getTextWidth((l[l.length - 1] + t).trimEnd()) > largura && l[l.length - 1]) l.push('')
    while (pdf.getTextWidth(t.trimEnd()) > largura && t.length > 1) { let n = t.length - 1; while (n > 1 && pdf.getTextWidth(t.slice(0, n)) > largura) n--; l[l.length - 1] = t.slice(0, n); t = t.slice(n); l.push('') }
    l[l.length - 1] += t
  }
  return l.map(x => x.trimEnd())
}
// Até `max` linhas; o que não cabe termina em reticências
function orpLinhas(pdf, texto, largura, max) {
  const l = orpQuebra(pdf, texto, largura)
  if (l.length <= max) return l
  let u = l[max - 1]
  while (u && pdf.getTextWidth(u + '…') > largura) u = u.slice(0, -1)
  return [...l.slice(0, max - 1), u.trimEnd() + '…']
}
function orpRetrato(ctx, p, x, y, d, { cor = ORP_COR.linha, escuro, situacao = 'ok' } = {}) {
  const { pdf } = ctx, r = d / 2, cx = x + r, cy = y + r, foto = p && ctx.fotos.get(p.id)
  pdf.setLineWidth(d > 20 ? .7 : .35)
  if (foto) {
    pdf.saveGraphicsState(); pdf.circle(cx, cy, r, null); pdf.clip(); pdf.discardPath()
    pdf.addImage(foto, 'JPEG', x, y, d, d, 'f' + p.id, 'FAST'); pdf.restoreGraphicsState()
    pdf.setDrawColor(...cor); pdf.circle(cx, cy, r, 'S')
    return
  }
  const vago = !p, txt = escuro ? ORP_COR.branco : ORP_COR.apoio
  pdf.setDrawColor(...(vago ? (escuro ? [200, 214, 206] : [140, 154, 146]) : cor))
  if (vago) { if (situacao === 'vago') pdf.setLineDashPattern([d / 11, d / 14], 0); pdf.circle(cx, cy, r, 'S'); pdf.setLineDashPattern([], 0) }
  else { pdf.setFillColor(...(escuro ? [52, 86, 68] : [233, 237, 234])); pdf.circle(cx, cy, r, 'FD') }
  if (vago && situacao !== 'vago') {   // só agrupa: um traço com três pontas, como na tela
    const k = d * .16; pdf.setLineWidth(d * .035); pdf.line(cx, cy - k, cx, cy); pdf.line(cx - k, cy + k, cx - k, cy); pdf.line(cx - k, cy, cx + k, cy); pdf.line(cx + k, cy, cx + k, cy + k); return
  }
  orpLetra(pdf, d * 1.02, txt, 'bold')
  pdf.text(vago ? '?' : orgIniciais(p.nome), cx, cy + d * .125, { align: 'center' })
}
const orpChefe = s => s.sub || s.chefe
const orpQuem = s => orpChefe(s) ? orpChefe(s).nome : s.situacao === 'vago' ? 'Chefia vaga' : ''

// ── Fotos ── uma imagem por pessoa, usada em todos os lugares do arquivo. Devolve quantas não abriram.
async function orpFotos(ctx, gente, px) {
  const fila = [...new Set(gente)].filter(p => p && p.foto)
  let faltou = 0
  const uma = async () => { for (let p; (p = fila.shift());) {
    try {
      const url = await fotoUrlAssinada(p.foto), r = url && await fetch(url)
      if (!r || !r.ok) throw new Error('sem foto')
      const bmp = await createImageBitmap(await r.blob()), l = Math.min(bmp.width, bmp.height), cv = document.createElement('canvas')
      cv.width = cv.height = px
      const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, px, px)
      x.drawImage(bmp, (bmp.width - l) / 2, (bmp.height - l) * .22, l, l, 0, 0, px, px); bmp.close()   // o mesmo corte da tela
      ctx.fotos.set(p.id, cv.toDataURL('image/jpeg', .86))
    } catch (_) { faltou++ }
  } }
  await Promise.all(Array.from({ length: 6 }, uma))
  return faltou
}

// ── Folha A3: o desenho inteiro ─────────────────────────────────────
// Nome comprido: primeiro e último antes de cortar com reticências
function orpNomeCurto(pdf, nome, larg) {
  if (pdf.getTextWidth(nome) <= larg) return nome
  const p = nome.split(' '), curto = `${p[0]} ${p[p.length - 1]}`
  return p.length > 2 && pdf.getTextWidth(curto) <= larg ? curto : orpLinhas(pdf, nome, larg, 1)[0]
}
// Nome do setor numa caixa pequena: se não couber, abrevia o começo comum para não perder o fim, que é o que distingue um do outro
function orpNomeSetor(pdf, nome, larg, max) {
  const menor = [n => n, n => n.replace('Área de Proteção Ambiental', 'APA').replace('Área de Relevante Interesse Ecológico', 'ARIE'), n => n.replace(/^Núcleo de Gestão (d[aeo]) /, 'Núcleo $1 ')]
  for (const f of menor) { nome = f(nome); if (orpQuebra(pdf, nome, larg).length <= max) break }
  return orpLinhas(pdf, nome, larg, max)
}
function orpNo(ctx, s, x, y, w, h, { topo, letra = 1 } = {}) {
  const { pdf } = ctx, d = Math.min(h - 3.2, w * .29), tx = x + d + 4.2, larg = w - d - 5.6
  pdf.setLineWidth(.25); pdf.setDrawColor(...(topo ? ORP_COR.verde : ORP_COR.linha)); pdf.setFillColor(...(topo ? ORP_COR.verde : ORP_COR.branco))
  pdf.roundedRect(x, y, w, h, 1.8, 1.8, 'FD')
  orpRetrato(ctx, orpChefe(s), x + 1.7, y + (h - d) / 2, d, { cor: topo ? ORP_COR.ouro : orpArea(s), escuro: topo, situacao: s.situacao })
  const tam = 6.3 * letra, passo = tam * .385, quem = orpQuem(s), eq = s.equipe.filter(p => p !== s.sub).length, apoio = topo ? [213, 229, 218] : ORP_COR.apoio
  orpLetra(pdf, tam, ORP_COR.tinta)
  const cabem = Math.max(1, Math.min(3, Math.floor((h - 4.4 * letra - (quem ? passo : 0)) / passo))), nome = orpNomeSetor(pdf, s.nome, larg, cabem)
  let yy = y + (h - (nome.length + (quem ? 1 : 0)) * passo - 3 * letra) / 2 + 2.5 * letra
  // a sigla sai sempre inteira: diminui a letra, se preciso, e a equipe cabe no que sobrar
  let st = 8.2 * letra
  orpLetra(pdf, st, topo ? ORP_COR.ouro : orpArea(s), 'bold')
  while (st > 6 && pdf.getTextWidth(s.sigla) > larg) pdf.setFontSize(st -= .2)
  pdf.text(s.sigla, tx, yy); const livre = larg - pdf.getTextWidth(s.sigla) - 1.2
  orpLetra(pdf, tam, apoio); const equipe = eq ? [`equipe ${eq}`, `+${eq}`].find(t => pdf.getTextWidth(t) <= livre) : ''
  if (equipe) pdf.text(equipe, x + w - 1.6, yy, { align: 'right' })
  yy += passo + .45 * letra
  orpLetra(pdf, tam, topo ? ORP_COR.branco : ORP_COR.tinta); pdf.text(nome, tx, yy, { lineHeightFactor: 1.09 }); yy += nome.length * passo
  if (quem) { orpLetra(pdf, tam, apoio, orpChefe(s) ? 'bold' : 'normal'); pdf.text(orpNomeCurto(pdf, quem, larg), tx, yy + .2) }
}
function orpRamo(ctx, s, x, y, w, h, nivel, recuo) {   // desenha s e os de dentro; devolve o y seguinte
  const { pdf } = ctx, passo = h, alto = h - 1.6, xx = x + nivel * recuo
  orpNo(ctx, s, xx, y, w - nivel * recuo, alto)
  let yy = y + passo, ultimo = y
  for (const f of s.filhos) { ultimo = yy; pdf.setDrawColor(...ORP_COR.linha); pdf.setLineWidth(.3); pdf.line(xx + recuo * .45, yy + alto / 2, xx + recuo, yy + alto / 2); yy = orpRamo(ctx, f, x, yy, w, h, nivel + 1, recuo) }
  if (s.filhos.length) { pdf.setDrawColor(...ORP_COR.linha); pdf.setLineWidth(.3); pdf.line(xx + recuo * .45, y + alto, xx + recuo * .45, ultimo + alto / 2) }
  return yy
}
function orpA3(ctx) {
  const { pdf, o } = ctx, r = o.raiz, W = ctx.W - ORP_M * 2, y0 = 34, rw = 92, rh = 21, y1 = y0 + rh + 7
  orpLetra(pdf, 17, ORP_COR.verde, 'bold'); pdf.text('Organograma', ORP_M, y0 + 5)
  orpLetra(pdf, 9, ORP_COR.apoio); pdf.text([`${imtQtd(o.setores.filter(s => s.tipo !== 'colegiado').length, 'setor', 'setores')} e ${imtQtd(o.pessoas.length, 'pessoa', 'pessoas')}`, `Cadastro em ${formatData(imtDia())}`], ORP_M, y0 + 10.5)
  orpNo(ctx, r, ctx.W / 2 - rw / 2, y0 - 3, rw, rh, { topo: true, letra: 1.45 })
  const q = orpQuadro(r, W, ctx.H - 17 - y1), { w, h, blocos } = q, alto = h - 1.6, total = blocos.reduce((t, b) => t + b.cols.length * w + (b.cols.length - 1) * 3 + (b.cols.length > 1 ? 4 : 0), 0) + (blocos.length - 1) * 4
  let x = ORP_M + (W - total) / 2
  const pontos = [], traco = () => { pdf.setDrawColor(...ORP_COR.linha); pdf.setLineWidth(.35) }
  for (const b of blocos) {
    const varias = b.cols.length > 1, larg = b.cols.length * w + (b.cols.length - 1) * 3 + (varias ? 4 : 0), meio = x + (varias ? w / 2 + 2 : w / 2)
    pontos.push(meio); traco(); pdf.line(meio, y1 - 3.5, meio, y1)
    let y = y1
    if (b.topo) { orpNo(ctx, b.topo, x + (varias ? 2 : 0), y, w, alto, { topo: true }); y += h * 1.35 - (varias ? 0 : h * .35) }
    if (varias) { pdf.setFillColor(...ORP_COR.fundo); traco(); pdf.roundedRect(x, y - 2, larg, Math.max(...b.cols.map(l => l.reduce((t, f) => t + orgDentro(f).length, 0) + (l.length - 1) * .3)) * h + 2.4, 2.4, 2.4, 'FD') }
    b.cols.forEach((l, i) => {
      const xc = x + (varias ? 2 : 0) + i * (w + 3); let yy = y
      if (b.topo && !varias) {   // ligados direto ao topo: um degrau para dentro, com a linha descendo dele
        const rec = 3.4; let ult = yy
        l.forEach(f => { ult = yy; traco(); pdf.line(xc + 1.5, yy + alto / 2, xc + rec, yy + alto / 2); yy = orpRamo(ctx, f, xc + rec, yy, w - rec, h, 0, 3.4) })
        if (l.length) { traco(); pdf.line(xc + 1.5, y1 + alto, xc + 1.5, ult + alto / 2) }
      } else l.forEach(f => { yy = orpRamo(ctx, f, xc, yy, w, h, 0, 3.4) + h * .3 })
    })
    x += larg + 4
  }
  traco(); pdf.line(Math.min(...pontos), y1 - 3.5, Math.max(...pontos), y1 - 3.5); pdf.line(ctx.W / 2, y0 - 3 + rh, ctx.W / 2, y1 - 3.5)
  orpLetra(pdf, 7.5, ORP_COR.apoio); pdf.text(['Círculo tracejado: chefia vaga.', 'Letras no lugar do rosto: sem foto.', 'Três pontas: só agrupa setores ou é colegiado.', 'O número ao lado da sigla é o tamanho da equipe.'], ctx.W - ORP_M, y0 + 4, { align: 'right' })
}

// ── Folha A4: um setor ──────────────────────────────────────────────
function orpNovaA4(ctx, s) { ctx.pdf.addPage('a4', 'portrait'); ctx.y = 28; if (s) { orpLetra(ctx.pdf, 10, ORP_COR.verde, 'bold'); ctx.pdf.text(`${s.sigla} (continuação)`, ORP_M, ctx.y + 3); ctx.y += 9 } }
const orpCabe = (ctx, s, alto) => { if (ctx.y + alto > ctx.H - 16) orpNovaA4(ctx, s) }
function orpSecao(ctx, s, titulo, alto) {
  orpCabe(ctx, s, alto + 9)
  orpLetra(ctx.pdf, 11, ORP_COR.verde, 'bold'); ctx.pdf.text(titulo, ORP_M, ctx.y + 4); ctx.y += 8
}
function orpSetor(ctx, s) {
  const { pdf } = ctx, W = ctx.W - ORP_M * 2, p = orpChefe(s), tx = ORP_M + 46, larg = W - 52
  orpLetra(pdf, 16, ORP_COR.branco, 'bold')
  const nome = orpLinhas(pdf, s.nome, larg, 3), alto = Math.max(46, 34 + nome.length * 6.6)
  pdf.setFillColor(...ORP_COR.verde); pdf.roundedRect(ORP_M, ctx.y, W, alto, 4, 4, 'F')
  orpRetrato(ctx, p, ORP_M + 6, ctx.y + (alto - 34) / 2, 34, { cor: ORP_COR.ouro, escuro: true, situacao: s.situacao })
  let y = ctx.y + 9
  orpLetra(pdf, 8, [213, 229, 218]); pdf.text(orpLinhas(pdf, [ORG_TIPO[s.tipo] || s.tipo, orgCaminho(ctx.o, s).slice(0, -1).map(x => x.sigla).join(' › ')].filter(Boolean).join(' · '), larg, 1), tx, y); y += 7.4
  orpLetra(pdf, 16, ORP_COR.branco, 'bold'); pdf.text(nome, tx, y, { lineHeightFactor: 1.17 }); y += nome.length * 6.6
  orpLetra(pdf, 11, ORP_COR.ouro, 'bold'); pdf.text(s.sigla, tx, y); y += 6.6
  orpLetra(pdf, 10, ORP_COR.branco, 'bold'); pdf.text(orpLinhas(pdf, orpQuem(s) || 'Sem chefia própria', larg, 1), tx, y); y += 4.4
  if (p) { orpLetra(pdf, 8.5, [213, 229, 218]); pdf.text(orpLinhas(pdf, s.sub ? `Substitui até ${formatData(s.ate)}${s.chefe ? `. Titular: ${s.chefe.nome}` : ''}` : orgCargo(s), larg, 1), tx, y) }
  ctx.y += alto + 7
  const texto = orpTexto(s)
  if (texto) {
    orpLetra(pdf, 11, ORP_COR.tinta)
    const l = orpQuebra(pdf, texto, W); pdf.text(l, ORP_M, ctx.y + 3, { lineHeightFactor: 1.35 }); ctx.y += l.length * 5.3 + 1
    if (s.fonte) { orpLetra(pdf, 8, ORP_COR.apoio); pdf.text(`Fonte: ${s.fonte}`, ORP_M, ctx.y + 2.4); ctx.y += 4 }
    ctx.y += 5
  }
  const eq = s.equipe.filter(x => x !== s.sub), cw = W / 5
  if (eq.length) {
    orpSecao(ctx, s, `Equipe (${eq.length})`, 40)
    for (let i = 0; i < eq.length; i += 5) {
      orpCabe(ctx, s, 38)
      eq.slice(i, i + 5).forEach((x, k) => {
        const cx = ORP_M + k * cw
        orpRetrato(ctx, x, cx + cw / 2 - 11, ctx.y, 22, { cor: orpArea(s) })
        orpLetra(pdf, 8.4, ORP_COR.tinta, 'bold'); const n = orpLinhas(pdf, x.nome, cw - 3, 2); pdf.text(n, cx + cw / 2, ctx.y + 26.4, { align: 'center', lineHeightFactor: 1.15 })
        if (x.cargo) { orpLetra(pdf, 7.4, ORP_COR.apoio); pdf.text(orpLinhas(pdf, x.cargo, cw - 3, 2), cx + cw / 2, ctx.y + 26.2 + n.length * 3.5, { align: 'center', lineHeightFactor: 1.15 }) }
      })
      ctx.y += 39
    }
    ctx.y += 2
  }
  if (s.filhos.length) {
    orpSecao(ctx, s, `Setores ligados (${s.filhos.length})`, 18)
    const w = (W - 5) / 2
    for (let i = 0; i < s.filhos.length; i += 2) {
      orpCabe(ctx, s, 18)
      s.filhos.slice(i, i + 2).forEach((f, k) => orpNo(ctx, f, ORP_M + k * (w + 5), ctx.y, w, 16, { letra: 1.15 }))
      ctx.y += 18
    }
  }
}

// ── Montagem ────────────────────────────────────────────────────────
// o que: 'tudo' (A3) | 'setor' | 'caderno'. Devolve { bytes, nome, faltou, paginas }.
async function orpGerar(oque, s, { fotos = true } = {}) {
  await arqLibs('pdf'); await _agpdfCarregarLibs()
  const o = ORG.o, cab = await getCabecalhoRelatorio(), pdf = _agpdfNovoDocumento(), a3 = oque === 'tudo', lista = oque === 'caderno' ? orpFolhas(s) : [s]
  if (a3) pdf.addPage('a3', 'landscape'); else pdf.addPage('a4', 'portrait')
  pdf.deletePage(1)
  const ctx = { pdf, o, fotos: new Map(), W: pdf.internal.pageSize.getWidth(), H: pdf.internal.pageSize.getHeight(), y: 28 }
  const gente = a3 ? o.setores.map(orpChefe) : lista.flatMap(x => [orpChefe(x), ...x.equipe, ...x.filhos.map(orpChefe)])
  const [gov, secr, faltou] = await Promise.all([_agpdfBuscarDataURL(cab.logoGoverno), _agpdfBuscarDataURL(cab.logoSecr), fotos ? orpFotos(ctx, gente, a3 ? 240 : 400) : 0])
  if (a3) orpA3(ctx)
  else {
    // Caderno: primeiro o sumário, que só pode ser escrito quando se sabe a página de cada setor
    const porFolha = 84, sum = lista.length > 1 ? Math.ceil(lista.length / porFolha) : 0, pagina = new Map()
    for (let i = 1; i < sum; i++) pdf.addPage('a4', 'portrait')
    lista.forEach((x, i) => { if (i || sum) orpNovaA4(ctx); pagina.set(x, pdf.internal.getNumberOfPages()); orpSetor(ctx, x) })
    for (let f = 0; f < sum; f++) {
      pdf.setPage(f + 1)
      orpLetra(pdf, 16, ORP_COR.verde, 'bold'); pdf.text(s === o.raiz ? 'Organograma: uma folha por setor' : `${s.sigla} e setores ligados`, ORP_M, 34)
      orpLetra(pdf, 9, ORP_COR.apoio); pdf.text(`Cadastro em ${formatData(imtDia())}. Setor sem ninguém registrado aparece só na folha do setor de cima.`, ORP_M, 39.5)
      const cw = (ctx.W - ORP_M * 2 - 8) / 2
      lista.slice(f * porFolha, (f + 1) * porFolha).forEach((x, i) => {
        const cx = ORP_M + Math.floor(i / (porFolha / 2)) * (cw + 8), y = 48 + (i % (porFolha / 2)) * 5.5, recuo = Math.min(4, orgCaminho(o, x).length - orgCaminho(o, s).length) * 2.6
        orpLetra(pdf, 8.2, orpArea(x), 'bold'); pdf.text(x.sigla, cx + recuo, y); const sw = pdf.getTextWidth(x.sigla) + 1.8
        orpLetra(pdf, 8.2, ORP_COR.tinta); pdf.text(orpLinhas(pdf, x.nome, cw - recuo - sw - 9, 1), cx + recuo + sw, y); pdf.text(String(pagina.get(x)), cx + cw, y, { align: 'right' })
        pdf.link(cx, y - 3.6, cw, 5.2, { pageNumber: pagina.get(x) })
      })
    }
  }
  const total = pdf.internal.getNumberOfPages(), cod = 'ORG-' + imtDia().replace(/-/g, '')
  for (let i = 1; i <= total; i++) {
    pdf.setPage(i)
    relatorioPdfDesenharCabecalho(pdf, { margem: ORP_M, corFloresta: ORP_COR.verde, corMuted: ORP_COR.apoio, corMuted2: ORP_COR.apoio, cab: { ...cab, diretoria: cab.governo, departamento: 'Organograma' }, protocolo: cod, logos: { gov, secr }, nomePlataforma: 'Sigabio' })
    pdf.setDrawColor(...ORP_COR.linha); pdf.setLineWidth(.2); pdf.line(ORP_M, ctx.H - 11, ctx.W - ORP_M, ctx.H - 11)
    orpLetra(pdf, 7.2, ORP_COR.apoio); pdf.text('Uso interno: tem nomes' + (fotos ? ' e fotos' : '') + ' de servidores.', ORP_M, ctx.H - 7); pdf.text(`Página ${i} de ${total} · Prot. ${cod}`, ctx.W - ORP_M, ctx.H - 7, { align: 'right' })
  }
  return { bytes: pdf.output('arraybuffer'), nome: arqNome(a3 ? 'organograma a3' : oque === 'caderno' ? `organograma caderno ${s.sigla}` : `organograma ${s.sigla}`, 'pdf'), faltou, paginas: total }
}

// ── Janela ──────────────────────────────────────────────────────────
function orpJanela() {
  const o = ORG.o, s = ORG.foco || o.raiz, n = orpFolhas(s).length, tudo = ORG.abas.atual === 'tudo' || s === o.raiz, temFoto = o.pessoas.some(p => p.foto)
  const op = (v, titulo, nota, marca) => `<label class="org-op"><input type="radio" name="orp" value="${v}"${marca ? ' checked' : ''}><span><b>${titulo}</b><small>${nota}</small></span></label>`
  const j = imtJanela('Baixar em PDF', `${op('tudo', 'Organograma inteiro', 'Uma folha A3 deitada, para a parede ou apresentação.', tudo)}
    ${op('setor', `Folha: ${esc(s.sigla)}`, 'A4, com a chefia, a função, a equipe e os setores ligados.', !tudo)}
    ${n > 1 ? op('caderno', s === o.raiz ? 'Caderno da Secretaria' : `Caderno: ${esc(s.sigla)} e setores ligados`, `A4, com sumário e uma folha para cada um dos ${n} setores que têm gente ou outros setores.`) : ''}
    ${temFoto ? '<label class="imt-check org-op-foto"><input type="checkbox" id="orp-fotos" checked> <span>Com as fotos</span></label>' : ''}
    <p class="imt-nota">O arquivo tem nomes${temFoto ? ' e fotos' : ''}: use dentro da Secretaria. Texto que ainda é rascunho não entra.</p>`, 'Baixar', 520, { soConsulta: true })
  j.ok.addEventListener('click', async () => {
    const oque = j.el.querySelector('[name="orp"]:checked').value, fotos = !!(j.el.querySelector('#orp-fotos') || {}).checked, volta = btnEspera(j.ok)
    try {
      const r = await orpGerar(oque, s, { fotos })
      arqBaixar(r.bytes, r.nome, 'application/pdf')
      toast(r.faltou ? `Arquivo baixado. ${imtQtd(r.faltou, 'foto não abriu e saiu', 'fotos não abriram e saíram')} com as iniciais.` : 'Arquivo baixado.', r.faltou ? 'warning' : 'success')
      j.fechar()
    } catch (e) { toast('O arquivo não foi montado: ' + (e.message || e), 'error') } finally { volta() }
  })
}
