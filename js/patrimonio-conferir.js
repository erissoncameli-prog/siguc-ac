// Patrimônio — um inventário: conferir com a câmera, assinar e ver o resultado. Prefixo pcf. Regras e contas em js/patrimonio-inventario.js.
// Pensada para o celular na mão, de sala em sala. Cada leitura vale na hora no aparelho e fica guardada nele (IndexedDB) até o banco confirmar:
// sem sinal, a pessoa continua lendo. A posição do celular não é lida: o lugar é o que a pessoa escolheu em "Onde você está".

const PCF = { d: null, inv: '', fila: new Map(), novos: new Map(), itens: new Map(), onde: '', parte: 'falta', busca: '', limite: 60, ultimo: null, camera: null, religar: false, enviando: false, sinal: true, trava: '', som: null, espera: 0 }
const pcfEl = id => document.getElementById(id)
const PCF_ONDE = () => `siguc_inventario_onde_${PCF.inv}`

// ── Guardado no aparelho ────────────────────────────────────────────
const pcfGuarda = (() => {
  let banco
  const abrir = () => banco ||= new Promise(ok => {
    let r
    try { r = indexedDB.open('siguc_inventario', 1) } catch (_) { ok(null); return }
    r.onupgradeneeded = () => r.result.createObjectStore('fila', { keyPath: 'k' })
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); banco = null }; ok(r.result) }
    r.onerror = r.onblocked = () => ok(null)
  })
  const fazer = async (modo, f) => {
    const b = await abrir()
    return b ? new Promise(ok => { const t = b.transaction('fila', modo), r = f(t.objectStore('fila')); t.oncomplete = () => ok(r.result === undefined ? true : r.result); t.onerror = t.onabort = () => ok(null) }) : null
  }
  return { por: x => fazer('readwrite', s => s.put(x)), tirar: k => fazer('readwrite', s => s.delete(k)), todos: () => fazer('readonly', s => s.getAll()) }
})()
const _pcfChave = x => `${PCF.d.eu}|${PCF.inv}|${x}`

// ── Abrir ───────────────────────────────────────────────────────────
async function pcfIniciar() {
  const u = await carregarUsuario()
  if (!u) { location.href = '../index.html'; return }
  const casca = miolo => { pcfEl('app').innerHTML = `${gerarLayout('Inventário', 'patrimonio')}<div class="fade-in"><div class="pcf" id="pcf">${miolo}</div></div></div></div></div>`; carregarLogosSidebar() }
  casca(skeletonBlocoHTML(8))
  PCF.inv = imtLerEndereco().inv || ''
  if (!PCF.inv) {   // sem dizer qual, abre o que espera por esta pessoa
    const meu = (((await patRpc('pat_meus')).data || {}).inventarios || [])[0]
    if (meu) imtEndereco({ inv: PCF.inv = meu.id })
  }
  const { data, error } = PCF.inv ? await patRpc('pat_inventario', { p_inv: PCF.inv }) : { data: null }
  if (error || !data) { casca(`<p class="alert alert-danger">${esc(error ? error.message : 'Inventário não encontrado, ou você não está na comissão dele.')}</p><p><a class="btn btn-secondary" href="meus-bens.html">Ir para Meus bens</a></p>`); return }
  PCF.d = data
  for (const x of await pcfGuarda.todos() || []) if (x.dono === data.eu && x.inv === PCF.inv) (x.novo ? PCF.novos : PCF.fila).set(x.novo ? x.dados.id : x.codigo, x)
  const guardado = localStorage.getItem(PCF_ONDE())
  PCF.onde = data.locais.some(l => l.id === guardado) ? guardado : ''
  pcfEl('pcf').addEventListener('click', pcfClique)
  pcfEl('pcf').addEventListener('change', pcfMudou)
  pcfEl('pcf').addEventListener('submit', ev => { ev.preventDefault(); pcfDigitou() })
  pcfEl('pcf').addEventListener('input', ev => { if (ev.target.id === 'pcf-busca') { PCF.busca = ev.target.value; PCF.limite = 60; pcfLista() } })
  pcfMontar()
  pcfEnviar()
  addEventListener('online', pcfEnviar)
  addEventListener('pagehide', () => pcfCamera(false))
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { PCF.religar = !!PCF.camera; pcfCamera(false) }
    else { if (PCF.religar) pcfCamera(true); pcfEnviar() }
  })
  // as leituras dos outros da comissão, sem atrapalhar quem está escrevendo
  setInterval(() => { if (document.hidden || document.querySelector('.modal-overlay.aberto') || !['aberto', 'assinatura'].includes(PCF.d.situacao)) return; if (pcfPendentes() && !PCF.trava) pcfEnviar(); else pcfReler() }, 45000)
}
const pcfPendentes = () => [...PCF.fila.values()].filter(f => !f.erro).length + PCF.novos.size
function pcfProjetar() { PCF.itens = new Map(pinProjetar(PCF.d, [...PCF.fila.values()], PCF.d.eu_nome).map(x => [x.codigo, x])) }
async function pcfReler() {
  const { data, error } = await patRpc('pat_inventario', { p_inv: PCF.inv })
  if (error || !data) return
  const antes = PCF.d
  PCF.d = data
  if (antes.situacao !== 'aberto' && data.situacao === 'aberto') { PCF.trava = ''; pcfEnviar() }   // reabriram: o que ficou guardado entra
  if (antes.situacao !== data.situacao || antes.pode.conferir !== data.pode.conferir) { pcfCamera(false); PCF.ultimo = null; pcfMontar() } else pcfPintar()
}

