// Patrimônio — Meus bens: o que a pessoa tem para aceitar, o que está com ela e o que já devolveu. Prefixo pam. Migrations 463 e 470.
// Pensada para o celular: é aonde o sino leva. Aceitar pede a senha dela na hora (js/reautenticar.js), e o banco confere.
const PAM = { d: null }

async function pamIniciar() {
  const u = await carregarUsuario()
  if (!u) { location.href = '../index.html'; return }
  document.getElementById('app').innerHTML = `${gerarLayout('Meus bens', 'meus-bens')}<div class="fade-in"><div class="pam" id="pam">${skeletonBlocoHTML(6)}</div></div></div></div></div>`
  carregarLogosSidebar()
  document.getElementById('pam').addEventListener('click', pamClique)
  await pamCarregar()
  const alvo = document.getElementById('termo-' + imtLerEndereco().termo)
  if (alvo) { alvo.scrollIntoView({ block: 'start' }); alvo.focus({ preventScroll: true }) }
}
async function pamCarregar() {
  const { data, error } = await patRpc('pat_meus'), el = document.getElementById('pam')
  if (error) { el.innerHTML = `<p class="alert alert-danger">${esc(error.message)}</p>`; return }
  PAM.d = data
  const { termos, bens, devolvidos } = data, baixas = data.baixas || []
  const inv = data.inventarios || []
  el.innerHTML = `${termos.map(pamTermo).join('')}${inv.length ? `<section><h2>Inventário: você está na comissão</h2>${inv.map(i => pinCartao(i, true)).join('')}</section>` : ''}
    <section><h2>Com você${bens.length ? ` (${bens.length})` : ''}</h2>${bens.length ? bens.map(pamBem).join('') : `<p class="pam-vazio">${termos.length ? 'Os bens aparecem aqui depois que você aceitar.' : 'Nenhum bem no seu nome. Quando alguém lhe entregar um, o aviso chega no sino e o termo aparece aqui.'}</p>`}</section>
    ${baixas.length ? `<section><h2>Com baixa</h2><div class="card"><ul class="cad-itens">${baixas.map(x => `<li><span><b>${esc(x.descricao)}</b><span class="imt-meta">${esc(PAT_BAIXA[x.motivo].toLowerCase())}, em ${patDia(x.em)}. Você não responde mais por ele.</span></span><span class="cad-dir"><button type="button" class="btn btn-sm btn-secondary" data-pam="pdf" data-tipo="baixa" data-v="${esc(x.id)}">Termo de baixa</button></span></li>`).join('')}</ul></div></section>` : ''}
    ${devolvidos.length ? `<section><h2>Já devolvidos</h2><div class="card"><ul class="cad-itens">${devolvidos.map(d => `<li><span><b>${esc(d.bens.length === 1 ? d.bens[0].descricao : patQtd(d.bens.length, 'bem', 'bens'))}</b><span class="imt-meta">recebido por ${esc(d.recebido_por)} em ${imtDataHora(d.criado_em)}</span></span><span class="cad-dir"><button type="button" class="btn btn-sm btn-secondary" data-pam="pdf" data-tipo="devolucao" data-v="${esc(d.id)}">Comprovante</button></span></li>`).join('')}</ul></div></section>` : ''}`
  imtAssinar(el)
}
function pamTermo(t) {
  return `<section class="card pam-termo" id="termo-${esc(t.id)}" tabindex="-1" aria-label="Termo ${esc(t.codigo)}"><h2>${t.bens.length === 1 ? 'Um bem' : `${t.bens.length} bens`} para você aceitar</h2>
    <p class="imt-meta">Termo ${esc(t.codigo)}, de ${esc(t.criado_por)}, em ${imtDataHora(t.criado_em)}</p>
    <ul class="pam-bens">${t.bens.map(b => `<li>${b.foto ? `<div class="imt-fotos"><figure><a ${fotoAttr(patUrl(b.foto))} target="_blank" rel="noopener" aria-label="Ver em tamanho grande: ${esc(b.descricao)}"><img ${fotoAttr(patUrl(b.foto))} alt="${esc(b.descricao)}"></a></figure></div>` : ''}<span><b>${esc(b.descricao)}</b><span class="imt-meta">${esc([b.codigo, b.serie && 'série ' + b.serie, 'estado: ' + PAT_CONDICAO[b.condicao].toLowerCase()].filter(Boolean).join(', '))}</span></span></li>`).join('')}</ul>
    ${t.local || t.devolver_ate || t.observacao ? imtDl([['Lugar', esc(t.local || '')], ['Devolver até', patDia(t.devolver_ate)], ['Observação', esc(t.observacao || '')]]) : ''}
    <blockquote>${esc(t.texto)}</blockquote>
    <div class="pam-acoes"><button type="button" class="btn imt-btn-ouro" data-pam="aceitar" data-v="${esc(t.id)}">Aceitar com a minha senha</button><button type="button" class="btn btn-secondary" data-pam="recusar" data-v="${esc(t.id)}">Não recebi ou não concordo</button></div></section>`
}
// Defeito de informática é com a TI (js/chamados-abrir.js); o aviso ao gestor é para furto, perda e estado do bem
const pamTI = b => ['informatica', 'comunicacao'].includes(b.categoria) && ['visualizar', 'editar'].includes((appState.permissoes || {}).chamados)
function pamBem(b) {
  const hoje = imtDia(), atrasou = b.devolver_ate && b.devolver_ate < hoje
  return `<article class="card pam-bem">${b.foto ? `<div class="imt-fotos"><figure><a ${fotoAttr(patUrl(b.foto))} target="_blank" rel="noopener" aria-label="Ver em tamanho grande: ${esc(b.descricao)}"><img ${fotoAttr(patUrl(b.foto))} alt="${esc(b.descricao)}"></a></figure></div>` : ''}<div><h3>${esc(patNome(b))}</h3>
    <p class="imt-meta">${esc([b.codigo, b.serie && 'série ' + b.serie, b.local].filter(Boolean).join(', '))}</p>${b.devolver_ate ? `<p class="${atrasou ? 'imt-erro' : ''}">${atrasou ? 'Era para devolver em' : 'Devolver até'} ${patDia(b.devolver_ate)}</p>` : ''}
    ${b.uso && b.uso.registro ? `<p class="imt-meta">Usado ${PAT_MODULO[b.uso.modulo].em}: ${esc([b.uso.nome, b.uso.detalhe].filter(Boolean).join(', '))}</p>` : ''}${b.uso && b.uso.com ? `<p>Agora com ${esc(patHoje(b.uso))}${b.uso.modulo === 'frota' ? ', em viagem' : ', pelo aplicativo do Biomonitor'}</p>` : ''}
    ${b.pedido ? `<p class="imt-alerta">Você avisou: "${esc(b.pedido.texto)}". O gestor vai responder.</p>` : ''}
    ${pamAndamento(b)}
    <div class="imt-docs">${b.pedido || !patSolto({ ...b, termo: null }) ? '' : `<button type="button" class="btn btn-sm btn-secondary" data-pam="devolver" data-v="${esc(b.id)}">Quero devolver</button>`}${b.oc ? '' : `<button type="button" class="btn btn-sm btn-secondary" data-pam="problema" data-v="${esc(b.id)}">Avisar um problema</button>`}${pamTI(b) && !b.conserto && !(b.oc && ['furto', 'extravio'].includes(b.oc.tipo)) ? `<a class="btn btn-sm btn-secondary" href="chamados.html?abrir=1&numero=${encodeURIComponent(b.codigo)}">Pedir conserto à TI</a>` : ''}${b.termo ? `<button type="button" class="btn btn-sm btn-secondary" data-pam="pdf" data-tipo="termo" data-v="${esc(b.termo.id)}">Ver o termo</button>` : ''}</div></div></article>`
}

