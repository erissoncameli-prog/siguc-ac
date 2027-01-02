// Organograma: setores, quem chefia, quem trabalha e o que cada setor faz. Prefixo org. Tudo vem de organograma_dados() (migration 465).
// Três jeitos de ver a mesma estrutura: Explorar (um setor por vez), Ver tudo (o desenho inteiro) e Pessoas.
// A tela só desenha: quem lê rascunho e quem aprova é o banco que diz (setor.aprova, setor.rascunho).

// ── Regras puras ────────────────────────────────────────────────────
const ORG_TIPO = { secretaria: 'Secretaria', gabinete: 'Gabinete', diretoria: 'Diretoria', centro: 'Centro integrado', departamento: 'Departamento', coordenacao: 'Coordenadoria', assessoria: 'Assessoria ou controle', divisao: 'Divisão', setorial: 'Setorial', setor: 'Setor', nucleo: 'Núcleo', colegiado: 'Colegiado ou fundo' }
const ORG_CARGO = { secretaria: 'Secretário(a)', gabinete: 'Secretário(a) Adjunto(a)', diretoria: 'Diretor(a)', centro: 'Coordenador(a)', coordenacao: 'Coordenador(a)', nucleo: 'Gestor(a)', colegiado: 'Responsável' }
const orgCargo = s => ORG_CARGO[s.tipo] || 'Chefe'
const orgIniciais = n => { const p = String(n || '').trim().split(/\s+/).filter(x => x.length > 2 || /^[A-ZÀ-Ú]/.test(x)); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase() }

// Monta a árvore. Setor cujo "de cima" não está ativo sobe para a Secretaria: nunca some do desenho.
function orgMontar(d) {
  const ordem = Object.keys(ORG_TIPO), S = new Map(d.setores.map(s => [s.id, { ...s, filhos: [], equipe: [] }])), P = new Map(d.pessoas.map(p => [p.id, p]))
  const lista = [...S.values()], raiz = lista.find(s => s.tipo === 'secretaria' && !S.has(s.pai)) || lista.find(s => !S.has(s.pai)) || null
  for (const s of lista) if (s !== raiz) { const p = S.get(s.pai) || raiz; s.pai = p.id; p.filhos.push(s) }
  for (const s of lista) {
    s.filhos.sort((a, b) => ordem.indexOf(a.tipo) - ordem.indexOf(b.tipo) || a.sigla.localeCompare(b.sigla, 'pt-BR'))
    s.chefe = P.get(s.titular) || null; s.sub = P.get(s.substituto) || null
    s.situacao = s.chefe || s.sub ? 'ok' : s.agrupa || s.tipo === 'colegiado' ? 'livre' : 'vago'
  }
  for (const p of d.pessoas) for (const id of p.setores || []) if (S.has(id) && S.get(id).titular !== p.id) S.get(id).equipe.push(p)
  // área = o ramo logo abaixo da Secretaria: dá a cor. Os colegiados formam um grupo só.
  let n = 0
  const pintar = (s, a) => { s.area = a; s.filhos.forEach(f => pintar(f, a)) }
  if (raiz) { raiz.area = 0; raiz.filhos.forEach(f => pintar(f, f.tipo === 'colegiado' ? 0 : ++n > 6 ? (n - 1) % 6 + 1 : n)) }
  return { raiz, S, P, setores: lista, pessoas: d.pessoas }
}
const orgCaminho = (o, s) => { const r = []; for (let x = s; x; x = x === o.raiz ? null : o.S.get(x.pai)) r.unshift(x); return r }
const orgDentro = s => [s, ...s.filhos.flatMap(orgDentro)]
// Na ordem em que se lê o desenho: é a ordem de "próximo a aprovar"
const orgPendentes = o => o.raiz ? orgDentro(o.raiz).filter(s => s.rascunho) : []
function orgProximo(o, id) { const l = orgPendentes(o), tudo = o.raiz ? orgDentro(o.raiz) : [], i = tudo.findIndex(s => s.id === id); return l.find(s => tudo.indexOf(s) > i) || l[0] || null }
// Ramo grande vira várias colunas de altura parecida: o maior vai sempre para a coluna mais curta.
function orgColunas(s, cabem = 11) {
  const n = f => orgDentro(f).length, tot = s.filhos.reduce((t, f) => t + n(f), 0)
  if (s.filhos.filter(f => f.filhos.length).length < 2 || tot <= cabem) return [s.filhos]
  const col = Array.from({ length: Math.min(s.filhos.length, Math.ceil(tot / cabem)) }, () => ({ n: 0, l: [] }))
  for (const f of [...s.filhos].sort((a, b) => n(b) - n(a))) { const c = col.reduce((m, x) => x.n < m.n ? x : m); c.l.push(f); c.n += n(f) + 1 }
  return col.map(c => c.l)
}
function orgBuscar(o, q) {
  const alvo = imtNorm(q).trim()
  if (alvo.length < 2) return null
  const peso = s => imtNorm(s.sigla).startsWith(alvo) ? 0 : imtNorm(s.nome).includes(alvo) ? 1 : 2
  return { setores: o.setores.filter(s => imtNorm([s.sigla, s.nome, s.funcao].join(' ')).includes(alvo)).sort((a, b) => peso(a) - peso(b)).slice(0, 7), pessoas: o.pessoas.filter(p => imtNorm(p.nome).includes(alvo)).slice(0, 7) }
}

