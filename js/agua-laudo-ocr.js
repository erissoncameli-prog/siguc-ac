// ── SIGUC Qualidade da Água — leitura assistida do laudo em PDF ──
// Entrega 2 do plano em docs/qualidade-agua/plano-leitura-laudo-e-alertas.md.
//
// O QUE ESTE ARQUIVO FAZ E O QUE ELE NUNCA FAZ
// Lê o PDF do laboratório (imagem escaneada — Achado da Entrega 2:
// os laudos reais do QUILAB não têm camada de texto, são
// digitalização de mesa scanner) e PROPÕE valores, com o recorte da
// imagem de cada célula ao lado. NUNCA grava nada sozinho — quem
// grava é sempre agua_atualizar_coleta, chamada pela página depois
// que o técnico confirma campo a campo. Extração determinística
// (recorte por posição + OCR), nunca por LLM — o laudo é documento de
// prova, um número plausível que não está no papel seria o pior modo
// de falha possível aqui.
//
// POR QUE MOSTRAR O RECORTE DA IMAGEM, NUNCA O TEXTO OCR
// Achado real, medido nesta entrega: OCR de célula limpa leu "3,17"
// como "3,47" (1↔4) sem nenhum sinal de baixa confiança que
// distinguisse o erro dos acertos ao redor. Reexibir o TEXTO lido
// esconderia esse erro atrás de uma aparência de certeza. Reexibir o
// RECORTE deixa o técnico comparar com o próprio olho — é a única
// defesa que funciona contra esse modo de falha.
//
// CASAS DECIMAIS SÃO DO TEMPLATE, NUNCA DO OCR — ver cabeçalho da
// migration 304/305: o glifo da vírgula é pequeno demais em 300 dpi
// para o OCR situar com segurança. Este módulo lê só os DÍGITOS da
// célula e insere o separador na posição fixa que o template declara.
//
// CARREGAMENTO SOB DEMANDA — pdf.js (~1,7 MB) e tesseract.js
// (~8 MB, core wasm + traineddata pt) só entram quando o técnico
// escolhe um arquivo PDF, nunca no carregamento normal da tela
// (mesmo padrão do motor de PDF do Biomonitor/Água — ver
// js/agua-relatorio-pdf.js).

// O gabarito (agua_laudo_templates.campos) foi calibrado a 300 dpi
// sobre uma página A4 real (595 × 841 pt — conferido com `pdfinfo`
// contra o PDF de origem). pdf.js renderiza em PONTOS (72 dpi); a
// escala tem de ser CALCULADA a partir da largura real da página de
// CADA PDF, nunca uma constante fixa — um laudo escaneado em Letter
// (612 pt) ou com margem diferente quebraria silenciosamente se a
// escala fosse fixa (achado ao testar em navegador de verdade: as
// coordenadas do gabarito são FRAÇÃO da página, então a escala em si
// não precisa bater com 300 dpi exato — só precisa ser CONSISTENTE
// para o pdf.js gerar um canvas onde as frações calibradas caem no
// lugar certo, o que só é verdade renderizando na largura real da
// página, não numa constante).
// Renderiza a 2x a largura de referência do gabarito (600 dpi
// equivalentes) — mais pixels por glifo reduz a sensibilidade a
// diferenças sub-pixel entre o decodificador JPEG do navegador e o
// do poppler (usado na calibração offline). As COORDENADAS do
// gabarito são fração da página, então são invariantes à escala; só
// a nitidez muda. Medido: melhora casos limítrofes sem mudar o
// resultado dos campos que já liam bem.
const AGUA_LAUDO_LARGURA_REF_PX = 2480 * 2

let _pdfjsCarregado = null
let _tesseractWorker = null

function aguaLaudoDisponivel() {
  return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' || typeof document !== 'undefined'
}