// ── Desenho ─────────────────────────────────────────────────────────
function pcfMontar() {
  const d = PCF.d
  pcfProjetar()
  pcfEl('pcf').innerHTML = `<header class="card pcf-topo" id="pcf-topo"></header><div id="pcf-aviso" role="status"></div>
    ${d.situacao === 'aberto' ? `<div class="pcf-cols${d.pode.conferir ? '' : ' so'}">${d.pode.conferir ? pcfLerHTML() : ''}<div class="pcf-dir"><div id="pcf-fim"></div><section class="card pcf-lista" aria-label="Bens do inventário"><div class="mesa-chips" id="pcf-partes"></div><input class="form-control" type="search" id="pcf-busca" placeholder="Buscar bem, número ou pessoa…" aria-label="Buscar na lista" value="${esc(PCF.busca)}"><div id="pcf-itens"></div></section></div></div>` : '<div id="pcf-resultado"></div>'}`
  pcfPintar()
}
function pcfLerHTML() {
  return `<section class="card pcf-ler" aria-label="Conferir"><div>${imtRot('pcf-onde', 'Onde você está')}<select class="form-control" id="pcf-onde"></select></div>
    <div class="pcf-cam" id="pcf-cam" hidden><video id="pcf-video" autoplay playsinline muted></video><div class="pcf-mira"></div></div>
    <button type="button" class="btn" id="pcf-ligar" data-pcf="camera"></button>
    <form class="pcf-num">${imtRot('pcf-num', 'Ou digite o número da etiqueta')}<div><input class="form-control" id="pcf-num" inputmode="numeric" autocomplete="off" placeholder="000123" maxlength="14"><button class="btn btn-secondary">Conferir</button></div></form>
    <div id="pcf-ultimo" aria-live="polite"></div>
    <button type="button" class="btn btn-ghost" data-pcf="sem-ficha">${bico('plus')} Achei um bem que não está no cadastro</button></section>`
}
function pcfPintar() {
  pcfProjetar(); pcfTopo(); pcfAviso()
  if (PCF.d.situacao === 'aberto') { pcfOnde(); pcfUltimo(); pcfFim(); pcfLista() } else pcfResultado()
}
function pcfTopo() {
  const d = PCF.d, s = PIN_SIT[d.situacao], n = pinConta([...PCF.itens.values()]), p = d.pode, atraso = d.situacao === 'aberto' && d.prazo < patHojeISO(), feitos = n.total - n.falta
  const bt = (acao, rotulo, icone, tipo = 'btn-secondary') => `<button type="button" class="btn btn-sm ${tipo}" data-pcf="${acao}">${icone ? bico(icone) + ' ' : ''}${rotulo}</button>`
  const gente = d.comissao.map(c => `<li><b>${esc(c.nome)}</b>${c.preside ? ' (preside)' : ''}${d.situacao === 'aberto' || d.situacao === 'cancelado' ? '' : c.assinou_em ? `, assinou em ${imtDataHora(c.assinou_em)}` : ', <span class="imt-alerta">falta assinar</span>'}</li>`).join('')
  const aberto = pcfEl('pcf-topo').querySelector('details[open]')
  pcfEl('pcf-topo').innerHTML = `<p class="imt-meta">${esc(d.codigo)}, ${esc(d.escopo_texto)}</p><div class="pin-cab"><h2>${esc(d.titulo)}</h2><span class="imt-${atraso ? 'erro' : s.nivel}">${atraso ? 'Prazo vencido' : s.rotulo}</span></div>
    ${d.situacao === 'aberto' ? `<div class="pcf-prog"><b>${feitos} de ${n.total}</b> com resposta${n.sabe ? `, contando ${n.sabe} que já se sabe onde ${n.sabe === 1 ? 'está' : 'estão'}` : ''}. ${atraso ? `O prazo era ${patDia(d.prazo)}.` : `Até ${patDia(d.prazo)}.`}</div><div class="pin-barra"><i style="width:${n.total ? Math.round(feitos / n.total * 100) : 0}%"></i></div>` : `<p class="pcf-prog">${esc(pinResumo(d))}</p>${d.situacao === 'assinatura' ? `<p class="imt-meta">Falta assinar: ${esc(d.comissao.filter(c => !c.assinou_em).map(c => c.nome).join(', '))}.</p>` : ''}`}
    ${d.integro ? '' : '<p class="imt-erro">Atenção: o resultado guardado não confere com o que foi assinado.</p>'}
    ${d.assina ? `<button type="button" class="btn imt-btn-ouro" data-pcf="assinar">Li o resultado e assino com a minha senha</button>` : ''}
    <details class="pcf-mais"${aberto ? ' open' : ''}><summary>${bico('chevron-right')}Comissão e mais opções</summary><ul class="pcf-gente">${gente}</ul>${d.ato ? `<p class="imt-meta">${esc(d.ato)}</p>` : ''}
      <div class="imt-docs">${bt('pdf', 'Relatório em PDF', 'download')}${bt('xlsx', 'Planilha', 'download')}${p.editar ? bt('editar', 'Mudar prazo ou comissão', 'edit') : ''}${p.reabrir ? bt('reabrir', 'Reabrir a conferência') : ''}${p.cancelar ? bt('cancelar', 'Cancelar o inventário') : ''}</div>
      <ol class="imt-evs">${d.historico.map(h => `<li class="imt-ev"><div class="imt-ev-quando">${imtDataHora(h.em)}</div><div class="imt-ev-txt"><b>${esc(h.autor)}</b> ${esc(h.texto)}${h.motivo ? `<br><span class="imt-meta">${esc(h.motivo)}</span>` : ''}</div></li>`).join('')}</ol></details>`
}
function pcfAviso() {
  const n = pcfPendentes(), ruins = [...PCF.fila.values()].filter(f => f.erro), l = [], guardadas = `${patQtd(n, 'leitura está guardada', 'leituras estão guardadas')} neste aparelho`
  if (PCF.trava && n) l.push(`<div class="mesa-nota pcf-trava"><p><b>${guardadas} e não ${n === 1 ? 'entrou' : 'entraram'}.</b> ${esc(PCF.trava)}</p><div class="imt-docs"><button type="button" class="btn btn-sm btn-secondary" data-pcf="tentar">Tentar de novo</button><button type="button" class="btn btn-sm btn-ghost" data-pcf="descartar">Descartar</button></div></div>`)
  else if (!PCF.sinal && n) l.push(`<div class="mesa-nota"><p><b>Sem sinal.</b> Continue lendo: ${guardadas} e ${n === 1 ? 'vai' : 'vão'} sozinha${n === 1 ? '' : 's'} quando a internet voltar. Não feche esta página.</p></div>`)
  if (ruins.length) l.push(`<div class="mesa-nota pcf-trava"><p><b>${patQtd(ruins.length, 'leitura não entrou', 'leituras não entraram')}:</b></p><ul>${ruins.map(f => `<li>${esc(f.codigo)}: ${esc(f.erro)} <button type="button" class="pat-lk" data-pcf="tirar-erro" data-v="${esc(f.codigo)}">Tirar da lista</button></li>`).join('')}</ul></div>`)
  pcfEl('pcf-aviso').innerHTML = l.join('')
}
function pcfOnde() {
  const s = pcfEl('pcf-onde')
  if (!s) return
  s.innerHTML = `<option value="">Escolha o lugar…</option>${PCF.d.locais.map(l => `<option value="${esc(l.id)}"${l.id === PCF.onde ? ' selected' : ''}>${esc(l.nome)}</option>`).join('')}<option value="__novo">Outro lugar…</option>`
  const falta = pinConta([...PCF.itens.values()]).falta, b = pcfEl('pcf-ligar')
  b.className = `btn ${PCF.camera || !falta ? 'btn-secondary' : 'imt-btn-ouro'}`
  b.innerHTML = PCF.camera ? 'Desligar a câmera' : `${bico('camera')} Ligar a câmera`
}
const _pcfFoto = c => c ? `<img ${fotoAttr(patUrl(c))} alt="">` : ''
function pcfUltimo() {
  const el = pcfEl('pcf-ultimo'), u = PCF.ultimo
  if (!el) return
  if (!u) { el.innerHTML = PCF.onde ? '<p class="imt-nota">Aponte para a etiqueta. Cada leitura já vale como conferência, no lugar escolhido acima.</p>' : '<p class="imt-nota">Escolha o lugar e ligue a câmera.</p>'; return }
  const x = u.codigo && PCF.itens.get(u.codigo)
  if (!x || x.resultado !== 'achado') { el.innerHTML = `<div class="pcf-ult ruim">${x ? _pcfFoto(x.foto) : ''}<div>${x && x.nome ? `<b>${esc(x.nome)}</b>` : u.codigo ? `<b>${esc(u.codigo)}</b>` : ''}<p>${esc(u.frase || 'Conferência desfeita.')}</p></div></div>`; imtAssinar(el); return }
  const est = Object.entries(PAT_CONDICAO).filter(([k]) => k !== 'novo' || [x.condicao, x.achado_condicao].includes('novo'))
  el.innerHTML = `<div class="pcf-ult${u.ja ? ' ja' : ''}">${_pcfFoto(x.foto)}<div><b>${esc(x.nome || x.codigo)}</b><p class="imt-meta">${esc([x.nome && x.codigo, x.serie && 'série ' + x.serie, x.com && `com ${x.com}`].filter(Boolean).join(', '))}</p>
      <p>${u.ja ? esc(u.frase) + ' ' : ''}${esc(pinAchado(x))}.${x.esperado ? '' : ' <span class="imt-info">Fora da lista.</span>'}${PIN_SUMIU.includes(x.oc_aberta) ? ' <span class="imt-alerta">Estava dado como sumido.</span>' : ''}</p></div></div>${x.com_id === PCF.d.eu ? '' : `
    <div class="pcf-aj" role="group" aria-label="Como ele está">${est.map(([k, r]) => `<button type="button" class="mesa-chip" data-pcf="estado" data-v="${k}" aria-pressed="${k === x.achado_condicao}">${r}</button>`).join('')}</div>
    <div class="imt-docs"><button type="button" class="btn btn-sm btn-secondary" data-pcf="item" data-v="${esc(x.codigo)}">Outra pessoa, observação…</button><button type="button" class="btn btn-sm btn-ghost" data-pcf="desfazer" data-v="${esc(x.codigo)}">Desfazer</button></div>`}`
  imtAssinar(el)
}
function pcfFim() {
  const el = pcfEl('pcf-fim'), d = PCF.d, n = pinConta([...PCF.itens.values()]), preside = d.comissao.find(c => c.preside)
  el.innerHTML = !n.falta ? `<section class="card pcf-fim"><p>${d.pode.enviar ? '<b>Nenhum bem sem resposta.</b> Mande o resultado para a comissão assinar.' : `<b>Nenhum bem sem resposta.</b> Agora ${esc(preside.nome)} manda o resultado para as assinaturas.`}</p>${d.pode.enviar ? '<button type="button" class="btn imt-btn-ouro" data-pcf="enviar">Mandar para assinatura</button>' : ''}</section>`
    : d.pode.conferir && n.feito ? `<section class="card pcf-fim"><p>Já passou por tudo? Diga o que houve com ${n.falta === 1 ? 'o que falta' : `os ${n.falta} que faltam`}.</p><button type="button" class="btn btn-secondary" data-pcf="faltaram">Responder pelos que faltam</button></section>` : ''
}