// ── Peças do desenho ────────────────────────────────────────────────
const ORG = { o: null, eu: null, foco: null, onde: '', abas: null, zoom: 1, mapa: false, fotos: new Map() }
const orgE = id => document.getElementById(id)
const orgArea = s => `org-a${s.area}`
// As iniciais ficam por baixo: se a foto não vier, são elas que aparecem
const orgAv = (p, t) => `<span class="org-av" style="--t:${t}px" aria-hidden="true">${esc(orgIniciais(p.nome))}${p.foto ? `<span class="org-foto" ${fotoAttr(p.foto)}></span>` : ''}</span>`
const orgAvSetor = (s, t) => { const p = s.sub || s.chefe; return p ? orgAv(p, t) : `<span class="org-av ${s.situacao}" style="--t:${t}px" aria-hidden="true">${s.situacao === 'vago' ? '?' : bico('sitemap')}</span>` }
const orgQuem = s => s.sub ? s.sub.nome : s.chefe ? s.chefe.nome : s.situacao === 'vago' ? 'Chefia vaga' : ''
async function orgAssinar(onde) {
  const els = [...onde.querySelectorAll('[data-foto-privada]')].map(e => [e, e.dataset.fotoPrivada])
  for (const [e, k] of els) if (ORG.fotos.has(k)) { e.style.backgroundImage = ORG.fotos.get(k); e.removeAttribute('data-foto-privada') }   // já assinada: não baixa de novo
  await assinarFotos(onde)
  for (const [e, k] of els) if (e.style.backgroundImage) ORG.fotos.set(k, e.style.backgroundImage)
}

