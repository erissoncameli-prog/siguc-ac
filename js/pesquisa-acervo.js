// ============================================================
// Acervo de estudos publicados (mesa): lista, confirmação do DEBIO, envio e conferência dos PDFs.
// Regra no banco (migrations 413, 417 e 420): PDF só vai ao site com motivo, confirmação do DEBIO e publicação ligada.
// Depende de js/pesquisa-regras.js e js/pesquisa-mesa.js (psmJanela, psmCampo, psmRpc, PSM_ACOES).
// ============================================================
const PSM_ACESSO = { aberto: 'Texto completo aberto', resumo: 'Só o resumo', restrito: 'Acesso restrito' }
// Os mesmos assuntos da página pública (PP_ASSUNTO) e da trava do banco (migration 428)
const PAC_ASSUNTO = { mamiferos: 'Mamíferos', aves: 'Aves', repteis: 'Anfíbios e répteis', insetos: 'Insetos', plantas: 'Palmeiras e outras plantas', bambu: 'Bambu', aguas: 'Lagos e rios', manejo: 'Manejo da floresta' }
const PAC_BUCKET = 'pesquisa-acervo', PAC_TAM = 50 * 1048576
const PAC_MOTIVO = { licenca: 'Tem licença aberta', sema: 'É documento da SEMA', autor: 'O autor autorizou', pendente: 'Ainda não tem autorização (só a equipe vê)' }
const PAC_LICENCA = { 'cc-by': 'CC BY', 'cc-by-sa': 'CC BY-SA', 'cc-by-nc': 'CC BY-NC', 'cc-by-nc-sa': 'CC BY-NC-SA', 'cc-by-nd': 'CC BY-ND', 'cc-by-nc-nd': 'CC BY-NC-ND', cc0: 'CC0', 'dominio-publico': 'Domínio público' }
const PAC_FILTRO = {
  '': ['Todos', () => true], falta: ['Falta confirmar', e => !PSM.conf.has(e.id)],
  tema: ['Sem assunto', e => !(e.assuntos || []).length],
  pdf: ['Com PDF', e => pacArq(e.id)], sem: ['Sem PDF', e => !pacArq(e.id)], pend: ['Com PDF, falta autorização', e => pacArq(e.id)?.motivo === 'pendente'],
  licenca: ['Licença aberta, sem PDF', e => PSM.sit.licencas?.[e.id] && !pacArq(e.id)], espera: ['PDF esperando confirmação', e => pacArq(e.id) && !pacArq(e.id).conferido_em && pacArq(e.id).motivo !== 'pendente'],
  contato: ['Autor: falta o contato', e => PSM.aut && pauPrecisa(e.id) && pauSit(e.id) === 'nao_pedido' && !pauAutor(e.id)], pedir: ['Autor: falta pedir', e => PSM.aut && pauPrecisa(e.id) && pauSit(e.id) === 'nao_pedido' && pauAutor(e.id)],
  aguarda: ['Autor: esperando resposta', e => ['pedido', 'cobrar'].includes(pauSit(e.id))], cobrar: ['Autor: mais de 30 dias sem resposta', e => pauSit(e.id) === 'cobrar'], autorizado: ['Autor: autorizou', e => pauSit(e.id) === 'autorizado'], recusado: ['Autor: recusou', e => pauSit(e.id) === 'recusado'],
}
const pacArq = id => PSM.sit.arquivos?.[id]
const pacEspera = id => pacArq(id) && !pacArq(id).conferido_em && pacArq(id).motivo !== 'pendente'
function pacSituacao(id) {
  const a = pacArq(id)
  if (!a) return PSM.sit.licencas?.[id] ? `Sem PDF. Licença aberta: ${PAC_LICENCA[PSM.sit.licencas[id]]}` : ''
  if (a.motivo === 'pendente') return 'PDF guardado, falta a autorização'
  return 'PDF ' + (a.publico ? 'no site' : !a.conferido_em || !PSM.conf.has(id) ? 'esperando o DEBIO confirmar' : 'confirmado, publicação desligada')
}

