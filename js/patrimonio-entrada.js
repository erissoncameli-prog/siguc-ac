// Patrimônio — cadastrar bens pela nota fiscal. Prefixo pat, estado em PATE. Leitura da nota em js/patrimonio-nf.js (no navegador, sem IA).
// A leitura só sugere: a pessoa diz de que item do projeto é cada linha. Linha de consumo não vira bem, mas fica anotada na entrada.

let PATE = null
const PATE_CONSUMO = 'consumo', PATE_BEM = 'bem'   // PATE_BEM: origem que não é projeto
const _pateLinha = (x = {}) => ({ destino: '', descricao: '', quantidade: '', valor: '', categoria: '', marca: '', modelo: '', garantia_ate: '', series: '', registro: '', fotos: {}, ...x })
// Cadastro de outro módulo (Biomonitor, Brigadas…) que vira ficha aqui: a linha já nasce com o que ele sabe
const _pateChave = a => a ? `${a.modulo}:${a.registro}` : ''
const _pateAvulso = a => ({ registro: _pateChave(a), descricao: a.o_que || a.nome, quantidade: String(a.quantidade), categoria: a.categoria || '', marca: a.marca || '', modelo: a.modelo || '', series: a.serie || '', valor: a.valor ? Number(a.valor).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '' })
const _pateAvulsos = () => patLinhasAvulsas(PAT.d.avulsos).filter(a => !a.fora)
const _pateDoRegistro = l => l.registro ? _pateAvulsos().find(a => _pateChave(a) === l.registro) : null