// ── Explorar ────────────────────────────────────────────────────────
function orgCartao(s) {
  const n = s.filhos.length, q = orgQuem(s)
  return `<button type="button" class="org-cd ${orgArea(s)}" data-org-setor="${esc(s.id)}">${orgAvSetor(s, 58)}<span class="org-cd-t"><b>${esc(s.sigla)}</b><span>${esc(s.nome)}</span></span>
    ${s.funcao ? `<span class="org-cd-f">${esc(s.funcao)}</span>` : ''}
    <span class="org-cd-p">${s.equipe.length ? `<span class="org-pilha">${s.equipe.slice(0, 4).map(p => orgAv(p, 28)).join('')}</span>` : ''}<span>${q ? `<strong${s.situacao === 'vago' ? ' class="vago"' : ''}>${esc(q)}</strong>` : ''}${n ? `<small>${imtQtd(n, 'setor ligado', 'setores ligados')}</small>` : ''}</span></span></button>`
}
function orgFuncao(s) {
  const nota = s.rascunho ? '<p class="org-nota aguarda">Rascunho: só quem pode aprovar está vendo.</p>' : s.funcao && s.fonte ? `<p class="org-nota">Fonte: ${esc(s.fonte)}</p>` : ''
  const botoes = !s.aprova ? '' : `<div class="org-botoes">${s.rascunho ? `<button type="button" class="btn org-ouro" data-org="aprovar">${bico('check')} Aprovar texto</button>` : ''}<button type="button" class="btn org-claro" data-org="funcao">${bico('edit')} ${s.funcao ? 'Corrigir texto' : 'Escrever a função'}</button></div>`
  return `<p class="org-func${s.funcao ? '' : ' falta'}">${s.funcao ? esc(s.funcao) : 'A função deste setor ainda não foi publicada.'}</p>${nota}${botoes}`
}
function orgChefia(s) {
  const p = s.sub || s.chefe
  if (!p) return `${orgAvSetor(s, 128)}<b>${s.situacao === 'vago' ? 'Chefia vaga' : 'Sem chefia própria'}</b><span>${s.situacao === 'vago' ? 'Ninguém registrado no cargo' : s.tipo === 'colegiado' ? 'É um colegiado ou fundo' : 'Responde o setor de cima ou os de dentro'}</span>`
  return `<button type="button" class="org-rosto" data-org-pessoa="${esc(p.id)}" aria-label="Ver ${esc(p.nome)}">${orgAv(p, 128)}</button><b>${esc(p.nome)}</b><span>${s.sub ? `Substitui até ${esc(formatData(s.ate))}` + (s.chefe ? `<br>Titular: ${esc(s.chefe.nome)}` : '') : orgCargo(s)}</span>`
}
function orgExplorar() {
  const o = ORG.o, s = ORG.foco, cam = orgCaminho(o, s), col = s === o.raiz ? s.filhos.filter(f => f.tipo === 'colegiado') : [], seto = s.filhos.filter(f => !col.includes(f))
  const equipe = s.equipe.filter(p => p !== s.sub), adm = appState.perfil === 'super_admin'
  orgE('org-explorar').innerHTML = `${cam.length > 1 ? `<nav class="org-trilha" aria-label="Onde estou">${cam.map((x, i) => i < cam.length - 1 ? `<button type="button" data-org-setor="${esc(x.id)}" title="${esc(x.nome)}">${esc(x.sigla)}</button><span aria-hidden="true">›</span>` : `<b aria-current="page">${esc(x.sigla)}</b>`).join('')}</nav>` : ''}
    <article class="org-foco"><div class="org-ch">${orgChefia(s)}</div>
      <div><p class="org-tipo">${esc(ORG_TIPO[s.tipo] || s.tipo)}</p><h2 id="org-titulo" tabindex="-1">${esc(s.nome)}</h2><p class="org-sigla">${esc(s.sigla)}</p>${orgFuncao(s)}
        ${equipe.length ? `<div class="org-equipe"><h3>Equipe</h3><ul>${equipe.map(p => `<li><button type="button" data-org-pessoa="${esc(p.id)}">${orgAv(p, 52)}<span>${esc(p.nome)}</span></button></li>`).join('')}</ul></div>` : ''}
        ${adm ? `<a class="org-cadastro" href="estrutura-organizacional.html?item=${encodeURIComponent(s.id)}">Abrir no cadastro</a>` : ''}</div></article>
    ${seto.length ? `<h3 class="org-sub">Setores ligados <small>${seto.length}</small></h3><div class="org-grade">${seto.map(orgCartao).join('')}</div>` : ''}
    ${col.length ? `<h3 class="org-sub">Colegiados, sistema e fundo <small>${col.length}</small></h3><div class="org-grade">${col.map(orgCartao).join('')}</div>` : ''}`
  orgAssinar(orgE('org-explorar'))
}