async function psmAcervo() {
  const [{ data, error }, posso] = await Promise.all([db.rpc('pesquisa_banco_publico'), db.rpc('pesq_acervo_situacao'), pauCarregar()])
  if (error || !data) return toast('Não foi possível carregar os estudos', 'error')
  PSM.acervo = data; const sit = PSM.sit = posso.data || {}, conf = PSM.conf = new Set(sit.confirmados || []), pub = sit.publicacao || {}
  const falta = (data.estudos || []).filter(e => !conf.has(e.id)).length, nPdf = Object.keys(sit.arquivos || {}).length
  const nome = id => (data.ucs || []).find(u => u.id === id)?.nome || ''
  document.getElementById('pac-lista')?.remove()
  const ov = psmJanela({ titulo: 'Estudos publicados', largo: true, corpo: `<p>${(data.estudos || []).length} estudos nas UCs estaduais. É o que o público vê em <a href="pesquisas-publicas.html" target="_blank" rel="noopener">Pesquisas nas UCs do Acre</a>.${sit.edita && falta ? ` <b>${falta} ${falta === 1 ? 'espera' : 'esperam'} a confirmação do DEBIO.</b>` : ''}</p>
    ${sit.edita ? `<div class="imd-docs pac-barra"><button type="button" class="btn btn-primary btn-sm" data-ps="pdf-enviar">${bico('upload')} Enviar PDFs</button><button type="button" class="btn btn-secondary btn-sm" data-ps="estudo-novo">${bico('plus')} Incluir estudo</button><button type="button" class="btn btn-secondary btn-sm" data-ps="autores">${bico('users')} Autorização dos autores</button><button type="button" class="btn btn-secondary btn-sm" data-ps="dwc">${bico('download')} Coletas para o SiBBr</button>${sit.confirma ? '<button type="button" class="btn btn-secondary btn-sm" data-ps="acervo-email">E-mail dos pedidos</button>' : ''}</div>
    <p class="pac-pub">${pub.ligado ? `<b>PDFs no site: ligado.</b> ${esc(pub.aval || '')}` : `<b>PDFs no site: desligado.</b> ${nPdf ? 'Podem ser enviados e conferidos, mas o público só os vê depois do aval do Jurídico.' : 'O público só os vê depois do aval do Jurídico.'}`}${sit.admin ? ` <button type="button" class="btn btn-xs btn-secondary" data-ps="pdf-publicar">${pub.ligado ? 'Desligar' : 'Ligar'}</button>` : ''}</p>` : ''}
    <div class="pac-filtros">${sit.edita ? `<select class="form-control" data-filtro aria-label="Mostrar">${Object.entries(PAC_FILTRO).map(([k, [r]]) => `<option value="${k}">${r}</option>`).join('')}</select>` : ''}<input class="form-control" type="search" data-busca placeholder="Buscar título, autor, UC ou ano" aria-label="Buscar estudo"></div><ul class="ps-docs" data-lista></ul>` })
  ov.id = 'pac-lista'
  ov.querySelector('.modal-footer').remove()
  const busca = ov.querySelector('[data-busca]'), filtro = ov.querySelector('[data-filtro]'), lista = ov.querySelector('[data-lista]')
  busca.value = PSM.pacBusca || ''; if (filtro) filtro.value = PSM.pacFiltro || ''
  const desenha = () => {
    PSM.pacBusca = busca.value; PSM.pacFiltro = filtro?.value || ''
    const b = psmNorm(busca.value), l = (data.estudos || []).filter(e => PAC_FILTRO[PSM.pacFiltro][1](e) && psmNorm([e.titulo, e.autores, e.ano, ...(e.ucs || []).map(nome)].join(' ')).includes(b))
    lista.innerHTML = l.slice(0, 60).map(e => `<li class="ps-doc">${pacArq(e.id)?.capa ? `<button type="button" class="pac-capa" data-pdf="${esc(e.id)}" aria-label="Ver o PDF de ${esc(e.titulo)}"><img data-capa="${esc(pacArq(e.id).capa)}" alt=""></button>` : ''}<div class="ps-doc-n">${esc(e.titulo)}<small>${esc(e.autores)}, ${e.ano || 's/d'} · ${esc((e.ucs || []).map(nome).join(', '))}</small>${sit.edita ? `<small>${esc(e.referencia || 'Sem referência')}</small><small>${e.link ? `<a href="${esc(e.link)}" target="_blank" rel="noopener noreferrer">${PSM_ACESSO[e.acesso] || 'Endereço sem situação'}</a>` : 'Sem endereço na internet'} · ${(e.assuntos || []).map(a => PAC_ASSUNTO[a]).filter(Boolean).join(', ') || 'Sem assunto'} · ${conf.has(e.id) ? 'Confirmado' : 'Falta o DEBIO confirmar'}</small>${pacSituacao(e.id) ? `<small>${pacSituacao(e.id)}</small>` : ''}${pauLinha(e.id)}` : ''}</div>
      ${sit.edita ? `<div class="pac-acoes">${pacArq(e.id) ? `<button type="button" class="btn btn-xs ${sit.confirma && pacEspera(e.id) ? 'btn-primary' : 'btn-secondary'}" data-pdf="${esc(e.id)}">${sit.confirma && pacEspera(e.id) ? 'Conferir PDF' : 'Ver PDF'}</button>` : ''}${sit.confirma && !conf.has(e.id) && !pacEspera(e.id) ? `<button type="button" class="btn btn-xs btn-primary" data-conf="${esc(e.id)}" title="A referência e o endereço estão certos">Confirmar</button>` : ''}<button type="button" class="btn btn-xs btn-secondary" data-ps-estudo="${esc(e.id)}">Editar</button>${PSM.aut && pauPrecisa(e.id) && !pauAutor(e.id) && pauSit(e.id) === 'nao_pedido' ? `<button type="button" class="btn btn-xs btn-secondary" data-pac-autor="${esc(e.id)}">Contato do autor</button>` : ''}</div>` : ''}</li>`).join('')
      + (l.length > 60 ? `<li class="ps-dica">Mostrando 60 de ${l.length}. Busque para achar os outros.</li>` : l.length ? '' : '<li class="ps-dica">Nenhum estudo com essa busca.</li>')
    pacCapas(lista)
  }
  PSM.pacDesenha = desenha
  busca.addEventListener('input', desenha); filtro?.addEventListener('change', desenha); desenha()
  lista.addEventListener('click', async ev => {
    const pdf = ev.target.closest('[data-pdf]'), b = ev.target.closest('[data-conf]')
    const aut = ev.target.closest('[data-pac-autor]'); if (aut) return pauEditar(null, aut.dataset.pacAutor)
    if (pdf) return pacConferir(pdf.dataset.pdf, pdf)
    if (!b) return
    const volta = btnEspera(b), er = await psmRpc('pesq_estudo_confirmar', { p_id: b.dataset.conf })
    volta(); if (er) return toast(er, 'error')
    conf.add(b.dataset.conf); desenha()
  })
}
// Relê só a situação (PDFs e autorizações) e redesenha a lista aberta, sem perder a busca.
async function pacAtualizar() {
  const [r] = await Promise.all([db.rpc('pesq_acervo_situacao'), pauCarregar()])
  if (r.data) { PSM.sit = r.data; PSM.conf.clear(); (r.data.confirmados || []).forEach(x => PSM.conf.add(x)) }
  if (document.getElementById('pac-lista')) PSM.pacDesenha()
}
function psmEstudo(id) {
  const e = (PSM.acervo.estudos || []).find(x => x.id === id) || {}
  const ov = psmJanela({ titulo: id ? 'Editar estudo' : 'Incluir estudo', ok: 'Salvar', corpo: psmCampo('titulo', 'Título', `<input @ value="${esc(e.titulo || '')}">`) + psmCampo('autores', 'Autores', `<input @ value="${esc(e.autores || '')}">`) + psmCampo('ano', 'Ano', `<input @ type="number" value="${e.ano || ''}">`) + psmArea('referencia', 'Onde foi publicado', 'Revista, congresso ou universidade, com volume, páginas e ano.', 2) + psmCampo('doi', 'DOI (se houver)', `<input @ value="${esc(e.doi || '')}" placeholder="10.1590/…">`) + psmCampo('link', 'Endereço na internet (se houver)', `<input @ type="url" value="${esc(e.link || '')}">`, 'Use a página da revista ou do repositório, nunca uma cópia sem autorização.')
    + `<fieldset class="ps-escolha ps-col"><legend>O que a pessoa encontra nesse endereço</legend>${Object.entries(PSM_ACESSO).map(([k, r]) => `<label><input type="radio" name="acesso" value="${k}"${e.acesso === k ? ' checked' : ''}> ${r}</label>`).join('')}</fieldset>`
    + `<fieldset class="ps-escolha"><legend>Assuntos (é por eles que o público escolhe, pode marcar mais de um)</legend>${Object.entries(PAC_ASSUNTO).map(([k, r]) => `<label><input type="checkbox" name="as_${k}"${(e.assuntos || []).includes(k) ? ' checked' : ''}> ${r}</label>`).join('')}</fieldset>`
    + `<fieldset class="ps-escolha ps-col"><legend>UCs</legend>${(PSM.acervo.ucs || []).map(u => `<label><input type="checkbox" name="uc_${esc(u.id)}"${(e.ucs || []).includes(u.id) ? ' checked' : ''}> ${esc(u.nome)}</label>`).join('')}</fieldset>${id ? '<fieldset class="ps-escolha"><legend>Consulta pública</legend><label><input type="checkbox" name="fora"> Tirar este estudo da lista</label></fieldset>' : ''}`,
    fn: async v => { const er = await psmRpc('pesq_estudo_salvar', { p: { id, titulo: v.titulo, autores: v.autores, ano: v.ano, link: v.link, referencia: v.referencia, doi: v.doi, acesso: v.link ? v.acesso || '' : '', ativo: !v.fora, assuntos: Object.keys(v).filter(k => k.startsWith('as_')).map(k => k.slice(3)), ucs: Object.keys(v).filter(k => k.startsWith('uc_')).map(k => k.slice(3)) } }); if (er) return er
      document.querySelectorAll('.modal-overlay').forEach(o => o.remove()); psmAcervo() } })
  ov.querySelector('[name=referencia]').value = e.referencia || ''
}