const PCF_PARTES = { falta: 'Faltam', feito: 'Conferidos', sabe: 'Já se sabe onde', fora: 'Fora da lista', novos: 'Sem ficha' }
function pcfSit(x) {
  if (x.erro) return ['Não entrou', 'erro']
  if (x.resultado === 'nao_achado') return ['Não encontrado', 'erro']
  if (x.resultado === 'sem_acesso') return ['Não deu para conferir', 'alerta']
  if (x.resultado === 'achado') return [pinDif(x).length ? 'Conferido, com diferença' : 'Conferido', 'feito']
  return x.com_id === PCF.d.eu ? ['No seu nome', 'alerta'] : ['', '']
}
function pcfLista() {
  const todos = [...PCF.itens.values()], n = pinConta(todos), novos = pcfNovos(), conta = { ...n, novos: novos.length }
  if (!conta[PCF.parte]) PCF.parte = Object.keys(PCF_PARTES).find(k => conta[k]) || 'falta'
  pcfEl('pcf-partes').innerHTML = Object.entries(PCF_PARTES).filter(([k]) => conta[k] || k === 'falta').map(([k, r]) => `<button type="button" class="mesa-chip" data-pcf="parte" data-v="${k}" aria-pressed="${k === PCF.parte}">${r} <span class="n">${conta[k]}</span></button>`).join('')
  const el = pcfEl('pcf-itens'), pal = imtNorm(PCF.busca).split(/\s+/).filter(Boolean), pode = PCF.d.pode.conferir
  if (PCF.parte === 'novos') { el.innerHTML = pcfNovosHTML(novos); imtAssinar(el); return }
  const l = todos.filter(x => pinOnde(x) === PCF.parte && pal.every(p => imtNorm([x.codigo, x.nome, x.serie, x.tombamento, x.local, x.com, x.setor].join(' ')).includes(p)))
  const lugar = x => PCF.parte === 'falta' || PCF.parte === 'sabe' ? x.local || 'Sem lugar no cadastro' : x.achado_nome || x.local || 'Sem lugar', aqui = (PCF.d.locais.find(z => z.id === PCF.onde) || {}).nome
  const grupos = new Map()
  for (const x of l.slice(0, PCF.limite)) { const k = lugar(x); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(x) }
  const ordem = [...grupos.keys()].sort((a, b) => (b === aqui) - (a === aqui) || a.localeCompare(b, 'pt-BR'))
  el.innerHTML = l.length ? ordem.map(g => `<h4>${esc(g)}${g === aqui ? ' (você está aqui)' : ''}</h4><ul class="pcf-itens">${grupos.get(g).map(x => {
    const [r, nivel] = pcfSit(x), miolo = `<span class="pcf-nome"><b>${esc(x.nome || 'Bem fora da lista')}</b><span class="imt-meta">${esc([x.codigo, x.com && `com ${x.com}`, x.ausente || (x.resultado && x.observacao), x.enviando && 'guardado no aparelho'].filter(Boolean).join(', '))}</span></span>${r ? `<span class="imt-${nivel}">${r}</span>` : ''}`
    return `<li>${pode ? `<button type="button" class="pcf-item" data-pcf="item" data-v="${esc(x.codigo)}">${miolo}</button>` : `<div class="pcf-item">${miolo}</div>`}</li>`
  }).join('')}</ul>`).join('') + (l.length > PCF.limite ? `<button type="button" class="btn btn-secondary pcf-ver" data-pcf="mais">Mostrar mais ${Math.min(100, l.length - PCF.limite)} de ${l.length}</button>` : '') : `<p class="pcf-vazio">${pal.length ? 'Nada com essa busca nesta parte.' : 'Nenhum bem falta conferir.'}</p>`
}
// Achados sem ficha: os do servidor e os que ainda estão no aparelho
const pcfNovos = () => { const l = PCF.d.achados_sem_ficha, meus = [...PCF.novos.values()].filter(x => !x.dados.retirar && !l.some(a => a.id === x.dados.id)).map(x => ({ ...x.dados, local: (PCF.d.locais.find(z => z.id === x.dados.local_id) || {}).nome, enviando: true, foto: null })); return [...l.filter(a => !(PCF.novos.get(a.id) || { dados: {} }).dados.retirar), ...meus] }
function pcfNovosHTML(l) {
  const p = PCF.d.pode
  return `<ul class="cad-itens">${l.map(a => `<li>${a.foto ? `<span class="pcf-mini">${_pcfFoto(a.foto)}</span>` : ''}<span><b>${esc(a.descricao)}</b><span class="imt-meta">${esc([a.local, a.observacao, a.por && `achado por ${a.por}`, a.enviando && 'guardado no aparelho'].filter(Boolean).join(', '))}</span>${a.codigo ? `<span class="imt-feito">Tem ficha: ${esc(a.codigo)}</span>` : a.fora ? `<span class="imt-neutro">Não é patrimônio: ${esc(a.fora)}</span>` : ''}</span>
    <span class="cad-dir">${a.codigo || a.fora ? '' : p.resolver && !a.enviando ? `<a class="btn btn-sm btn-primary" href="patrimonio.html?achado=${esc(a.id)}&inv=${esc(PCF.inv)}">Cadastrar</a><button type="button" class="btn btn-sm btn-secondary" data-pcf="tem-ficha" data-v="${esc(a.id)}">Já tem ficha</button><button type="button" class="btn btn-sm btn-ghost" data-pcf="nao-e" data-v="${esc(a.id)}">Não é patrimônio</button>` : ''}${p.conferir && !a.codigo ? `<button type="button" class="btn btn-sm btn-ghost" data-pcf="retirar" data-v="${esc(a.id)}">Retirar</button>` : ''}</span></li>`).join('')}</ul>`
}