// ── Ver tudo ────────────────────────────────────────────────────────
const orgNo = (s, k = '') => `<button type="button" class="org-no ${orgArea(s)} ${k}" data-org-setor="${esc(s.id)}" title="${esc(s.nome)}">${orgAvSetor(s, k === 'raiz' ? 56 : 40)}<span><b${s.sigla.length > 8 ? ' class="longa"' : ''}>${esc(s.sigla)}</b><span class="n">${esc(s.nome)}</span></span></button>`
const orgRamo = s => s.filhos.length ? `<ul class="org-v">${s.filhos.map(f => `<li>${orgNo(f)}${orgRamo(f)}</li>`).join('')}</ul>` : ''
function orgTudo() {
  const r = ORG.o.raiz, col = r.filhos.filter(f => f.tipo === 'colegiado'), nivel = r.filhos.filter(f => !col.includes(f))
  orgE('org-tudo').innerHTML = `<div class="org-mapa"><div class="org-zoom"><button type="button" class="btn btn-secondary" data-org-zoom="-1" aria-label="Diminuir">${bico('minus')}</button><button type="button" class="btn btn-secondary" data-org-zoom="1" aria-label="Aumentar">${bico('plus')}</button><button type="button" class="btn btn-secondary" data-org-zoom="0">Caber na tela</button></div>
    <div id="org-rol" tabindex="0" role="region" aria-label="Organograma inteiro. Arraste ou use as setas para andar."><div id="org-arv">${orgNo(r, 'raiz')}<div class="org-tronco"></div><div class="org-t1">${nivel.map(s => {
      const c = orgColunas(s)
      return c.length > 1 ? `<div class="org-bloco">${orgNo(s, 'topo')}<div class="org-t2">${c.map(l => `<div>${l.map(f => `<div>${orgNo(f)}${orgRamo(f)}</div>`).join('')}</div>`).join('')}</div></div>` : `<div>${orgNo(s, 'topo')}${orgRamo(s)}</div>`
    }).join('')}${col.length ? `<div class="org-cols">${col.map(f => `<div>${orgNo(f)}${orgRamo(f)}</div>`).join('')}</div>` : ''}</div></div></div></div>`
  orgArrastar(orgE('org-rol'))
  orgAssinar(orgE('org-tudo'))
}
function orgZoom(n) {
  const rol = orgE('org-rol'), arv = orgE('org-arv'), a = ORG.zoom, x = (rol.scrollLeft + rol.clientWidth / 2) / a, y = (rol.scrollTop + rol.clientHeight / 2) / a
  ORG.zoom = Math.min(1.4, Math.max(.2, n)); arv.style.zoom = ORG.zoom
  arv.classList.toggle('longe', ORG.zoom < .62)   // de longe, só a sigla, maior
  rol.scrollLeft = x * ORG.zoom - rol.clientWidth / 2; rol.scrollTop = y * ORG.zoom - rol.clientHeight / 2
}
function orgCaber(min = .2) {
  const rol = orgE('org-rol'), arv = orgE('org-arv')
  arv.style.zoom = ORG.zoom = 1
  orgZoom(Math.max(min, (rol.clientWidth - 2) / arv.scrollWidth))
  const r = arv.querySelector('.raiz').getBoundingClientRect(), v = rol.getBoundingClientRect()
  rol.scrollLeft += r.left + r.width / 2 - v.left - v.width / 2; rol.scrollTop = 0
}
function orgArrastar(rol) {
  let de = null
  rol.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) de = [e.clientX, e.clientY, rol.scrollLeft, rol.scrollTop, 0] })
  rol.addEventListener('pointermove', e => {
    if (!de) return
    if (!(e.buttons & 1)) { de = null; rol.classList.remove('pega'); return }   // soltou fora da área
    const x = e.clientX - de[0], y = e.clientY - de[1]
    de[4] = Math.max(de[4], Math.abs(x) + Math.abs(y))
    if (de[4] > 5) { rol.classList.add('pega'); rol.scrollLeft = de[2] - x; rol.scrollTop = de[3] - y }
  })
  rol.addEventListener('pointerup', () => { const foi = de && de[4] > 5; de = null; rol.classList.remove('pega'); if (foi) { ORG.arrastou = true; setTimeout(() => { ORG.arrastou = false }) } })   // o clique que fecha o arrasto não abre setor
}

