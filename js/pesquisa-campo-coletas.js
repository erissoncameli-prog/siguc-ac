// ── Pesquisa em campo: coletas (lista, formulário, fotos e correção) ──
// Carregado antes de js/pesquisa-campo.js, de onde vêm a fila, o banco do aparelho e as telas. Regra no banco: migration 453.
// Uma coleta tem um código só (uuid) do começo ao fim. O que ainda não saiu do aparelho é corrigido no próprio registro da fila;
// o que já saiu vira uma correção, com código próprio. Até a SEMA dizer que confere, dá para corrigir.
const PQ_FOTOS_MAX = 5, PQ_RASC_DIAS = 7
const nomeColeta = c => c.nome_cientifico || c.nome_comum || 'Sem nome'
const fotosFaltam = x => { const n = x.fotos.filter(f => !f.ok).length; return n === 1 ? 'Falta 1 foto' : `Faltam ${n} fotos` }
const idaDe = (p, quando) => (p.campo?.idas || []).find(i => i.situacao === 'confirmada' && psqDias(i.inicio, quando) <= 0 && psqDias(i.fim, quando) >= 0)

// ── A lista: o que a SEMA já tem, com o que mudou neste aparelho por cima ──
async function coletasDe(pid) {
  const p = minha(pid), m = new Map((p?.campo?.coletas || []).map(c => [c.uuid_cliente, { ...c, uuid: c.uuid_cliente, minha: c.minha !== false, precisao: c.precisao_m, fotos: c.fotos || [], na_sema: true }]))
  for (const x of await fila()) {
    if (x.dono !== App.usuario.id) continue
    const velho = x.estado === 'enviado' && Date.parse(x.enviado_em) <= App.pacoteEm      // a lista baixada depois já conta com ele
    if (x.fn === 'pesq_coleta_retirar') { const c = m.get(x.args.p_id); if (c && !velho) x.estado === 'erro' ? c.tirar = x : m.delete(x.args.p_id); continue }
    if (x.fn !== 'pesq_coleta_salvar' || x.args.p.pesquisa_id !== pid || velho) continue
    const a = x.args.p, s = m.get(a.uuid), fora = a.fotos_tirar || [], novas = x.fotos || []
    m.set(a.uuid, { ...a, minha: s ? s.minha : true, na_sema: !!s?.na_sema || !!x.dados_ok, conferida: x.estado === 'erro' && s?.conferida ? true : null, item: x,
      fotos: [...(s?.fotos || []).filter(f => !fora.includes(f.caminho) && !novas.some(n => n.caminho === f.caminho)), ...novas.map(f => ({ ...f, nova: !f.ok }))] })
  }
  return [...m.values()].sort((a, b) => Date.parse(b.coletado_em) - Date.parse(a.coletado_em))
}
function sitColeta(c) {
  const e = c.item?.estado
  if (c.tirar) return ['Não excluída', 'selo-erro', c.tirar.erro]
  if (e === 'erro') return ['Não aceita', 'selo-erro', c.item.erro]
  if (e === 'pendente') return [c.item.dados_ok ? fotosFaltam(c.item) : 'A enviar', 'selo-aviso', '']
  if (c.conferida === false) return ['Não confere', 'selo-erro', c.conferencia_obs || '']
  return c.conferida ? ['Conferida', 'selo-ok', ''] : ['Enviada', 'selo-cinza', '']
}
const precisaCorrigir = c => sitColeta(c)[1] === 'selo-erro'
const possoMudar = (p, c) => p.papel !== 'equipe' || c.minha       // na equipe, cada um corrige o que registrou
function coletasAlerta(p, l) { const n = l.filter(c => precisaCorrigir(c) && possoMudar(p, c)).length; return n ? `<p class="faixa faixa-aviso pq-alerta">${n === 1 ? '1 coleta precisa' : n + ' coletas precisam'} de correção. Toque em Ver coletas.</p>` : '' }

