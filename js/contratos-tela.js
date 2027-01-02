// Contratos — tela da mesa (migrations 484 a 488). Prefixo ctr. Lista e ficha em js/lista-detalhe.js, formulários em js/cadastro.js, frases em js/contratos.js; mês, problema, pagamento e termo em js/contratos-execucao.js;
// planilha em js/contratos-planilha.js, portal nacional em js/contratos-portal.js, SICAF em js/contratos-sicaf.js e relatório em js/contratos-relatorio.js (baixados no clique).
// Contrato de terceirização é o mesmo do Quadro de pessoal, e o de combustível é o mesmo da Frota: o que se muda aqui vale lá. Postos, salário e custo, e cada abastecimento, só lá.

const CTR = { d: null, contas: null, tela: null }
const ctrRpc = (nome, dados) => db.rpc(nome, dados).then(r => r.error ? { ...r, error: { ...r.error, message: String(r.error.message || r.error).replace(/^(contratos|pessoal):\s*/, '') } } : r)
const ctrHoje = () => CTR.d.hoje
const ctrProjetos = () => CTR.d.projetos
const ctrContas = () => (CTR.contas || []).map(u => [u.id, u.setor ? `${u.nome}, ${u.setor}` : u.nome])
const ctrLk = (texto, acao, v) => `<button type="button" class="ctr-lk" data-imt-acao="${acao}" data-v="${esc(v)}">${esc(texto)}</button>`

async function ctrIniciar() {
  if (!await carregarUsuario()) { location.href = '../index.html'; return }
  const casca = miolo => cadMontar(gerarLayout('Contratos', 'contratos'), miolo)
  casca(skeletonBlocoHTML(8))
  const { data, error } = await ctrRpc('ct_dados')
  if (error) { casca(`<p class="alert alert-danger">${esc(error.message)}</p>`); return }
  CTR.d = data
  casca('<div class="imt-alto"><p class="imt-sub" id="ctr-frase"></p><div class="imt-acoes" id="ctr-acoes"></div></div><div id="ctr-lista"></div>')
  const gere = data.eu.gere
  CTR.tela = cadTela({
    id: 'ctr', el: document.getElementById('ctr-lista'), acoes: document.getElementById('ctr-acoes'), chave: 'siguc_contratos_tela', eu: data.eu.id, um: 'contrato', varios: 'contratos', fichaLarga: true,
    def: ctrDef(ctrHoje, ctrProjetos), lista: () => CTR.d.contratos, agrupar: { vez: 'O que fazer', vence: 'Quando vence', tipo: 'Tipo', setor: 'Setor', empresa: 'Empresa' }, buscar: 'Buscar número, empresa, objeto ou fiscal…',
    vazia: gere ? `Nenhum contrato ainda. ${data.portal ? `Comece pelo portal nacional: ${ctrN(data.portal, 'contrato está valendo', 'contratos estão valendo')} lá. Ou traga` : 'Traga'} a planilha dos que estão valendo ou cadastre o primeiro.` : 'Nenhum contrato cadastrado ainda.',
    antigas: (n, aberto) => aberto ? 'Esconder os encerrados' : `Mostrar ${ctrN(n, 'encerrado', 'encerrados')}`,
    novo: gere && { rotulo: 'Novo contrato', abrir: ctrNovo },
    mais: estreita => (data.contratos.some(c => c.papel !== 'resumo') ? ctrTopoBtn(estreita, 'relatorio', 'download', 'Baixar') : '') + (gere ? ctrTopoBtn(estreita, 'sicaf', 'file-text', 'Ler o SICAF') + ctrTopoBtn(estreita, 'portal', 'building', 'Portal nacional', CTR.d.portal) + ctrTopoBtn(estreita, 'planilha', 'upload', 'Trazer planilha') : '') + (data.eu.super ? ctrTopoBtn(estreita, 'cuida', 'key', 'Quem cuida') : ''),
    clique: ev => { const b = ev.target.closest('[data-ctr]'); if (b) ({ cuida: ctrCuida, sicaf: ctrSicaf, planilha: ctrPlanilha, portal: ctrPortal, relatorio: x => ctrRelatorio(x) })[b.dataset.ctr](b) },
    linha: d => { const s = ctrSelo(d, ctrHoje()); return { nome: ctrNome(d), titulo: ctrNome(d), meta: esc([d.objeto && d.empresa, d.numero].filter(Boolean).join(' · ')), sit: s[0], nivel: s[1], extra: esc(ctrEncerrado(d, ctrHoje()) ? '' : ctrResta(d)) } },
    completar: d => ctrRpc('ct_detalhe', { p_id: d.id }),
    cabeca: d => `Contrato ${d.numero}`, titulo: ctrNome, sub: d => esc([d.objeto && d.empresa, CTR_TIPO[d.tipo].rotulo].filter(Boolean).join(' · ')), sit: d => ['ok', 'falta', 'fiscal', 'mes'].includes(ctrVez(d, ctrHoje())) ? null : ctrSelo(d, ctrHoje()),
    passo: d => ctrPasso(d, ctrHoje()), corpo: ctrCorpo, acao: ctrAcao,
  })
  ctrTopo()
  const { item, projeto, baixar, portal } = imtLerEndereco()
  if (baixar || portal) imtEndereco({ baixar: '', portal: '' })
  if (projeto && data.projetos.some(p => p.id === projeto)) CTR.tela.filtro.paga = projeto
  if (item && data.contratos.some(c => c.id === item && ctrEncerrado(c, data.hoje))) CTR.tela.filtro.todas = true
  CTR.tela.desenhar(item)
  if (baixar) ctrRelatorio(null)   // da ficha do projeto, para a prestação de contas
  if (portal && gere) ctrPortal(null)   // do aviso no sino
}
const ctrTopoBtn = (estreita, acao, icone, rotulo, n) => estreita ? `<button type="button" class="imt-cab-b" data-ctr="${acao}" aria-label="${rotulo}${n ? `, ${ctrN(n, 'contrato espera', 'contratos esperam')}` : ''}">${bico(icone)}</button>` : `<button type="button" class="btn btn-secondary" data-ctr="${acao}">${bico(icone)} ${rotulo}${n ? ` (${n})` : ''}</button>`
function ctrTopo() { document.getElementById('ctr-frase').textContent = ctrFrase(CTR.d.contratos, ctrHoje()) }
// Depois de gravar: relê tudo e o mesmo contrato, sem voltar ao topo
async function ctrReler(id) {
  const { data, error } = await ctrRpc('ct_dados')
  if (error) { toast('Salvo, mas a lista não atualizou. Recarregue a página.', 'warning'); return }
  CTR.d = data
  const c = id && data.contratos.find(x => x.id === id)
  if (c && ctrEncerrado(c, data.hoje)) CTR.tela.filtro.todas = true
  ctrTopo(); CTR.tela.pintar()
  if (c) await CTR.tela.abrir(id, { manter: true })
}
async function ctrCarregarContas() {
  if (CTR.contas) return true
  const { data, error } = await ctrRpc('ct_contas')
  if (error) { toast('A lista de pessoas não carregou. Tente de novo.', 'error'); return false }
  CTR.contas = data
  return true
}