// Capas (primeira página) das linhas à vista: um pedido só, link de uma hora, guardado enquanto a tela estiver aberta.
const _pacCapa = new Map()
async function pacCapas(el) {
  const imgs = [...el.querySelectorAll('[data-capa]')], falta = [...new Set(imgs.map(i => i.dataset.capa))].filter(c => !_pacCapa.has(c))
  if (falta.length) { const { data } = await db.storage.from(PAC_BUCKET).createSignedUrls(falta, 3600); (data || []).forEach(x => x.signedUrl && _pacCapa.set(x.path, x.signedUrl)) }
  imgs.forEach(i => { const u = _pacCapa.get(i.dataset.capa); if (u) i.src = u; else i.parentElement.remove() })
}

// ── PDFs ────────────────────────────────────────────────────
let _pacPdfjs
const pacPdfjs = () => _pacPdfjs ||= import('/js/vendor/pdfjs/pdf.min.mjs').then(m => { m.GlobalWorkerOptions.workerSrc = '/js/vendor/pdfjs/pdf.worker.min.mjs'; return m }).catch(e => { _pacPdfjs = null; throw e })
// Texto das três primeiras páginas: é onde estão título, autores e licença. PDF escaneado devolve vazio.
async function pacTexto(arquivo) {
  const doc = await (await pacPdfjs()).getDocument({ data: await arquivo.arrayBuffer() }).promise
  let t = ''
  for (let i = 1; i <= Math.min(3, doc.numPages); i++) t += ' ' + (await (await doc.getPage(i)).getTextContent()).items.map(x => x.str + (x.hasEOL ? ' ' : '')).join('')
  doc.destroy?.()
  return t
}
// Imagem da primeira página, para a capa. Sem ela o envio segue: a capa nunca impede guardar o PDF.
async function pacFazerCapa(arquivo) {
  const doc = await (await pacPdfjs()).getDocument({ data: await arquivo.arrayBuffer() }).promise
  try {
    // ResearchGate e AgEcon põem uma folha padrão antes do estudo: a capa é a página seguinte
    const txt = (await (await doc.getPage(1)).getTextContent()).items.map(x => x.str).join(' '), folha = doc.numPages > 1 && /See discussions, stats|AgEcon Search/.test(txt)
    const pg = await doc.getPage(folha ? 2 : 1), v = pg.getViewport({ scale: 480 / pg.getViewport({ scale: 1 }).width }), c = document.createElement('canvas')
    c.width = v.width; c.height = v.height
    await pg.render({ canvasContext: c.getContext('2d'), viewport: v }).promise
    return await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.8))
  } finally { doc.destroy?.() }
}
// Campos do motivo, os mesmos no envio e quando a autorização chega depois.
const pacCamposMotivo = () => `<label>Por que pode ser publicado<select class="form-control" data-c="motivo"><option value="">Escolha</option>${Object.entries(PAC_MOTIVO).map(([k, r]) => `<option value="${k}">${r}</option>`).join('')}</select></label>
      <label data-so="licenca" hidden>Licença<select class="form-control" data-c="licenca"><option value="">Escolha</option>${Object.entries(PAC_LICENCA).map(([k, r]) => `<option value="${k}">${r}</option>`).join('')}</select></label>
      <label data-so="licenca" hidden>Página onde a licença está escrita<input class="form-control" type="url" data-c="prova" placeholder="https://"></label>
      <label data-so="autor" hidden>Autorização do autor (PDF ou foto)<input class="form-control" type="file" accept="application/pdf,image/jpeg,image/png" data-c="autorizacao"></label>`