// ── Pessoas ─────────────────────────────────────────────────────────
const orgPapel = p => { const s = ORG.o.setores.find(x => x.titular === p.id); return s ? orgCargo(s) : p.cargo || '' }
function orgPessoas() {
  const o = ORG.o, com = o.raiz ? orgDentro(o.raiz).filter(s => s !== o.raiz && s.filhos.length && orgDentro(s).some(x => x.equipe.length || x.chefe)) : []
  const dentro = ORG.onde && o.S.has(ORG.onde) ? new Set(orgDentro(o.S.get(ORG.onde)).map(s => s.id)) : null
  const l = o.pessoas.filter(p => !dentro || (p.setores || []).some(id => dentro.has(id)))
  orgE('org-pessoas').innerHTML = `<div class="org-filtro"><label for="org-onde">Setor</label><select id="org-onde" class="form-control"><option value="">Toda a Secretaria</option>${com.map(s => `<option value="${esc(s.id)}"${s.id === ORG.onde ? ' selected' : ''}>${esc(s.sigla)}</option>`).join('')}</select><span>${imtQtd(l.length, 'pessoa', 'pessoas')}</span></div>
    ${l.length ? `<div class="org-galeria">${l.map(p => { const s = o.S.get((p.setores || [])[0]) || o.setores.find(x => x.substituto === p.id); return `<button type="button" class="org-pc ${s ? orgArea(s) : ''}" data-org-pessoa="${esc(p.id)}">${orgAv(p, 88)}<b>${esc(p.nome)}</b><span>${esc(orgPapel(p))}</span><i>${esc((p.setores || []).map(id => (o.S.get(id) || {}).sigla).filter(Boolean).join(', ') || (s ? s.sigla : ''))}</i></button>` }).join('')}</div>` : '<p class="org-vazio">Ninguém registrado neste setor ainda.</p>'}
    ${(appState.permissoes || {}).pessoal === 'editar' ? '<p class="org-vazio">Falta alguém? <a href="quadro-pessoal.html">Cadastrar quem não tem conta</a></p>' : ''}
    ${o.sem_setor ? `<p class="org-vazio">${imtQtd(o.sem_setor, 'pessoa com conta não aparece', 'pessoas com conta não aparecem')} porque falta dizer em que setor trabalha${o.sem_setor > 1 ? 'm' : ''}. <a href="estrutura-organizacional.html?ver=pessoas">Informar no cadastro</a></p>` : ''}`
  orgE('org-onde').onchange = ev => { ORG.onde = ev.target.value; orgPessoas(); orgE('org-onde').focus() }
  orgAssinar(orgE('org-pessoas'))
}
function orgPessoa(id) {
  const o = ORG.o, p = o.P.get(id)
  if (!p) return
  const linhas = [...o.setores.filter(s => s.titular === id).map(s => [s, orgCargo(s)]), ...o.setores.filter(s => s.substituto === id).map(s => [s, `Substitui até ${formatData(s.ate)}`]), ...o.setores.filter(s => s.equipe.includes(p)).map(s => [s, ''])]
  const ov = document.createElement('div')
  ov.className = 'modal-overlay aberto org-ov'
  ov.innerHTML = `<div class="modal org-ficha" role="dialog" aria-modal="true" aria-label="${esc(p.nome)}"><button type="button" class="modal-close" data-fechar aria-label="Fechar">${bico('x')}</button>
    ${orgAv(p, 144)}<h2>${esc(p.nome)}</h2>${p.cargo ? `<p>${esc(p.cargo)}</p>` : ''}
    <ul>${linhas.map(([s, q]) => `<li><button type="button" class="${orgArea(s)}" data-org-setor="${esc(s.id)}"><b>${esc(s.sigla)}</b><span>${esc(s.nome)}${q ? `<small>${esc(q)}</small>` : ''}</span></button></li>`).join('')}</ul>
    ${id === ORG.eu.id ? `<button type="button" class="btn btn-secondary" data-org="foto">${bico('camera')} ${p.foto ? 'Trocar minha foto' : 'Pôr minha foto'}</button>` : ''}<div class="pes-fechado" hidden></div></div>`
  ov.addEventListener('click', ev => { if (ev.target === ov || ev.target.closest('[data-fechar], [data-org-setor], [data-org]')) ov.remove() })
  document.body.appendChild(ov)
  orgAssinar(ov)
  orgFechado(ov.querySelector('.pes-fechado'), id)
}
// Vínculo, portaria e contrato: pedidos só ao abrir a pessoa, e só por quem pode (o banco confere). Nunca vêm em organograma_dados nem vão para o PDF.
async function orgFechado(cx, id) {
  if (!pesPode()) return
  const { data, error } = await pesRpc('pessoal_ficha', { p_id: id })
  if (error || !data || !cx.isConnected) return
  cx.innerHTML = `<p>${bico('lock')} Daqui para baixo, só Super Admin, secretário, diretores e quem cuida do pessoal veem.</p>${pesFechadoHTML(data)}<div class="imt-docs"><a class="btn btn-sm btn-secondary" href="quadro-pessoal.html?item=${encodeURIComponent(data.id)}">Abrir no Quadro de pessoal</a></div>`
  cx.hidden = false
}

