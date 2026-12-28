// Diagnóstico Socioeconômico, mesa: as versões do questionário (as perguntas) e a janela de escrever. Prefixo soc.
// Versão publicada não muda mais: corrigir é publicar outra. A conferência é a do banco (fn_socio_validar_estrutura), a mesma que barra a publicação.

const SOC_VERSAO = { rascunho: ['Rascunho', 'alerta'], publicado: ['Publicada', 'feito'], arquivado: ['Arquivada', 'neutro'] }
const SOC_AVISO_MIN = 20

function socVersoesSec(c) {
  const g = c.pode_gerir, l = socVersoes(c.id), rasc = socRascunho(c.id)
  const bt = (o, r, v) => cadBtn('versao', r, ` data-o="${o}" data-p="${esc(v.id)}" aria-label="${esc(`${r} a versão ${v.versao}`)}"`)
  return imtSec('Versões', cadLinhas(l.map(v => {
    const [rot, cor] = SOC_VERSAO[v.status] || [v.status, 'neutro'], meu = g && v.status === 'rascunho'
    return [`Versão ${esc(v.versao)} <span class="imt-${cor}">${esc(rot)}</span>`, esc(v.publicado_em ? `Publicada em ${imtDataHora(v.publicado_em)}` : `Mudada em ${imtDataHora(v.atualizado_em)}`),
      `<span class="soc-bts">${meu ? bt('escrever', 'Continuar', v) + bt('publicar', 'Publicar', v) : bt('ver', 'Ver', v)}${g && v.status === 'publicado' ? bt('arquivar', 'Arquivar', v) : ''}</span>`]
  }), g ? 'Nenhuma versão ainda.' : 'Nenhuma versão publicada ainda.') + (g && !rasc && l.length ? `<div class="imt-docs">${cadBtn('versao', 'Nova versão', ' data-o="nova"')}</div><p class="imt-nota">Versão publicada não muda: cada ficha fica presa à que foi aplicada.</p>` : ''))
}

async function socVersaoAcao(c, o, v, botao) {
  if (o === 'ver') socVer(c, v)
  else if (o === 'escrever') socEditor(c, v)
  else if (o === 'nova') socEditor(c, null, socPublicada(c.id) || socVersoes(c.id)[0])
  else if (o === 'publicar') socPublicar(c, v, botao)
  else if (o === 'arquivar') {
    if (!(await sigucConfirmar({ titulo: `Arquivar a versão ${v.versao}?`, texto: 'Ela não serve mais para campanha nova e não volta a ser publicada. As fichas feitas com ela continuam valendo.', ok: 'Arquivar', perigo: true }))) return
    if (await imtGravar(botao, () => socRpc('socio_arquivar_versao', { p_questionario_id: v.id }), 'Versão arquivada.')) socCarregar(c.id)
  }
}
async function socPublicar(c, v, botao, antes) {
  if (!(await sigucConfirmar({ titulo: `Publicar a versão ${v.versao}?`, texto: 'Depois de publicada, ela não muda mais. Para corrigir, publique outra versão.', ok: 'Publicar' }))) return false
  const certo = await imtGravar(botao, () => socRpc('socio_publicar_versao', { p_questionario_id: v.id }), `Versão ${v.versao} publicada.`)
  if (certo) { if (antes) antes(); socCarregar(c.id) }
  return certo
}
// As perguntas só são lidas quando alguém abre a versão: um questionário grande pesa
async function socLerVersao(id) {
  const { data, error } = await db.from('socio_questionarios').select('id,versao,status,estrutura,aviso_entrevistado,hash_sha256,publicado_em,atualizado_em').eq('id', id).maybeSingle()
  if (error || !data) { toast('As perguntas não carregaram. Confira a internet e tente de novo.', 'error'); return null }
  return data
}
const socPreviaDe = (c, est, aviso) => SocioPrevia.previaHTML(est, { aviso, unidadeAnalise: c.unidade_analise })

