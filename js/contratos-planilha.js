// Contratos: trazer a planilha dos que estão valendo (migration 484, ct_importar). Prefixo ctp. Baixado no clique de "Trazer planilha".
// Abrir o arquivo, ler data, número de contrato e setor é de js/pessoal-planilha.js (srv*). Nada é gravado antes de a pessoa conferir; o que já está no cadastro só recebe o que falta.

// O título da coluna diz o que ela é. A ordem importa: "Fiscal do contrato" é fiscal, "Objeto do contrato" é objeto; só o que sobra é o número.
const CTP_COLUNAS = [
  ['cnpj', /cnpj/], ['empenhos', /empenho/], ['lei', /^lei|regime/], ['valor_inicial', /valor (inicial|original)/], ['pago_antes', /\bpago\b|ja pag/], ['valor_mensal', /mensal|por mes/], ['preco', /unitario|valor unit|preco/], ['usado_antes', /usado|consumid|executad|utilizad|recebid/], ['entrega_ate', /prazo (de|da|para) entrega|entrega ate/],
  ['valor', /valor|global|total/], ['sei', /\bsei\b|processo/], ['origem', /pregao|licitac|modalidade|\bata\b|dispensa|origem/], ['fonte', /fonte|recurso|quem paga/], ['fiscal', /fiscal/], ['gestor', /gestor/],
  ['inicio', /inicio|assinatura/], ['fim', /termino|^fim|final|vencimento|vigencia|validade/], ['setor', /setor|demandante|requisitante|departamento/], ['tipo', /^tipo|natureza/], ['quantidade', /quant|^qtd/], ['unidade', /^unid|^und|^un$|medida/],
  ['objeto', /objeto/], ['item', /^item|^itens|produto|especificacao|descricao/], ['empresa', /empresa|contratad|fornecedor|credor|razao social/], ['numero', /contrato|^n$|^no$|^numero/],
]
function ctpTitulos(linha) {
  const t = {}
  linha.forEach((c, i) => { const s = _srvLimpa(c), k = s && s.length < 50 && CTP_COLUNAS.find(([k, r]) => t[k] === undefined && r.test(s)); if (k) t[k[0]] = i })
  if (t.objeto === undefined && t.item !== undefined && t.quantidade === undefined) { t.objeto = t.item; delete t.item }   // só uma descrição, sem quantidade: é o objeto
  return t.numero !== undefined && t.empresa !== undefined ? t : null
}
// O tipo escrito ou, sem ele, o que o objeto sugere. Na dúvida, mensal: a pessoa confere antes de gravar.
function ctpTipo(texto, objeto) {
  const t = _srvLimpa(texto), o = _srvLimpa(objeto)
  if (/consumo|forneciment|parcelad|estimativ/.test(t)) return 'consumo'
  if (/unica|aquisicao|compra|obra/.test(t)) return 'unica'
  if (/mens|continu|servico/.test(t)) return 'mensal'
  if (/limpeza|vigilan|internet|telefon|locac|alugue|manutenc|copeir|motorista|suporte|assinatura|energia|link|hospedagem de site|licenca|terceiriz/.test(o)) return 'mensal'
  if (/agua mineral|papel|combust|gasolina|diesel|material de|genero|aliment|expediente|passage|\bgas\b|cartucho|toner|insumo|pneu|eventos|grafic|analise laborat/.test(o)) return 'consumo'
  return /aquisicao|compra|veicul|caminhonet|drone|equipament|\bobra|construc|reforma|estudo|consultoria|computador|notebook|mobiliari|uniforme|seminario|\bcurso|capacitac|corrida/.test(o) ? 'unica' : 'mensal'
}
// abas: [[linhas]]. Uma linha por contrato ou uma por item, com os dados do contrato só na primeira. Devolve null se não achar os títulos.
function ctpLer(abas, { projetos = [], contas = [], setores = [] } = {}) {
  let linhas = null, t = null, ini = 0
  for (const l of abas) { const i = l.findIndex(x => ctpTitulos(x)); if (i >= 0) { linhas = l; ini = i; t = ctpTitulos(l[i]); break } }
  if (!t) return null
  const cru = (l, k) => t[k] === undefined ? '' : l[t[k]] ?? '', v = (l, k) => cru(l, k) instanceof Date ? srvData(cru(l, k)).split('-').reverse().join('/') : String(cru(l, k)).replace(/\s+/g, ' ').trim()
  const num = (l, k) => { const n = ctrLer(cru(l, k) instanceof Date ? '' : cru(l, k)); return Number.isNaN(n) ? null : n }, datas = s => [...s.matchAll(/\d{1,2}[/.-]\d{1,2}[/.-]\d{4}/g)].map(m => srvData(m[0])).filter(Boolean)
  const conta = nome => { const l = contas.filter(u => _srvLimpa(u.nome) === _srvLimpa(nome)); return nome && l.length === 1 ? l[0] : null }, ss = setores.map(s => ({ ...s, ativo: true, tipo: '' }))
  const r = []
  let c = null
  for (const l of linhas.slice(ini + 1)) {
    const numero = v(l, 'numero'), empresa = v(l, 'empresa'), novo = numero && empresa && !/^total/i.test(numero) && (!c || srvNumero(numero) !== srvNumero(c.numero) || _srvLimpa(empresa) !== _srvLimpa(c.empresa))
    if (novo) {
      const ja = r.find(x => srvNumero(x.numero) === srvNumero(numero) && _srvLimpa(x.empresa) === _srvLimpa(empresa)), m = /\d{1,9}\s*\/\s*\d{4}/.exec(numero)
      if (ja) c = ja
      else {
        const vig = datas(v(l, 'fim')), fonte = v(l, 'fonte'), paga = [...projetos.filter(p => _srvLimpa(fonte).includes(_srvLimpa(p.nome))).map(p => p.id), ...(/tesouro|propri|estadual|secretaria/.test(_srvLimpa(fonte)) ? ['sema'] : [])], cnpj = v(l, 'cnpj').replace(/\D/g, ''), f = conta(v(l, 'fiscal')), g = conta(v(l, 'gestor'))
        r.push(c = {
          numero: m ? m[0].replace(/\s/g, '') : numero.slice(0, 40), empresa: srvNome(empresa).slice(0, 160), cnpj: cnpj && cnpj.length <= 14 && cnpj.length > 11 ? cnpj.padStart(14, '0') : null, objeto: v(l, 'objeto').slice(0, 400) || null, tipo: ctpTipo(v(l, 'tipo'), v(l, 'objeto') || v(l, 'item')),
          sei: v(l, 'sei').slice(0, 60) || null, origem: v(l, 'origem').slice(0, 120) || null, fonte: fonte.slice(0, 80) || null, quem_paga: paga, valor: num(l, 'valor'), valor_mensal: num(l, 'valor_mensal'),
          inicio: srvData(cru(l, 'inicio')) || (vig.length > 1 ? vig[0] : null), fim: srvData(cru(l, 'fim')) || vig[vig.length - 1] || null, entrega_ate: srvData(cru(l, 'entrega_ate')) || null, setor_id: v(l, 'setor') ? srvSetor(v(l, 'setor'), ss) : null,
          empenhos: [...v(l, 'empenhos').matchAll(/(\d{10})\s*\/?\s*(\d{4})(?!\d)/g)].map(m => `${m[1]}/${m[2]}`), lei: /8\.?666/.test(v(l, 'lei')) ? '8666' : /14\.?133/.test(v(l, 'lei')) ? '14133' : null, valor_inicial: num(l, 'valor_inicial') || null, pago_antes: num(l, 'pago_antes'),
          fiscal: f ? null : srvNome(v(l, 'fiscal')).slice(0, 120) || null, fiscal_id: f ? f.id : null, gestor: g ? null : srvNome(v(l, 'gestor')).slice(0, 120) || null, gestor_id: g ? g.id : null, itens: [],
        })
      }
    }
    if (!c) continue
    const item = v(l, 'item'), q = num(l, 'quantidade')
    if (item.length > 1 && !/^\d+$/.test(item) && q > 0 && !/^total/i.test(item) && !c.itens.some(x => _srvLimpa(x.descricao) === _srvLimpa(item))) c.itens.push({ descricao: item.slice(0, 300), unidade: v(l, 'unidade').slice(0, 30) || null, quantidade: q, preco: num(l, 'preco'), usado_antes: num(l, 'usado_antes') })
  }
  return r
}
// novo: entra · completa: já está no cadastro, só recebe o que falta · vencido: fica de fora, a não ser que se peça
function ctpVai(c, contratos, hoje, comVencidos) {
  if (contratos.some(x => srvNumero(x.numero) === srvNumero(c.numero) && _srvLimpa(x.empresa) === _srvLimpa(c.empresa))) return 'completa'
  return !comVencidos && c.fim && c.fim < hoje ? 'vencido' : 'novo'
}
function ctpAvisos(c, hoje) {
  const soma = c.itens.length && c.itens.every(i => i.preco != null) ? c.itens.reduce((t, i) => t + i.quantidade * i.preco, 0) : null
  return [!c.fim && 'sem data de fim', c.inicio && c.fim && c.fim < c.inicio && 'o fim é antes do início: corrija na planilha', c.fim && c.fim < hoje && `venceu em ${ctrDia(c.fim)}`, !c.fiscal && !c.fiscal_id && 'sem fiscal', c.fiscal && `o fiscal, ${c.fiscal}, não tem conta: entra só o nome`,
    soma != null && c.valor && Math.abs(soma - c.valor) > 0.01 * c.itens.length && `os itens somam ${ctrReais(soma)}`, c.itens.some(i => i.usado_antes > i.quantidade) && 'há item com mais usado do que contratado: corrija na planilha', c.pago_antes > c.valor && c.valor && 'o pago é maior do que o valor'].filter(Boolean)
}
const ctpErrado = c => (c.inicio && c.fim && c.fim < c.inicio) || c.itens.some(i => i.usado_antes > i.quantidade)