// ── A função do setor ───────────────────────────────────────────────
async function orgSalvar(botao, s, texto, aprovar) {
  const certo = await imtGravar(botao, async () => {
    const { error } = await db.rpc('organograma_funcao_salvar', { p_unidade: s.id, p_texto: texto, p_aprovar: aprovar, p_versao: s.versao || null })
    return { error: error && { message: String(error.message || error).replace(/^organograma:\s*/, '') } }
  }, aprovar ? 'Aprovado. Agora todos leem este texto.' : 'Rascunho guardado.')
  if (certo) await orgCarregar()
  return certo
}
function orgFuncaoForm(s) {
  const adm = appState.perfil === 'super_admin'
  const j = imtJanela(`O que faz: ${s.sigla}`, `<label class="imt-rot" for="org-texto">Função do setor</label><textarea id="org-texto" class="form-control" rows="5" maxlength="400" aria-describedby="org-texto-n">${esc(s.funcao || '')}</textarea>
    <p class="imt-nota" id="org-texto-n"></p>`, 'Aprovar', 560)
  const t = j.el.querySelector('#org-texto'), conta = () => { j.el.querySelector('#org-texto-n').textContent = `Uma ou duas frases, para quem não é do setor entender. ${t.value.trim().length} de 400 letras.` + (s.fonte ? ' O texto de hoje veio de um documento; mudando, a fonte sai.' : '') }
  t.addEventListener('input', conta); conta()
  if (adm) j.ok.insertAdjacentHTML('beforebegin', '<button type="button" class="btn btn-secondary" data-rascunho>Guardar rascunho</button>')
  const gravar = async (b, aprovar) => {
    if (t.value.trim().length < 10) { toast('Escreva pelo menos 10 letras.', 'warning'); t.focus(); return }
    if (await orgSalvar(b, s, t.value, aprovar)) j.fechar()
  }
  j.ok.addEventListener('click', () => gravar(j.ok, true))
  if (adm) j.el.querySelector('[data-rascunho]').addEventListener('click', ev => gravar(ev.currentTarget, false))
}

