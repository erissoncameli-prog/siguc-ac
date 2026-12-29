// O Patrimônio nas telas dos módulos: Frota, Biomonitor, Brigadas e Água. Prefixo pmo. Migrations 467 e 470.
// O bem é cadastrado uma vez, no Patrimônio. Aqui a tela mostra o que chegou de lá para completar, trava o que vem do bem e diz quem responde por ele.
// A baixa é pedida no Patrimônio: aqui a tela não oferece "Baixado" para cadastro ligado a um bem (pmoSemBaixa), e quem cuida do módulo avisa que quebrou ou sumiu.
// Precisa de js/lista-detalhe.js e, para o aviso, de js/cadastro.js, js/patrimonio.js e js/patrimonio-aviso.js. Sem resposta do banco, PMO fica vazio e a tela funciona como sempre.

const PMO = { modulo: '', ok: false, gere: false, edita: false, ligados: {}, espera: [] }
const PMO_NOME = { frota: ['na Frota', 'da Frota'], biomonitor: ['no Biomonitor', 'do Biomonitor'], brigadas: ['nas Brigadas', 'das Brigadas'], agua: ['na Qualidade da Água', 'da Qualidade da Água'] }
// coluna do módulo: campo do bem de onde ela vem. O banco copia sempre; a tela só não deixa digitar.
const PMO_VEM = {
  frota: { marca: 'marca', modelo: 'modelo', chassi: 'serie' }, biomonitor: { marca: 'marca', modelo: 'modelo', numero_serie: 'serie', data_aquisicao: 'adquirido_em', plaqueta: 'codigo' },
  brigadas: { numero_serie: 'serie', data_aquisicao: 'adquirido_em' }, agua: { marca: 'marca', modelo: 'modelo', numero_serie: 'serie', data_aquisicao: 'adquirido_em' },
}
const PMO_TRAVA = 'Vem do Patrimônio. A correção é feita lá.'

async function pmoCarregar(modulo) {
  PMO.modulo = modulo
  let r = null
  try { r = await db.rpc('pat_modulo', { p_modulo: modulo }) } catch (_) { /* sem rede: fica o que já havia */ }
  if (r && !r.error && r.data && r.data.ligados) Object.assign(PMO, r.data, { ok: true })
}
const pmoDe = d => (d && PMO.ligados[d.id]) || null
const pmoSemBaixa = d => { const b = pmoDe(d); return !!b && b.situacao !== 'baixado' }   // a baixa deste cadastro é pedida no Patrimônio
const pmoConserto = d => { const b = pmoDe(d); return (b && b.agora && b.agora.conserto) || null }
const pmoBem = id => PMO.espera.find(b => b.id === id)
const pmoNome = b => [b.descricao, b.marca, b.modelo].filter(Boolean).join(' ')
// Os outros da mesma compra, iguais a este: costumam entrar com os mesmos dados
const pmoIguais = b => PMO.espera.filter(x => x.id !== b.id && x.entrada === b.entrada && pmoNome(x) === pmoNome(b))
// O valor desta coluna vem do bem? bem = o que está chegando; d = cadastro que já existe. Coluna vazia lá continua livre aqui.
const pmoVem = (coluna, bem, d) => { const k = PMO_VEM[PMO.modulo][coluna]; return !!k && (bem ? !!bem[k] : !!pmoDe(d) && !!d[coluna]) }

// Para os formulários de js/cadastro.js: preenche e trava o que vem do bem
const pmoCampos = (campos, bem, d) => campos.map(c => !pmoVem(c.k, bem, d) ? c : { ...c, ...(bem ? { novo: bem[PMO_VEM[PMO.modulo][c.k]] } : {}), trava: () => PMO_TRAVA })

// ── O que chegou e ainda não foi completado ── fica acima da lista
function pmoEsperaHTML() {
  if (!PMO.edita || !PMO.espera.length) return ''
  const vistos = new Set(), grupos = PMO.espera.filter(b => !vistos.has(b.id) && [b, ...pmoIguais(b)].forEach(x => vistos.add(x.id)) === undefined)
  return `<section class="pmo-espera" aria-labelledby="pmo-tit"><h3 id="pmo-tit">Chegou do Patrimônio</h3><ul class="cad-itens">${grupos.map(b => {
    const n = 1 + pmoIguais(b).length
    return `<li><span><b>${esc(pmoNome(b))}</b><span class="imt-meta">${esc(n > 1 ? `${n} unidades, a partir de ${b.codigo}` : [b.codigo, b.serie && 'série ' + b.serie].filter(Boolean).join(', '))}</span></span><span class="cad-dir"><button type="button" class="btn btn-sm btn-primary" data-pmo="${esc(b.id)}" aria-label="Completar o cadastro: ${esc(pmoNome(b))}">Completar o cadastro</button></span></li>`
  }).join('')}</ul></section>`
}
// el: onde a faixa entra (antes das abas). abrir(bem): o formulário de cadastro novo da tela
function pmoEspera(abrir) {
  let el = document.getElementById('pmo-espera')
  if (!el) {
    el = Object.assign(document.createElement('div'), { id: 'pmo-espera' })
    document.querySelector('.fade-in').prepend(el)
    el.addEventListener('click', ev => { const b = ev.target.closest('[data-pmo]'), bem = b && pmoBem(b.dataset.pmo); if (bem) abrir(bem) })
  }
  el.innerHTML = pmoEsperaHTML()
}
// ?bem=<id>: a pessoa veio da ficha do Patrimônio para completar
function pmoDoEndereco(abrir) {
  const { bem } = imtLerEndereco()
  if (!bem) return
  imtEndereco({ bem: '' })
  if (pmoBem(bem)) abrir(pmoBem(bem))
  else if (PMO.ok) toast('Este bem já foi completado ou não está separado para cá.', 'info')
}
// Grava o cadastro novo de um bem; com `todos`, também o dos iguais. gravar(dados) → { id, error }
async function pmoGravar(bem, todos, dados, gravar) {
  let r = null, n = 0
  for (const b of [bem, ...(todos ? pmoIguais(bem) : [])]) {
    const x = await gravar({ ...dados, bem_id: b.id })
    if (x.error) x.error = { ...x.error, message: String(x.error.message || x.error).replace(/^patrimonio:\s*/, '') }
    if (x.error) return n ? { ...r, aviso: `${n} ${n === 1 ? 'foi cadastrado' : 'foram cadastrados'}; os outros continuam esperando.` } : x
    r = r || x; n++
  }
  return r
}