// ── Ver ─────────────────────────────────────────────────────────────
async function socVer(c, linha) {
  const v = await socLerVersao(linha.id)
  if (!v) return
  const n = SocioPrevia.contar(v.estrutura), nova = c.pode_gerir && !socRascunho(c.id)
  const j = imtJanela(`${c.codigo}, versão ${v.versao}`, `<p class="imt-nota imt-nota-1">${imtQtd(n.perguntas, 'pergunta', 'perguntas')}${n.temLista ? ' e uma lista' : ''}, como o entrevistador vê no app.</p>${socPreviaDe(c, v.estrutura, v.aviso_entrevistado)}
    <details class="soc-tecnico"><summary>Parte técnica</summary><p class="imt-nota">Prova de que o texto não mudou (SHA-256):</p><p class="imt-cod">${esc(v.hash_sha256)}</p><pre class="soc-json">${esc(JSON.stringify(v.estrutura, null, 2))}</pre></details>`, 'Nova versão a partir desta', 760, { soConsulta: true })
  j.el.querySelector('.modal-footer [data-fechar]').textContent = 'Fechar'
  j.ok.hidden = !nova
  j.ok.addEventListener('click', () => { j.fechar(); socEditor(c, null, linha) })
}

// ── Escrever ────────────────────────────────────────────────────────
// `linha`: o rascunho que já existe; `base`: a versão de onde a nova parte. Sem nenhum dos dois, abre o modelo.
async function socEditor(c, linha, base) {
  let v = null, de = null
  if (linha && !(v = await socLerVersao(linha.id))) return
  if (base && !(de = await socLerVersao(base.id))) return
  const inicio = v || de || { estrutura: SocioPrevia.modelo(), aviso_entrevistado: '' }
  const j = imtJanela(v ? `${c.codigo}, versão ${v.versao} (rascunho)` : `${c.codigo}, nova versão${de ? ` a partir da ${de.versao}` : ''}`, `<div class="soc-editor">
    <div>${imtRot('ed-aviso', 'Aviso lido ao entrevistado')}<textarea class="form-control" id="ed-aviso" rows="4" aria-describedby="ed-aviso-dica">${esc(inicio.aviso_entrevistado || '')}</textarea>
      <p class="imt-nota" id="ed-aviso-dica">Quem pergunta, para quê, que a pessoa pode recusar e o que fica guardado.</p>
      ${imtRot('ed-json', 'Perguntas (texto em JSON)')}<textarea class="form-control soc-json" id="ed-json" spellcheck="false" rows="18">${esc(JSON.stringify(inicio.estrutura, null, 2))}</textarea>
      <div class="imt-docs"><button type="button" class="btn btn-sm btn-secondary" id="ed-arrumar">Arrumar o texto</button><button type="button" class="btn btn-sm btn-secondary" id="ed-modelo">Trocar pelo modelo</button></div></div>
    <div><h5 class="cad-sec">Conferência</h5><div id="ed-erros" role="status"></div><h5 class="cad-sec">Como o entrevistador vai ver</h5><div class="soc-previa" id="ed-previa" tabindex="0" role="region" aria-label="Como o entrevistador vai ver"></div></div></div>`, 'Salvar o rascunho', 1180)
  const $ = id => j.el.querySelector('#ed-' + id), caixa = $('json'), aviso = $('aviso')
  const pub = document.createElement('button')
  Object.assign(pub, { type: 'button', className: 'btn btn-secondary', id: 'ed-publicar', textContent: 'Publicar', hidden: true })
  j.ok.before(pub)
  j.el.querySelector('.modal-footer [data-fechar]').textContent = 'Fechar'
  let vez = 0, espera, mudou = !v, limpo = false
  const ler = () => { try { return JSON.parse(caixa.value) } catch (_) { return null } }
  // Publicar só aparece com tudo salvo e sem pendência
  const botoes = () => { pub.hidden = !v || mudou || !limpo }
  async function conferir() {
    const minha = ++vez, est = ler()
    limpo = false; botoes()
    if (!est) { $('erros').innerHTML = '<p class="imt-erro imt-nota-1">O texto não está no formato JSON. Confira vírgulas, aspas e chaves.</p>'; return }
    $('previa').innerHTML = socPreviaDe(c, est, aviso.value.trim())
    const { data, error } = await socRpc('fn_socio_validar_estrutura', { p: est })
    if (minha !== vez || !j.el.isConnected) return   // resposta de uma digitação antiga
    if (error) { $('erros').innerHTML = `<p class="imt-erro imt-nota-1">Não deu para conferir agora. ${esc(error.message)}</p>`; return }
    const l = [...(aviso.value.trim().length < SOC_AVISO_MIN ? [`Aviso ao entrevistado: escreva pelo menos ${SOC_AVISO_MIN} letras`] : []), ...(data || [])]
    limpo = !l.length
    $('erros').innerHTML = l.length ? `<p class="imt-alerta imt-nota-1">${imtQtd(l.length, 'ponto a resolver', 'pontos a resolver')} antes de publicar:</p><ul class="soc-pend">${l.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : `<p class="imt-feito imt-nota-1">Sem pendência. ${mudou ? 'Salve para poder publicar.' : 'Já pode publicar.'}</p>`
    botoes()
  }
  j.el.addEventListener('input', () => { mudou = true; clearTimeout(espera); espera = setTimeout(conferir, 450); botoes() })
  const trocar = texto => { caixa.value = texto; caixa.dispatchEvent(new Event('input', { bubbles: true })) }
  $('arrumar').addEventListener('click', () => { const est = ler(); if (est) trocar(JSON.stringify(est, null, 2)); else toast('O texto tem erro de escrita. Corrija antes de arrumar.', 'warning') })
  $('modelo').addEventListener('click', async () => { if (await sigucConfirmar({ titulo: 'Trocar pelo modelo?', texto: 'As perguntas que estão na tela são substituídas pelo exemplo.', ok: 'Trocar', perigo: true })) trocar(JSON.stringify(SocioPrevia.modelo(), null, 2)) })
  pub.addEventListener('click', () => socPublicar(c, v, pub, j.fechar))
  j.ok.addEventListener('click', async () => {
    const est = ler()
    if (!est) { toast('O texto das perguntas tem erro de escrita. Corrija antes de salvar.', 'warning'); caixa.focus(); return }
    if (aviso.value.trim().length < SOC_AVISO_MIN) { toast(`Escreva o aviso ao entrevistado, com pelo menos ${SOC_AVISO_MIN} letras.`, 'warning'); aviso.focus(); return }
    const texto = caixa.value + aviso.value
    if (!(await imtGravar(j.ok, async () => {
      // duas pessoas no mesmo rascunho: a segunda apagaria a primeira sem saber
      if (v) {
        const { data } = await db.from('socio_questionarios').select('status,atualizado_em').eq('id', v.id).maybeSingle()
        if (data && data.status === 'rascunho' && data.atualizado_em !== v.atualizado_em && !(await sigucConfirmar({ titulo: 'Outra pessoa mudou este rascunho', texto: `Foi salvo em ${imtDataHora(data.atualizado_em)}, depois que você abriu. Salvar agora apaga o que ela escreveu.`, ok: 'Salvar por cima', cancelar: 'Voltar', perigo: true }))) return { desistiu: true }
      }
      const { data, error } = await socRpc('socio_salvar_versao', { p_instrumento: c.id, p_estrutura: est, p_aviso: aviso.value.trim(), p_questionario_id: v ? v.id : null })
      if (error) return { error }
      const { data: d2 } = await db.from('socio_questionarios').select('atualizado_em').eq('id', data.id).maybeSingle()
      v = { ...v, id: data.id, versao: data.versao, atualizado_em: d2 ? d2.atualizado_em : null }
      return {}
    }, 'Rascunho salvo.'))) return
    j.el.querySelector('.modal-title').textContent = `${c.codigo}, versão ${v.versao} (rascunho)`
    if (texto === caixa.value + aviso.value) { mudou = false; j.salvo() }
    conferir()
    socCarregar(c.id)
  })
  conferir()
}