// ── Alto da página ──────────────────────────────────────────────────
function orgAlto() {
  const o = ORG.o, n = orgPendentes(o).length, eu = o.P.get(ORG.eu.id), meu = eu && o.S.get((eu.setores || [])[0]), vagas = o.setores.filter(s => s.situacao === 'vago').length
  orgE('org-frase').textContent = [imtQtd(o.setores.filter(s => s.tipo !== 'colegiado').length, 'setor', 'setores'), imtQtd(o.pessoas.length, 'pessoa', 'pessoas'), ...(appState.perfil === 'super_admin' ? [imtQtd(vagas, 'chefia vaga', 'chefias vagas')] : [])].join(' · ')
  orgE('org-atalhos').innerHTML = `${n ? `<button type="button" class="btn btn-secondary" data-org="proximo">${bico('clipboard')} Funções a aprovar <span class="org-n">${n}</span></button>` : ''}${meu ? `<button type="button" class="btn btn-secondary" data-org-setor="${esc(meu.id)}">${bico('home')} Meu setor</button>` : ''}${eu && !eu.foto ? `<button type="button" class="btn btn-secondary" data-org="foto">${bico('camera')} Pôr minha foto</button>` : ''}<button type="button" class="btn btn-secondary" data-org="pdf">${bico('download')} Baixar PDF</button>`
}
function orgAchados(q) {
  const r = orgBuscar(ORG.o, q), cx = orgE('org-achados')
  cx.hidden = !r; orgE('org-q').setAttribute('aria-expanded', String(!!r))
  if (!r) { cx.innerHTML = ''; return }
  cx.innerHTML = r.setores.map(s => `<button type="button" class="${orgArea(s)}" data-org-setor="${esc(s.id)}">${orgAvSetor(s, 36)}<span><b>${esc(s.sigla)}</b><small>${esc(s.nome)}</small></span></button>`).join('')
    + r.pessoas.map(p => `<button type="button" data-org-pessoa="${esc(p.id)}">${orgAv(p, 36)}<span><b>${esc(p.nome)}</b><small>${esc((p.setores || []).map(id => (ORG.o.S.get(id) || {}).sigla).filter(Boolean).join(', '))}</small></span></button>`).join('') || '<p>Nenhum setor ou pessoa com esse nome.</p>'
  orgAssinar(cx)
}
const orgLimparBusca = () => { orgE('org-q').value = ''; orgAchados('') }
// A foto é trocada em Meu perfil; ao fechar, ela já aparece aqui
function orgMinhaFoto() {
  abrirPerfil()
  const ov = document.getElementById('perfil-overlay'), ver = new MutationObserver(() => {
    if (ov.classList.contains('aberto')) return
    ver.disconnect()
    const eu = ORG.o.P.get(ORG.eu.id), nova = (appState.usuario || {}).foto_url || null
    if (eu && eu.foto !== nova) { eu.foto = nova; orgAlto(); orgDesenhar() }
  })
  ver.observe(ov, { attributes: true, attributeFilter: ['class'] })
}

