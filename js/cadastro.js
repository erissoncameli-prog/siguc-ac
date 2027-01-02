// Telas de cadastro sobre a peça comum (js/lista-detalhe.js). Prefixo cad.
// Os campos são declarados UMA vez e viram formulário, leitura, conferência e ficha: coluna que o formulário grava é sempre a que ele leu.
//
// campo: { k: coluna, r: rótulo, t: tipo }
//   t: texto (padrão) | area | numero | data | datahora | email | tel | senha | escolha | sim | marcas | lista (separada por vírgula) | nota (só texto)
//   obr: obrigatório · depois: salva sem, e a tela cobra mais tarde · dica: frase embaixo · ph: exemplo · largo: ocupa a linha toda da janela · so: 'novo' | 'editar'
//   ops: [[valor, rótulo]] ou função(d) · vazio: rótulo da opção em branco · atual(d): rótulo do valor guardado que não está nas opções
//   novo: valor inicial · valor(d): de onde ler, quando não é d[k] · trava(d): frase; o campo aparece, não muda e não vai no pedido
//   se: [coluna, v => bool]: só aparece (e só é pedido) conforme o valor de um campo anterior; escondido, grava vazio
//   antes(d): o valor guardado, quando a tela o mostra escrito de outro jeito (valor em reais): é com ele que se vê se mudou
//   sug(): valores já usados, oferecidos enquanto se escreve · limpa(texto): o que é gravado no lugar do que foi escrito
//   maiusculas: grava em letra grande · confere(v, dados, d): frase do que está errado · sec: seção da ficha · ver(d): html na ficha (false = fora dela)

const _cadVazio = v => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)
const cadOps = (c, d) => (typeof c.ops === 'function' ? c.ops(d) : c.ops) || []
const cadValor = (c, d) => d ? (c.valor ? c.valor(d) : d[c.k]) : typeof c.novo === 'function' ? c.novo() : c.novo
const cadDe = (campos, d) => campos.filter(c => !c.so || c.so === (d ? 'editar' : 'novo'))
const cadPares = o => Object.entries(o)