// ── Ficha ───────────────────────────────────────────────────────────
const ctrBarra = (pct, cor = '') => `<span class="ctr-barra ${cor}" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></span>`
function ctrTempo(d) {
  if (!d.inicio || !d.fim) return ''
  const h = ctrHoje(), total = ctrDias(d.fim, d.inicio) || 1, foi = ctrDias(h, d.inicio), falta = ctrDias(d.fim, h)
  return `<li><span class="ctr-item-n"><b>Tempo</b><span class="imt-meta">${ctrDia(d.inicio)} a ${ctrDia(d.fim)}</span></span>${ctrBarra(foi / total * 100, 'tempo')}<span class="ctr-item-t">${foi < 0 ? `Começa ${ctrEm(-foi)}` : falta < 0 ? 'Vigência encerrada' : falta === 0 ? 'Termina hoje' : `Faltam ${ctrN(falta, 'dia', 'dias')}`}</span></li>`
}
function ctrItemHTML(d, i) {
  const muda = d.pode.gerir && !(d.combustivel && i.usado_antes == null), unica = d.tipo === 'unica', sabe = i.usado_antes !== null && i.usado_antes !== false, pct = i.pct ?? (i.usado / i.quantidade * 100), cedo = i.acaba_em && d.fim && ctrDias(d.fim, i.acaba_em) > 30
  const conta = i.saldo === undefined ? `${ctrNum(pct, 0)}% usado` : `${ctrNum(i.usado)} de ${ctrQtd(i, i.quantidade)}`.replace(/^([\d.,]+)/, i.por_valor ? ctrReais(i.usado) : '$1')
  const resta = i.saldo === undefined ? '' : Number(i.saldo) < 0 ? `passou ${ctrQtd(i, -i.saldo)} do contratado` : Number(i.saldo) <= 0 ? (unica ? 'tudo recebido' : 'nada a receber') : `${sabe ? (i.por_valor || Number(i.saldo) !== 1 ? 'restam' : 'resta') : 'restam no máximo'} ${ctrQtd(i, i.saldo)}`
  const frase = !sabe ? '<span class="imt-alerta">Falta dizer quanto já foi usado antes de entrar aqui.</span>' : i.acaba_em ? `<span class="${cedo ? 'imt-alerta' : 'imt-meta'}">Neste ritmo, acaba por volta de ${ctrDia(i.acaba_em)}.</span>` : ''
  return `<li><span class="ctr-item-n">${muda ? ctrLk(i.descricao, 'item', i.id) : `<b>${esc(i.descricao)}</b>`}${i.preco != null && !i.por_valor ? `<span class="imt-meta">${esc(formatBRL(i.preco))} por ${esc(ctrUn(i.unidade, 1))}</span>` : ''}</span>${ctrBarra(pct, Number(i.saldo) <= 0 && !unica ? 'zero' : '')}<span class="ctr-item-t">${esc([conta, resta].filter(Boolean).join(', '))}${frase}</span></li>`
}
function ctrEntregasHTML(d) {
  const l = d.entregas, p = d.pode
  const linha = n => {
    const docs = d.arquivos.filter(a => a.entrega === n.id), oque = n.itens.map(x => `${x.item}: ${ctrQtd(x, x.quantidade)}`).join('; ')
    return `<li class="${n.anulada != null ? 'fora' : ''}"><span><b>${esc(oque)}</b><span class="imt-meta">${esc([ctrDia(n.data), n.nota && `nota ${n.nota}`, n.local, n.por].filter(Boolean).join(' · '))}</span>${n.observacao ? `<span class="imt-meta cad-texto">${esc(n.observacao)}</span>` : ''}
      ${docs.length ? `<span class="ctr-docs">${docs.map(a => ctrLk(a.nome, 'abrir-doc', a.caminho)).join(' ')}</span>` : ''}${n.anulada == null ? cexBensDaEntrega(d, n) : ''}${n.anulada != null ? `<span class="imt-erro">Anulada: ${esc(n.anulada)}</span>` : n.fora ? '<span class="imt-alerta">Chegou fora da vigência</span>' : ''}</span>
      ${n.anulada == null && p.registrar && (p.gerir || n.meu) ? `<span class="cad-dir">${cadBtn('anular', 'Anular', ` data-v="${esc(n.id)}" aria-label="Anular a entrega de ${ctrDia(n.data)}"`)}</span>` : ''}</li>`
  }
  const vale = l.filter(n => n.anulada == null), noAlto = (ctrPasso(d, ctrHoje()) || {}).acao === 'entregar', parada = d.tipo === 'consumo' && vale.length && ctrDias(ctrHoje(), vale[0].data) >= 60 && !ctrAcabou(d)
  return imtSec('Entregas', `${parada ? `<p class="imt-nota imt-nota-1 imt-alerta">A última entrega registrada foi há ${ctrDias(ctrHoje(), vale[0].data)} dias. Se chegou algo depois, registre: o saldo depende disso.</p>` : ''}
    ${l.length ? `<ul class="cad-itens ctr-entregas">${l.slice(0, 8).map(linha).join('')}</ul>${l.length > 8 ? `<details class="ctr-mais"><summary>Ver as anteriores (${l.length - 8})</summary><ul class="cad-itens ctr-entregas">${l.slice(8).map(linha).join('')}</ul></details>` : ''}` : '<p class="imt-nota imt-nota-1">Nenhuma entrega registrada aqui ainda.</p>'}
    ${p.registrar && !noAlto && d.itens && (d.pct || 0) < 100 && !ctrEncerrado(d, ctrHoje()) ? `<div class="imt-docs">${cadBtn('entregar', `${bico('plus')} Registrar entrega`)}</div>` : ''}`)
}
function ctrCorpo(d) {
  const p = d.pode, l = d.lista, vivo = !ctrEncerrado(d, ctrHoje()), cedo = ctrDias(ctrHoje(), d.inicio || ctrHoje()) < 30
  const como = imtSec(d.tipo === 'mensal' && !l.length ? 'Vigência' : 'Como está', `<ul class="ctr-itens">${ctrTempo(d)}${l.map(i => ctrItemHTML(d, i)).join('')}</ul>
    ${!l.length && d.tipo !== 'mensal' ? `<p class="imt-nota imt-nota-1">${d.combustivel ? 'Falta o valor do contrato: sem ele, não há saldo.' : 'Nenhum item cadastrado: sem ele, não há saldo.'}</p>` : ''}${d.tipo === 'consumo' && l.length && cedo && vivo ? '<p class="imt-nota">A previsão de quando o saldo acaba aparece depois de 30 dias de contrato.</p>' : ''}
    ${p.gerir && vivo && d.combustivel ? (d.sem_usado ? `<div class="imt-docs">${cadBtn('usado', 'Dizer o já usado')}</div>` : '') : p.gerir && vivo ? `<div class="imt-docs">${cadBtn('novo-item', `${bico('plus')} Novo item`)}${d.tipo === 'mensal' && !l.length ? '' : cadBtn('colar', 'Cadastrar vários')}${d.sem_usado ? cadBtn('usado', 'Dizer o já usado') : ''}</div>` : ''}`)
  if (d.papel === 'resumo') {
    const quem = imtSec('O contrato', imtDl([['Número', esc(d.numero)], ['Empresa', esc(d.empresa)], ['Setor', esc(d.setor || '')], ['Gestor', esc(d.gestores.join(', '))], ['Fiscal', esc(d.fiscais.join(', '))]]))
    return `<div class="imt-resto">${como}</div><div class="imt-lado">${quem}<p class="mesa-nota ctr-so">Valores, entregas e documentos aparecem para o gestor, o fiscal, o setor do contrato, quem cuida do projeto que paga e a chefia.</p></div>`
  }
  const conta = imtDl([['Número', esc(d.numero)], ['Empresa', esc(d.empresa)], ['CNPJ', esc(ctrCnpj(d.cnpj))], ['Valor total', d.valor == null ? '' : formatBRL(d.valor)], ['Valor por mês', d.valor_mensal == null ? '' : formatBRL(d.valor_mensal)], ['Quem paga', esc(d.quem_paga.map(k => ctrPaga(k, ctrProjetos())).join(', '))], ['Fonte', esc(d.fonte || '')],
    ['Prazo de entrega', ctrDia(d.entrega_ate)], ['Setor', esc(d.setor || '')], ['Processo SEI', esc(d.sei || '')], ['Origem', `${esc(d.origem || '')}${d.portal ? `${d.origem ? ' · ' : ''}<a href="${esc(ctrNoPortal(d.portal))}" target="_blank" rel="noopener noreferrer">Ver no portal nacional</a>` : ''}`], ['Lei que vale', d.lei ? CTR_LEI[d.lei] : ''], ['Valor inicial', d.valor_inicial == null ? '' : ctrReais(d.valor_inicial)], ['Observação', d.observacao ? `<span class="cad-texto">${esc(d.observacao)}</span>` : '']])
  const soma = l.length && l.every(i => i.preco != null) ? l.reduce((t, i) => t + i.quantidade * i.preco, 0) : null
  const dados = imtSec('O contrato', `${conta}${soma != null && d.valor != null && Math.abs(soma - d.valor) >= 0.01 * l.length ? `<p class="imt-nota imt-alerta">Os itens somam ${formatBRL(soma)}, e o valor do contrato é ${formatBRL(d.valor)}.</p>` : ''}
    ${p.gerir ? `<div class="imt-docs">${cadBtn('editar', `${bico('edit')} Mudar o cadastro`)}${vivo ? cadBtn('vigencia', d.fim ? 'Corrigir a vigência' : 'Dizer a vigência') + cadBtn('encerrar', 'Encerrar') : cadBtn('reabrir', 'Reabrir')}${cadBtn('baixar-ficha', `${bico('download')} Baixar a ficha`)}</div>${!d.tem_entrega && !d.termos.length && !d.pagamentos.length ? `<p class="ctr-tirar">${ctrLk('Tirar da lista, cadastrado por engano', 'tirar', d.id)}</p>` : ''}` : `<div class="imt-docs">${cadBtn('baixar-ficha', `${bico('download')} Baixar a ficha`)}</div>`}`)
  const hoje = d.pessoas.filter(x => !x.ate), antes = d.pessoas.filter(x => x.ate)
  const gente = imtSec('Gestor e fiscal', `${hoje.length ? `<ul class="cad-itens">${hoje.map(x => `<li><span><b>${esc(x.nome)}</b><span class="imt-meta">${esc([CTR_PAPEL[x.papel], x.portaria, `desde ${ctrDia(x.desde)}`].filter(Boolean).join(' · '))}</span>${x.conta ? '' : '<span class="imt-alerta">Sem conta no Sigabio: não recebe aviso nem registra</span>'}</span>${p.gerir ? `<span class="cad-dir">${cadBtn('sair', 'Tirar', ` data-v="${esc(x.id)}" aria-label="Tirar ${esc(x.nome)}"`)}</span>` : ''}</li>`).join('')}</ul>` : '<p class="imt-nota imt-nota-1">Ninguém indicado.</p>'}
    ${p.gerir && vivo ? `<div class="imt-docs">${cadBtn('pessoa', `${bico('plus')} Indicar pessoa`)}</div>` : ''}${antes.length ? `<details class="ctr-mais"><summary>Quem já foi</summary><ul class="cad-itens">${antes.map(x => `<li><span><b>${esc(x.nome)}</b><span class="imt-meta">${esc(CTR_PAPEL[x.papel])}, de ${ctrDia(x.desde)} a ${ctrDia(x.ate)}</span></span></li>`).join('')}</ul></details>` : ''}`)
  const soltos = d.arquivos.filter(a => !a.entrega)
  const docs = imtSec('Documentos', `${soltos.length ? `<ul class="cad-itens">${soltos.map(a => `<li><span>${ctrLk(a.nome, 'abrir-doc', a.caminho)}<span class="imt-meta">${esc([CTR_DOC[a.tipo], imtDataHora(a.em), a.por].filter(Boolean).join(' · '))}</span></span>${p.gerir || (p.registrar && a.meu) ? `<span class="cad-dir">${cadBtn('tirar-doc', 'Tirar', ` data-v="${esc(a.id)}" aria-label="Tirar o documento ${esc(a.nome)}"`)}</span>` : ''}</li>`).join('')}</ul>` : '<p class="imt-nota imt-nota-1">Nenhum documento guardado.</p>'}${p.registrar ? `<div class="imt-docs">${cadBtn('doc', `${bico('upload')} Guardar documento`)}</div>` : ''}`)
  const equipe = d.equipe ? imtSec('Terceirização', `<p class="imt-nota imt-nota-1">${d.equipe.pessoas ? ctrN(d.equipe.pessoas, 'pessoa trabalha', 'pessoas trabalham') + ' por este contrato.' : 'Nenhuma pessoa ligada a ele ainda.'} Os postos ficam no Quadro de pessoal.</p>${d.equipe.abre ? `<div class="imt-docs">${cadLink(`quadro-pessoal.html?ver=contratos&item=${encodeURIComponent(d.id)}`, 'Ver no Quadro de pessoal')}</div>` : ''}`) : ''
  const hist = d.historico.length ? imtSec('Histórico', `<ol class="imt-evs">${d.historico.slice(0, 8).map(ctrEvento).join('')}</ol>${d.historico.length > 8 ? `<details class="ctr-mais"><summary>Ver os anteriores</summary><ol class="imt-evs">${d.historico.slice(8).map(ctrEvento).join('')}</ol></details>` : ''}`) : ''
  return `<div class="imt-resto">${cexFim(d)}${como}${cexMeses(d)}${d.combustivel ? cexFrota(d) : d.tipo !== 'mensal' || l.length || d.entregas.length ? ctrEntregasHTML(d) : ''}${cexDinheiro(d)}${cexProblemas(d)}</div><div class="imt-lado">${cexProrroga(d)}${dados}${gente}${cexTermos(d)}${docs}${cexBens(d)}${equipe}${hist}</div>`
}
const ctrEvento = e => `<li class="imt-ev"><div class="imt-ev-quando">${imtDataHora(e.em)} · ${esc(e.quem)}</div><div class="imt-ev-txt">${esc(e.texto)}${e.motivo ? `. Motivo: ${esc(e.motivo)}` : ''}</div></li>`