async function ctpModelo(botao) {
  const volta = btnEspera(botao)
  try {
    await arqLibs('xlsx')
    const wb = new ExcelJS.Workbook()
    arqAba(wb, 'Contratos', [['Nº do contrato', 14], ['Empresa', 26], ['CNPJ', 20], ['Objeto', 34], ['Tipo', 16], ['Início', 12], ['Término', 12], ['Valor total', 14], ['Fonte', 20], ['Fiscal', 24], ['Gestor', 24], ['Processo SEI', 20], ['Setor', 10], ['Item', 26], ['Unidade', 12], ['Quantidade', 12], ['Preço unitário', 14], ['Já usado', 12], ['Empenhos', 18], ['Já pago', 12]],
      [['10/2026', 'Empresa Exemplo', '', 'Água mineral', 'Consumo', '01/07/2026', '30/06/2027', '12.000,00', 'Tesouro Estadual', 'Nome do Fiscal', 'Nome do Gestor', '', 'DAF', 'Galão de 20 litros', 'galões', 1200, '10,00', 960, '0000000000/2026', '9.600,00'], ['11/2026', 'Papelaria Exemplo', '', 'Material de expediente', 'Consumo', '01/03/2026', '28/02/2027', '9.000,00', 'Tesouro Estadual', '', '', '', 'DAF', 'Resma A4', 'resmas', 300, '25,00', 100],
        ['', '', '', '', '', '', '', '', '', '', '', '', '', 'Caneta azul', 'unidades', 1000, '1,50', 0], ['12/2026', 'Internet Exemplo', '', 'Internet das unidades', 'Mensal', '15/09/2026', '14/09/2027', '38.400,00', 'Tesouro Estadual', '', '', '', 'DITEC', '', '', '', '', ''], ['13/2026', 'Veículos Exemplo', '', 'Caminhonete 4x4', 'Entrega única', '09/11/2026', '08/03/2027', '240.000,00', 'ASL Fase 2', '', '', '', 'DAF', 'Caminhonete 4x4', 'unidades', 1, '240.000,00', 0]])
    arqBaixar(await wb.xlsx.writeBuffer(), 'sigabio-modelo-contratos.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  } catch (e) { toast('O modelo não foi montado: ' + e.message, 'error') } finally { volta() }
}

function ctpAbrir() {
  let lido = [], comVencidos = false
  const j = imtJanela('Trazer planilha', `<p class="imt-nota imt-nota-1">Excel (.xlsx) ou CSV, com uma linha por contrato ou uma por item. Só <b>número do contrato</b> e <b>empresa</b> são obrigatórios; vigência, valor, fiscal, gestor, itens, empenhos e o já pago são lidos se estiverem lá. Nada é gravado antes de você conferir.</p>
    <div class="ctp-arq"><label class="btn btn-secondary" for="ctp-arq">${bico('upload')} Escolher o arquivo</label><input type="file" id="ctp-arq" class="ctp-esconde" accept=".xlsx,.csv,.txt"><button type="button" class="btn btn-secondary" id="ctp-modelo">${bico('download')} Baixar um modelo</button></div><div id="ctp-previa" role="status"></div>`, 'Gravar', 980, { soConsulta: true })
  const cx = j.el.querySelector('#ctp-previa'), vai = c => ctpVai(c, CTR.d.contratos, ctrHoje(), comVencidos), vale = () => lido.filter(c => vai(c) !== 'vencido'), SIT = { novo: ['Entra', 'feito'], completa: ['Já está: recebe só o que falta', 'info'], vencido: ['Já venceu: fica de fora', 'neutro'] }
  j.ok.disabled = true
  const desenhar = () => {
    const n = k => lido.filter(c => vai(c) === k).length, vencidos = lido.filter(c => ctpVai(c, CTR.d.contratos, ctrHoje(), false) === 'vencido').length, errados = vale().filter(ctpErrado).length, g = vale().length, rola = (cx.querySelector('.ctp-tab') || {}).scrollTop || 0
    cx.innerHTML = `<p class="ctp-resumo">${[`<b>${ctrN(n('novo'), 'contrato novo', 'contratos novos')}</b>`, n('completa') && ctrN(n('completa'), 'já está no cadastro', 'já estão no cadastro'), n('vencido') && ctrN(n('vencido'), 'já venceu e fica de fora', 'já venceram e ficam de fora')].filter(Boolean).join(', ')}. Confira o tipo de cada um.</p>
      ${vencidos ? `<label class="imt-check"><input type="checkbox" id="ctp-venc"${comVencidos ? ' checked' : ''}> <span>Trazer também os que já venceram</span></label>` : ''}${errados ? `<p class="alert alert-danger">${ctrN(errados, 'contrato tem erro', 'contratos têm erro')} na planilha. Corrija lá e escolha o arquivo de novo.</p>` : ''}
      <div class="table-wrap ctp-tab"><table><thead><tr><th>Contrato</th><th>Como funciona</th><th>Vigência e valor</th><th>O que acontece</th></tr></thead><tbody>${lido.map((c, i) => { const s = SIT[vai(c)]
        return `<tr${vai(c) === 'vencido' ? ' class="fora"' : ''}><td><b>${esc(c.objeto || c.empresa)}</b><small>${esc([c.numero, c.objeto && c.empresa].filter(Boolean).join(' · '))}</small>${c.itens.length ? `<small>${ctrN(c.itens.length, 'item', 'itens')}</small>` : ''}</td>
          <td><select class="form-control" id="ctp-t-${i}" data-ctp-i="${i}" aria-label="Tipo do contrato ${esc(c.numero)}"${vai(c) === 'completa' ? ' disabled' : ''}>${Object.entries(CTR_TIPO).map(([k, x]) => `<option value="${k}"${k === c.tipo ? ' selected' : ''}>${esc(x.rotulo)}</option>`).join('')}</select></td>
          <td>${esc([c.inicio && ctrDia(c.inicio), c.fim && ctrDia(c.fim)].filter(Boolean).join(' a ') || '—')}<small>${c.valor == null ? 'sem valor' : esc(ctrReais(c.valor))}</small></td><td><span class="imt-${s[1]}">${s[0]}</span>${vai(c) === 'vencido' ? '' : ctpAvisos(c, ctrHoje()).map(a => `<small class="imt-alerta">${esc(a[0].toUpperCase() + a.slice(1))}</small>`).join('')}</td></tr>` }).join('')}</tbody></table></div>`
    cx.querySelector('.ctp-tab').scrollTop = rola
    j.ok.disabled = !g || !!errados; j.ok.textContent = g ? `Gravar ${ctrN(g, 'contrato', 'contratos')}` : 'Gravar'
  }
  j.el.querySelector('#ctp-modelo').addEventListener('click', ev => ctpModelo(ev.currentTarget))
  cx.addEventListener('change', ev => {
    const e = ev.target
    if (e.id === 'ctp-venc') { comVencidos = e.checked; desenhar(); cx.querySelector('#ctp-venc').focus() } else if (e.dataset.ctpI !== undefined) lido[e.dataset.ctpI].tipo = e.value
  })
  j.el.querySelector('#ctp-arq').addEventListener('change', async ev => {
    const arq = ev.target.files[0]
    if (!arq) return
    j.ok.disabled = true; cx.innerHTML = skeletonBlocoHTML(5)
    try {
      if (/\.xls$/i.test(arq.name)) throw new Error('Este é o formato antigo do Excel. Abra e salve como .xlsx ou CSV.')
      lido = ctpLer(await srvAbasDoArquivo(arq), { projetos: CTR.d.projetos, contas: CTR.contas, setores: CTR.d.setores || [] })
      if (!lido) throw new Error('Não achei as colunas do número do contrato e da empresa. Confira os títulos ou use o modelo.')
      if (!lido.length) throw new Error('Achei os títulos, mas nenhum contrato embaixo deles.')
      if (lido.length > 300) throw new Error('São mais de 300 contratos. Divida a planilha.')
      desenhar()
    } catch (e) { lido = []; cx.innerHTML = `<p class="alert alert-danger">${esc(e.message || 'O arquivo não abriu.')}</p>` }
    ev.target.value = ''
  })
  j.ok.addEventListener('click', async () => {
    const l = vale(), vazio = x => x === null || x === '' || (Array.isArray(x) && !x.length)
    if (!await imtGravar(j.ok, () => ctrRpc('ct_importar', { p: l.map(c => Object.fromEntries(Object.entries(c).filter(([, x]) => !vazio(x)))) }), `Pronto: ${ctrN(l.length, 'contrato gravado', 'contratos gravados')}.`)) return
    j.fechar(); ctrReler()
  })
}
