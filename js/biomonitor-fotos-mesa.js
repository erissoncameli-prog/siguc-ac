// ── Biomonitor · Pôr, corrigir e excluir as fotos da temporada (prefixo bfm, migration 446) ──
// A foto da câmera da equipe não é de um ninho: é da temporada. Entra por aqui, com etapa, data, lugar e legenda, e sai nos mesmos
// relatórios das fotos do app (js/biomonitor-fotos.js). Só quem edita o módulo; quem decide é o banco (bio_fotos_mesa_salvar).
// Usa a janela de js/lista-detalhe.js e a redução de js/foto-otimizar.js.
let _bfm = null

// `temporada()` → { id, nome }; `depois()` roda quando as fotos mudam.
function bioFotosMesaIniciar(op) { _bfm = op }
const bioFotosMesaPode = () => !!_bfm && !['sem_acesso', 'visualizar'].includes((appState.permissoes || {}).biomonitor)

const _bfmCampos = (x, i) => `<div class="bfm-foto" data-i="${i}">
    <div class="bfm-img"><img ${x.previa ? `src="${x.previa}"` : fotoAttr(x.url)} alt="Foto ${i + 1}">
      <button type="button" class="btn btn-sm btn-secondary" data-bfm-tirar="${i}">${x.id ? 'Excluir' : 'Tirar'}</button></div>
    <div class="bfm-campos">
      <div class="bfm-dois"><div>${imtRot(`bfm-e${i}`, 'Etapa')}<select class="form-control" id="bfm-e${i}" data-c="etapa">${
        Object.entries(BFO_ETAPA).map(([k, r]) => `<option value="${k}"${k === x.etapa ? ' selected' : ''}>${r}</option>`).join('')}</select></div>
      <div>${imtRot(`bfm-d${i}`, 'Data', true)}<input class="form-control" type="date" id="bfm-d${i}" data-c="data" value="${esc(x.data)}"></div></div>
      ${imtRot(`bfm-l${i}`, 'Lugar', true)}<input class="form-control" id="bfm-l${i}" data-c="lugar" maxlength="120" value="${esc(x.lugar)}">
      ${imtRot(`bfm-t${i}`, 'Legenda', true)}<input class="form-control" id="bfm-t${i}" data-c="legenda" maxlength="200" value="${esc(x.legenda)}">
    </div></div>`

async function bioFotosMesaAbrir() {
  const t = _bfm.temporada()
  if (!t) { toast('Escolha uma temporada no filtro antes de pôr as fotos.', 'warning'); return }
  const r = await bioFotosBuscar(db, { p_temporada_id: t.id })
  if (!r) { toast('Não foi possível ler as fotos desta temporada. Tente de novo.', 'error'); return }
  const lista = r.fotos.filter(f => f.mesa).map(f => ({ id: f.mesa, url: f.url, etapa: f.etapa, data: f.data || '', lugar: f.lugar || '', legenda: f.legenda || '' }))
  const como = x => JSON.stringify([x.etapa, x.data, x.lugar.trim(), x.legenda.trim()]), antes = new Map(lista.map(x => [x.id, como(x)])), excluir = []
  const j = imtJanela(`Fotos: ${t.nome}`, `<p class="imt-nota imt-nota-1">Fotos da equipe que não são de um ninho. Aparecem no Painel, no Detalhado e no Relatório Científico, menos quando o filtro é de uma UC, praia ou localização. Não escreva o nome de quem aparece.</p>
    <div id="bfm-lista"></div>
    <label class="btn btn-secondary bfm-por">${bico('image')} Escolher fotos<input type="file" id="bfm-arq" accept="image/*" multiple></label>
    <p class="imt-nota">A foto nova repete a etapa, a data e o lugar da anterior: confira. Sem saber o dia, deixe a data vazia.</p>`, 'Salvar', 720)
  const onde = j.el.querySelector('#bfm-lista'), mudou = () => j.el.dispatchEvent(new Event('input'))
  const desenhar = () => { onde.innerHTML = lista.map(_bfmCampos).join('') || '<p class="imt-nota">Nenhuma foto posta pela equipe nesta temporada.</p>'; assinarFotos(onde) }
  desenhar()

  onde.addEventListener('input', ev => { const c = ev.target.dataset.c; if (c) lista[+ev.target.closest('.bfm-foto').dataset.i][c] = ev.target.value })
  onde.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-bfm-tirar]')
    if (!b) return
    const x = lista[+b.dataset.bfmTirar]
    if (x.id && !await sigucConfirmar({ titulo: 'Excluir esta foto?', texto: 'Quando você salvar, ela sai de todos os relatórios, para todo mundo, e o arquivo é apagado.', ok: 'Excluir', perigo: true })) return
    if (x.id) excluir.push(x.id); else URL.revokeObjectURL(x.previa)
    lista.splice(lista.indexOf(x), 1)
    mudou(); desenhar()
    j.el.querySelector('#bfm-arq').focus()
  })
  j.el.querySelector('#bfm-arq').addEventListener('change', ev => {
    // A foto nova repete a etapa, a data e o lugar da anterior: quase sempre são do mesmo dia
    for (const f of [...ev.target.files]) { const u = lista[lista.length - 1]; lista.push({ f, previa: URL.createObjectURL(f), etapa: u?.etapa || 'soltura', data: u?.data || '', lugar: u?.lugar || '', legenda: '' }) }
    ev.target.value = ''
    desenhar()
    const novo = onde.querySelector('.bfm-foto:last-child')
    if (novo) novo.scrollIntoView({ block: 'nearest' })
  })

  j.ok.addEventListener('click', async () => {
    const mudadas = lista.filter(x => !x.id || antes.get(x.id) !== como(x))
    if (!mudadas.length && !excluir.length) { j.fechar(); return }
    const bucket = db.storage.from('biomonitor-fotos')
    if (!await imtGravar(j.ok, async () => {
      const enviados = [], fotos = []
      const gravar = async () => {
        for (const x of mudadas) {
          const p = { etapa: x.etapa, data: x.data, lugar: x.lugar, legenda: x.legenda }
          if (x.id) { fotos.push({ id: x.id, ...p }); continue }
          const f = await otimizarFoto(x.f)
          if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return { message: `este navegador não abre o formato de "${x.f.name}". Use JPG ou PNG.` }
          const caminho = `temporada/${crypto.randomUUID()}.${fotoExtDoTipo(f)}`, { error } = await bucket.upload(caminho, f, { contentType: f.type })
          if (error) return error
          enviados.push(caminho); fotos.push({ caminho, ...p })
        }
        const { data, error } = await db.rpc('bio_fotos_mesa_salvar', { p_temporada_id: t.id, p_fotos: fotos, p_excluir: excluir })
        if (!error && data.excluidos.length) await bucket.remove(data.excluidos)
        return error
      }
      let error
      try { error = await gravar() } catch (e) { error = e }
      if (error && enviados.length) await bucket.remove(enviados).catch(() => {})   // não deixar arquivo solto: na próxima tentativa vai de novo
      return { error }
    }, 'Fotos salvas.')) return
    j.fechar()
    _bfm.depois()
  })
}

document.addEventListener('click', ev => { if (ev.target.closest && ev.target.closest('[data-bfm-abrir]')) bioFotosMesaAbrir() })