// ── Formulários ─────────────────────────────────────────────────────
// Número como se escreve no Brasil: "1.200,50". Guarda o número, mostra por extenso.
const ctrCampoNum = (k, r, mais = {}) => ({ k, r, ph: '0,00', valor: d => d[k] == null ? '' : ctrNum(d[k], 4), antes: d => d[k] == null ? null : Number(d[k]), limpa: ctrLer, confere: v => Number.isNaN(v) ? `Confira o número em ${r}.` : '', ...mais })
const CTR_MOTIVO = { k: 'motivo', r: 'Motivo', largo: true, so: 'editar', ph: 'Erro de digitação', dica: 'Obrigatório para corrigir valor ou quem paga depois de informados. Se foi aditivo, registre o termo.' }
const ctrTipoEh = t => ['tipo', v => v === t]
const CTR_CAMPOS = () => [
  { k: 'numero', r: 'Número do contrato', obr: true, ph: '10/2026', sec: 'O contrato' }, { k: 'empresa', r: 'Empresa contratada', obr: true, sug: () => CTR.d.contratos.map(c => c.empresa), sec: 'O contrato' },
  { k: 'objeto', r: 'Objeto', t: 'area', linhas: 2, ph: 'Água mineral em galões de 20 litros', sec: 'O contrato', confere: v => v && v.length > 400 ? 'O objeto vai até 400 letras.' : '' },
  { k: 'tipo', r: 'Como ele funciona', t: 'escolha', obr: true, largo: true, ops: Object.entries(CTR_TIPO).map(([k, x]) => [k, `${x.rotulo}: ${x.dica.split('.')[0].toLowerCase()}`]), sec: 'O contrato' },
  { k: 'terceirizado', r: 'É de terceirização, com pessoas trabalhando na SEMA', t: 'sim', largo: true, se: ctrTipoEh('mensal'), dica: 'Passa a aparecer também no Quadro de pessoal, onde ficam os postos.', sec: 'O contrato' },
  { k: 'combustivel', r: 'É de combustível, para abastecer a frota', t: 'sim', largo: true, se: ctrTipoEh('consumo'), dica: 'Passa a aparecer na Frota. O uso vem dos abastecimentos validados lá: ninguém registra entrega.', sec: 'O contrato' },
  { k: 'inicio', r: 'Início', t: 'data', so: 'novo', sec: 'Vigência e valor' }, { k: 'fim', r: 'Fim', t: 'data', so: 'novo', sec: 'Vigência e valor', dica: 'Já com os aditivos.', confere: (v, x) => v && x.inicio && v < x.inicio ? 'O fim vem depois do início.' : '' },
  { k: 'entrega_ate', r: 'Prazo de entrega', t: 'data', se: ctrTipoEh('unica'), sec: 'Vigência e valor' },
  ctrCampoNum('valor', 'Valor total (R$)', { sec: 'Vigência e valor' }), ctrCampoNum('valor_mensal', 'Valor por mês (R$)', { se: ctrTipoEh('mensal'), sec: 'Vigência e valor' }),
  ...CEX_PAGO({ so: 'editar', sec: 'Vigência e valor' }), ctrCampoNum('valor_inicial', 'Valor inicial, sem os aditivos (R$)', { sec: 'Vigência e valor', dica: 'Só se já houve aditivo. É a base do limite de acréscimo.' }),
  { k: 'lei', r: 'Lei que vale', t: 'escolha', vazio: 'Não informada', ops: [['14133', CTR_LEI[14133]], ['8666', CTR_LEI[8666]]], sec: 'Vigência e valor' }, { k: 'reforma', r: 'É reforma de prédio ou de equipamento', t: 'sim', sec: 'Vigência e valor', se: ctrTipoEh('unica') },
  { k: 'quem_paga', r: 'Quem paga', t: 'marcas', ops: d => [['sema', 'Recurso da Secretaria'], ...ctrProjetos().filter(p => p.ativo || (d && d.quem_paga.includes(p.id))).map(p => [p.id, p.nome])], sec: 'Vigência e valor' },
  { k: 'setor_id', r: 'Setor que usa', t: 'escolha', vazio: 'Não informado', ops: () => (CTR.d.setores || []).map(s => [s.id, s.sigla ? `${s.sigla}, ${s.nome}` : s.nome]), atual: d => d.setor || 'Setor de antes', dica: 'Quem é do setor passa a ver valores e documentos.', sec: 'Para achar depois' },
  { k: 'cnpj', r: 'CNPJ', ph: '00.000.000/0000-00', valor: d => ctrCnpj(d.cnpj), antes: d => d.cnpj, limpa: s => s.replace(/\D/g, '') || null, confere: v => v && v.length !== 14 ? 'O CNPJ tem 14 números. Para pessoa física, deixe em branco.' : '', sec: 'Para achar depois' },
  { k: 'sei', r: 'Processo no SEI', sec: 'Para achar depois' }, { k: 'origem', r: 'De onde veio', ph: 'Pregão nº 10/2026, ata, dispensa', sec: 'Para achar depois' }, { k: 'fonte', r: 'Fonte do recurso', sug: () => [], sec: 'Para achar depois' },
  { k: 'observacao', r: 'Observação', t: 'area', linhas: 2, sec: 'Para achar depois', confere: v => v && v.length > 400 ? 'A observação vai até 400 letras.' : '' }, { ...CTR_MOTIVO, sec: 'Para achar depois' },
]
function ctrNovo() {
  cadAbrir({ T: CTR.tela, titulo: 'Novo contrato', campos: CTR_CAMPOS(), pref: 'ctn', rotulo: 'Cadastrar', janela: 720, certo: 'Contrato cadastrado. Agora complete a ficha.',
    gravar: async v => { const { data, error } = await ctrRpc('ct_salvar', { p_id: null, p: v }); return { id: data, error } }, fim: async id => { await ctrReler(); CTR.tela.abrir(id) } })
}
// Um campo por item, com busca quando são muitos
function ctrCamposItens(d, itens, rotulo, dica, limite) {
  return itens.map(i => ({ k: 'i' + i.id, r: `${rotulo(i)}`, ph: '0', limpa: ctrLer, dica: dica(i), confere: v => Number.isNaN(v) ? `Confira o número em ${i.descricao}.` : v > limite(i) ? `Em ${i.descricao}, o máximo é ${ctrQtd(i, limite(i))}.` : '' }))
}
const ctrDosItens = v => Object.fromEntries(Object.entries(v).filter(([k, x]) => /^i[0-9a-f-]{36}$/.test(k) && x != null).map(([k, x]) => [k.slice(1), x]))
const ctrBuscaItem = n => n > 10 ? `<label class="imt-rot" for="ctr-acha">Achar o item</label><input class="form-control ctr-acha" id="ctr-acha" type="search" autocomplete="off" placeholder="Parte do nome">` : ''
function ctrLigarBusca(raiz) {
  const b = raiz.querySelector('#ctr-acha')
  if (b) b.addEventListener('input', () => { const q = imtNorm(b.value).trim(); raiz.querySelectorAll('[data-cad^="i"]').forEach(e => { if (/^i[0-9a-f-]{36}$/.test(e.dataset.cad)) { const c = e.closest('[data-cad-caixa]'); c.hidden = !!q && !e.value && !imtNorm(c.querySelector('label').textContent).includes(q) } }) })
}
const ctrCampoArq = (id, rotulo, varios) => `<label class="imt-rot" for="${id}">${rotulo}</label><input class="form-control" type="file" id="${id}"${varios ? ' multiple' : ''} accept="${Object.keys(CTR_ARQUIVOS).map(x => '.' + x).join(',')}"><p class="imt-nota">PDF, imagem, Word, Excel ou ZIP, até ${CTR_MB} MB.</p>`
const ctrArqErro = f => !CTR_ARQUIVOS[ctrExt(f.name)] ? `o tipo de "${f.name}" não é aceito.` : f.size > CTR_MB * 1048576 ? `"${f.name}" passa de ${CTR_MB} MB.` : !f.size ? `"${f.name}" está vazio.` : ''
async function ctrSubir(d, f, tipo, entrega) {
  const ext = ctrExt(f.name), caminho = `${d.id}/${crypto.randomUUID()}.${ext}`, { error } = await db.storage.from('contratos').upload(caminho, f, { contentType: CTR_ARQUIVOS[ext], upsert: false })
  return error ? { error: 'o arquivo não foi enviado. Confira a internet e tente de novo.' } : ctrRpc('ct_arquivo_guardar', { p_contrato: d.id, p_caminho: caminho, p_nome: f.name, p_tipo: tipo, p_entrega: entrega || null })
}
function ctrEntregar(d) {
  const l = d.lista.filter(i => i.saldo > 0), id = crypto.randomUUID(), unica = d.tipo === 'unica'   // o id nasce aqui: tocar duas vezes não registra duas entregas
  const campos = [...ctrCamposItens(d, l, i => i.por_valor ? `${i.descricao}, em R$` : `${i.descricao}, em ${i.unidade}`, i => `${i.usado_antes == null ? 'Restam no máximo' : Number(i.saldo) === 1 ? 'Resta' : 'Restam'} ${ctrQtd(i, i.saldo)}.`, i => Number(i.saldo)).map(c => ({ ...c, obr: l.length === 1 })),
    { k: 'data', r: 'Quando chegou', t: 'data', obr: true, novo: ctrHoje(), confere: v => v > ctrHoje() ? 'A data não pode ser no futuro.' : d.inicio && v < d.inicio ? `O contrato começou em ${ctrDia(d.inicio)}.` : '' }, { k: 'nota', r: 'Nota fiscal', ph: 'Número' },
    { k: 'local', r: 'Onde foi entregue' }, { k: 'observacao', r: 'Observação', t: 'area', linhas: 2 }]
  cadAbrir({ T: CTR.tela, dentro: true, titulo: unica ? 'Registrar o recebimento' : 'Registrar entrega', campos, pref: 'cte', rotulo: 'Registrar', certo: 'Entrega registrada. O saldo já mudou.',
    antes: ctrBuscaItem(l.length), ligar: raiz => { raiz.querySelector('.cad-grade').insertAdjacentHTML('afterend', `<div class="imt-mt">${ctrCampoArq('ctr-nota', 'Foto ou nota fiscal <span class="imt-opc">(opcional)</span>', true)}</div>`); ctrLigarBusca(raiz) },
    gravar: async v => {
      const itens = ctrDosItens(v), arqs = [...document.getElementById('ctr-nota').files], ruim = arqs.map(ctrArqErro).find(Boolean)
      if (!Object.values(itens).some(x => x > 0)) return { error: 'diga quanto chegou de pelo menos um item.' }
      if (ruim) return { error: ruim }
      const r = await ctrRpc('ct_entregar', { p_id: id, p_contrato: d.id, p: { data: v.data, nota: v.nota, local: v.local, observacao: v.observacao, itens } })
      if (r.error) return r
      let falhou = 0
      for (const f of arqs) if ((await ctrSubir(d, f, /^image\//.test(CTR_ARQUIVOS[ctrExt(f.name)]) ? 'foto' : 'nota', id)).error) falhou++
      return falhou ? { aviso: 'Entrega registrada, mas o arquivo não foi enviado. Guarde em Documentos.' } : {}
    }, fim: () => ctrReler(d.id) })
}
function ctrUsado(d) {
  const l = d.lista.filter(i => i.usado_antes == null)
  cadAbrir({ T: CTR.tela, dentro: true, titulo: d.tipo === 'unica' ? 'Quanto já tinha chegado' : 'Quanto já foi usado', pref: 'ctu', certo: 'Anotado. O saldo agora é o certo.', ligar: ctrLigarBusca,
    antes: `<p class="imt-nota imt-nota-1">Até a véspera de hoje, sem contar ${d.combustivel ? 'os abastecimentos já validados na Frota' : 'as entregas já registradas aqui'}. Se ainda não chegou nada, escreva 0. O que não souber, deixe em branco.</p>${ctrBuscaItem(l.length)}`,
    campos: ctrCamposItens(d, l, i => i.por_valor ? `${i.descricao}, em R$` : `${i.descricao}, em ${i.unidade}`, i => `Contratado: ${ctrQtd(i, i.quantidade)}.`, i => Number(i.saldo)),
    gravar: v => { const p = ctrDosItens(v); return Object.keys(p).length ? ctrRpc('ct_usado_antes', { p_contrato: d.id, p }) : { error: 'preencha pelo menos um item, ou feche.' } }, fim: () => ctrReler(d.id) })
}
function ctrItem(d, i) {
  const mede = x => x === 'valor', trava = i && !d.pode.corrigir && d.entregas.some(n => n.anulada == null) ? () => 'Já há entrega registrada: só a DAF, a chefia da Secretaria ou o Super Admin corrigem.' : undefined
  const campos = [
    { k: 'descricao', r: 'Item', obr: true, largo: true, ph: 'Galão de 20 litros', confere: v => v.length < 2 || v.length > 300 ? 'Escreva de 2 a 300 letras.' : '' },
    { k: 'mede', r: 'Como se controla', t: 'escolha', obr: true, largo: true, novo: 'quantidade', valor: x => x.por_valor ? 'valor' : 'quantidade', ops: [['quantidade', 'Por quantidade: galões, resmas, litros, unidades'], ['valor', 'Por valor em reais: passagens, manutenção']], trava },
    { k: 'vira_bem', r: 'Vira bem do Patrimônio', t: 'sim', largo: true, novo: d.tipo === 'unica' && !d.reforma, se: ['mede', x => !mede(x)], dica: 'Equipamento, móvel ou veículo. Quando chegar, o gestor do patrimônio é avisado e cadastra a ficha.' },
    { k: 'unidade', r: 'Unidade, no plural', ph: 'galões', se: ['mede', x => !mede(x)], sug: () => ['unidades', 'galões', 'litros', 'resmas', 'caixas', 'pacotes', 'quilos', 'metros', 'horas', 'diárias', 'meses'] },
    ctrCampoNum('quantidade', 'Contratado', { obr: true, ph: '1.200', trava, dica: i ? 'Aqui só se corrige. Se cresceu por aditivo, registre o termo.' : 'A quantidade ou, se for por valor, os reais. Já com os aditivos.', confere: v => !(v > 0) ? 'Diga quanto foi contratado.' : '' }),
    ctrCampoNum('preco', 'Preço de cada um (R$)', { se: ['mede', x => !mede(x)], trava }),
    ctrCampoNum('usado_antes', 'Já usado até hoje', { ph: '0', trava, dica: i ? 'Antes de o contrato entrar aqui, sem contar as entregas registradas.' : 'Se não souber, deixe em branco: a ficha vai cobrar.' }), { ...CTR_MOTIVO, dica: 'Obrigatório para corrigir um número já informado.' },
  ]
  const soUsado = d.combustivel   // no combustível, a quantidade é o valor do contrato
  cadAbrir({ T: CTR.tela, dentro: true, d: i, titulo: soUsado ? 'Corrigir o já usado' : i ? 'Mudar o item' : 'Novo item', campos: soUsado ? campos.filter(c => ['usado_antes', 'motivo'].includes(c.k)) : campos, pref: 'cti', certo: 'Item salvo.', antes: soUsado ? '<p class="imt-nota imt-nota-1">O contratado é o valor do contrato, e o resto vem dos abastecimentos validados na Frota.</p>' : i && !d.entregas.length ? `<p class="ctr-tirar">${ctrLk('Tirar este item da lista', 'tirar-item', i.id)}</p>` : '',
    gravar: v => { const p = { ...v }; if ('mede' in p) { p.por_valor = mede(p.mede); delete p.mede } if (p.unidade === null) delete p.unidade; return ctrRpc('ct_item_salvar', { p_id: i ? i.id : null, p_contrato: d.id, p, p_versao: i ? i.versao : null }) }, fim: () => ctrReler(d.id) })
}
function ctrVarios(d) {
  let n = 0
  cadAbrir({ T: CTR.tela, dentro: true, titulo: 'Cadastrar vários itens', pref: 'ctv', rotulo: 'Cadastrar', certo: 'Itens cadastrados.',
    campos: [{ k: 'linhas', r: 'Itens, um por linha', t: 'area', linhas: 9, obr: true, ph: 'Resma A4; resmas; 500; 25,50\nCaneta azul; unidades; 1.000; 1,20', dica: 'Copie as colunas do Excel e cole aqui, nesta ordem: descrição, unidade, quantidade, preço e já usado. As duas últimas podem faltar. Item repetido é pulado.' }],
    gravar: async v => {
      const { itens, erros } = ctrColar(v.linhas)
      if (erros.length) return { error: erros[0] + (erros.length > 1 ? ` E mais ${ctrN(erros.length - 1, 'linha', 'linhas')}.` : '') }
      const r = await ctrRpc('ct_itens_varios', { p_contrato: d.id, p: itens }); n = r.data
      return r.error ? r : { aviso: n ? '' : 'Nada novo: todos já estavam cadastrados.' }
    }, fim: () => ctrReler(d.id) })
}
function ctrPessoa(d, papel) {
  cadAbrir({ T: CTR.tela, dentro: true, titulo: 'Indicar gestor ou fiscal', pref: 'ctp', rotulo: 'Indicar', certo: 'Pessoa indicada.', campos: [
    { k: 'papel', r: 'Papel', t: 'escolha', obr: true, novo: papel, ops: Object.entries(CTR_PAPEL) }, { k: 'usuario_id', r: 'Pessoa', t: 'escolha', vazio: 'Não tem conta: vou escrever o nome', ops: ctrContas, dica: 'Quem tem conta é avisado no sino e pode registrar entregas.' },
    { k: 'nome', r: 'Nome', largo: true, se: ['usuario_id', v => !v], confere: v => !v ? 'Escolha a pessoa ou escreva o nome dela.' : v.length < 3 ? 'Escreva o nome completo.' : '' }, { k: 'portaria', r: 'Portaria', ph: 'Portaria nº 10/2026' }, { k: 'desde', r: 'Desde', t: 'data', novo: ctrHoje(), confere: v => v && v > ctrHoje() ? 'A data não pode ser no futuro.' : '' }],
    gravar: v => ctrRpc('ct_pessoa_incluir', { p_contrato: d.id, p: v }), fim: () => ctrReler(d.id) })
}
function ctrDoc(d) {
  cadAbrir({ T: CTR.tela, dentro: true, titulo: 'Guardar documento', pref: 'ctd', rotulo: 'Guardar', certo: 'Documento guardado.', campos: [{ k: 'tipo', r: 'Que documento é', t: 'escolha', obr: true, largo: true, ops: Object.entries(CTR_DOC) }], antes: ctrCampoArq('ctr-arq', 'Arquivo'),
    gravar: async v => { const f = document.getElementById('ctr-arq').files[0], erro = f ? ctrArqErro(f) : 'escolha o arquivo.'; return erro ? { error: erro } : ctrSubir(d, f, v.tipo) }, fim: () => ctrReler(d.id) })
}
async function ctrAbrirDoc(caminho, b) {
  const volta = btnEspera(b), aba = window.open('', '_blank')   // antes do await: depois dele o navegador bloqueia a aba nova
  const { data, error } = await db.storage.from('contratos').createSignedUrl(caminho, 300)
  volta()
  if (error || !data) { if (aba) aba.close(); toast('O arquivo não abriu. Tente de novo.', 'error'); return }
  if (aba) { aba.opener = null; aba.location.replace(data.signedUrl) } else location.assign(data.signedUrl)
}
// Ação que só pede o motivo (e, às vezes, a data)
function ctrMotivo(d, titulo, frase, rotulo, chamada, certo, { data, perigo = true, ph } = {}) {
  cadAbrir({ T: CTR.tela, dentro: true, titulo, rotulo, perigo, pref: 'ctm', certo, antes: `<p class="imt-nota imt-nota-1">${esc(frase)}</p>`,
    campos: [...(data ? [{ k: 'em', r: data, t: 'data', obr: true, novo: ctrHoje(), confere: v => v > ctrHoje() ? 'A data não pode ser no futuro.' : '' }] : []), { k: 'motivo', r: 'Por quê', obr: true, largo: true, ph, confere: v => v.length < 5 ? 'Explique em poucas palavras.' : '' }], gravar: v => chamada(v.motivo, v.em), fim: () => ctrReler(d.id) })
}
function ctrVigencia(d) {
  cadAbrir({ T: CTR.tela, dentro: true, d, titulo: d.fim ? 'Corrigir a vigência' : 'Dizer a vigência', pref: 'ctg', certo: 'Vigência atualizada.', antes: d.fim ? '<p class="imt-nota imt-nota-1">Só para data errada no cadastro. Se o contrato foi prorrogado, registre o termo.</p>' : '',
    campos: [{ k: 'inicio', r: 'Início', t: 'data' }, { k: 'fim', r: 'Fim', t: 'data', obr: true, confere: (v, x) => x.inicio && v < x.inicio ? 'O fim vem depois do início.' : '' }, { k: 'motivo', r: 'O que estava errado', largo: true, ph: 'Erro de digitação', obr: !!d.fim, valor: () => '' }],
    gravar: v => ctrRpc('ct_salvar', { p_id: d.id, p: v, p_versao: d.versao }), fim: () => ctrReler(d.id) })
}

async function ctrAcao(nome, d, b) {
  const v = b.dataset.v, r = (f, x) => ctrRpc(f, x)
  if (nome === 'abrir-doc') { ctrAbrirDoc(v, b); return }
  if (nome === 'pessoa' && !await ctrCarregarContas()) return
  const A = {
    frota: () => { location.href = 'frota-administrar.html#abastecimentos' }, 'baixar-ficha': () => ctrRelatorio(b, d),
    ...cexAcoes(d, v),
    entregar: () => ctrEntregar(d), usado: () => ctrUsado(d), 'novo-item': () => ctrItem(d), item: () => ctrItem(d, d.lista.find(i => i.id === v)), colar: () => ctrVarios(d), doc: () => ctrDoc(d), vigencia: () => ctrVigencia(d),
    pessoa: () => ctrPessoa(d, d.fiscais.length ? (d.gestores.length ? 'fiscal_sub' : 'gestor') : 'fiscal'),
    editar: () => cadAbrir({ T: CTR.tela, d, titulo: 'Mudar o cadastro', campos: CTR_CAMPOS(), pref: 'ctc', gravar: x => r('ct_salvar', { p_id: d.id, p: x, p_versao: d.versao }), fim: () => ctrReler(d.id) }),
    reabrir: () => ctrMotivo(d, 'Reabrir o contrato', 'Volta para a lista e volta a avisar.', 'Reabrir', m => r('ct_reabrir', { p_id: d.id, p_motivo: m }), 'Contrato reaberto.', { perigo: false }),
    tirar: () => ctrMotivo(d, 'Tirar da lista', 'Só para contrato cadastrado por engano ou repetido. O que acabou deve ser encerrado.', 'Tirar', m => r('ct_anular', { p_id: d.id, p_motivo: m }), 'Contrato tirado da lista.'),
    'tirar-item': () => ctrMotivo(d, 'Tirar o item', `${d.lista.find(i => i.id === v).descricao}. Sai da conta do saldo e continua no histórico.`, 'Tirar', m => r('ct_item_tirar', { p_id: v, p_motivo: m }), 'Item tirado.'),
    'tirar-doc': () => ctrMotivo(d, 'Tirar o documento', `${d.arquivos.find(a => a.id === v).nome}. Ninguém mais abre por aqui.`, 'Tirar', m => r('ct_arquivo_tirar', { p_id: v, p_motivo: m }), 'Documento tirado.'),
    anular: () => { const n = d.entregas.find(x => x.id === v); ctrMotivo(d, `Anular a entrega de ${ctrDia(n.data)}`, 'A quantidade volta para o saldo. A entrega continua na lista, riscada.', 'Anular', m => r('ct_entrega_anular', { p_id: v, p_motivo: m }), 'Entrega anulada. O saldo voltou.') },
    sair: () => { const x = d.pessoas.find(y => y.id === v); cadAbrir({ T: CTR.tela, dentro: true, titulo: `${x.nome} deixa de ser ${CTR_PAPEL[x.papel].toLowerCase()}`, pref: 'cts', rotulo: 'Tirar', perigo: true, certo: 'Pessoa tirada.', campos: [{ k: 'ate', r: 'Até quando foi', t: 'data', obr: true, novo: ctrHoje(), confere: z => z > ctrHoje() || z < x.desde ? `A data vai de ${ctrDia(x.desde)} até hoje.` : '' }], gravar: z => r('ct_pessoa_sair', { p_id: v, p_ate: z.ate }), fim: () => ctrReler(d.id) }) },
  }
  if (A[nome]) A[nome]()
}

// ── Quem cuida (só o Super Admin) ───────────────────────────────────
async function ctrCuida() {
  if (!await ctrCarregarContas()) return
  const l = CTR.d.cuidadores || [], livres = ctrContas().filter(([id]) => !l.some(c => c.id === id) && id !== CTR.d.eu.id)
  const j = imtJanela('Quem cuida dos contratos', `<p class="imt-nota imt-nota-1">Até duas pessoas. Elas cadastram, corrigem, indicam gestor e fiscal, encerram e passam a ver valores e documentos de todos os contratos.</p>
    ${cadLinhas(l.map(c => [esc(c.nome), c.vale ? '' : '<span class="imt-erro">A conta não abre mais os contratos: está sem acesso</span>', `<button type="button" class="btn btn-sm btn-secondary" data-tirar="${esc(c.id)}" aria-label="Tirar ${esc(c.nome)}">Tirar</button>`]), 'Ninguém ainda: só o Super Admin cadastra.')}
    ${l.length >= 2 ? '' : `<div class="imt-mt">${imtRot('ctr-cuida', 'Escolher uma pessoa')}<select class="form-control" id="ctr-cuida"><option value="">Escolha…</option>${livres.map(([v, r]) => `<option value="${esc(v)}">${esc(r)}</option>`).join('')}</select></div>`}`, 'Liberar', 560)
  const s = j.el.querySelector('#ctr-cuida'), mudar = async (b, id, cuida, certo) => { if (await imtGravar(b, () => ctrRpc('ct_cuidador', { p_usuario: id, p_cuida: cuida }), certo)) { j.fechar(); await ctrReler(); ctrCuida() } }
  j.ok.hidden = !s
  j.ok.addEventListener('click', () => { if (!s.value) { toast('Escolha a pessoa.', 'warning'); s.focus(); return } mudar(j.ok, s.value, true, 'Liberado. A pessoa recebeu um aviso.') })
  j.el.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-tirar]'), c = b && l.find(x => x.id === b.dataset.tirar)
    if (c && await sigucConfirmar({ titulo: `Tirar o acesso de ${c.nome}?`, texto: 'Deixa de cadastrar e de ver valores e documentos agora.', ok: 'Tirar', perigo: true })) mudar(b, c.id, false, 'Acesso tirado.')
  })
}
// O relatório é lido no navegador pelo leitor do Fundo Amazônia; só o que é de empenho ligado a contrato vai para o banco
async function ctrSicaf(b) {
  const volta = btnEspera(b)
  try { for (const a of ['fundo-amazonia-sicaf', 'contratos-sicaf']) await _arqLib(`../js/${a}.js`) } catch (e) { toast(e.message, 'error'); return } finally { volta() }
  ctsAbrir()
}
// d: a ficha de um contrato só. Sem ele, abre a janela do relatório.
async function ctrRelatorio(b, d) {
  const volta = b ? btnEspera(b) : () => {}
  try { await _arqLib('../js/contratos-relatorio.js'); await (d ? crlFicha(d) : crlAbrir()) } catch (e) { toast(e.message, 'error') } finally { volta() }
}
// O que a rotina de segunda-feira achou no portal nacional. O jeito de cada contrato é sugerido pela mesma regra da planilha.
async function ctrPortal(b) {
  const volta = b ? btnEspera(b) : () => {}
  try { for (const a of ['pessoal-planilha', 'contratos-planilha', 'contratos-portal']) await _arqLib(`../js/${a}.js`) } catch (e) { toast(e.message, 'error'); return } finally { volta() }
  cpoAbrir()
}
// A leitura da planilha é a do Quadro de pessoal; o que é de contrato fica num arquivo próprio. Os dois só no clique.
async function ctrPlanilha(b) {
  const volta = btnEspera(b)
  try { for (const a of ['pessoal-planilha', 'contratos-planilha']) await _arqLib(`../js/${a}.js`) } catch (e) { toast(e.message, 'error'); return } finally { volta() }
  if (await ctrCarregarContas()) ctpAbrir()
}