async function telaColetas(pid) {
  const p = minha(pid), l = p ? await coletasDe(pid) : []
  if (!p) return tela('tela-home')
  detalhe('Coletas', `<div id="col-lista" data-p="${esc(pid)}"><p class="card-sub">${esc(p.titulo)}</p>${btn('coleta', pid, 'Nova coleta', 'edit', true)}
    ${l.map(c => { const [sit, cls, motivo] = sitColeta(c), n = c.fotos.length
      return `<article class="card pq-coleta"><div class="pq-linha"><p class="pq-tit">${esc(nomeColeta(c))}</p><span class="selo ${cls}">${sit}</span></div>
        <p class="card-sub">${esc(PSQ_MATERIAL[c.material] || '')}, ${String(c.quantidade).replace('.', ',')} · ${psqDataHora(c.coletado_em)}${n ? ` · ${n} foto${n > 1 ? 's' : ''}` : ''}</p>${motivo ? `<p class="pq-erro">${esc(motivo)}</p>` : ''}
        ${c.conferida && !motivo ? '<p class="card-sub" style="margin:0">A SEMA já conferiu. Para mudar, fale com o gestor da UC.</p>' : ''}${!c.conferida && !possoMudar(p, c) ? `<p class="card-sub" style="margin:0">De ${esc(c.coletor)}. Só quem registrou, ou o responsável, pode mudar.</p>` : ''}
        <div class="btn-linha">${c.conferida || !possoMudar(p, c) ? '' : `<button type="button" class="btn" data-a="corrigir" data-p="${esc(pid)}" data-id="${esc(c.uuid)}" data-icon="edit">Corrigir</button>`}${descartavel(c) ? btn('descartar', (c.tirar || c.item).uuid, 'Descartar a mudança', 'x') : ''}</div></article>` }).join('') || '<p class="vazio">Nenhuma coleta registrada ainda.</p>'}</div>`)
}
function telaColetasAtualizar() { const e = $('col-lista'); if (e && !$('tela-det').hidden && App.usuario) telaColetas(e.dataset.p) }
// mudança recusada em algo que a SEMA já tem: desistir dela devolve a coleta como está lá
const descartavel = c => !!c.tirar || (c.item?.estado === 'erro' && c.na_sema && !c.item.dados_ok)
async function descartar(id, b) {
  if (b.dataset.certeza !== '1') { b.dataset.certeza = '1'; b.textContent = 'Toque de novo para descartar'; return }
  await tx('fila', 'readwrite', s => s.delete(id)); badge(); aviso('Mudança descartada.')
  $('tela-fila').hidden ? telaColetasAtualizar() : telaFila()
}
function filaAcoes(x) {
  if (x.estado === 'enviado' || !App.pacote?.minhas) return ''
  if (x.fn === 'pesq_coleta_retirar' && x.estado === 'erro') return `<div class="btn-linha pq-acoes">${btn('descartar', x.uuid, 'Descartar', 'x')}</div>`
  return x.fn === 'pesq_coleta_salvar' && minha(x.args.p.pesquisa_id) ? `<div class="btn-linha pq-acoes"><button type="button" class="btn" data-a="corrigir" data-p="${esc(x.args.p.pesquisa_id)}" data-id="${esc(x.args.p.uuid)}" data-icon="edit">Corrigir</button></div>` : ''
}