async function _carregarPdfjs() {
  if (_pdfjsCarregado) return _pdfjsCarregado
  _pdfjsCarregado = import('/js/vendor/pdfjs/pdf.min.mjs').then(mod => {
    mod.GlobalWorkerOptions.workerSrc = '/js/vendor/pdfjs/pdf.worker.min.mjs'
    return mod
  })
  return _pdfjsCarregado
}

async function _carregarTesseract() {
  if (_tesseractWorker) return _tesseractWorker
  const tessMod = await import('/js/vendor/tesseract/tesseract.esm.min.js')
  const createWorker = tessMod.createWorker || tessMod.default.createWorker
  const worker = await createWorker('por', 1, {
    workerPath: '/js/vendor/tesseract/tesseract-worker.min.js',
    corePath: '/js/vendor/tesseract',
    langPath: '/js/vendor/tesseract',
    gzip: true,
  })
  // Calibragem medida nesta entrega (§ migration 305): whitelist
  // numérico + PSM de bloco único — o que deu 40/42 acertos nas 3
  // páginas reais testadas. Trocado por chamada quando o campo é de
  // texto livre (identidade), ver _ocrTexto.
  await worker.setParameters({ tessedit_char_whitelist: '0123456789,.<->' })
  _tesseractWorker = worker
  return worker
}

// O mesmo arquivo é lido página a página: abre uma vez só.
const _docs = new WeakMap()
async function _abrirPdf(arquivo) {
  if (!_docs.has(arquivo)) {
    _docs.set(arquivo, (async () => {
      const pdfjs = await _carregarPdfjs()
      return pdfjs.getDocument({ data: await arquivo.arrayBuffer() }).promise
    })())
    _docs.get(arquivo).catch(() => _docs.delete(arquivo))
  }
  return _docs.get(arquivo)
}

// Desenha uma página com `largura` pixels. A leitura precisa de AGUA_LAUDO_LARGURA_REF_PX (calibragem); a tela, de bem menos.
async function _renderizarPagina(arquivo, numeroPagina = 1, largura = AGUA_LAUDO_LARGURA_REF_PX) {
  const doc = await _abrirPdf(arquivo)
  const pagina = await doc.getPage(numeroPagina)
  const viewport = pagina.getViewport({ scale: largura / pagina.getViewport({ scale: 1 }).width })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(viewport.width)
  canvas.height = Math.round(viewport.height)
  await pagina.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
  return { canvas, paginas: doc.numPages }
}

// O papel para mostrar na tela: { img, paginas }. Aceita PDF ou foto do laudo.
async function aguaLaudoFolha(arquivo, pagina = 1) {
  const img = new Image()
  let paginas = 1
  if (/^image\//.test(arquivo.type)) img.src = URL.createObjectURL(arquivo)
  else {
    const r = await _renderizarPagina(arquivo, pagina, 1800)
    paginas = r.paginas
    img.src = URL.createObjectURL(await new Promise(ok => r.canvas.toBlob(ok, 'image/jpeg', 0.88)))
  }
  await img.decode()
  return { img, paginas }
}

function _recortar(canvasOrigem, caixa) {
  const w = canvasOrigem.width, h = canvasOrigem.height
  const x = Math.round(caixa.left * w), y = Math.round(caixa.top * h)
  const cw = Math.round(caixa.width * w), ch = Math.round(caixa.height * h)
  const destino = document.createElement('canvas')
  destino.width = Math.max(1, cw)
  destino.height = Math.max(1, ch)
  destino.getContext('2d').drawImage(canvasOrigem, x, y, cw, ch, 0, 0, destino.width, destino.height)
  return destino
}

// ── OCR de um valor numérico (whitelist já ativo no worker) ──
async function _ocrNumero(worker, canvasRecorte) {
  const { data } = await worker.recognize(canvasRecorte)
  return { texto: (data.text || '').trim(), confianca: data.confidence ?? 0 }
}

// ── OCR de texto livre (identidade) — sem whitelist, PSM de linha ──
async function _ocrTexto(worker, canvasRecorte) {
  await worker.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '7' })
  const { data } = await worker.recognize(canvasRecorte)
  await worker.setParameters({ tessedit_char_whitelist: '0123456789,.<->', tessedit_pageseg_mode: '3' })
  return (data.text || '').trim()
}