// ── Resultado: para assinar e depois de concluído ───────────────────
function pcfResultado() {
  const d = PCF.d, fechado = d.situacao === 'concluido', partes = pinPartes(d), iguais = pinIguais(d), novos = d.achados_sem_ficha, abertas = fechado ? pinAbertas(d) : 0, ficha = d.pode.resolver
  const linha = (p, x) => {
    const falta = fechado && p.aberta && p.aberta(x), txt = p.id === 'nao' ? [x.local, x.com && `com ${x.com}`, x.observacao, x.ocorrencia] : p.id === 'acesso' || p.id === 'sabe' ? [x.local, x.observacao] : [pinAchado(x), p.id === 'fora' && x.novo && 'cadastrado depois da abertura', x.observacao]
    return `<li><span><b>${esc(x.nome)}</b><span class="imt-meta">${esc(x.codigo)}, ${esc(txt.filter(Boolean).join('. '))}</span>${pinQuem(x) ? `<span class="imt-meta">${esc(pinQuem(x))}</span>` : ''}</span><span class="cad-dir">${fechado && p.aberta && !falta ? '<span class="imt-feito">Resolvido</span>' : ''}${ficha ? `<a class="btn btn-sm btn-secondary" href="patrimonio.html?item=${esc(x.bem)}">Abrir a ficha</a>` : ''}</span></li>`
  }
  // primeiro o que pede alguma coisa de alguém, num quadro só; o resto fica recolhido
  const grupo = (titulo, n, dica, corpo, mais = '') => `<div class="pcf-grupo"><h4>${esc(titulo)} (${n})</h4>${dica ? `<p class="imt-nota imt-nota-1">${esc(dica)}</p>` : ''}${corpo}${mais}</div>`
  const lista = p => `<ul class="cad-itens">${p.itens.map(x => linha(p, x)).join('')}</ul>`, pede = partes.filter(p => p.aberta || p.id === 'etiqueta'), resto = partes.filter(p => !pede.includes(p))
  const resolver = [...pede.map(p => grupo(p.titulo, p.itens.length, p.id === 'nao' && !fechado ? 'Cada um vira uma ocorrência quando a última pessoa assinar.' : fechado ? p.dica : '', lista(p), p.id === 'etiqueta' && ficha ? `<div class="imt-docs"><button type="button" class="btn btn-sm btn-secondary" data-pcf="etiquetas">${bico('qr')} Baixar as etiquetas</button></div>` : '')),
    ...(novos.length ? [grupo('Achados sem ficha', novos.length, ficha && fechado ? 'Cadastre, diga que ficha é ou marque que não é patrimônio.' : '', pcfNovosHTML(novos))] : [])]
  const titulo = !fechado ? 'O que pede atenção' : abertas ? `Para regularizar (${abertas})` : 'Nada para regularizar'
  const dobra = (t, dica, corpo) => `<details class="pcf-dobra"><summary>${bico('chevron-right')}${esc(t)}</summary>${dica ? `<p class="imt-nota imt-nota-1">${esc(dica)}</p>` : ''}${corpo}</details>`
  const demais = [...resto.map(p => dobra(`${p.titulo} (${p.itens.length})`, p.id === 'mudou' && fechado ? 'A ficha já foi acertada.' : p.dica, lista(p))), ...(iguais.length ? [dobra(`Conferidos sem diferença (${iguais.length})`, '', `<ul class="cad-itens">${iguais.map(x => `<li><span><b>${esc(x.nome)}</b><span class="imt-meta">${esc([x.codigo, x.achado_nome, pinQuem(x)].filter(Boolean).join(', '))}</span></span></li>`).join('')}</ul>`)] : [])]
  pcfEl('pcf-resultado').innerHTML = `<section class="card pcf-parte"><h3>${titulo}</h3>${resolver.length ? (fechado && abertas ? '<p class="imt-nota imt-nota-1">Cada ponto some da conta quando for resolvido na ficha.</p>' : '') + resolver.join('') : `<p class="pcf-vazio">${fechado ? 'Tudo o que a comissão encontrou já está acertado.' : 'Nada fora do lugar.'}</p>`}</section>
    ${demais.length ? `<section class="card pcf-parte"><h3>O resto do resultado</h3>${demais.join('')}</section>` : ''}`
  imtAssinar(pcfEl('pcf-resultado'))
}