// A entrega de um contrato (487): a linha já nasce com item, quantidade, valor e quem paga. Na dúvida sobre o item do projeto, a pessoa escolhe.
function _pateDaEntrega(e, itens) {
  const um = e.quem_paga.length === 1 ? e.quem_paga[0] : '', proj = PAT.d.projetos.find(p => p.codigo === um)
  return e.itens.filter(i => i.falta > 0).map(i => {
    const s = proj && proj.itens && patSugerir({ descricao: i.descricao, quantidade: i.chegaram }, PAT.d.plano.filter(p => p.projeto === um))
    return _pateLinha({ contrato_item: i.item, descricao: i.descricao, quantidade: String(i.falta), valor: i.preco == null ? '' : (i.preco * i.falta).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), destino: um === 'sema' ? PATE_BEM : !proj ? '' : !proj.itens ? `${um}|` : s ? `${s.projeto}|${s.item}` : '' })
  })
}
// pre: item do plano de onde a pessoa veio; avulso: cadastro de outro módulo; achado: bem sem ficha que a comissão do inventário encontrou; entrega: chegou por um contrato (opcionais)
async function patEntrada(pre, avulso, achado, entrega) {
  const itens = await patCarregar(null, patItens)
  if (!itens) return
  const destino = pre ? `${pre.projeto}|${pre.item}` : ''
  PATE = { id: crypto.randomUUID(), pre, itens, entrega, origem: achado || (entrega && entrega.quem_paga.join() === 'sema') ? 'sema' : 'projeto', arquivo: null, lida: null, enviados: new Map(), linhas: entrega ? _pateDaEntrega(entrega, itens) : [_pateLinha({ destino, descricao: pre ? pre.nome : '', quantidade: pre ? String(patFalta(pre)) : '', ...(avulso ? _pateAvulso(avulso) : {}), ...(achado ? { destino: PATE_BEM, descricao: achado.descricao, quantidade: '1', achado: achado.id } : {}) })] }
  const hoje = imtDia(), campo = (id, rotulo, html, dica) => `<div>${imtRot(id, rotulo[0], rotulo[1])}${html}${dica ? `<p class="imt-nota">${dica}</p>` : ''}</div>`
  const lista = (id, l) => `<datalist id="${id}">${l.map(x => `<option value="${esc(x)}"></option>`).join('')}</datalist>`
  const j = imtJanela('Cadastrar bens', `<div class="pat-ent">
    <h5 class="cad-sec">A nota fiscal</h5>
    <label class="btn btn-secondary pat-arq">${bico('upload')} <span>Escolher a nota, em PDF ou XML</span><input type="file" class="imt-so-leitor" id="pe-arq" accept=".pdf,.xml,application/pdf,text/xml"></label>
    <div id="pe-lida" role="status"><p class="imt-nota">O Sigabio lê a nota e preenche as linhas. Sem a nota à mão, preencha abaixo e anexe depois.</p></div>
    <div class="cad-grade">
      ${campo('pe-origem', ['De onde vieram'], `<select class="form-control" id="pe-origem">${Object.entries(PAT_ORIGEM).map(([k, r]) => `<option value="${k}">${r}</option>`).join('')}</select>`)}
      <div id="pe-detalhe-caixa" hidden>${imtRot('pe-detalhe', 'Quem doou ou cedeu, e o documento')}<input class="form-control" id="pe-detalhe" maxlength="300"></div>
      ${campo('pe-numero', ['Número da nota', 1], '<input class="form-control" id="pe-numero" maxlength="40">')}${campo('pe-data', ['Data da nota', 1], `<input class="form-control" type="date" id="pe-data" max="${hoje}">`)}
      ${!entrega && (PAT.d.contratos || []).length ? campo('pe-contrato', ['Contrato', 1], `<select class="form-control" id="pe-contrato"><option value="">Sem contrato, ou não sei</option>${PAT.d.contratos.map(c => `<option value="${esc(c.id)}">${esc(`${c.numero}, ${c.empresa}`)}</option>`).join('')}</select>`) : ''}
      ${campo('pe-fornecedor', ['Fornecedor', 1], '<input class="form-control" id="pe-fornecedor" maxlength="160">')}${campo('pe-empenho', ['Empenho', 1], '<input class="form-control" id="pe-empenho" maxlength="60">')}</div>
    <h5 class="cad-sec">Os bens</h5><div id="pe-linhas"></div><button type="button" class="btn btn-sm btn-secondary" data-pe="mais">${bico('plus')} Outra linha</button>
    <h5 class="cad-sec">Onde e desde quando</h5><div class="cad-grade">
      ${campo('pe-local', ['Onde estão'], `<input class="form-control" id="pe-local" list="pe-locais" maxlength="90" autocomplete="off">${lista('pe-locais', patLocais())}`, 'Escolha um lugar da lista ou escreva um novo.')}
      ${campo('pe-chegada', ['Chegaram em'], `<input class="form-control" type="date" id="pe-chegada" max="${hoje}">`)}
      ${campo('pe-uso', ['Em uso desde', 1], `<input class="form-control" type="date" id="pe-uso" max="${hoje}">`, 'Se já estão em uso. Em branco, conta do aceite do termo.')}</div></div>`, 'Cadastrar', 860)
  PATE.j = j
  const raiz = j.el.querySelector('.pat-ent')
  raiz.addEventListener('input', ev => { const l = _pateDe(ev.target); if (l) l[ev.target.dataset.pk] = ev.target.value; _pateSoma() })
  raiz.addEventListener('change', ev => {
    const c = ev.target
    if (c.id === 'pe-arq') _pateLer(c.files[0])
    else if (c.id === 'pe-origem') { PATE.origem = c.value; for (const l of PATE.linhas) l.destino = c.value === 'projeto' ? '' : l.destino === PATE_CONSUMO ? PATE_CONSUMO : PATE_BEM; j.el.querySelector('#pe-detalhe-caixa').hidden = ['projeto', 'sema'].includes(c.value); _pateLinhas() }
    else if (c.id === 'pe-contrato') { const k = PAT.d.contratos.find(x => x.id === c.value), f = j.el.querySelector('#pe-fornecedor'); if (k && !f.value) f.value = k.empresa }
    else if (c.dataset.pfoto) _pateFoto(c)
    else if (c.dataset.pk === 'registro') { const l = _pateDe(c), a = _pateDoRegistro(l); if (a) for (const [k, v] of Object.entries(_pateAvulso(a))) if (!l[k] || k === 'quantidade') l[k] = v; _pateLinhas(c.id) }
    else if (c.dataset.pk === 'destino' || c.dataset.pk === 'categoria') _pateLinhas(c.id)
  })
  raiz.addEventListener('click', ev => {
    const b = ev.target.closest('[data-pe]')
    if (!b) return
    if (b.dataset.pe === 'mais') { PATE.linhas.push(_pateLinha({ destino: PATE.origem === 'projeto' ? '' : PATE_BEM })); _pateLinhas(`pl-descricao-${PATE.linhas.length - 1}`) }
    else { PATE.linhas.splice(+b.dataset.i, 1); _pateLinhas(); raiz.querySelector('[data-pe="mais"]').focus() }
  })
  j.ok.addEventListener('click', _pateGravar)
  if (avulso && avulso.comprado) j.el.querySelector('#pe-chegada').value = avulso.comprado
  _pateLinhas()
  if (achado) { j.el.querySelector('#pe-origem').value = 'sema'; j.el.querySelector('#pe-local').value = achado.local; j.el.querySelector('#pe-lida').innerHTML = `<p class="imt-nota">Achado no inventário ${esc(achado.inventario)}, em ${esc(achado.local)}.${achado.observacao ? ` ${esc(achado.observacao)}.` : ''} Sem a nota, use o valor de avaliação e a data em que se sabe que ele já estava aqui.</p>` }
  if (entrega) _pateAbrirEntrega(entrega)
  if (achado && achado.foto) _pateFotoDoModulo(patUrl(achado.foto))
  if (avulso && avulso.foto) _pateFotoDoModulo(avulso.foto)
}
// O alto do formulário com o que o contrato já diz, e a nota que o fiscal guardou lá
async function _pateAbrirEntrega(e) {
  const E = PATE, q = s => E.j.el.querySelector(s), lugar = PAT.d.locais.find(l => l.ativo && imtNorm(l.nome).trim() === imtNorm(e.local || '').trim())
  q('#pe-origem').value = E.origem
  for (const [id, v] of [['numero', e.nota], ['chegada', e.data], ['fornecedor', e.empresa], ['empenho', e.empenhos.length === 1 ? e.empenhos[0].empenho : ''], ['local', lugar && lugar.nome]]) if (v) q('#pe-' + id).value = v
  const de = `Entrega de ${patDia(e.data)}, contrato ${esc(e.numero)}, ${esc(e.empresa)}.`, falta = [!e.quem_paga.length ? 'O contrato não diz quem paga: escolha em cada linha.' : e.quem_paga.length > 1 && 'Mais de um recurso paga este contrato: escolha em cada linha.', e.empenhos.length > 1 && `O contrato tem mais de um empenho: ${e.empenhos.map(k => esc(k.empenho)).join(', ')}. Escreva o desta nota.`].filter(Boolean).join(' ')
  const diz = h => { if (E === PATE) q('#pe-lida').innerHTML = `<p class="imt-nota">${[de, falta, h].filter(Boolean).join(' ')}</p>` }
  diz(e.arquivo ? 'Trazendo a nota guardada no contrato…' : 'Falta a nota fiscal: escolha o arquivo, ou anexe depois.')
  if (!e.arquivo) return
  try {
    const { data, error } = await db.storage.from('contratos').createSignedUrl(e.arquivo.caminho, 300), r = !error && await fetch(data.signedUrl), corpo = r && r.ok && await r.blob()
    if (!corpo || E !== PATE || E.arquivo) return corpo || diz('A nota do contrato não abriu: escolha o arquivo.')
    E.arquivo = new File([corpo], e.arquivo.nome, { type: /\.xml$/.test(e.arquivo.caminho) ? 'text/xml' : 'application/pdf' })
    q('.pat-arq span').textContent = e.arquivo.nome
    await _pateLer(E.arquivo)
  } catch (_) { diz('A nota do contrato não abriu: escolha o arquivo.') }
}
// A foto que o módulo já tem poupa outra. Sem acesso a ela, a pessoa tira ou escolhe uma.
async function _pateFotoDoModulo(url) {
  const E = PATE, l = E.linhas[0]
  try {
    const r = await fetch(await fotoUrlAssinada(url)), corpo = r.ok && await r.blob()
    if (!corpo || !/^image\//.test(corpo.type) || E !== PATE || !E.linhas.includes(l) || l.fotos.frente) return
    const arquivo = await otimizarFoto(new File([corpo], 'foto', { type: corpo.type }))
    l.fotos.frente = { arquivo, ver: URL.createObjectURL(arquivo), doModulo: true }
    _pateLinhas(document.activeElement && document.activeElement.id)
  } catch (_) { /* segue sem a foto */ }
}
const _pateDe = campo => campo.dataset.pk ? PATE.linhas[+campo.closest('[data-pl]').dataset.pl] : null
const _pateN = l => { const n = Number(l.quantidade); return Number.isInteger(n) && n > 0 ? n : 0 }
const _pateBens = () => PATE.linhas.filter(l => l.destino !== PATE_CONSUMO)

function _pateDestinos(v) {
  const op = (x, r) => `<option value="${esc(x)}"${x === v ? ' selected' : ''}>${esc(r)}</option>`
  if (PATE.origem !== 'projeto') return op(PATE_BEM, 'É bem do patrimônio') + op(PATE_CONSUMO, 'Consumo, não vira bem')
  return op('', 'Escolha o item do projeto…') + op(PATE_CONSUMO, 'Consumo, não vira bem') + PAT.d.projetos.filter(p => p.ativo).map(p => {
    const l = PATE.itens[p.codigo] || [], um = i => op(`${p.codigo}|${i.item}`, `${i.item} ${i.nome} (${p.nome})`)
    if (!p.itens) return `<optgroup label="${esc(p.nome)}">${op(`${p.codigo}|`, p.nome)}</optgroup>`
    return `<optgroup label="${esc(p.nome)}">${l.filter(i => i.gera_bem).map(um).join('')}</optgroup>${l.some(i => !i.gera_bem) ? `<optgroup label="${esc(p.nome)}, outros itens">${l.filter(i => !i.gera_bem).map(um).join('')}</optgroup>` : ''}`
  }).join('')
}

function _pateLinhas(foco) {
  const el = PATE.j.el.querySelector('#pe-linhas')
  el.innerHTML = PATE.linhas.map((l, i) => {
    const consumo = l.destino === PATE_CONSUMO, c = PAT.d.categorias.find(x => x.codigo === l.categoria), n = _pateN(l), reg = _pateDoRegistro(l), livres = _pateAvulsos().filter(a => !PATE.linhas.some(x => x !== l && x.registro === _pateChave(a)))
    const campo = (k, rotulo, mais = '', opc) => `<div>${imtRot(`pl-${k}-${i}`, rotulo, opc)}<input class="form-control" id="pl-${k}-${i}" data-pk="${k}" value="${esc(l[k])}" ${mais}></div>`
    return `<section class="pat-linha${consumo ? ' consumo' : ''}" data-pl="${i}" aria-label="Linha ${i + 1}">
      <div class="pat-linha-cab"><b>Linha ${i + 1}</b>${l.nota ? `<span class="imt-meta">na nota: ${esc(l.nota)}</span>` : ''}${PATE.linhas.length > 1 ? `<button type="button" class="btn btn-sm btn-ghost" data-pe="tirar" data-i="${i}" aria-label="Tirar a linha ${i + 1}">${bico('trash')}</button>` : ''}</div>
      ${imtRot(`pl-destino-${i}`, PATE.origem === 'projeto' ? 'Quem pagou esta linha' : 'O que é')}<select class="form-control" id="pl-destino-${i}" data-pk="destino">${_pateDestinos(l.destino)}</select>
      ${consumo ? `<p class="imt-nota">${esc(l.descricao || 'Material de consumo')}: fica anotado na entrada, sem ficha.${l.motivo ? ` ${esc(l.motivo)}.` : ''}</p>` : `
      ${livres.length ? `${imtRot(`pl-registro-${i}`, 'Já está no cadastro de outro módulo?', 1)}<select class="form-control" id="pl-registro-${i}" data-pk="registro"><option value="">Não</option>${livres.map(a => `<option value="${esc(_pateChave(a))}"${_pateChave(a) === l.registro ? ' selected' : ''}>${esc(`${PAT_MODULO[a.modulo].nome}: ${[a.nome, a.detalhe].filter(Boolean).join(', ')}${a.quantidade > 1 ? ` (${a.quantidade} unidades)` : ''}`)}</option>`).join('')}</select>${reg ? `<p class="imt-nota">A ficha sai ligada a ele.${reg.quantidade > 1 ? ` As ${reg.quantidade} unidades ganham uma ficha cada.` : ''}</p>` : ''}` : ''}
      ${campo('descricao', 'O que é', 'maxlength="200"')}
      <div class="pat-tres">${campo('quantidade', 'Quantas unidades', 'type="number" min="1" max="300" step="1" inputmode="numeric"')}${campo('valor', 'Valor da linha inteira (R$)', 'inputmode="decimal" placeholder="0,00"')}
        <div>${imtRot(`pl-categoria-${i}`, 'Categoria')}<select class="form-control" id="pl-categoria-${i}" data-pk="categoria"><option value="">Escolha…</option>${PAT.d.categorias.filter(x => x.ativo).map(x => `<option value="${x.codigo}"${x.codigo === l.categoria ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></div></div>
      <div class="pat-fotos-ent"><span class="imt-rot">Fotos <span class="imt-opc">(a de frente é obrigatória${n > 1 ? `; vale para as ${n} unidades` : ''})</span></span>
        <div class="imt-fotos pat-fotos">${Object.entries(PAT_FOTO).map(([k, r]) => `<figure>${l.fotos[k] ? `<img src="${l.fotos[k].ver}" alt="${r}">` : `<div class="pat-sem-foto">${k === 'frente' ? 'Falta' : 'Sem foto'}</div>`}<figcaption>${r}</figcaption><label class="btn btn-sm btn-ghost">${l.fotos[k] ? 'Trocar' : 'Pôr foto'}<input type="file" class="imt-so-leitor" accept="image/*" id="pl-foto-${k}-${i}" data-pfoto="${k}" aria-label="Linha ${i + 1}, foto: ${r}"></label></figure>`).join('')}</div></div>
      <details class="pat-mais"${l.series || (c && c.pede_serie) || l.marca || l.modelo ? ' open' : ''}><summary>${bico('chevron-right')}Marca, modelo e número de série</summary><div class="pat-tres">${campo('marca', 'Marca', 'maxlength="80"', 1)}${campo('modelo', 'Modelo', 'maxlength="80"', 1)}${campo('garantia_ate', 'Garantia até', 'type="date"', 1)}</div>
        ${imtRot(`pl-series-${i}`, 'Números de série, um por linha', 1)}<textarea class="form-control" rows="2" id="pl-series-${i}" data-pk="series">${esc(l.series)}</textarea>${c && c.pede_serie ? '<p class="imt-nota">Sem o número agora, o bem entra e fica marcado como "falta o número de série".</p>' : ''}</details>`}</section>`
  }).join('')
  _pateSoma()
  const f = foco && document.getElementById(foco)
  if (f) f.focus({ preventScroll: foco.startsWith('pl-destino') || foco.startsWith('pl-categoria') })
}
function _pateSoma() {
  const n = _pateBens().reduce((s, l) => s + _pateN(l), 0)
  PATE.j.ok.textContent = n ? `Cadastrar ${patQtd(n, 'bem', 'bens')}` : 'Cadastrar'
}

async function _pateFoto(campo) {
  const arq = campo.files[0], l = PATE.linhas[+campo.closest('[data-pl]').dataset.pl], k = campo.dataset.pfoto
  if (!arq) return
  if (!/^image\//.test(arq.type)) { toast('Escolha uma foto.', 'warning'); return }
  const menor = await otimizarFoto(arq)
  if (l.fotos[k]) URL.revokeObjectURL(l.fotos[k].ver)
  l.fotos[k] = { arquivo: menor, ver: URL.createObjectURL(menor) }
  _pateLinhas(campo.id)
}

async function _pateLer(arq) {
  if (!arq) return
  const E = PATE, q = s => E.j.el.querySelector(s), diz = (h, c = '') => { q('#pe-lida').innerHTML = `<p class="imt-nota ${c}">${h}</p>` }
  E.arquivo = arq; E.lida = null
  q('.pat-arq span').textContent = arq.name
  diz('Lendo a nota…')
  let nf
  try { nf = await PatNF.lerArquivo(arq) } catch (e) { diz(esc(e.message || 'Não consegui ler esta nota.') + ' Ela será anexada; preencha as linhas à mão.', 'imt-alerta'); return }
  if (nf.chave) { const r = await patRpc('pat_nota_usada', { p_chave: nf.chave }); if (r.data && E.entrega) nf = { ...nf, chave: '' }; else if (r.data) { diz(`Esta nota já foi cadastrada: ${esc(r.data)}.`, 'imt-erro'); E.arquivo = null; return } }
  if (E !== PATE) return
  E.lida = nf
  for (const [id, v] of [['numero', nf.numero], ['data', nf.emissao], ['fornecedor', nf.emitente], ['chegada', nf.emissao]]) if (v && !q('#pe-' + id).value) q('#pe-' + id).value = v
  if (E.entrega) { diz(`Nota ${esc(nf.numero || 'sem número')} anexada. As linhas são as da entrega de ${patDia(E.entrega.data)}, contrato ${esc(E.entrega.numero)}: confira e ponha as fotos.`); return }
  if (nf.itens.length) {
    const digitou = E.linhas.some(l => (l.valor && !l.registro) || Object.values(l.fotos).some(f => !f.doModulo))
    if (!digitou || await sigucConfirmar({ titulo: 'Trocar as linhas pelas da nota?', texto: 'O que você já preencheu nas linhas será substituído.', ok: 'Trocar' })) {
      const usados = new Set(), ja = new Set(), veio = E.linhas.map(_pateDoRegistro).filter(Boolean), fotos = Object.fromEntries(E.linhas.filter(l => l.registro).map(l => [l.registro, l.fotos])), so = nf.itens.filter(x => x.bem).length === 1
      E.linhas = nf.itens.map(it => {
        const q2 = Number.isInteger(it.quantidade) ? it.quantidade : 1, s = it.bem && E.origem === 'projeto' ? patSugerir({ descricao: it.descricao, quantidade: q2 }, PAT.d.plano.filter(p => !usados.has(patIdPlano(p)))) || (nf.itens.filter(x => x.bem).length === 1 ? E.pre : null) : null
        if (s) usados.add(patIdPlano(s))
        // o cadastro de onde a pessoa veio continua ligado à linha dele
        const a = it.bem ? patAvulsoDaLinha({ descricao: it.descricao, quantidade: q2 }, (veio.length ? veio : _pateAvulsos()).filter(x => !ja.has(x))) || (so && veio[0] && veio[0].quantidade === q2 ? veio[0] : null) : null
        if (a) ja.add(a)
        const registro = _pateChave(a)
        return _pateLinha({ registro, fotos: fotos[registro] || {}, destino: !it.bem ? PATE_CONSUMO : E.origem !== 'projeto' ? PATE_BEM : s ? `${s.projeto}|${s.item}` : '', descricao: it.descricao, quantidade: String(q2), valor: Number.isFinite(it.valor_total) ? it.valor_total.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '', categoria: it.categoria, series: it.series.join('\n'), motivo: it.motivo_consumo ? 'O motivo: ' + it.motivo_consumo : '',
          nota: `${String(it.quantidade).replace('.', ',')} × ${patBRL(it.valor_unitario)}` })
      })
      _pateLinhas()
    }
  }
  diz([`Nota ${esc(nf.numero || 'sem número')}, ${patQtd(nf.itens.length, 'linha', 'linhas')}, ${patBRL(nf.soma)}. Confira cada linha.`, ...nf.avisos.map(esc)].join('<br>'), nf.avisos.length ? 'imt-alerta' : '')
}

async function _pateGravar() {
  const E = PATE, v = id => E.j.el.querySelector('#pe-' + id).value.trim(), bens = _pateBens()
  const falta = (frase, id) => { toast(frase, 'warning'); const c = document.getElementById(id); if (c) c.focus() }
  if (!bens.length) return falta('Nenhuma linha vira bem.', 'pl-destino-0')
  for (const [i, l] of E.linhas.entries()) {
    if (l.destino === PATE_CONSUMO) continue
    const em = `Linha ${i + 1}: `
    if (!l.destino) return falta(em + 'escolha quem pagou.', `pl-destino-${i}`)
    if (l.descricao.trim().length < 3) return falta(em + 'escreva o que é.', `pl-descricao-${i}`)
    if (!_pateN(l)) return falta(em + 'diga quantas unidades.', `pl-quantidade-${i}`)
    if (!(patNumero(l.valor) >= 0)) return falta(em + 'confira o valor.', `pl-valor-${i}`)
    if (!l.categoria) return falta(em + 'escolha a categoria.', `pl-categoria-${i}`)
    const reg = _pateDoRegistro(l)
    if (reg && reg.quantidade !== _pateN(l)) return falta(em + `o cadastro ${PAT_MODULO[reg.modulo].de} tem ${patQtd(reg.quantidade, 'unidade', 'unidades')}. A quantidade precisa ser a mesma.`, `pl-quantidade-${i}`)
    if (!l.fotos.frente) return falta(em + 'falta a foto de frente.', `pl-foto-frente-${i}`)
  }
  if (!['projeto', 'sema'].includes(E.origem) && v('detalhe').length < 5) return falta('Escreva quem doou ou cedeu, e o documento.', 'pe-detalhe')
  if (!v('local')) return falta('Diga onde os bens estão.', 'pe-local')
  if (!v('chegada')) return falta('Diga quando chegaram.', 'pe-chegada')
  let r
  // Cada arquivo sobe uma vez só: se algo falhar no meio, tentar de novo continua de onde parou
  const subir = async (arq, foto) => { if (!E.enviados.has(arq)) E.enviados.set(arq, await patSubir(E.id, arq, foto)); return E.enviados.get(arq) }
  const ok = await imtGravar(E.j.ok, async () => {
    const local_id = await patLocalId(v('local')), linhas = []
    const caminho = E.arquivo ? await subir(E.arquivo) : null
    for (const l of bens) {
      const fotos = {}, [projeto, item] = E.origem === 'projeto' ? l.destino.split('|') : []
      for (const k of Object.keys(PAT_FOTO)) if (l.fotos[k]) fotos[k] = await subir(l.fotos[k].arquivo, true)
      linhas.push({ descricao: l.descricao, categoria: l.categoria, quantidade: _pateN(l), valor: patNumero(l.valor), marca: l.marca, modelo: l.modelo, garantia_ate: l.garantia_ate, series: l.series.split('\n'), projeto, item, fotos, ...(l.registro ? { registro: { modulo: l.registro.split(':')[0], id: l.registro.split(':')[1] } } : {}), ...(l.achado ? { achado: l.achado } : {}), ...(l.contrato_item ? { contrato_item: l.contrato_item } : {}) })
    }
    const consumo = E.linhas.filter(l => l.destino === PATE_CONSUMO).map(l => ({ descricao: l.descricao, quantidade: l.quantidade, valor: patNumero(l.valor) || 0 }))
    const contrato = E.j.el.querySelector('#pe-contrato')
    r = await patRpc('pat_entrada', { p: { ...(E.entrega ? { entrega: E.entrega.entrega } : contrato && contrato.value ? { contrato: contrato.value } : {}), id: E.id, origem: E.origem, origem_detalhe: v('detalhe'), fornecedor: v('fornecedor'), empenho: v('empenho'), adquirido_em: v('chegada'), uso_desde: v('uso'), local_id, linhas,
      leitura: E.lida || consumo.length ? { origem: E.lida ? E.lida.origem : 'manual', consumo } : null, nota: { numero: v('numero'), data: v('data'), chave: E.lida ? E.lida.chave : '', caminho, nome: E.arquivo ? E.arquivo.name : '' } } })
    return r
  }, 'Bens cadastrados.')
  if (!ok) return
  for (const l of E.linhas) for (const f of Object.values(l.fotos)) URL.revokeObjectURL(f.ver)
  E.j.fechar(); PATE = null
  await patReler()
  PAT.tela.abrir(r.data.bens[0])
  toast(`${r.data.bens.length === 1 ? 'Número' : 'Números'} ${r.data.faixa}. Agora é só entregar a quem vai responder por ${r.data.bens.length === 1 ? 'ele' : 'eles'}.`, 'success')
}
