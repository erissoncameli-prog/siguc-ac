// ── Fotos e vídeos da tela de entrada ───────────────────────────────────────
// Usado por index.html e pela prévia de Configurações › Tela inicial (js/configuracoes-tela-inicial.js): o que se vê na prévia
// é o que o público vê. A lista vem de config_sistema.dados.tela_inicial (migration 431), gravada só por tela_inicial_salvar().
//
//   item = { tipo: 'foto'|'video', url, capa?, legenda?, credito?, foco? }
//
// - Baixa só o item da vez e o próximo; arquivo que não abre é pulado, sem buraco na tela.
// - Foto fica 6 s; vídeo toca até o fim e começa sem som (o navegador não deixa começar com som). Vídeo com som ganha um botão
//   para ligar; ao acabar, o som se desliga. Um item só não troca (vídeo repete).
// - Nasce PARADO com "reduzir movimento", economia de dados ou rede de celular: mostra o 1º (vídeo = a capa) e a pessoa segue
//   pelos pontos ou pelo botão. O botão de pausar existe sempre que algo se mexe.
// - Texto do cadastro entra por textContent, nunca como HTML.
const TelaInicial = (() => {
  const SEGUNDOS = 6, SUMIR = 1500
  const FOCO = { esquerda: '15% 50%', direita: '85% 50%', alto: '50% 15%', baixo: '50% 85%' }
  const PARAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>'
  const TOCAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>'

  const MUDO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5"/></svg>'
  const SOM = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.3a8 8 0 0 1 0 11.4"/></svg>'
  const temSom = v => !!(v.mozHasAudio || v.webkitAudioDecodedByteCount > 0 || v.audioTracks?.length)

  function nasceParado() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return true
    const c = navigator.connection
    return !!c && (c.saveData || c.type === 'cellular' || /[23]g$/.test(c.effectiveType || ''))
  }

  // palco = onde ficam as imagens; texto = legenda e crédito; controles = pausar e pontos
  function montar({ palco, texto, controles }, itens, { inicio = 0 } = {}) {
    const n = itens.length, pecas = new Map(), ruins = new Set()
    let atual = -1, parado = nasceParado(), vez = 0, relogio = 0, vivo = true, botao = null, somBt = null, som = false, pontos = []

    function peca(i) {
      if (pecas.has(i)) return pecas.get(i)
      const it = itens[i], video = it.tipo === 'video', el = document.createElement(video ? 'video' : 'img')
      el.className = 'ti-item'
      el.style.objectPosition = FOCO[it.foco] || '50% 50%'
      let pronto
      if (video) {
        el.muted = true; el.defaultMuted = true; el.playsInline = true; el.loop = n === 1
        el.setAttribute('aria-label', it.legenda || 'Vídeo da tela inicial')
        if (it.capa) el.poster = it.capa
        el.preload = parado && it.capa ? 'none' : 'auto'
        pronto = new Promise((ok, erro) => {
          el.addEventListener('error', () => erro(new Error('vídeo não abriu')), { once: true })
          if (it.capa) ok(); else el.addEventListener('loadedmetadata', ok, { once: true })   // loadeddata: no iPhone só vem depois de tocar
        })
        el.addEventListener('ended', () => {
          if (i !== atual) return
          if (n === 1) { ligarSom(false); if (!parado) seguir() } else if (!parado) proximo()
        })
        const ouvir = () => { if (!temSom(el)) return; el.removeEventListener('timeupdate', ouvir); el.dataset.som = '1'; if (i === atual) pintarControles() }
        el.addEventListener('timeupdate', ouvir)
        el.addEventListener('error', () => { ruins.add(i); if (i === atual) proximo() }, { once: true })
        el.src = it.url
      } else {
        el.alt = it.legenda || ''
        el.src = it.url
        pronto = el.decode()
      }
      pronto.catch(() => {})
      palco.appendChild(el)
      const p = { el, pronto, video }
      pecas.set(i, p)
      return p
    }

    function soltar(i) {
      const p = pecas.get(i); if (!p) return
      pecas.delete(i)
      if (p.video) { p.el.pause(); p.el.removeAttribute('src'); p.el.load() }
      p.el.remove()
    }

    async function ir(alvo, passo = 1) {
      if (!vivo || !n) return
      const i = (alvo + n) % n, minha = ++vez
      clearTimeout(relogio)
      if (ruins.size >= n) return pintarControles()
      if (ruins.has(i)) return ir(i + passo, passo)
      try { await peca(i).pronto } catch (_) { ruins.add(i); soltar(i); return minha === vez ? ir(i + passo, passo) : undefined }
      if (!vivo || minha !== vez) return
      const antes = atual
      if (antes !== i) ligarSom(false)
      atual = i
      palco.parentElement?.classList.toggle('ti-em-video', !!pecas.get(i).video)
      for (const [k, p] of pecas) p.el.classList.toggle('ti-ativo', k === i)
      if (antes !== i && pecas.get(antes)?.video) pecas.get(antes).el.pause()
      if (pecas.get(i).video && antes !== i) try { pecas.get(i).el.currentTime = 0 } catch (_) { /* ainda sem dados */ }
      pintarTexto(); pintarControles(); seguir()
      if (n > 1) {
        const prox = (i + 1) % n
        if (!parado && !ruins.has(prox)) peca(prox)
        // depois da passagem, fica só o que está na tela e o próximo
        setTimeout(() => { if (vivo && atual === i) for (const k of [...pecas.keys()]) if (k !== i && k !== prox) soltar(k) }, SUMIR)
      }
    }
    const proximo = () => ir(atual + 1)

    function ligarSom(on) {
      const p = pecas.get(atual); som = on && !!p?.video
      if (!p?.video) return
      p.el.muted = !som; p.el.loop = n === 1 && !som
    }

    function seguir() {
      clearTimeout(relogio)
      const p = pecas.get(atual), minha = vez; if (!p) return
      if (parado || document.hidden) { if (p.video) p.el.pause(); return }
      if (!p.video) { if (n > 1) relogio = setTimeout(proximo, SEGUNDOS * 1000); return }
      // navegador que recusa tocar sozinho ou vídeo que não chega: conta como foto e segue
      p.el.play().catch(() => { if (n > 1 && !parado && minha === vez) { clearTimeout(relogio); relogio = setTimeout(proximo, SEGUNDOS * 1000) } })
      if (n > 1) relogio = setTimeout(() => { if (p.el.readyState < 3) proximo() }, SEGUNDOS * 2000)
    }

    function pintarTexto() {
      if (!texto) return
      const it = itens[atual] || {}
      texto.replaceChildren(...[['ti-legenda', it.legenda], ['ti-credito', it.credito]].filter(x => x[1]).map(([c, t]) => {
        const s = document.createElement('span'); s.className = c; s.textContent = t; return s
      }))
    }

    function pintarControles() {
      if (!controles) return
      const mexe = n > 1 || (itens[0]?.tipo === 'video')
      controles.hidden = !mexe || ruins.size >= n
      if (controles.hidden) return
      if (!botao) {
        botao = document.createElement('button'); botao.type = 'button'; botao.className = 'ti-pausar'
        botao.addEventListener('click', () => { parado = !parado; pintarControles(); if (!parado && n > 1 && !ruins.has((atual + 1) % n)) peca((atual + 1) % n); seguir() })
        pontos = n > 1 ? itens.map((it, i) => {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'ti-ponto'
          b.setAttribute('aria-label', `Mostrar ${it.tipo === 'video' ? 'o vídeo' : 'a foto'} ${i + 1} de ${n}${it.legenda ? ': ' + it.legenda : ''}`)
          b.addEventListener('click', () => ir(i)); return b
        }) : []
        somBt = document.createElement('button'); somBt.type = 'button'; somBt.className = 'ti-pausar ti-som'
        somBt.addEventListener('click', () => { ligarSom(!som); if (som) parado = false; pintarControles(); seguir() })
        controles.replaceChildren(botao, ...pontos)
      }
      const v = pecas.get(atual); if (v?.video && v.el.dataset.som) { if (!somBt.isConnected) botao.after(somBt) } else somBt.remove()
      somBt.innerHTML = som ? SOM : MUDO; somBt.title = som ? 'Desligar o som' : 'Ligar o som'; somBt.setAttribute('aria-label', somBt.title)
      botao.innerHTML = parado ? TOCAR : PARAR
      botao.setAttribute('aria-label', parado ? 'Passar as imagens' : 'Parar as imagens')
      botao.title = botao.getAttribute('aria-label')
      pontos.forEach((b, i) => { b.hidden = ruins.has(i); if (i === atual) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current') })
    }

    const aoTrocarAba = () => seguir()
    document.addEventListener('visibilitychange', aoTrocarAba)
    palco.replaceChildren(); texto?.replaceChildren(); if (controles) { controles.replaceChildren(); controles.hidden = true }
    ir(Math.min(inicio, Math.max(n - 1, 0)))

    return {
      get atual() { return atual },
      get parado() { return parado },
      ir, passar: d => ir(atual + d, d),
      // legenda, crédito e enquadramento mudados sem trocar o arquivo (prévia de Configurações)
      refrescar() { for (const [i, p] of pecas) p.el.style.objectPosition = FOCO[itens[i]?.foco] || '50% 50%'; pintarTexto() },
      desmontar() { ligarSom(false); palco.parentElement?.classList.remove('ti-em-video'); vivo = false; vez++; clearTimeout(relogio); document.removeEventListener('visibilitychange', aoTrocarAba); for (const k of [...pecas.keys()]) soltar(k); texto?.replaceChildren(); controles?.replaceChildren() },
    }
  }

  // Tela de entrada: pinta na hora com a cópia do aparelho e troca se o cadastro mudou. Sem cadastro nem internet, fica o
  // fundo verde. `ler` devolve { tela, logos } de config_sistema.
  const COPIA = 'siguc_tela_inicial'
  function entrada({ palco, texto, controles, placa }, ler) {
    let c = null, pintado = ''
    const pintar = d => {
      const itens = Array.isArray(d?.tela?.itens) ? d.tela.itens : [], cara = JSON.stringify([itens, d?.logos || null])
      if (cara === pintado) return
      pintado = cara
      c?.desmontar()
      c = montar({ palco, texto, controles }, itens)
      logosJustas(d?.logos).then(async l => {
        const claras = await Promise.all(l.map(x => logoNoEscuro(x.src).catch(() => null))), solta = claras.every(Boolean)   // uma que não dê: as duas na placa
        if (!l.length || cara !== pintado) return
        placa.replaceChildren(...l.map((x, k) => { const i = new Image(); i.alt = x.nome; i.src = solta ? claras[k] : x.src; return i })); placa.classList.toggle('sem-placa', solta); placa.hidden = false
      })
    }
    try { const g = JSON.parse(localStorage.getItem(COPIA)); if (g) pintar(g) } catch (_) { /* sem cópia */ }
    ler().then(({ data, error }) => {
      if (error || !data) return
      const d = { tela: data.tela, logos: data.logos }
      pintar(d)
      try { localStorage.setItem(COPIA, JSON.stringify(d)) } catch (_) { /* navegação privada */ }
    }).catch(() => {})
    document.addEventListener('keydown', e => {
      if (e.target.closest?.('input,textarea,select,[contenteditable]') || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'ArrowRight') c?.passar(1)
      if (e.key === 'ArrowLeft') c?.passar(-1)
    })
  }

  return { montar, entrada }
})()