// ── Câmera e número digitado ────────────────────────────────────────
async function pcfCamera(ligar) {
  if (!ligar) { if (PCF.camera) { PCF.camera(); PCF.camera = null } const c = pcfEl('pcf-cam'); if (c) { c.hidden = true; pcfOnde() } return }
  if (!PCF.onde) { toast('Escolha antes onde você está.', 'warning'); pcfEl('pcf-onde').focus(); return }
  const b = pcfEl('pcf-ligar'), volta = btnEspera(b)
  try { PCF.som ||= new (window.AudioContext || window.webkitAudioContext)() } catch (_) { /* sem som */ }
  pcfEl('pcf-cam').hidden = false
  try { PCF.camera = await qrScannerSeguido(pcfEl('pcf-video'), pcfLeu) } catch (e) { pcfEl('pcf-cam').hidden = true; toast(e.message, 'error') }
  volta(); pcfOnde()
}
function pcfToque(certo) {
  if (navigator.vibrate) navigator.vibrate(certo ? 60 : [60, 80, 60])
  if (!PCF.som) return
  const o = PCF.som.createOscillator(), g = PCF.som.createGain(), t = PCF.som.currentTime
  o.frequency.value = certo ? 880 : 220; g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .15)
  o.connect(g).connect(PCF.som.destination); o.start(t); o.stop(t + .16)
}
function pcfLeu(texto, modo = 'qr') {
  if (!PCF.onde) { toast('Escolha antes onde você está.', 'warning'); return }
  const r = pinLeitura(texto, PCF.itens, PCF.d.eu)
  if (r.tipo === 'ler') { pcfToque(true); pcfRegistrar(r.codigo, { resultado: 'achado', local_id: PCF.onde, condicao: r.x ? r.x.condicao : 'bom', modo }); return }
  pcfToque(r.tipo === 'ja')
  PCF.ultimo = { codigo: r.codigo, frase: r.frase, ja: r.tipo === 'ja' }
  pcfUltimo()
}
function pcfDigitou() {
  const c = pcfEl('pcf-num'), t = c.value.trim()
  if (!t) return
  pcfLeu(/^\d+$/.test(t) ? 'SEMA-' + t : t, 'digitado')
  c.value = ''; c.focus()
}