// O que está acontecendo com o bem: a ocorrência que a pessoa abriu, o conserto e o pedido de baixa
function pamAndamento(b) {
  const o = b.oc, falta = o && o.tipo === 'furto' && !o.boletim_ok
  return `${o ? `<p class="${PAT_OCORRENCIA[o.tipo].nivel === 'erro' ? 'imt-erro' : 'imt-alerta'}">${esc(PAT_OCORRENCIA[o.tipo].nome)}, em ${patDia(o.ocorrido_em)} (${esc(o.codigo)}).${falta ? ' Falta o boletim de ocorrência: registre na polícia e ponha aqui.' : ''}</p>` : ''}${b.conserto ? `<p>No conserto, em ${esc(b.conserto.oficina)}. Volta prevista para ${patDia(b.conserto.ate)}.</p>` : ''}${b.baixa ? '<p>Baixa pedida. O bem continua no seu nome até a chefia decidir.</p>' : ''}${o ? `<div class="imt-docs"><button type="button" class="btn btn-sm ${falta ? 'btn-primary' : 'btn-secondary'}" data-pam="completar" data-v="${esc(b.id)}">${falta ? 'Pôr o boletim' : 'Acrescentar informação'}</button></div>` : ''}`
}

async function pamClique(ev) {
  const b = ev.target.closest('[data-pam]')
  if (!b) return
  const { pam, v, tipo } = b.dataset, t = PAM.d.termos.find(x => x.id === v), bem = PAM.d.bens.find(x => x.id === v)
  if (pam === 'pdf') { patDocumento(tipo, v, b); return }
  if (pam === 'aceitar') {
    if (!await reautenticar({ motivo: `aceitar o termo ${t.codigo}`, justificativa: false, sempre: true })) return
    if (await imtGravar(b, () => patRpc('pat_termo_decidir', { p_termo: v, p_aceita: true, p_motivo: null, p_hash: t.hash }), 'Termo aceito. O bem está no seu nome.')) pamDepois()
    else pamCarregar()   // o termo pode ter mudado ou sido cancelado
    return
  }
  if (pam === 'problema') { pavRegistrar({ id: v, nome: bem.descricao, fim: pamDepois }); return }
  if (pam === 'completar') { pavCompletar({ id: v, fim: pamDepois }, bem.oc); return }
  const x = { recusar: ['Recusar o termo', 'Por que está recusando', 'Recusar', 'Termo recusado. Quem mandou foi avisado.', txt => patRpc('pat_termo_decidir', { p_termo: v, p_aceita: false, p_motivo: txt, p_hash: null })],
    devolver: [`Devolver: ${bem ? bem.descricao : ''}`, 'Quando e onde pode entregar', 'Avisar o gestor', 'Gestor avisado. O bem continua no seu nome até ele receber.', txt => patRpc('pat_pedir', { p_bem: v, p_tipo: 'devolver', p_texto: txt })] }[pam]
  const j = imtJanela(x[0], `${imtRot('pam-texto', x[1])}<textarea class="form-control" id="pam-texto" rows="3" maxlength="500"></textarea>`, x[2], 480)
  j.ok.addEventListener('click', async () => { if (await imtGravar(j.ok, () => x[4](j.el.querySelector('#pam-texto').value), x[3])) { j.fechar(); pamDepois() } })
}
function pamDepois() { imtEndereco({ termo: '' }); pamCarregar(); if (window.SigucSino && SigucSino.atualizar) SigucSino.atualizar() }