// Converte o texto OCR de uma célula numérica no VALOR, usando
// SEMPRE a casa decimal do template — nunca a posição do separador
// que o OCR relatou (achado da migration 304/305: não é confiável).
// Detecta censurado ('<LQ'): metade do limite na coluna + o limite em
// `censurados` (decisão 3 do plano original, aplicada aqui pela
// primeira vez fora de digitação manual).
function aguaLaudoInterpretarValor(textoOcr, casasDecimais) {
  const bruto = (textoOcr || '').replace(/\s+/g, '')
  if (!bruto) return { valor: null, censurado: false, confiancaBaixa: true }

  const censurado = bruto.includes('<')
  const digitos = bruto.replace(/[^0-9]/g, '')
  if (!digitos) return { valor: null, censurado: false, confiancaBaixa: true }

  const negativo = bruto.trim().startsWith('-')
  const casas = Math.max(0, casasDecimais | 0)
  let inteiro = digitos.slice(0, Math.max(0, digitos.length - casas)) || '0'
  let decimal = digitos.slice(Math.max(0, digitos.length - casas)).padStart(casas, '0')
  const numero = parseFloat(`${inteiro}.${decimal || '0'}`) * (negativo ? -1 : 1)

  if (censurado) {
    // O laudo reportou "<LQ": a coluna guarda METADE do limite (mesma
    // regra de digitação manual — migration 248, decisão 3 do plano),
    // e o limite fica em `censurados` para o laudo continuar
    // reproduzível.
    return { valor: numero / 2, censurado: true, limiteDeteccao: numero, confiancaBaixa: false }
  }
  return { valor: numero, censurado: false, confiancaBaixa: false }
}