// ── Guardar e enviar ────────────────────────────────────────────────
function pcfRegistrar(codigo, dados, mudo) {
  const f = { k: _pcfChave(codigo), dono: PCF.d.eu, inv: PCF.inv, codigo, dados: { com_outra: null, sem_etiqueta: false, observacao: null, ...dados, codigo, em: new Date().toISOString() } }
  PCF.fila.set(codigo, f)
  pcfGuarda.por(f)
  if (!mudo) { PCF.ultimo = { codigo }; pcfPintar() }
  clearTimeout(PCF.espera); PCF.espera = setTimeout(pcfEnviar, 1200)   // ler vários seguidos vai num envio só
}
// Muda só o que foi tocado, sem perder o resto da leitura
function pcfAjustar(codigo, muda) {
  const x = PCF.itens.get(codigo)
  if (x) pcfRegistrar(codigo, { resultado: x.resultado, local_id: x.achado_local, condicao: x.achado_condicao, com_outra: x.com_outra || null, sem_etiqueta: !!x.sem_etiqueta, observacao: x.observacao || null, modo: x.modo, ...muda })
}
// sinal fraco: a resposta pode não vir nunca. Mandar de novo não duplica.
const _pcfPrazo = p => Promise.race([p, new Promise(ok => setTimeout(() => ok({ error: { message: 'timeout' } }), 25000))])
const _pcfRede = e => !navigator.onLine || (!e.code && /fetch|network|load failed|time.?out|abort/i.test(e.message || ''))
async function pcfEnviar() {
  if (PCF.enviando || !PCF.d || !pcfPendentes() || (PCF.trava && PCF.d.situacao !== 'aberto')) return
  PCF.enviando = true
  let reler = false
  const falhou = e => { if (_pcfRede(e)) PCF.sinal = false; else { PCF.trava = e.message; reler = true } }
  try {
    for (const x of [...PCF.novos.values()]) {
      if (x.foto && !x.dados.foto) {   // a foto vai antes; se cair no meio, não é enviada duas vezes
        try { x.dados.foto = await patSubir(PCF.inv, new File([x.foto], 'achado.jpg', { type: x.tipo }), true); await pcfGuarda.por(x) } catch (e) { falhou(e); return }
      }
      const { error } = await _pcfPrazo(patRpc('pat_inventario_achado', { p_inv: PCF.inv, p: x.dados }))
      if (error) { falhou(error); return }
      PCF.novos.delete(x.dados.id); pcfGuarda.tirar(x.k); reler = true
    }
    const lote = [...PCF.fila.values()].filter(f => !f.erro).slice(0, 200)
    if (lote.length) {
      const { data, error } = await _pcfPrazo(patRpc('pat_inventario_conferir', { p_inv: PCF.inv, p: lote.map(f => f.dados) }))
      if (error) { falhou(error); return }
      const ruins = new Map((data || []).map(r => [r.codigo, r.erro]))
      for (const f of lote) {
        if (PCF.fila.get(f.codigo) !== f) continue   // mudou enquanto ia: a nova vai no próximo envio
        if (ruins.has(f.codigo)) { f.erro = ruins.get(f.codigo); pcfGuarda.por(f); continue }
        const x = { ...PCF.itens.get(f.codigo), enviando: false }, i = PCF.d.itens.findIndex(y => y.codigo === f.codigo)
        if (i >= 0) PCF.d.itens[i] = x; else PCF.d.itens.push(x)
        if (x.desconhecido) reler = true   // fora da lista: o nome vem do banco
        PCF.fila.delete(f.codigo); pcfGuarda.tirar(f.k)
      }
    }
    PCF.sinal = true; PCF.trava = ''
  } finally {
    PCF.enviando = false
    if (PCF.trava && reler) pcfReler()   // pode ter ido para assinatura enquanto se lia
    if (PCF.d.situacao === 'aberto') pcfPintar(); else pcfAviso()
  }
  if (reler) await pcfReler()
  if (pcfPendentes()) pcfEnviar()
}