// ── Fotos ── guardadas como bytes (o iPhone perde o arquivo solto) e com o SHA-256 no nome: a mesma foto nunca entra duas vezes
async function guardarFoto(arquivo, pid, uid) {
  const b = typeof otimizarFoto === 'function' ? await otimizarFoto(arquivo, { formato: 'image/jpeg' }) : arquivo
  if (!['image/jpeg', 'image/png'].includes(b.type)) throw new Error('Não foi possível ler esta foto. Tire outra ou escolha uma em JPG.')
  const bytes = await b.arrayBuffer(), sha256 = await psqSha256(new Blob([bytes])), caminho = `${pid}/foto-coleta_${uid}_${sha256.slice(0, 16)}.${b.type === 'image/png' ? 'png' : 'jpg'}`
  try { await tx('fotos', 'readwrite', s => s.put({ caminho, tipo: b.type, bytes, em: Date.now() })) } catch (_) { throw new Error('Não coube no aparelho. Libere espaço e tente de novo.') }
  return { caminho, sha256, nova: true }
}
// '' = chegou · 'rede' = tenta na próxima · outro texto = motivo da recusa
async function enviarFoto(uid, f) {
  const g = await tx('fotos', 'readonly', s => s.get(f.caminho))
  if (g) {
    const { error: e } = await chama(() => db.storage.from(PSQ_BUCKET).upload(f.caminho, new Blob([g.bytes], { type: g.tipo }), { contentType: g.tipo }), 120000)
    if (e && !(String(e.statusCode) === '409' || /exist|duplicate/i.test(e.message))) return /row-level|mime|exceeded|too large/i.test(e.message) ? 'Uma foto não foi aceita pelo servidor. Corrija a coleta e remova essa foto.' : 'rede'
  }
  const { error } = await chama(() => db.rpc('pesq_coleta_foto', { p: { uuid: uid, caminho: f.caminho, sha256: f.sha256 } }), 30000)
  return error ? recusa(error) || 'rede' : ''
}
// ao abrir o app: rascunho esquecido e foto que não pertence a mais nada
async function faxinaFotos() {
  const usadas = new Set((await fila()).flatMap(x => x.estado === 'enviado' ? [] : (x.fotos || []).filter(f => !f.ok).map(f => f.caminho)))
  for (const k of await tx('config', 'readonly', s => s.getAllKeys())) if (String(k).startsWith('rasc:')) {
    const r = await cfg(k)
    if (!r || Date.now() - Date.parse(r.em) > PQ_RASC_DIAS * 864e5) await tx('config', 'readwrite', s => s.delete(k)); else r.fotos.forEach(f => usadas.add(f.caminho))
  }
  for (const k of await tx('fotos', 'readonly', s => s.getAllKeys())) if (!usadas.has(k)) await tx('fotos', 'readwrite', s => s.delete(k))
}
let _fotoUrls = []
async function desenharFotos(ul, fotos) {
  _fotoUrls.forEach(u => URL.revokeObjectURL(u)); _fotoUrls = []
  ul.innerHTML = fotos.map((f, i) => `<li><span class="pq-foto-q"><small>Foto ${i + 1}</small><img alt="Foto ${i + 1} da coleta" hidden></span><button type="button" class="btn" data-foto-tira="${i}" aria-label="Remover a foto ${i + 1}">Remover</button></li>`).join('')
  const la = []
  for (const [i, f] of fotos.entries()) {
    const img = ul.children[i].querySelector('img'), g = await tx('fotos', 'readonly', s => s.get(f.caminho))
    img.onload = () => { img.hidden = false }
    if (g) { const u = URL.createObjectURL(new Blob([g.bytes], { type: g.tipo })); _fotoUrls.push(u); img.src = u } else la.push([img, f.caminho])
  }
  if (!la.length || !navigator.onLine || !db?.storage) return     // sem internet fica só "Foto 1": o arquivo está na SEMA
  const { data } = await chama(() => db.storage.from(PSQ_BUCKET).createSignedUrls(la.map(x => x[1]), 3600), 20000)
  data?.forEach((x, i) => { if (x.signedUrl) la[i][0].src = x.signedUrl })
}