// ── Formulário ──────────────────────────────────────────────────────
function cadCampo(c, d, pref) {
  if (c.t === 'nota') return `<p class="imt-nota cad-largo">${esc(typeof c.r === 'function' ? c.r(d) : c.r)}</p>`
  const id = `${pref}-${c.k}`, v = cadValor(c, d), trava = c.trava ? c.trava(d) : '', dica = trava || (typeof c.dica === 'function' ? c.dica(d) : c.dica)
  const at = `id="${id}" data-cad="${c.k}"${trava ? ' disabled' : ''}${c.obr ? ' aria-required="true"' : ''}${dica ? ` aria-describedby="${id}-dica"` : ''}`
  const pe = dica ? `<p class="imt-nota" id="${id}-dica">${esc(dica)}</p>` : ''
  const caixa = h => `<div data-cad-caixa class="${c.largo || c.t === 'area' || c.t === 'marcas' ? 'cad-largo' : ''}">${h}${pe}</div>`
  if (c.t === 'sim') return caixa(`<label class="imt-check imt-mt"><input type="checkbox" ${at}${v ? ' checked' : ''}> <span>${esc(c.r)}</span></label>`)
  if (c.t === 'marcas') return caixa(`<fieldset class="cad-marcas" ${at}><legend class="imt-rot">${esc(c.r)}${c.obr ? '' : ' <span class="imt-opc">(opcional)</span>'}</legend>${
    cadOps(c, d).map(([x, r]) => `<label class="imt-check"><input type="checkbox" value="${esc(x)}"${(v || []).includes(x) ? ' checked' : ''}> <span>${esc(r)}</span></label>`).join('') || '<p class="imt-nota imt-nota-1">Nada para marcar ainda.</p>'}</fieldset>`)
  const rot = imtRot(id, esc(c.r) + (c.depois ? ' <span class="imt-opc">(pode ficar para depois)</span>' : ''), !c.obr && !c.depois && !trava && !(c.t === 'escolha' && c.vazio === undefined))
  if (c.t === 'escolha') {
    const ops = cadOps(c, d).map(([x, r]) => [String(x), r]), tem = _cadVazio(v) || ops.some(([x]) => x === String(v))
    // o valor guardado aparece sempre, mesmo fora das opções: senão salvar outra coisa o trocaria sem ninguém ver
    if (!tem) ops.unshift([String(v), c.atual ? c.atual(d) : String(v)])
    return caixa(`${rot}<select class="form-control" ${at}>${c.vazio !== undefined || (c.obr && _cadVazio(v)) ? `<option value="">${esc(c.vazio || 'Escolha…')}</option>` : ''}${ops.map(([x, r]) => `<option value="${esc(x)}"${x === String(v ?? '') ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select>`)
  }
  if (c.t === 'area') return caixa(`${rot}<textarea class="form-control" rows="${c.linhas || 3}" ${at} placeholder="${esc(c.ph || '')}">${esc(v ?? '')}</textarea>`)
  const tipo = { numero: 'number', data: 'date', datahora: 'datetime-local', email: 'email', tel: 'tel', senha: 'password' }[c.t] || 'text'
  const mais = `${c.t === 'numero' ? ` step="${c.passo || 'any'}"${c.min !== undefined ? ` min="${c.min}"` : ''}${c.max !== undefined ? ` max="${c.max}"` : ''}` : ''}${c.t === 'senha' ? ' autocomplete="new-password"' : ''}`
  const sug = c.sug ? [...new Set(c.sug().filter(Boolean))].sort((x, y) => x.localeCompare(y, 'pt-BR')) : []
  return caixa(`${rot}<input class="form-control" type="${tipo}"${mais} ${at}${sug.length ? ` list="${id}-sug"` : ''} placeholder="${esc(c.ph || '')}" value="${esc(c.t === 'lista' ? (v || []).join(', ') : c.t === 'data' ? String(v || '').slice(0, 10) : c.t === 'datahora' ? (v ? imtDiaHora(new Date(v)) : '') : String(v ?? ''))}">${sug.length ? `<datalist id="${id}-sug">${sug.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}`)
}
// Formulário comprido ganha o título de cada seção
function cadForm(campos, d, pref) {
  const l = cadDe(campos, d), varias = new Set(l.map(c => c.sec)).size > 1
  let sec
  return `<div class="cad-grade">${l.map(c => { const t = varias && c.sec && c.sec !== sec ? `<h5 class="cad-largo cad-sec">${esc(c.sec)}</h5>` : ''; sec = c.sec; return t + cadCampo(c, d, pref) }).join('')}</div>`
}

function cadLigarSe(raiz, campos) {
  const grade = raiz.querySelector('.cad-grade') || raiz, pega = k => grade.querySelector(`[data-cad="${k}"]`)
  const pintar = () => campos.forEach(c => { const e = c.se && pega(c.k), dono = c.se && pega(c.se[0]); if (e && dono) e.closest('[data-cad-caixa]').hidden = !c.se[1](dono.matches('fieldset') ? [...dono.querySelectorAll('input:checked')].map(i => i.value) : dono.value) })
  pintar()
  grade.addEventListener('change', pintar)
}

// Lê o que está na tela. Falta algo ou está errado: avisa, põe o cursor lá e devolve null.
function cadLer(raiz, campos, d) {
  const dados = {}
  for (const c of cadDe(campos, d)) {
    const e = raiz.querySelector(`[data-cad="${c.k}"]`)
    if (!e || e.disabled) continue
    if (c.se && !c.se[1](dados[c.se[0]])) { dados[c.k] = null; continue }
    const errado = f => { toast(f, 'warning'); (c.t === 'marcas' ? e.querySelector('input') || e : e).focus(); return null }
    let v
    if (c.t === 'sim') v = e.checked
    else if (c.t === 'marcas') v = [...e.querySelectorAll('input:checked')].map(i => i.value)
    else if (c.t === 'senha') v = e.value
    else {
      if (e.validity && e.validity.badInput) return errado(`Confira o que está em ${c.r}.`)
      const s = e.value.trim()
      v = !s ? null : c.limpa ? c.limpa(s) : c.maiusculas ? s.toUpperCase() : c.t === 'numero' ? parseFloat(s) : c.t === 'datahora' ? new Date(s).toISOString() : c.t === 'lista' ? s.split(',').map(x => x.trim()).filter(Boolean) : s
    }
    if (c.obr && _cadVazio(v)) return errado(`Falta preencher: ${c.r}.`)
    const erro = c.confere && c.confere(v, dados, d)
    if (erro) return errado(erro)
    dados[c.k] = v
  }
  return dados
}
const _cadIgualar = (c, v) => v == null ? v : c.t === 'numero' ? Number(v) : c.t === 'data' ? String(v).slice(0, 10) : c.t === 'datahora' ? imtDiaHora(new Date(v)) : v
// Só o que mudou vai para o banco: o que outra pessoa alterou no meio-tempo continua lá.
function cadMudou(campos, d, dados) {
  const chave = v => _cadVazio(v) ? 'null' : JSON.stringify(Array.isArray(v) ? [...v].sort() : v), r = {}
  for (const c of cadDe(campos, d)) {
    if (!(c.k in dados)) continue
    const antes = c.antes ? c.antes(d) : cadValor(c, d), ord = c.t === 'lista' ? JSON.stringify : chave
    if (c.t === 'sim' ? !!antes !== !!dados[c.k] : (_cadVazio(antes) && _cadVazio(dados[c.k])) ? false : ord(_cadIgualar(c, antes)) !== ord(_cadIgualar(c, dados[c.k]))) r[c.k] = dados[c.k]
  }
  return r
}

// Frase para os recusos mais comuns do banco
function cadErro(e) {
  if (!e) return null
  const m = String(e.message || e)
  if (e.code === '23505' || /duplicate key/.test(m)) return { message: 'já existe um cadastro com esses dados.' }
  if (e.code === '23503' || /violates foreign key/.test(m)) return { message: 'este cadastro está sendo usado em outro lugar do sistema.' }
  if (e.code === '23P01' || /exclusion constraint/.test(m)) return { message: 'já existe outro registro para esse mesmo período.' }
  if (e.code === '42501' || /row-level security|permission denied/.test(m)) return { message: 'você não pode mudar este cadastro.' }
  return { message: m.replace(/^patrimonio:\s*/, '') }   // cadastro ligado a um bem: a frase vem do Patrimônio
}
// Grava na tabela: muda só as colunas alteradas ou cria a linha. Devolve { id, error }.
async function cadTabela(tabela, d, dados) {
  if (d) return { id: d.id, error: cadErro((await imtMudar(tabela, d.id, dados)).error) }
  const { data, error } = await db.from(tabela).insert(dados).select('id').single()
  return { id: data && data.id, error: cadErro(error) }
}

// Abre o formulário: dentro da ficha para mudar o que existe (`d`) ou para uma ação sobre o item (`dentro`); em janela para cadastro novo.
// o: { T, titulo, campos, d, dentro, pref, rotulo, perigo, certo, janela (largura em px), antes (html), ligar(raiz), gravar(dados) → { id, error, aviso, desistiu }, fim(id) }
// Com `d`, `dados` traz só o que mudou.
function cadAbrir(o) {
  const { d, campos } = o, corpo = `${o.antes || ''}${cadForm(campos, d, o.pref)}`
  const j = d || o.dentro ? o.T.formulario(o.titulo, corpo, o.rotulo || 'Salvar', o.perigo) : imtJanela(o.titulo, corpo, o.rotulo || 'Salvar', o.janela || 640)
  cadLigarSe(j.el, campos)
  if (o.ligar) o.ligar(j.el)
  j.ok.addEventListener('click', async () => {
    const todos = cadLer(j.el, campos, d)
    if (!todos) return
    const dados = d ? cadMudou(campos, d, todos) : todos
    if (d && !Object.keys(dados).length) { toast('Nada foi mudado.', 'info'); j.fechar(); return }
    let r = null
    const volta = btnEspera(j.ok)
    try { r = await o.gravar(dados) } catch (e) { r = { error: e } } finally { volta() }
    if (r && r.desistiu) return
    if (!r || r.error) { toast('Não foi salvo: ' + ((r && (r.error.message || r.error)) || 'sem resposta do servidor.'), 'error'); return }
    toast(r.aviso || o.certo || 'Salvo.', r.aviso ? 'warning' : 'success')
    j.fechar()
    if (o.fim) o.fim(r.id || (d && d.id))
  })
  return j
}

// ── Ficha ───────────────────────────────────────────────────────────
function cadMostra(c, d) {
  if (c.ver) return c.ver(d)
  const v = cadValor(c, d)
  if (c.t === 'sim') return v ? 'Sim' : 'Não'
  if (_cadVazio(v)) return ''
  if (c.t === 'escolha') { const o = cadOps(c, d).find(([x]) => String(x) === String(v)); return esc(o ? o[1] : c.atual ? c.atual(d) : v) }
  if (c.t === 'marcas') { const n = Object.fromEntries(cadOps(c, d)); return esc(v.map(x => n[x] || x).join(', ')) }
  if (c.t === 'lista') return esc(v.join(', '))
  if (c.t === 'data') return esc(formatData(String(v).slice(0, 10)))
  if (c.t === 'datahora') return esc(imtDataHora(v))
  if (c.t === 'numero') return esc(Number(v).toLocaleString('pt-BR', { maximumFractionDigits: c.casas ?? 4 }) + (c.un ? ' ' + c.un : ''))
  return c.t === 'area' ? `<span class="cad-texto">${esc(v)}</span>` : esc(v)
}
// `mais`: linhas próprias da tela, no fim de cada seção: { 'Cadastro': [['Rótulo', html]] }
function cadFicha(campos, d, { titulo = 'Cadastro', mais = {}, botoes = '' } = {}) {
  const secs = new Map([[titulo, []]])
  for (const c of campos) {
    if (c.ver === false || c.t === 'senha' || c.t === 'nota' || c.so === 'novo' || (c.se && !c.se[1](d[c.se[0]]))) continue
    const s = c.sec || titulo
    if (!secs.has(s)) secs.set(s, [])
    secs.get(s).push([c.rf || c.r, cadMostra(c, d)])
  }
  for (const [s, l] of Object.entries(mais)) secs.set(s, [...(secs.get(s) || []), ...l])
  return [...secs].map(([s, l], i) => imtSec(s, imtDl(l) + (i === 0 && botoes ? `<div class="imt-docs">${botoes}</div>` : ''))).join('')
}
const cadBtn = (acao, rotulo, mais = '') => `<button type="button" class="btn btn-sm btn-secondary" data-imt-acao="${acao}"${mais}>${rotulo}</button>`
const cadLink = (href, rotulo) => `<a class="btn btn-sm btn-secondary" href="${esc(href)}">${rotulo}</a>`
// A conta de outra pessoa se muda em Usuários, que só o Super Admin abre: para os outros, sem link.
const cadConta = (id, rotulo) => appState.perfil === 'super_admin' ? cadLink(`usuarios.html?item=${encodeURIComponent(id)}`, rotulo) : ''
const cadLinhas = (l, vazio) => l.length ? `<ul class="cad-itens">${l.map(([t, sub, dir]) => `<li><span><b>${t}</b>${sub ? `<span class="imt-meta">${sub}</span>` : ''}</span>${dir ? `<span class="cad-dir">${dir}</span>` : ''}</li>`).join('')}</ul>` : `<p class="imt-nota imt-nota-1">${esc(vazio)}</p>`

// Escolha rápida no lugar do próximo passo: a tela lê com cadEscolhido(botao)
const cadEscolha = (rotulo, ops) => `<label class="imt-rot" for="cad-escolha">${esc(rotulo)}</label><select class="form-control cad-escolha" id="cad-escolha"><option value="">Escolha…</option>${ops.map(([v, r]) => `<option value="${esc(v)}">${esc(r)}</option>`).join('')}</select>`
function cadEscolhido(botao) {
  const s = botao.closest('.imt-passo').querySelector('.cad-escolha')
  if (!s.value) { toast('Escolha a pessoa.', 'warning'); s.focus() }
  return s.value
}

// ── Foto da pessoa ── moldura e menu de js/avatar-foto.js; o enquadramento é de js/foto-ajuste.js. o: { nome, url, certo }
const cadFotoHTML = o => `<div class="avatar-foto-wrap" onclick="avatarFotoClicar('cad-foto')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();avatarFotoClicar('cad-foto')}" role="button" tabindex="0" aria-label="Ver, ajustar ou trocar a foto de ${esc(o.nome)}" title="Ver, ajustar ou trocar a foto"><div class="avatar-foto-anel"></div><div class="avatar-foto">${esc(iniciais(o.nome))}</div></div>`
// trocar(pacote de fotoPacote) → { error }; aoTrocar() depois de gravar
async function cadFotoLigar(ficha, o, trocar, aoTrocar) {
  const img = ficha.querySelector('.avatar-foto')
  const ajustar = async foto => {
    if (!await fotoAjustar(await foto, { nome: o.nome, gravar: trocar })) return
    toast(o.certo || 'Foto trocada. Vale para todos os apps que a pessoa usa.', 'success')
    aoTrocar()
  }
  avatarFotoRegistrar('cad-foto', { temFoto: () => !!o.url, verFoto: () => fotoUrlAssinada(o.url), ajustar: () => ajustar(fotoDeUrl(o.url)), trocarFoto: () => {
    const i = document.createElement('input')
    Object.assign(i, { type: 'file', accept: 'image/*', id: 'cad-foto-arq', hidden: true })
    i.addEventListener('change', () => { const arq = i.files[0]; i.remove(); if (arq) ajustar(fotoDeArquivo(arq)) })
    document.body.appendChild(i); i.click()
  } })
  const url = o.url ? await fotoUrlAssinada(o.url) : null
  if (url && img) { img.style.backgroundImage = `url("${url}")`; img.textContent = '' }
}
// Põe (p) ou tira (p nulo) a foto. gravar(url | null) → { error }; antiga: endereço que sai.
async function cadFotoGravar(balde, base, p, gravar, antiga) {
  if (p) return fotoGuardar(balde, base, p, gravar, antiga)
  const r = await gravar(null)
  if (!r.error) await fotoApagar(antiga)
  return r
}
// Quem tem conta tem UMA foto só: a função do banco leva para todos os cadastros da pessoa (migration 289).
const cadFotoDaConta = (usuarioId, p, antiga) => cadFotoGravar('avatares', `${usuarioId}/${Date.now()}`, p, url => db.rpc('admin_atualizar_foto_usuario', { p_usuario_id: usuarioId, p_url: url }), antiga)

// Edge Function com a sessão de quem está logado. Devolve o que o servidor respondeu ou { error }.
async function cadServidor(funcao, corpo) {
  const { data: { session } } = await db.auth.getSession()
  if (!session?.access_token) return { error: { message: 'sua sessão expirou. Entre de novo.' } }
  const r = await fetch(`${SUPABASE_URL}/functions/v1/${funcao}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(corpo) })
  const j = await r.json().catch(() => ({}))
  return r.ok ? j : { error: { message: j.error || 'o servidor recusou.' } }
}
// Senhas provisórias recém-criadas: só aparecem aqui, uma vez. lista = [{ nome, login, login_por_cpf, senha_temp }]
function cadAcessos(lista, erros = []) {
  const j = imtJanela('Acessos criados', `<p class="imt-nota imt-nota-1">Copie agora: as senhas não aparecem de novo. Entregue cada uma só à pessoa, que troca na primeira entrada.</p>
    ${lista.length ? `<div class="table-wrap"><table><thead><tr><th>Pessoa</th><th>Login no app</th><th>Senha provisória</th></tr></thead><tbody>${lista.map(r => `<tr><td>${esc(r.nome)}</td><td>${esc(r.login)}${r.login_por_cpf ? ' (CPF)' : ''}</td><td class="imt-cod">${esc(r.senha_temp)}</td></tr>`).join('')}</tbody></table></div>` : '<p>Nenhum acesso criado.</p>'}
    ${erros.length ? `<p class="imt-erro imt-mt"><b>Não foi possível criar:</b><br>${erros.map(e => `${esc(e.nome)}: ${esc(e.erro)}`).join('<br>')}</p>` : ''}`, 'Copiar tudo', 600, { soConsulta: true })
  j.el.querySelector('.modal-footer [data-fechar]').textContent = 'Fechar'
  j.ok.hidden = !lista.length
  j.ok.addEventListener('click', () => imtCopiar(lista.map(r => `${r.nome} — login: ${r.login}${r.login_por_cpf ? ' (CPF)' : ''} — senha provisória: ${r.senha_temp}`).join('\n'), j.ok))
}

// ── Página ──────────────────────────────────────────────────────────
// A tela chama gerarLayout('Título', 'pagina') ela mesma: é por essa chamada que o inventário e os testes acham as telas de mesa.
async function cadEntrar(perfis) {
  const u = await carregarUsuario()
  if (!u) { location.href = '../index.html'; return null }
  if (perfis && !perfis.includes(u.perfil)) { location.href = 'dashboard.html'; return null }
  return u
}
function cadMontar(layout, miolo) {
  document.getElementById('app').innerHTML = `${layout}<div class="fade-in"><div id="cad-falha" role="alert"></div>${miolo}</div></div></div></div>`
  carregarLogosSidebar()
}
// Uma parte que não carregou é dita na tela: lista curta não pode parecer "não há".
function cadFalhas(partes) {
  document.getElementById('cad-falha').innerHTML = partes.filter(([r]) => r && r.error).map(([r, nome]) => `<p class="alert alert-danger">${esc(nome)} não carregaram. Atualize a página. ${esc(r.error.message || r.error)}</p>`).join('')
}

// Uma lista de cadastro. o: { id, el, acoes, chave, eu, um, varios, fem, def, lista(), agrupar, buscar (frase), novo: { rotulo, abrir },
//   mais(estreita) (html: botões ao lado do Novo), pe() (html no fim dos filtros), linha(d), titulo(d), sub(d) (html), sit(d) → [texto, nível], foto(d) (html, ao lado do nome), passo(d), corpo(d), acao(nome, d, botao), clique(ev), vazia }
function cadTela(o) {
  const a = o.fem ? 'a' : 'o', nenhum = o.fem ? 'Nenhuma' : 'Nenhum', Um = o.um[0].toUpperCase() + o.um.slice(1)
  return imtCriar({
    id: o.id, ficha: o.id + '-ficha', el: o.el, acoes: o.acoes, chave: o.chave, eu: () => o.eu, vaziaInteira: true, fichaLarga: o.fichaLarga,
    aoFechar: () => imtEndereco({ item: '' }), aoAbrir: id => imtEndereco({ item: id }),
    aoDesenhar: f => { imtAssinar(f); if (o.aoDesenhar) o.aoDesenhar(f) },
    def: o.def, lista: o.lista, agrupar: o.agrupar, agruparDe: o.agruparDe, pe: o.pe,
    textos: {
      lista: `Lista de ${o.varios}`, buscar: o.buscar, buscarRotulo: `Buscar ${o.um}`, detalhe: `Detalhe d${a} ${o.um}`, todos: o.fem ? 'Todas' : 'Todos',
      semFiltro: `${nenhum} ${o.um} com esses filtros.`, escolha: `Escolha um${o.fem ? 'a' : ''} ${o.um} na lista.`, detalheVazio: '', naoAchou: `${Um} não encontrad${a}.`,
      vazia: () => o.vazia || `${nenhum} ${o.um} cadastrad${a}.`, antigas: o.antigas,
    },
    topoAcoes: estreita => (o.mais ? o.mais(estreita) : '') + (!o.novo ? '' : estreita ? `<button type="button" class="imt-cab-b" data-cad-novo="${o.id}" aria-label="${esc(o.novo.rotulo)}">${bico('plus')}</button>` : `<button type="button" class="btn btn-primary" data-cad-novo="${o.id}">${bico('plus')} ${esc(o.novo.rotulo)}</button>`),
    linha: o.linha, buscar: async id => { const d = o.lista().find(x => x.id === id) || null; return o.completar && d ? o.completar(d) : { data: d } },
    cabeca: o.cabeca || (() => Um),
    topo: d => { const s = o.sit ? o.sit(d) : null; const txt = `<h4 class="imt-det-tit">${esc(o.titulo(d))}</h4>${o.sub ? `<p class="imt-meta">${o.sub(d)}</p>` : ''}${s ? `<p class="imt-det-sit imt-${s[1]}">${esc(s[0])}</p>` : ''}`; return `<header class="imt-det-topo">${o.foto ? `<div class="cad-pessoa">${o.foto(d)}<div>${txt}</div></div>` : txt}</header>` },
    passo: o.passo || (() => null), corpo: o.corpo, acao: o.acao,
    clique: ev => { if (o.novo && ev.target.closest('[data-cad-novo]')) o.novo.abrir(); else if (o.clique) o.clique(ev) },
  })
}
// Abas de listas: telas = { id da aba: tela }; aba sem lista entra em `outras` { id: aoMostrar() }
function cadAbas(telas, outras = {}) {
  const A = imtAbas(document.querySelector('.fade-in'), (id, perguntar) => {
    if (perguntar) return telas[A.atual] ? telas[A.atual].podeDescartar() : undefined
    for (const [k, T] of Object.entries(telas)) T.mostrar(k === id)
    imtEndereco({ item: '' })
    if (outras[id]) outras[id]()
  })
  return A
}

if (typeof module !== 'undefined') module.exports = { cadMudou, cadErro }