// ── Ações ───────────────────────────────────────────────────────────
function pcfMudou(ev) {
  if (ev.target.id !== 'pcf-onde') return
  if (ev.target.value === '__novo') { pcfNovoLugar(); pcfOnde(); return }
  PCF.onde = ev.target.value
  localStorage.setItem(PCF_ONDE(), PCF.onde)
  pcfUltimo(); pcfLista()
}
function pcfNovoLugar() {
  cadAbrir({ titulo: 'Outro lugar', pref: 'pcn', rotulo: 'Criar', janela: 460, certo: 'Lugar criado.', campos: [{ k: 'nome', r: 'Nome do lugar', obr: true, largo: true, ph: 'Garagem dos fundos' }], fim() { pcfPintar() }, gravar: async v => {
    const r = await patRpc('pat_inventario_lugar', { p_inv: PCF.inv, p_nome: v.nome })
    if (!r.error) { if (!PCF.d.locais.some(l => l.id === r.data)) PCF.d.locais.push({ id: r.data, nome: v.nome }); PCF.onde = r.data; localStorage.setItem(PCF_ONDE(), r.data) }
    return r
  } })
}
// Conferir pela lista: etiqueta que não lê, bem com outra pessoa, ou que não apareceu
function pcfItem(codigo) {
  const x = PCF.itens.get(codigo), achou = ['resultado', v => v === 'achado']
  if (!x) return
  if (x.com_id === PCF.d.eu) { toast('Este bem está no seu nome. Outra pessoa da comissão precisa conferir.', 'warning'); return }
  const j = cadAbrir({ titulo: x.nome || x.codigo, pref: 'pci', rotulo: 'Guardar', janela: 540, certo: 'Guardado.', antes: `<p>${esc([x.codigo, x.serie && 'série ' + x.serie, x.local && `no cadastro: ${x.local}`, x.com && `com ${x.com}`, x.ausente].filter(Boolean).join(', '))}.</p>${x.resultado ? '<button type="button" class="btn btn-sm btn-secondary" data-desfazer>Desfazer a conferência</button>' : ''}`,
    campos: [{ k: 'resultado', r: 'O que você viu', t: 'escolha', obr: true, largo: true, novo: x.resultado && x.resultado !== 'ausente' ? x.resultado : 'achado', ops: [['achado', 'Está aqui'], ...(x.esperado ? [['nao_achado', 'Não foi encontrado'], ['sem_acesso', 'Não deu para conferir']] : [])] },
      { k: 'local_id', r: 'Em que lugar', t: 'escolha', obr: true, vazio: 'Escolha…', novo: x.achado_local || PCF.onde || x.local_id || '', ops: PCF.d.locais.map(l => [l.id, l.nome]), se: achou }, { k: 'condicao', r: 'Como está', t: 'escolha', obr: true, novo: x.achado_condicao || x.condicao, ops: Object.entries(PAT_CONDICAO), se: achou },
      { k: 'com_outra', r: 'Está com outra pessoa', largo: true, novo: x.com_outra || '', dica: x.com ? `Só se não está com ${x.com}. Escreva o nome de quem está usando.` : 'Escreva o nome de quem está usando.', se: achou }, { k: 'sem_etiqueta', r: 'Está sem etiqueta, ou ela não lê', t: 'sim', novo: !!x.sem_etiqueta, se: achou },
      { k: 'observacao', r: 'Observação', t: 'area', linhas: 2, novo: x.resultado === 'ausente' ? '' : x.observacao || '', confere: (v, l) => l.resultado === 'sem_acesso' && String(v || '').length < 5 ? 'Diga por que não deu para conferir.' : '' }],
    gravar: async v => { pcfRegistrar(codigo, { ...v, sem_etiqueta: !!v.sem_etiqueta, modo: x.modo || 'lista' }); return {} } })
  const d = j.el.querySelector('[data-desfazer]')
  if (d) d.addEventListener('click', () => { j.fechar(); pcfRegistrar(codigo, { resultado: null }) })
}
function pcfFaltaram() {
  const l = [...PCF.itens.values()].filter(x => pinOnde(x) === 'falta' && x.com_id !== PCF.d.eu), meus = [...PCF.itens.values()].filter(x => pinOnde(x) === 'falta' && x.com_id === PCF.d.eu).length
  if (!l.length) { toast('Os que faltam estão no seu nome: outra pessoa da comissão precisa conferir.', 'warning'); return }
  cadAbrir({ titulo: `Responder por ${patQtd(l.length, 'bem', 'bens')}`, pref: 'pcx', rotulo: 'Guardar', janela: 560, certo: 'Guardado.', antes: `<p>Vale para todos os que faltam. Se com algum foi diferente, abra o bem na lista antes.${meus ? ` ${patQtd(meus, 'bem está', 'bens estão')} no seu nome e ${meus === 1 ? 'fica' : 'ficam'} para outra pessoa.` : ''}</p>`,
    campos: [{ k: 'resultado', r: 'O que houve', t: 'escolha', obr: true, largo: true, vazio: 'Escolha…', ops: [['nao_achado', 'Procuramos e não foram encontrados'], ['sem_acesso', 'Não deu para conferir']], dica: 'O que não foi encontrado vira ocorrência quando a comissão assinar.' }, { k: 'observacao', r: 'O que aconteceu', t: 'area', linhas: 2, confere: (v, z) => z.resultado === 'sem_acesso' && String(v || '').length < 5 ? 'Diga por que não deu para conferir.' : '' }],
    gravar: async v => { for (const x of l) pcfRegistrar(x.codigo, { ...v, modo: 'lista' }, true); PCF.ultimo = null; pcfPintar(); return {} } })
}
function pcfSemFicha() {
  const id = crypto.randomUUID()
  const j = cadAbrir({ titulo: 'Bem que não está no cadastro', pref: 'pcs', rotulo: 'Guardar', janela: 540, certo: 'Guardado. O gestor do patrimônio cadastra depois.', antes: '<p>Para bem sem etiqueta que você não achou na lista.</p>',
    campos: [{ k: 'descricao', r: 'O que é', obr: true, largo: true, ph: 'Ventilador de coluna cinza' }, { k: 'local_id', r: 'Em que lugar', t: 'escolha', obr: true, largo: true, vazio: 'Escolha…', novo: PCF.onde, ops: PCF.d.locais.map(l => [l.id, l.nome]) }, { k: 'observacao', r: 'Marca, série, plaqueta antiga ou de quem é', t: 'area', linhas: 2 }],
    ligar(raiz) { raiz.querySelector('.cad-grade').insertAdjacentHTML('beforeend', pavArq('foto', 'Foto').replace(' multiple', '')); pavLigar(raiz) },
    gravar: async v => {
      const f = j.el.querySelector('[data-pav] input').files[0], foto = f ? await otimizarFoto(f) : null
      const x = { k: _pcfChave('novo-' + id), dono: PCF.d.eu, inv: PCF.inv, novo: true, dados: { id, ...v, em: new Date().toISOString() }, foto: foto ? await foto.arrayBuffer() : null, tipo: foto ? foto.type : '' }   // bytes: o iPhone perde Blob guardado
      PCF.novos.set(id, x); await pcfGuarda.por(x); PCF.parte = 'novos'; pcfPintar(); pcfEnviar()
      return {}
    } })
}
async function pcfMandar(b) {
  await pcfEnviar()
  if (pcfPendentes()) { toast('Ainda há leituras guardadas neste aparelho. Tente de novo com sinal.', 'warning'); return }
  const nao = PCF.d.itens.filter(x => x.resultado === 'nao_achado').length
  if (!await sigucConfirmar({ titulo: 'Mandar para assinatura?', texto: `${pinResumo(PCF.d)}\n\n${nao ? `${patQtd(nao, 'bem não encontrado vira', 'bens não encontrados viram')} ocorrência quando a última pessoa assinar.\n\n` : ''}Confirme com a comissão se todos já terminaram: depois disso ninguém mais confere.`, ok: 'Mandar para assinatura' })) return
  if (await imtGravar(b, () => patRpc('pat_inventario_enviar', { p_inv: PCF.inv }), 'Enviado. Cada pessoa da comissão assina com a própria senha.')) pcfReler()
}
async function pcfAssinar(b) {
  if (!await reautenticar({ motivo: `assinar o inventário ${PCF.d.codigo}`, justificativa: false, sempre: true })) return
  let fechou = false
  if (await imtGravar(b, async () => { const r = await patRpc('pat_inventario_assinar', { p_inv: PCF.inv, p_hash: PCF.d.hash }); fechou = r.data === true; return r }, 'Assinado.') && fechou) toast('Era a última assinatura: o inventário está concluído.', 'success')
  pcfReler()
}
const pcfMotivo = (titulo, pergunta, rotulo, certo, rpc, perigo) => cadAbrir({ titulo, pref: 'pcm', rotulo, janela: 480, certo, perigo, campos: [{ k: 'motivo', r: pergunta, t: 'area', linhas: 2, obr: true }], fim: pcfReler, gravar: v => patRpc(rpc, { p_inv: PCF.inv, p_motivo: v.motivo }) })
const pcfResolver = (id, titulo, campo, certo, dados) => cadAbrir({ titulo, pref: 'pcr', rotulo: 'Guardar', janela: 460, certo, campos: [campo], fim: pcfReler, gravar: v => patRpc('pat_inventario_achado_resolver', { p_achado: id, p_codigo: null, p_fora: null, ...dados(v) }) })