const pacMostrarMotivo = el => el.querySelectorAll('[data-so]').forEach(l => { l.hidden = l.dataset.so !== el.querySelector('[data-c="motivo"]').value })
async function pacSubir(cam, f, tipo) { const { error } = await db.storage.from(PAC_BUCKET).upload(cam, f, { contentType: tipo }); if (error) throw new Error('O arquivo não subiu. Confira a internet e tente de novo.'); return cam }
const pacSubirAutorizacao = async (id, f) => pacSubir(`${id}/autorizacao-${await psqSha256(f)}-${Date.now()}.${{ 'application/pdf': 'pdf', 'image/png': 'png' }[f.type] || 'jpg'}`, f, f.type)
// Autorização que o autor já deu (tela Autorização dos autores): vale para o PDF que chegar depois, sem anexar de novo.
const pacGuardada = id => pauReg(id)?.situacao === 'autorizado' ? pauReg(id).arquivo || pacArq(id)?.autorizacao || '' : ''
// Confere o que foi preenchido (erro = frase para a pessoa) e, no caso do autor, sobe a autorização na hora de gravar.
function pacLerMotivo(el, est) {
  const v = k => el.querySelector(`[data-c="${k}"]`).value.trim(), aut = el.querySelector('[data-c="autorizacao"]').files[0]
  if (!v('motivo')) throw new Error('Diga por que este texto pode ser publicado.')
  if (v('motivo') === 'licenca' && (!v('licenca') || !/^https?:\/\//.test(v('prova')))) throw new Error('Escolha a licença e informe a página onde ela está escrita.')
  if (v('motivo') === 'autor' && !aut && !pacGuardada(est)) throw new Error('Anexe a autorização do autor.')
  return async id => ({ motivo: v('motivo'), licenca: v('licenca'), prova: v('prova'), autorizacao: v('motivo') !== 'autor' ? '' : aut ? await pacSubirAutorizacao(id, aut) : pacGuardada(id) })
}
// Qual estudo é este arquivo? Título inteiro no texto decide; senão, a maior parte das palavras, e só com folga para o segundo colocado
// (o acervo tem títulos quase iguais). Na dúvida devolve null: quem escolhe é a pessoa.
function pacSugerir(texto, nomeArquivo, estudos) {
  const lig = s => psmNorm(String(s || '').normalize('NFKD')) // desfaz a ligadura "fi" dos PDFs
  const so = s => lig(s).replace(/[^a-z0-9]/g, ''), pal = s => new Set(lig(s).split(/[^a-z0-9]+/).filter(w => w.length > 3))
  const junto = so(texto), tem = pal(texto), arq = pal(nomeArquivo.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '))
  const inteiro = estudos.filter(e => so(e.titulo).length > 20 && junto.includes(so(e.titulo))).sort((a, b) => b.titulo.length - a.titulo.length)
  if (inteiro.length === 1 || (inteiro.length > 1 && so(inteiro[0].titulo).includes(so(inteiro[1].titulo)) && so(inteiro[0].titulo) !== so(inteiro[1].titulo))) return { id: inteiro[0].id, certo: true }
  const nota = estudos.map(e => { const t = [...pal(e.titulo)]; return { id: e.id, n: t.length < 3 ? 0 : Math.max(t.filter(w => tem.has(w)).length / t.length, 0.95 * t.filter(w => arq.has(w)).length / t.length) } }).sort((a, b) => b.n - a.n)
  return nota[0]?.n >= 0.7 && nota[0].n - (nota[1]?.n || 0) >= 0.12 ? { id: nota[0].id, certo: false } : null
}
function pacAcharLicenca(texto) {
  const m = texto.match(/creativecommons\.org\/(?:licenses\/(by(?:-nc)?(?:-sa|-nd)?)|publicdomain\/(zero))/i) || texto.match(/\bCC[\s-]?(BY(?:-NC)?(?:-SA|-ND)?)\b/)
  const k = m && (m[2] ? 'cc0' : 'cc-' + m[1].toLowerCase())
  return PAC_LICENCA[k] ? k : null
}
function pacEnviar() {
  const est = (PSM.acervo.estudos || []).slice().sort((a, b) => a.titulo.localeCompare(b.titulo)), itens = []
  const ov = psmJanela({ titulo: 'Enviar PDFs', largo: true, ok: 'Enviar os prontos', corpo: `<p>Escolha os arquivos. O sistema lê cada um e sugere o estudo. Confira a sugestão e diga por que o texto pode ser publicado.</p>
    <p class="ps-dica">Estar aberto em outro site não basta: é preciso licença, ser documento da SEMA ou autorização do autor. Até 50 MB por arquivo. Nada vai ao público sem o DEBIO confirmar.</p>
    <label class="btn btn-secondary pac-escolher">${bico('upload')} Escolher PDFs<input type="file" accept="application/pdf,.pdf" multiple data-arqs></label><ul class="ps-docs" data-fila aria-live="polite"></ul>`, fn: enviar })
  const fila = ov.querySelector('[data-fila]')
  const opcoes = sel => '<option value="">Escolha o estudo</option>' + est.map(e => `<option value="${esc(e.id)}"${e.id === sel ? ' selected' : ''}>${esc(e.titulo.slice(0, 150))} (${e.ano || 's/d'})</option>`).join('')
  function linha(x) {
    const li = document.createElement('li'); li.className = 'pac-item'; x.li = li
    li.innerHTML = `<div class="pac-cab"><b>${esc(x.arq.name)}</b><small>${psqTam(x.arq.size)}</small><button type="button" class="btn btn-xs btn-secondary" data-tirar>Tirar</button></div><p class="ps-dica" data-aviso>Lendo o arquivo…</p>
      <div class="pac-campos" hidden><label>Estudo<select class="form-control" data-c="estudo"></select></label>
      ${pacCamposMotivo()}</div>`
    const c = k => li.querySelector(`[data-c="${k}"]`); x.c = c
    const mostra = () => pacMostrarMotivo(li)
    const doEstudo = () => { const e = est.find(y => y.id === c('estudo').value), lic = x.lic || PSM.sit.licencas?.[e?.id]
      if (e && lic && !x.mexeu) { c('motivo').value = 'licenca'; c('licenca').value = lic; c('prova').value = e.doi ? 'https://doi.org/' + e.doi : e.link || '' }
      else if (e && !x.mexeu && pacGuardada(e.id)) c('motivo').value = 'autor'
      const j = pacArq(e?.id); x.guard = e && pacGuardada(e.id) ? ' O autor já autorizou: a resposta está guardada, não precisa anexar.' : ''; x.troca = j ? ` Este estudo já tem um PDF (${esc(j.nome)}), que será trocado.` : ''; aviso(); mostra() }
    const aviso = () => { li.querySelector('[data-aviso]').innerHTML = (x.erro ? esc(x.erro) : x.sug ? (x.sug.certo ? 'O título do estudo está no arquivo.' : 'Sugestão pelo texto. Confira se é este mesmo.') : x.vazio ? 'O arquivo é imagem, sem texto para ler. Escolha o estudo.' : 'Não deu para saber qual é o estudo. Escolha.') + (x.guard || '') + (x.troca || '') }
    x.pronto = () => { c('estudo').innerHTML = opcoes(x.sug?.id); li.querySelector('.pac-campos').hidden = false; doEstudo() }
    c('estudo').addEventListener('change', () => { x.sug = null; x.mexeu = false; x.erro = 'Estudo escolhido por você.'; doEstudo() })
    c('motivo').addEventListener('change', () => { x.mexeu = true; mostra() })
    li.querySelector('[data-tirar]').addEventListener('click', () => { itens.splice(itens.indexOf(x), 1); li.remove() })
    fila.appendChild(li)
  }
  ov.querySelector('[data-arqs]').addEventListener('change', async ev => {
    const novos = [...ev.target.files].filter(a => !itens.some(x => x.arq.name === a.name && x.arq.size === a.size)).map(arq => ({ arq })); ev.target.value = ''
    novos.forEach(x => { itens.push(x); linha(x) })
    for (const x of novos) { // um por vez: PDF grande ocupa memória
      if (!itens.includes(x)) continue
      if (x.arq.size > PAC_TAM) { itens.splice(itens.indexOf(x), 1); x.li.querySelector('[data-aviso]').textContent = 'Passa de 50 MB. Reduza o arquivo e escolha de novo.'; continue }
      try { const t = await pacTexto(x.arq); x.vazio = t.replace(/\s/g, '').length < 60; x.sug = pacSugerir(t, x.arq.name, est); x.lic = pacAcharLicenca(t) } catch (_) { itens.splice(itens.indexOf(x), 1); x.li.querySelector('[data-aviso]').textContent = 'Não abriu como PDF. Confira o arquivo.'; continue }
      x.pronto()
    }
  })
  async function enviar() {
    const usados = new Set(); let ok = 0, falta = 0
    for (const x of [...itens]) {
      const v = k => x.c(k).value.trim(), dizer = t => { x.li.querySelector('[data-aviso]').innerHTML = `<b class="ps-mal">${esc(t)}</b>`; falta++ }
      if (!v('estudo')) { dizer('Escolha o estudo.'); continue }
      if (usados.has(v('estudo'))) { dizer('Outro arquivo desta lista já vai para o mesmo estudo.'); continue }
      let motivo; try { motivo = pacLerMotivo(x.li, v('estudo')) } catch (e) { dizer(e.message); continue }
      x.li.querySelector('[data-aviso]').textContent = 'Enviando…'
      try {
        const id = v('estudo'), agora = Date.now(), sha = await psqSha256(x.arq)
        const caminho = await pacSubir(`${id}/${sha}-${agora}.pdf`, x.arq, 'application/pdf')
        const capa = await pacFazerCapa(x.arq).then(b => pacSubir(`${id}/capa-${sha}-${agora}.jpg`, b, 'image/jpeg')).catch(() => '')
        const er = await psmRpc('pesq_arquivo_registrar', { p: { estudo_id: id, caminho, nome: x.arq.name, sha256: sha, capa, ...await motivo(id) } })
        if (er) { dizer(er); continue }
        usados.add(id); ok++; itens.splice(itens.indexOf(x), 1); x.li.remove()
      } catch (e) { dizer(e.message) }
    }
    if (ok) toast(`${ok} ${ok === 1 ? 'PDF enviado' : 'PDFs enviados'}. Só vai ao site depois que o DEBIO confirmar.`, 'success')
    if (falta) return ok ? `${ok} enviado(s). Resolva o que falta nos outros.` : 'Resolva o que está marcado em cada arquivo.'
    if (!ok) return 'Escolha pelo menos um PDF.'
    psmAcervo()
  }
}
// Baixa o arquivo guardado, confere a impressão digital e só libera a confirmação depois de abrir.
async function pacConferir(id, botao) {
  const a = pacArq(id), e = PSM.acervo.estudos.find(x => x.id === id), sit = PSM.sit
  const volta = btnEspera(botao), st = db.storage.from(PAC_BUCKET)
  const [r, au] = await Promise.all([st.download(a.caminho), a.autorizacao ? st.download(a.autorizacao) : {}])
  if (r.error || !r.data) { volta(); return toast('Não foi possível abrir o PDF', 'error') }
  const sha = await psqSha256(r.data), igual = sha === a.sha256, url = URL.createObjectURL(r.data), pend = a.motivo === 'pendente', pode = sit.confirma && igual && !pend && (!a.conferido_em || !PSM.conf.has(id)); volta()
  const ov = psmJanela({ titulo: 'PDF do estudo', largo: true, ok: pode ? 'Confirmar' : '', corpo: `<p><b>${esc(e.titulo)}</b><br>${esc(e.autores)}, ${e.ano || 's/d'}<br>${esc(e.referencia || 'Sem referência')}</p>
    <p>${pacSituacao(id)}. Enviado por ${esc(a.enviado_por || '')} em ${psqDataHora(a.enviado_em)}.${a.conferido_por ? ` Confirmado por ${esc(a.conferido_por)}.` : ''}</p>
    <p>${pend ? 'Ainda não há licença nem autorização para publicar. Só a equipe do DEUC e do DEBIO vê este arquivo.' : PAC_MOTIVO[a.motivo]}${a.licenca ? `: <b>${PAC_LICENCA[a.licenca]}</b>. <a href="${esc(a.prova)}" target="_blank" rel="noopener noreferrer">Ver onde a licença está escrita</a>` : ''}</p>
    <div class="imd-docs"><a class="btn btn-secondary" href="${url}" target="_blank" rel="noopener" data-abrir>${bico('eye')} Abrir o PDF (${psqTam(a.tamanho)})</a>${au.data ? `<a class="btn btn-secondary" href="${URL.createObjectURL(au.data)}" target="_blank" rel="noopener">${bico('eye')} Abrir a autorização</a>` : ''}<button type="button" class="btn ${pend ? 'btn-primary' : 'btn-secondary'}" data-motivo>${pend ? 'Registrar autorização' : 'Mudar o motivo'}</button><button type="button" class="btn btn-secondary" data-retirar>Retirar este PDF</button></div>
    ${a.autorizacao && !au.data ? '<p class="ps-mal">A autorização não abriu. Não confirme sem ler.</p>' : ''}${igual ? '' : '<p class="ps-mal">O arquivo guardado é diferente do que foi enviado. Não confirme e avise o administrador.</p>'}
    ${pode ? `<fieldset class="ps-escolha ps-col" data-aval disabled><legend>Abra o PDF antes de confirmar</legend><label><input type="checkbox" name="a"> É este estudo, e a referência está certa</label><label><input type="checkbox" name="b"> O motivo da publicação está comprovado</label><label><input type="checkbox" name="c"> Não há CPF, endereço ou ponto exato de espécie ameaçada</label></fieldset>` : ''}`,
    fn: async v => { if (!v.a || !v.b || !v.c) return 'Abra o PDF e marque os três itens.'; const er = await psmRpc('pesq_arquivo_confirmar', { p_id: a.id, p_sha256: sha }); if (er) return er; psmAcervo() } })
  ov.querySelector('[data-abrir]').addEventListener('click', () => { const f = ov.querySelector('[data-aval]'); if (f) { f.disabled = false; f.querySelector('legend').textContent = 'Confirme' } })
  ov.querySelector('[data-motivo]').addEventListener('click', () => {
    const m = psmJanela({ titulo: 'Por que pode ser publicado', ok: 'Salvar', corpo: `<p>${esc(e.titulo)}</p><p class="ps-dica">Depois de salvar, o DEBIO precisa conferir e confirmar.</p><div class="pac-campos pac-um">${pacCamposMotivo()}</div>`,
      fn: async () => { try { const p = await pacLerMotivo(m, id)(id), er = await psmRpc('pesq_arquivo_motivo', { p_id: a.id, p }); if (er) return er } catch (x) { return x.message } ov.remove(); psmAcervo() } })
    m.querySelector('[data-c="motivo"]').addEventListener('change', () => pacMostrarMotivo(m))
  })
  ov.querySelector('[data-retirar]').addEventListener('click', () => psmJanela({ titulo: 'Retirar o PDF', ok: 'Retirar', perigo: true, corpo: `<p>O PDF sai do site na hora. O estudo continua na lista. O arquivo fica guardado, sem acesso do público.</p>${psmArea('t', 'Motivo', '', 2)}`,
    fn: async v => { const er = await psmRpc('pesq_arquivo_retirar', { p_id: a.id, p_motivo: v.t }); if (er) return er; ov.remove(); psmAcervo() } }))
}
Object.assign(PSM_ACOES, {
  'estudo-novo': () => psmEstudo(null),
  'pdf-enviar': pacEnviar,
  'pdf-publicar': () => { const lig = PSM.sit.publicacao?.ligado; psmJanela({ titulo: lig ? 'Desligar os PDFs do site' : 'Ligar os PDFs no site', ok: lig ? 'Desligar' : 'Ligar', perigo: lig, corpo: `<p>${lig ? 'Todos os PDFs saem do site na hora. As referências e os links continuam.' : 'O público passa a ler e baixar os PDFs que o DEBIO confirmou. Só ligue com o aval do Jurídico.'}</p>${psmArea('t', lig ? 'Motivo' : 'Parecer do Jurídico (número e data)', '', 2)}`,
    fn: async v => { const er = await psmRpc('pesq_acervo_publicar', { p_ligar: !lig, p_aval: v.t }); if (er) return er; psmAcervo() } }) },
  'acervo-email': () => psmJanela({ titulo: 'E-mail dos pedidos', ok: 'Salvar', corpo: '<p>Quando o texto não está aberto, a consulta pública oferece "Pedir à SEMA/AC" com este e-mail. Vazio, manda pedir ao autor.</p>' + psmCampo('e', 'E-mail da equipe', `<input @ type="email" value="${esc(PSM.acervo.email || '')}">`, 'Este e-mail aparece para qualquer pessoa. Use o do setor, não o seu.'),
    fn: async v => { const er = await psmRpc('pesq_acervo_email', { p_email: v.e }); if (er) return er; PSM.acervo.email = v.e } }),
})