// ── Trava de identidade (§3.3 do plano) ───────────────────────
// Compara o que o PDF diz sobre a amostra com a coleta ABERTA na
// tela. É a defesa contra lançar o laudo do ponto A na coleta do
// ponto B — nunca foi, e nunca pode virar, um simples aviso.
//
// POR QUE ELA NÃO PODE COMPARAR TEXTO DE OCR LITERALMENTE
// Achado real, medido contra os laudos do QUILAB no navegador (a
// mesma medição que gerou o alerta da migration 309 para o campo
// `recebimento`): o ANO sai com um dígito trocado com frequência —
// "24/09/2025" lido como "24/09/2095" — e a procedência vem com
// letra a mais ou a menos ("Rio Iquiri" → "Rio Iqguiri"). A 1ª
// versão comparava data por IGUALDADE e procedência por SUBSTRING
// exata: um único caractere errado do scanner bloqueava TODO o
// preenchimento e ainda acusava, em vermelho, que o laudo era de
// outra amostra — falso, e exatamente o que fazia o técnico desistir
// da leitura automática. O erro de OCR ficou provado sem sombra:
// `recebimento` já tinha essa proteção (aguaLaudoExtrairDataPlausivel)
// e `data_coleta`, que é quem BLOQUEIA, nunca ganhou.
//
// A REGRA QUE VALE AGORA — três estados, nunca dois:
//   'divergente'      contradição de verdade (dia/mês de outro dia,
//                     ano plausível e diferente, procedência de outro
//                     ponto). Bloqueia, como sempre bloqueou.
//   'nao_confirmado'  nada legível o bastante para CONFIRMAR, e nada
//                     que contradiga. Não preenche sozinho: pede ao
//                     técnico que olhe o recorte e libere.
//   'confere'         data E lugar confirmados (numa mesma viagem a
//                     equipe coleta em vários pontos no mesmo dia, e o
//                     mesmo ponto volta em outra campanha: um só não
//                     basta). Libera, listando em `avisos` o que foi
//                     aceito apesar de ruído de OCR.
// Ilegível nunca é contradição — só deixa de confirmar. É essa
// distinção que separa "o scanner borrou" de "é outra amostra".
function _normalizar(s) {
  return (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

// Distância de Levenshtein — determinística e curta (o texto aqui tem
// dezenas de caracteres, nunca vale otimizar). Existe só para tolerar
// o ruído do scanner; NUNCA para "adivinhar" um ponto parecido.
function _distancia(a, b) {
  const m = a.length, n = b.length
  if (!m) return n
  if (!n) return m
  let anterior = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const atual = [i]
    for (let j = 1; j <= n; j++) {
      atual[j] = Math.min(
        anterior[j] + 1,
        atual[j - 1] + 1,
        anterior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
    }
    anterior = atual
  }
  return anterior[n]
}

// Tolerância proporcional ao tamanho da palavra: 1 erro até 7 letras,
// 2 até 11, e assim por diante. Palavra curta quase não tolera erro —
// é o que impede "Purus" de casar com "Purús de outro lugar" ou com
// um nome curto qualquer.
function _pareceMesmaPalavra(a, b) {
  if (a === b) return true
  const limite = Math.max(1, Math.floor(Math.max(a.length, b.length) / 4))
  return _distancia(a, b) <= limite
}

const _PALAVRAS_VAZIAS = new Set(['rio', 'igarape', 'lago', 'estacao', 'ponto', 'de', 'do', 'da', 'dos', 'das', 'e'])

function _tokens(s) {
  return _normalizar(s).split(/[^a-z0-9]+/).filter(t => t.length >= 3 && !_PALAVRAS_VAZIAS.has(t))
}

// Fração das palavras do nome que aparecem no texto lido (com a tolerância acima).
function _fracao(nome, palavras) {
  const alvo = _tokens(nome)
  return alvo.length ? alvo.filter(t => palavras.some(u => _pareceMesmaPalavra(t, u))).length / alvo.length : 0
}

// O laudo escreve "Rio X / Município". Separa os dois, porque o rio sozinho não identifica o ponto:
// 12 dos 17 dividem rio, e "Acre", "Branco" e "Tarauacá" são rio E parte de nome de município.
function _separarProcedencia(texto, rios) {
  const doRio = [], doLugar = []
  for (const parte of texto.split(/[\/|\\;,–—]| - /)) {
    let palavras = _tokens(parte)
    if (/^\W*(rio|igarape)\b/.test(_normalizar(parte))) {
      const rio = rios.map(_tokens).find(r => r.length && r.every(t => palavras.some(u => _pareceMesmaPalavra(t, u))))
      if (rio) {
        doRio.push(...rio)
        palavras = palavras.filter(u => !rio.some(t => _pareceMesmaPalavra(t, u)))
      }
    }
    doLugar.push(...palavras)
  }
  return { doRio, doLugar }
}

// 'lugar' = o município (ou apelido) do ponto está no papel e nenhum outro ponto casa melhor;
// 'rio' = só o rio aparece, e ele tem mais de um ponto; 'outro' = o papel diz outro lugar.
function _conferirProcedencia(texto, ponto, outros) {
  const { doRio, doLugar } = _separarProcedencia(texto, [ponto, ...outros].map(p => p?.rio).filter(Boolean))
  const nota = p => {
    const lugar = Math.max(0, ...[p.nome, p.municipio, ...(p.codigos_alias || [])].filter(Boolean).map(n => _fracao(n, doLugar)))
    return lugar < 0.5 ? 0 : lugar + (_fracao(p.rio, doRio) === 1 ? 0.1 : 0)
  }
  const minha = nota(ponto)
  const rivais = outros.filter(p => p.id !== ponto.id && _normalizar(p.municipio) !== _normalizar(ponto.municipio))
  if (minha > Math.max(0, ...rivais.map(nota))) return 'lugar'
  if (rivais.some(p => nota(p) > 0)) return 'outro'
  if (doRio.length && _fracao(ponto.rio, doRio) === 1) {
    return outros.length && !rivais.some(p => _normalizar(p.rio) === _normalizar(ponto.rio)) ? 'lugar' : 'rio'
  }
  return 'outro'
}

// `outros` = os pontos cadastrados, para reconhecer quando o papel é de outro lugar.
function aguaLaudoConferirIdentidade(lido, coletaAberta, ponto, outros = []) {
  const problemas = []     // contradições — bloqueiam
  const avisos = []        // aceito apesar de ruído de OCR, ou ilegível
  const confirmacoes = []  // o que de fato confirmou a amostra

  // ── Data da coleta ──────────────────────────────────────────
  // dd/mm/aaaa no laudo × data_coleta (ISO) na tela. Dia e mês são
  // confiáveis (medido); o ano é o dígito que o OCR troca.
  const m = (lido.data_coleta || '').match(/(\d{2})\/(\d{2})\/(\d{4})/)
  if (m && coletaAberta.data_coleta) {
    const [, dia, mes, ano] = m
    const [anoTela, mesTela, diaTela] = coletaAberta.data_coleta.split('-')
    const anoNum = Number(ano)
    const anoAtual = new Date().getFullYear()
    const anoPlausivel = anoNum >= 2015 && anoNum <= anoAtual + 1

    if (dia === diaTela && mes === mesTela) {
      if (ano === anoTela) {
        confirmacoes.push({ campo: 'data_coleta', valor: `${dia}/${mes}/${ano}` })
      } else if (!anoPlausivel) {
        // Ano impossível: é o erro de dígito conhecido do scanner, não
        // outra amostra. Dia e mês batendo confirmam a data.
        confirmacoes.push({ campo: 'data_coleta', valor: `${dia}/${mes}` })
        avisos.push({ campo: 'data_coleta', pdf: `${dia}/${mes}/${ano}`, tela: coletaAberta.data_coleta, motivo: 'ano_ilegivel' })
      } else {
        problemas.push({ campo: 'data_coleta', pdf: `${dia}/${mes}/${ano}`, tela: coletaAberta.data_coleta })
      }
    } else {
      problemas.push({ campo: 'data_coleta', pdf: `${dia}/${mes}/${ano}`, tela: coletaAberta.data_coleta })
    }
  } else if (coletaAberta.data_coleta) {
    // Não deu para ler a data: não confirma NADA, mas também não
    // contradiz nada. Antes isto bloqueava — era a causa mais comum
    // de "o laudo parece ser de outra amostra" em laudo legítimo.
    avisos.push({ campo: 'data_coleta', pdf: lido.data_coleta || '(não lido)', tela: coletaAberta.data_coleta, motivo: 'ilegivel' })
  }

  // ── Procedência ─────────────────────────────────────────────
  const texto = _normalizar(lido.procedencia)
  const naTela = [ponto?.municipio || ponto?.nome, ponto?.rio].filter(Boolean).join(' · ')
  const lugar = texto && ponto ? _conferirProcedencia(texto, ponto, outros) : null
  if (lugar === 'lugar') confirmacoes.push({ campo: 'procedencia', valor: lido.procedencia })
  else if (lugar === 'outro') problemas.push({ campo: 'procedencia', pdf: lido.procedencia, tela: naTela })
  else avisos.push({ campo: 'procedencia', pdf: lido.procedencia || '(não lido)', tela: naTela, motivo: lugar === 'rio' ? 'so_rio' : 'ilegivel' })

  const confirmou = campo => confirmacoes.some(c => c.campo === campo)
  const nivel = problemas.length ? 'divergente'
    : confirmou('data_coleta') && confirmou('procedencia') ? 'confere'
    : 'nao_confirmado'

  return { ok: nivel === 'confere', nivel, problemas, avisos, confirmacoes }
}

// ── Data de recebimento no laboratório (prazo de preservação) ──
// NUNCA entra na trava de identidade — ver cabeçalho da migration
// 309: o dia/mês saem corretos, mas o ANO ocasionalmente erra um
// dígito (mesmo modo de falha do resto do pipeline). Bloquear
// autofill por causa desse campo geraria falso bloqueio com
// frequência demais. Em vez disso, só propõe a data quando o ano
// extraído é PLAUSÍVEL — fora disso, devolve null e o texto lido
// fica só como referência (o técnico digita).
function aguaLaudoExtrairDataPlausivel(texto) {
  const m = (texto || '').match(/(\d{2})\/(\d{2})\/(\d{4})/)
  if (!m) return null
  const [, dia, mes, ano] = m
  const anoNum = Number(ano)
  const anoAtual = new Date().getFullYear()
  if (anoNum < 2015 || anoNum > anoAtual + 1) return null   // ano implausível — não propõe
  const d = Number(dia), mo = Number(mes)
  if (d < 1 || d > 31 || mo < 1 || mo > 12) return null
  return `${ano}-${mes}-${dia}`
}

// ── Orquestra o pipeline inteiro ──────────────────────────────
// `template` vem de agua_laudo_templates.campos/campos_identidade
// (RPC/select já feito pela página). `coletaAberta`/`ponto` são o que
// a tela de lançamento já tem carregado — nunca uma consulta nova.
// Devolve SEMPRE os recortes em dataURL (para a conferência lado a
// lado) e NUNCA grava nada.
//
// Uma leitura por vez: o leitor de texto é um só e troca de modo no meio (identificação × número),
// então duas ao mesmo tempo se estragariam. `continuar()` falso = a pessoa já saiu; devolve null.
let _filaLeitura = Promise.resolve()
function aguaLaudoProcessarPdf(arquivo, opts = {}) {
  const vez = _filaLeitura.then(() => _processarPdf(arquivo, opts))
  _filaLeitura = vez.catch(() => {})
  return vez
}

async function _lerIdentidade(worker, canvas, template) {
  const lido = {}, recortes = {}
  for (const [campo, caixa] of Object.entries(template.campos_identidade || {})) {
    const recorte = _recortar(canvas, caixa)
    lido[campo] = await _ocrTexto(worker, recorte)
    recortes[campo] = recorte.toDataURL('image/png')
  }
  return { lido, recortes }
}

// Um PDF com vários laudos: lê só a identificação de cada página → [{ pagina, lido, recortes }].
function aguaLaudoLerLote(arquivo, { template, onPagina, continuar = () => true }) {
  const vez = _filaLeitura.then(async () => {
    const { numPages } = await _abrirPdf(arquivo)
    const folhas = []
    for (let pagina = 1; pagina <= numPages; pagina++) {
      if (!continuar()) return null
      onPagina?.(pagina, numPages)
      const { canvas } = await _renderizarPagina(arquivo, pagina)
      folhas.push({ pagina, ...await _lerIdentidade(await _carregarTesseract(), canvas, template) })
    }
    return folhas
  })
  _filaLeitura = vez.catch(() => {})
  return vez
}

// De que coleta cada folha parece ser. `coletas` = as que esperam laudo, com ponto_id e data_coleta. Só sugere: quem
// confirma é a pessoa. Cada folha ganha `sugerida` (id ou null) e `nivel`: 'confere' = data e lugar batem; 'nao_confirmado' = é a única
// possível, mas algo saiu ilegível. Duas folhas nunca recebem a mesma coleta: a que confere escolhe primeiro.
function aguaLaudoSugerir(folhas, coletas, pontos) {
  const usadas = new Set()
  const niveis = folhas.map(f => coletas.map(c => ({ id: c.id,
    nivel: aguaLaudoConferirIdentidade(f.lido, c, pontos.find(p => p.id === c.ponto_id) || {}, pontos).nivel })))
  const saida = folhas.map(f => ({ ...f, sugerida: null, nivel: null }))
  for (const nivel of ['confere', 'nao_confirmado']) {
    folhas.forEach((_, i) => {
      if (saida[i].sugerida) return
      const livres = niveis[i].filter(n => n.nivel === nivel && !usadas.has(n.id))
      if (!livres.length || (nivel === 'nao_confirmado' && livres.length > 1)) return
      usadas.add(livres[0].id)
      Object.assign(saida[i], { sugerida: livres[0].id, nivel })
    })
  }
  return saida
}

// Só a página pedida, num PDF próprio: cada coleta guarda o laudo dela, sem os dados das outras.
let _pdfLib = null
async function aguaLaudoSepararPagina(arquivo, pagina) {
  if ((await _abrirPdf(arquivo)).numPages === 1) return arquivo
  _pdfLib ||= new Promise((ok, erro) => {
    const el = document.createElement('script')
    el.src = '/js/vendor/pdf-lib-1.17.1.min.js'
    el.onload = () => ok(window.PDFLib)
    el.onerror = () => { _pdfLib = null; erro(new Error('Não foi possível separar a página do laudo. Confira a internet e tente de novo.')) }
    document.head.appendChild(el)
  })
  const { PDFDocument } = await _pdfLib
  const novo = await PDFDocument.create({ updateMetadata: false })
  const [folha] = await novo.copyPages(await PDFDocument.load(await arquivo.arrayBuffer(), { updateMetadata: false }), [pagina - 1])
  novo.addPage(folha)
  return new File([await novo.save()], arquivo.name.replace(/\.pdf$/i, '') + ` (página ${pagina}).pdf`, { type: 'application/pdf' })
}

async function _processarPdf(arquivo, { template, coletaAberta, ponto, pontos, pagina = 1, onProgresso, continuar = () => true }) {
  if (!continuar()) return null
  onProgresso?.('Abrindo o PDF…')
  const { canvas } = await _renderizarPagina(arquivo, pagina)

  onProgresso?.('Lendo a identificação da amostra…')
  const worker = await _carregarTesseract()
  const { lido: lidoIdentidade, recortes: recortesIdentidade } = await _lerIdentidade(worker, canvas, template)

  const identidade = aguaLaudoConferirIdentidade(lidoIdentidade, coletaAberta || {}, ponto || {}, pontos)
  // Fora da trava de identidade de propósito (ver
  // aguaLaudoExtrairDataPlausivel) — só populado quando o texto lido
  // tem um ano plausível.
  const dataRecebimento = lidoIdentidade.recebimento ? aguaLaudoExtrairDataPlausivel(lidoIdentidade.recebimento) : null

  const campos = {}
  const total = Object.keys(template.campos || {}).length
  let i = 0
  for (const [campo, caixa] of Object.entries(template.campos || {})) {
    i++
    if (!continuar()) return null
    onProgresso?.(`Lendo parâmetros… (${i}/${total})`)
    const canvasRecorte = _recortar(canvas, caixa)
    const { texto, confianca } = await _ocrNumero(worker, canvasRecorte)
    const interpretado = aguaLaudoInterpretarValor(texto, caixa.casas_decimais)
    campos[campo] = {
      ...interpretado,
      textoLido: texto,
      confianca,
      recorteDataURL: canvasRecorte.toDataURL('image/png'),
    }
  }

  return {
    identidade: { ...identidade, lido: lidoIdentidade, recortes: recortesIdentidade },
    campos,
    numeroLaudo: lidoIdentidade.numero_laudo || null,
    dataRecebimento,
  }
}

// Libera o worker do Tesseract (a página deve chamar ao fechar o
// modal — o worker fica ~8 MB de wasm carregado em memória).
async function aguaLaudoLiberar() {
  if (_tesseractWorker) {
    await _tesseractWorker.terminate()
    _tesseractWorker = null
  }
}