const PCF_ACAO = {
  camera: () => pcfCamera(!PCF.camera), item: v => pcfItem(v), estado: v => pcfAjustar(PCF.ultimo.codigo, { condicao: v }), desfazer: v => pcfRegistrar(v, { resultado: null }), 'sem-ficha': pcfSemFicha, faltaram: pcfFaltaram,
  parte: v => { PCF.parte = v; PCF.limite = 60; pcfLista() }, mais: () => { PCF.limite += 100; pcfLista() }, enviar: (v, b) => pcfMandar(b), assinar: (v, b) => pcfAssinar(b),
  tentar: () => { PCF.trava = ''; pcfReler().then(() => pcfEnviar()) }, 'tirar-erro': v => { pcfGuarda.tirar(_pcfChave(v)); PCF.fila.delete(v); pcfPintar() },
  descartar: async () => { if (!await sigucConfirmar({ titulo: 'Descartar as leituras?', texto: 'As leituras guardadas neste aparelho que não entraram vão ser apagadas.', ok: 'Descartar', perigo: true })) return; for (const x of [...PCF.fila.values(), ...PCF.novos.values()]) pcfGuarda.tirar(x.k); PCF.fila.clear(); PCF.novos.clear(); PCF.trava = ''; pcfPintar() },
  retirar: v => { const x = PCF.novos.get(v); if (x) { PCF.novos.delete(v); pcfGuarda.tirar(x.k) } else { const n = { k: _pcfChave('novo-' + v), dono: PCF.d.eu, inv: PCF.inv, novo: true, dados: { id: v, retirar: true } }; PCF.novos.set(v, n); pcfGuarda.por(n) } pcfPintar(); pcfEnviar() },
  'tem-ficha': v => pcfResolver(v, 'Que ficha é esta?', { k: 'codigo', r: 'Número do bem', obr: true, largo: true, ph: 'SEMA-000123', confere: t => patCodigo(/^\d+$/.test(t) ? 'SEMA-' + t : t) ? '' : 'Escreva o número como na etiqueta.' }, 'Ligado à ficha.', z => ({ p_codigo: patCodigo(/^\d+$/.test(z.codigo) ? 'SEMA-' + z.codigo : z.codigo) })),
  'nao-e': v => pcfResolver(v, 'Não é patrimônio', { k: 'fora', r: 'Por quê', t: 'area', linhas: 2, obr: true, ph: 'É de uso pessoal de um servidor' }, 'Tirado da lista.', z => ({ p_fora: z.fora })),
  editar: (v, b) => pinEditar(PCF.d, b, pcfReler), reabrir: () => pcfMotivo('Reabrir a conferência', 'Por que está reabrindo', 'Reabrir', 'Reaberto. Quem já assinou assina de novo no fim.', 'pat_inventario_reabrir'), cancelar: () => pcfMotivo('Cancelar o inventário', 'Por que está cancelando', 'Cancelar o inventário', 'Inventário cancelado.', 'pat_inventario_cancelar', true),
  pdf: (v, b) => imtGravar(b, async () => { await arqLibs('pdf'); await pinPdf(PCF.d); return {} }, 'Arquivo baixado.'), xlsx: (v, b) => imtGravar(b, async () => { await arqLibs('xlsx'); await pinXlsx(PCF.d); return {} }, 'Arquivo baixado.'),
  etiquetas: () => { const base = location.origin + location.pathname.replace(/[^/]*$/, 'patrimonio.html'); etbJanela({ nota: 'Cole no lugar da que caiu ou não lê.', modulo: 'patrimonio', itens: () => PCF.d.itens.filter(x => x.sem_etiqueta).map(x => ({ url: `${base}?bem=${x.codigo}`, codigo: x.codigo, nome: x.nome, frase: x.frase || '' })) }) },
}
function pcfClique(ev) {
  const b = ev.target.closest('[data-pcf]')
  if (b && PCF_ACAO[b.dataset.pcf]) PCF_ACAO[b.dataset.pcf](b.dataset.v, b)
}