// ── Formulário: coleta nova ou correção ──
const paraCampoHora = v => { const d = new Date(v); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) }
async function telaColeta(pid, qual) {
  const p = minha(pid), antes = qual ? (await coletasDe(pid)).find(c => c.uuid === qual) : null
  if (qual && (!antes || antes.conferida || !possoMudar(p, antes))) return aviso(!antes ? 'Esta coleta não está mais na lista.' : antes.conferida ? 'A SEMA já conferiu esta coleta.' : 'Só quem registrou, ou o responsável, pode mudar.')
  const chave = `rasc:${App.usuario.id}:${qual || 'nova:' + pid}`, r = await cfg(chave), uid = antes?.uuid || r?.uuid || uuid()
  const v = { quantidade: 1, coletor: await cfg('coletor') || App.usuario.nome, ...antes, ...(antes ? { quando: paraCampoHora(antes.coletado_em) } : {}), ...r?.v }
  const c = (rot, x, d) => `<label class="pq-campo">${rot}${x}${d ? `<small>${d}</small>` : ''}</label>`, val = k => `name="${k}" value="${esc(v[k] ?? '')}"`
  let fotos = r?.fotos || (antes?.fotos || []).map(f => ({ ...f }))
  const volta = () => antes ? telaColetas(pid) : tela('tela-home')
  detalhe(antes ? 'Corrigir coleta' : 'Registrar coleta', `${r ? `<div class="faixa faixa-aviso pq-retoma"><p>Continuamos do que você já tinha preenchido em ${psqDataHora(r.em)}.</p><button type="button" class="btn" id="col-zera">${antes ? 'Descartar o que mudei' : 'Começar de novo'}</button></div>` : ''}
    ${antes && sitColeta(antes)[2] ? `<p class="faixa faixa-erro">${antes.conferida === false ? 'O que a SEMA apontou: ' : ''}${esc(sitColeta(antes)[2])}</p>` : ''}
    <form id="f-coleta" data-p="${esc(pid)}">
    ${c('Nome comum', `<input ${val('nome_comum')} autocomplete="off">`)}${c('Nome científico', `<input ${val('nome_cientifico')} autocomplete="off" autocapitalize="sentences">`, 'Preencha pelo menos um dos dois nomes.')}
    ${c('Grupo (táxon)', `<input ${val('taxon')} autocomplete="off" placeholder="Ex.: Characidae">`)}
    <div class="pq-dupla">${c('Material', `<select name="material">${Object.entries(PSQ_MATERIAL).map(([k, t]) => `<option value="${k}"${v.material === k ? ' selected' : ''}>${t}</option>`).join('')}</select>`)}${c('Quantidade', `<input ${val('quantidade')} type="number" inputmode="decimal" min="0" step="any">`)}</div>
    <div class="card" id="col-fotos-card"><h2>Fotos</h2><p class="pq-dica">Mostre o material coletado, sem pessoas. Até ${PQ_FOTOS_MAX} fotos.</p>
      <ul class="pq-fotos" id="col-fotos"></ul><p class="pq-dica" id="col-foto-av" role="status"></p>
      <div class="btn-linha"><button type="button" class="btn" data-foto="cam" data-icon="camera">Tirar foto</button><button type="button" class="btn" data-foto="gal" data-icon="image">Escolher do celular</button></div>
      <input type="file" accept="image/*" capture="environment" data-fonte="cam" hidden aria-label="Câmera"><input type="file" accept="image/*" multiple data-fonte="gal" hidden aria-label="Fotos do celular"></div>
    ${c('Quem coletou', `<input ${val('coletor')}>`)}${c('Número de tombamento (se já tiver)', `<input ${val('tombamento')} autocomplete="off">`)}
    ${antes ? c('Data e hora da coleta', `<input ${val('quando')} type="datetime-local">`) : ''}
    <label class="pq-marca"><input type="checkbox" name="ameacada"${v.ameacada ? ' checked' : ''}> Espécie ameaçada</label>
    <div class="card" style="margin-top:12px"><h2>Ponto da coleta</h2><p class="pq-dica" id="col-gps" role="status">${antes ? 'É o ponto que já estava guardado. Se estiver errado, digite o certo.' : 'Procurando a sua posição…'}</p>
      <div class="pq-dupla">${c('Latitude', `<input ${val('lat')} inputmode="text" autocomplete="off">`)}${c('Longitude', `<input ${val('lng')} inputmode="text" autocomplete="off">`)}</div></div>
    ${c('Observação', `<textarea name="observacao" rows="3">${esc(v.observacao || '')}</textarea>`)}<p class="pq-erro" role="alert" hidden></p>
    <button class="btn btn-prim btn-larg" type="submit" data-icon="check">${antes ? 'Guardar correção' : 'Guardar coleta'}</button></form>
    ${antes ? `<details class="pq-tirar"><summary>Excluir esta coleta</summary><p>${antes.na_sema ? 'Use se ela foi registrada por engano ou duas vezes. Ela sai da lista e da planilha.' : 'Ela ainda não foi enviada e some deste aparelho.'}</p>
      ${antes.na_sema ? c('Motivo', '<input id="col-motivo" autocomplete="off">') : ''}<p class="pq-erro" role="alert" hidden></p><button type="button" class="btn btn-perigo btn-larg" id="col-tirar">Excluir coleta</button></details>` : ''}`, volta)
  const f = $('f-coleta'), num = t => { const n = parseFloat(String(t).replace(',', '.')); return Number.isFinite(n) ? n : null }

  // Rascunho: abrir a câmera pode fazer o celular fechar o app no meio do preenchimento.
  // O ponto lido fica com ele: ao retomar em outro lugar, a posição nova não pode entrar no lugar da que valia.
  let mao = !!antes || !!r?.v.lat, precisao = r ? r.precisao : antes?.precisao, tr = null
  const rascunho = () => { clearTimeout(tr); if (f.isConnected) return gravaCfg(chave, { em: new Date().toISOString(), uuid: uid, v: { ...Object.fromEntries(new FormData(f)), ameacada: f.elements.ameacada.checked }, fotos, precisao: mao ? precisao : _fix?.precisao ?? null }) }
  if (r?.v.lat && !antes) $('col-gps').textContent = `Ponto lido em ${psqDataHora(r.em)}.`
  $('col-zera')?.addEventListener('click', async () => { clearTimeout(tr); await tx('config', 'readwrite', s => s.delete(chave)); telaColeta(pid, qual) })
  f.addEventListener('input', ev => { if (['lat', 'lng'].includes(ev.target.name)) { mao = true; precisao = null } clearTimeout(tr); tr = setTimeout(rascunho, 400) })
  if (!mao) iniciarGps(g => { if (!f.isConnected || mao) return
    if (!g) return $('col-gps').textContent = 'Sem posição do aparelho. Digite as coordenadas do seu GPS.'
    f.elements.lat.value = g.lat; f.elements.lng.value = g.lng; $('col-gps').textContent = `Precisão de ${g.precisao} m.${g.precisao > 50 ? ' Espere melhorar, se puder.' : ''}` })

  const verFotos = () => { f.querySelectorAll('[data-foto]').forEach(b => { b.disabled = fotos.length >= PQ_FOTOS_MAX }); return desenharFotos($('col-fotos'), fotos) }
  verFotos()
  f.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-foto],[data-foto-tira]'); if (!b) return
    if (b.dataset.foto) { f.querySelector(`[data-fonte="${b.dataset.foto}"]`).click(); return rascunho() }
    fotos = fotos.filter((_, i) => i !== +b.dataset.fotoTira); $('col-foto-av').textContent = ''; await rascunho(); verFotos()
  })
  let lendo = null
  f.addEventListener('change', ev => {
    const i = ev.target; if (!i.dataset.fonte) return
    const l = Array.from(i.files); i.value = ''                        // copiar antes de limpar: a lista do campo é viva
    lendo = (async () => {
      const av = $('col-foto-av'), cabe = PQ_FOTOS_MAX - fotos.length; let msg = l.length > cabe ? `Cabem ${PQ_FOTOS_MAX} fotos. Ficaram de fora ${l.length - cabe}.` : ''
      av.textContent = 'Guardando a foto…'
      for (const a of l.slice(0, cabe)) try { const n = await guardarFoto(a, pid, uid); if (fotos.some(x => x.caminho === n.caminho)) msg = 'Essa foto já está na coleta.'; else fotos = [...fotos, n] } catch (e) { msg = e.message }
      await rascunho(); if (f.isConnected) { av.textContent = msg; await verFotos() }
    })()
  })

  $('col-tirar')?.addEventListener('click', async ev => {
    const er = ev.target.parentElement.querySelector('.pq-erro'), motivo = $('col-motivo')?.value.trim()
    if (antes.na_sema && motivo.length < 5) { er.textContent = 'Escreva o motivo (pelo menos 5 letras).'; er.hidden = false; return }
    clearTimeout(tr); f.remove()
    if (antes.item && antes.item.estado !== 'enviado') await tx('fila', 'readwrite', s => s.delete(antes.item.uuid))
    if (antes.na_sema) await guardar('pesq_coleta_retirar', { p_id: uid, p_motivo: motivo }, 'Excluir coleta: ' + nomeColeta(antes))
    await tx('config', 'readwrite', s => s.delete(chave)); badge(); aviso('Coleta excluída.'); telaColetas(pid)
  })

  f.addEventListener('submit', async ev => {
    ev.preventDefault()
    const b = f.querySelector('[type=submit]'); if (b.disabled) return
    b.disabled = true; await lendo                                    // a foto que ainda está sendo guardada entra
    const x = Object.fromEntries(new FormData(f)), er = f.querySelector('.pq-erro'), lat = num(x.lat), lng = num(x.lng), q = num(x.quantidade)
    const quando = antes ? (x.quando === paraCampoHora(antes.coletado_em) ? antes.coletado_em : x.quando && new Date(x.quando).toISOString()) : r?.v.lat ? r.em : new Date().toISOString()
    const falta = !x.nome_comum.trim() && !x.nome_cientifico.trim() ? 'Informe o nome comum ou o científico.' : x.coletor.trim().length < 3 ? 'Informe quem coletou.' : !(q > 0) ? 'Confira a quantidade.' : lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180 ? 'Falta o ponto da coleta.' : !quando || Date.parse(quando) > Date.now() + 6e4 ? 'Confira a data e a hora da coleta.' : ''
    er.hidden = !falta; er.textContent = falta; if (falta) { b.disabled = false; return er.scrollIntoView({ block: 'center' }) }
    delete x.quando; clearTimeout(tr)
    const novas = fotos.filter(z => z.nova).map(({ caminho, sha256 }) => ({ caminho, sha256 })), tirar = (antes?.fotos || []).map(z => z.caminho).filter(k => !fotos.some(z => z.caminho === k))
    const args = { p: { ...x, uuid: uid, pesquisa_id: pid, ida_id: idaDe(p, quando)?.id || null, quantidade: q, lat, lng, precisao: (mao ? precisao : _fix?.precisao) ?? null, ameacada: f.elements.ameacada.checked, coletado_em: quando } }
    const titulo = nomeColeta({ nome_cientifico: x.nome_cientifico.trim(), nome_comum: x.nome_comum.trim() })
    try {
      if (!antes) { await gravaCfg('coletor', x.coletor.trim()); await guardar('pesq_coleta_salvar', args, 'Coleta: ' + titulo, { fotos: novas }) } else {
        Object.assign(args.p, { unidade: antes.unidade, correcao: uuid(), fotos_novas: novas.length, fotos_tirar: tirar })
        // ainda está no aparelho: a correção entra no próprio registro. Se ele saiu enquanto a tela estava aberta, vira outro envio
        const mesmo = antes.item && await mudaFila(antes.item.uuid, a => a.estado === 'enviado' ? null : { ...a, rev: (a.rev || 0) + 1, estado: 'pendente', dados_ok: false, erro: null, titulo: a.titulo.replace(/: .*/s, ': ' + titulo),
          args: { p: { ...args.p, fotos_tirar: [...new Set([...(a.args.p.fotos_tirar || []), ...tirar])] } }, fotos: [...(a.fotos || []).filter(z => z.ok && !tirar.includes(z.caminho)), ...novas.map(z => ({ ...z, ok: !!a.fotos?.find(y => y.caminho === z.caminho)?.ok }))] })
        if (mesmo) { badge(); enviar() } else await guardar('pesq_coleta_salvar', args, 'Correção: ' + titulo, { fotos: novas })
      }
    } catch (_) { er.textContent = 'Não coube no aparelho. Libere espaço e toque em guardar de novo.'; er.hidden = false; b.disabled = false; return }
    f.remove(); await tx('config', 'readwrite', s => s.delete(chave))
    aviso(antes ? 'Correção guardada.' : 'Coleta guardada.'); volta()
  })
}