// ── Na ficha do cadastro ────────────────────────────────────────────
const _pmoBtn = (acao, rotulo) => `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="${acao}">${rotulo}</button>`
function pmoSecao(d) {
  if (!PMO.ok) return ''
  const b = pmoDe(d), link = (id, r) => `<a class="btn btn-sm btn-secondary" target="_top" href="patrimonio.html?item=${encodeURIComponent(id)}">${r}</a>`
  const a = (b && b.agora) || {}, vivo = b && b.situacao !== 'baixado'
  const agora = !b ? '' : !vivo ? `Com baixa em ${patDia(a.baixa && a.baixa.em)}` : a.baixa ? 'Baixa pedida, esperando a decisão' : a.conserto ? `No conserto em ${a.conserto.oficina}, volta prevista para ${patDia(a.conserto.ate)}` : a.ocorrencia ? `${PAT_OCORRENCIA[a.ocorrencia.tipo].nome} (${a.ocorrencia.codigo})` : ''
  if (b) return imtSec('Patrimônio', imtDl([['Número do bem', esc(b.codigo)], ['Quem responde', vivo ? esc(b.responsavel || 'Ninguém ainda') : ''], ['Setor', esc(b.setor || '')], ['No Patrimônio', esc(agora)]]) + `<div class="imt-docs">${b.ve ? link(b.id, 'Abrir no Patrimônio') : ''}${vivo && !a.ocorrencia && (PMO.edita || PMO.gere) ? _pmoBtn('pmo-avisar', 'Avisar um problema') : ''}${vivo && (PMO.edita || PMO.gere) ? _pmoBtn('pmo-desligar', 'Não é este bem') : ''}</div>${vivo && PMO.edita ? '<p class="imt-nota">A baixa deste cadastro é pedida no Patrimônio.</p>' : ''}`)
  const pode = PMO.edita && PMO.espera.length > 0 && !(d.quantidade > 1)
  return imtSec('Patrimônio', `<p class="imt-nota imt-nota-1">${PMO.gere ? 'Sem ficha no Patrimônio.' : 'Sem ficha no Patrimônio. Quem cadastra é o gestor do patrimônio.'}</p>` + (pode || PMO.gere ? `<div class="imt-docs">${PMO.gere ? link(`modulo:${PMO.modulo}:${d.id}`, 'Cadastrar no Patrimônio') : ''}${pode ? _pmoBtn('pmo-ligar', 'Ligar a um bem que chegou') : ''}</div>` : ''))
}
// Devolve true quando a ação era daqui. T: a tela (peça comum); fim(id): recarregar
function pmoAcao(acao, d, T, fim) {
  if (acao === 'pmo-avisar') { const b = pmoDe(d); pavRegistrar({ T, id: b.id, nome: b.codigo, fim: () => fim(d.id) }); return true }
  if (acao !== 'pmo-ligar' && acao !== 'pmo-desligar') return false
  const ligar = acao === 'pmo-ligar'
  const j = T.formulario(ligar ? 'Ligar a um bem que chegou' : 'Não é este bem', ligar
    ? `${imtRot('pmo-bem', 'Qual bem é este')}<select class="form-control" id="pmo-bem"><option value="">Escolha…</option>${PMO.espera.map(b => `<option value="${esc(b.id)}">${esc([b.codigo, pmoNome(b), b.serie && 'série ' + b.serie].filter(Boolean).join(', '))}</option>`).join('')}</select><p class="imt-nota">Marca, modelo, série e data da compra passam a vir do Patrimônio.</p>`
    : `<p>O cadastro continua aqui, e o bem volta a esperar.</p>${imtRot('pmo-motivo', 'Por que está desligando')}<textarea class="form-control" id="pmo-motivo" rows="2" maxlength="500"></textarea>`, ligar ? 'Ligar' : 'Desligar')
  j.ok.addEventListener('click', async () => {
    const v = j.el.querySelector(ligar ? '#pmo-bem' : '#pmo-motivo').value.trim()
    if (!v) { toast(ligar ? 'Escolha o bem.' : 'Diga por que está desligando.', 'warning'); return }
    const chama = () => ligar ? db.rpc('pat_modulo_ligar', { p_modulo: PMO.modulo, p_registro: d.id, p_bens: [v] }) : db.rpc('pat_modulo_desligar', { p_modulo: PMO.modulo, p_registro: d.id, p_motivo: v })
    if (await imtGravar(j.ok, async () => { const r = await chama(); return r.error ? { error: { message: String(r.error.message || r.error).replace(/^patrimonio:\s*/, '') } } : r }, ligar ? 'Ligado ao bem.' : 'Desligado.')) { j.fechar(); fim(d.id) }
  })
  return true
}

if (typeof module !== 'undefined') module.exports = { PMO, pmoCampos, pmoIguais, pmoVem }