// ── Navegação ───────────────────────────────────────────────────────
function orgDesenhar() { ({ explorar: orgExplorar, tudo: orgTudo, pessoas: orgPessoas })[ORG.abas.atual || 'explorar'](); if (ORG.abas.atual === 'tudo') orgCaber(innerWidth < 700 ? .55 : .2) }
async function orgIr(id, { historico = true } = {}) {
  const s = ORG.o.S.get(id)
  if (!s) return
  orgLimparBusca()
  ORG.foco = s
  if (historico) { const p = new URLSearchParams(location.search); p.delete('ver'); if (s === ORG.o.raiz) p.delete('setor'); else p.set('setor', s.sigla); const t = p.toString(); history.pushState(null, '', location.pathname + (t ? '?' + t : '')) }
  if (ORG.abas.atual === 'explorar') orgExplorar(); else await ORG.abas.ir('explorar')
  if (!historico) return
  orgE('org-titulo').focus({ preventScroll: true })
  const y = orgE('org-explorar').getBoundingClientRect().top
  if (y < 0) orgE('org-explorar').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
const orgDoEndereco = () => { const s = imtNorm(imtLerEndereco().setor); return ORG.o.setores.find(x => imtNorm(x.sigla) === s) || ORG.o.raiz }

async function orgCarregar() {
  const { data, error } = await db.rpc('organograma_dados')
  if (error || !data || !data.setores.length) {
    orgE('org-' + ORG.abas.atual).innerHTML = `<p class="alert alert-danger">O organograma não carregou. ${esc(error ? String(error.message).replace(/^organograma:\s*/, '') : 'Nenhum setor cadastrado.')}</p><button type="button" class="btn btn-secondary" data-org="de-novo">Tentar de novo</button>`
    return false
  }
  const foco = ORG.foco && ORG.foco.id
  ORG.o = { ...orgMontar(data), sem_setor: data.sem_setor }
  ORG.foco = ORG.o.S.get(foco) || orgDoEndereco()
  orgAlto(); orgE('org-busca').hidden = false
  orgDesenhar()
  return true
}

async function orgIniciar() {
  const eu = ORG.eu = await carregarUsuario()
  if (!eu) { location.href = '../index.html'; return }
  const fora = (appState.permissoes || {}).organograma === 'sem_acesso'
  orgE('app').innerHTML = `${gerarLayout('Organograma', 'organograma')}<div class="fade-in">${fora ? '<p class="alert alert-danger">Seu acesso não inclui o organograma.</p>'
    : imtAbasHTML('org', 'Jeito de ver', [{ id: 'explorar', rotulo: 'Explorar', icone: 'sitemap' }, { id: 'tudo', rotulo: 'Ver tudo', icone: 'layers' }, { id: 'pessoas', rotulo: 'Pessoas', icone: 'users' }])}</div></div></div></div>`
  carregarLogosSidebar()
  if (fora) return
  orgE('org-acoes').innerHTML = `<div class="org-busca" id="org-busca" hidden>${bico('search')}<input type="search" id="org-q" class="form-control" placeholder="Buscar setor ou pessoa" aria-label="Buscar setor ou pessoa" autocomplete="off" aria-expanded="false" aria-controls="org-achados"><div id="org-achados" hidden></div></div><div id="org-atalhos"></div>`
  document.addEventListener('click', orgClique)
  orgE('org-q').addEventListener('input', ev => orgAchados(ev.target.value))
  orgE('org-busca').addEventListener('keydown', ev => {
    const l = [...orgE('org-achados').querySelectorAll('button')], i = l.indexOf(document.activeElement)
    if (ev.key === 'Escape' && !orgE('org-achados').hidden) { ev.stopPropagation(); orgLimparBusca(); orgE('org-q').focus() }
    else if (ev.key === 'Enter' && ev.target.id === 'org-q' && l[0]) l[0].click()
    else if (l.length && /^Arrow(Down|Up)$/.test(ev.key)) { ev.preventDefault(); const n = i + (ev.key === 'ArrowDown' ? 1 : -1); (n < 0 ? orgE('org-q') : l[Math.min(n, l.length - 1)]).focus() }
  })
  ORG.abas = imtAbas(document.querySelector('.fade-in'), (id, perguntar) => { if (!perguntar && ORG.o) orgDesenhar() })
  await ORG.abas.ir(imtLerEndereco().ver)
  orgE('org-' + ORG.abas.atual).innerHTML = skeletonBlocoHTML(8)
  addEventListener('popstate', async () => {
    if (!ORG.o) return
    ORG.foco = orgDoEndereco()
    const ver = imtLerEndereco().ver || 'explorar'
    if (ORG.abas.atual === ver) orgDesenhar(); else await ORG.abas.ir(ver)
  })
  await orgCarregar()
}
function orgClique(ev) {
  const b = ev.target.closest('[data-org-setor], [data-org-pessoa], [data-org], [data-org-zoom]')
  if (!ev.target.closest('.org-busca') && orgE('org-achados') && !orgE('org-achados').hidden) orgLimparBusca()
  if (!b || ORG.arrastou) return
  const d = b.dataset
  if (d.orgSetor) orgIr(d.orgSetor)
  else if (d.orgPessoa) { orgLimparBusca(); orgPessoa(d.orgPessoa) }
  else if (d.orgZoom) { if (d.orgZoom === '0') orgCaber(); else orgZoom(ORG.zoom * (d.orgZoom === '1' ? 1.25 : .8)) }
  else ({ 'de-novo': orgCarregar, pdf: orpJanela, foto: orgMinhaFoto, funcao: () => orgFuncaoForm(ORG.foco), aprovar: () => orgSalvar(b, ORG.foco, ORG.foco.funcao, true), proximo: () => { const s = orgProximo(ORG.o, ORG.foco.id); if (s) orgIr(s.id) } })[d.org]()
}
