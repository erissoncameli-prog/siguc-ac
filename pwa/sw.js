// ── SIGUC — Service Worker (compartilhado por Brigadas, Biomonitor,
// Frota, Água, Diagnóstico Socioeconômico e Projetos em campo) ─────────────────────────────────────────────────────────
// Um único arquivo, mas cache e versão isolados por app: cada página
// registra este script com um `scope` próprio (ver registerServiceWorker
// em cada .html), e o SW usa esse scope para decidir de qual app se
// trata. Assim, subir a versão de UM app não invalida o cache dos
// outros dois — cada um só apaga caches com o próprio prefixo.

const SCOPE = self.registration.scope
const APP = SCOPE.includes('/pages/biomonitor.html') ? 'biomonitor'
  : SCOPE.includes('/pages/frota-app.html') ? 'frota'
  : SCOPE.includes('/pages/agua-app.html') ? 'agua'
  : SCOPE.includes('/pages/socio-app.html') ? 'socio'
  : SCOPE.includes('/pages/projeto-campo.html') ? 'projetos'
  : SCOPE.includes('/pages/pesquisa-campo.html') ? 'pesquisa'
  : 'brigadas'

// Ao concluir uma implementação que toque arquivos web de um app,
// incrementar SÓ o número daquele app (vN → vN+1) — não precisa mexer
// nos outros dois.
const VERSOES = { brigadas: 292, biomonitor: 98, frota: 144, agua: 67, socio: 12, projetos: 6, pesquisa: 10 }
const CACHE = `siguc-${APP}-v${VERSOES[APP]}`

const SHELLS = {
  brigadas: [
    '/pages/brigada.html',
    '/css/guia-app.css',
    '/js/guia-app.js',
    '/js/brigada-guias.js',
    '/css/brigada.css',
    '/css/global.css',
    '/css/avatar-foto.css',
    '/css/foto-ajuste.css',
    '/css/pin-baralho.css',
    '/css/luz-nav.css',
    '/css/logos-app.css',
    '/css/barra-vidro.css',
    '/js/config.js',
    '/js/foto-otimizar.js',
    '/js/fotos-privadas.js',
    '/js/avatar-foto.js',
    '/js/foto-ajuste.js',
    '/js/pin-baralho.js',
    '/js/luz-nav.js',
    '/js/logo-justa.js',
    '/js/app-versao.js',
    '/js/lgpd.js',
    '/js/lgpd-campo.js',
    '/js/qrcode-generator.js',
    '/js/brigada-offline.js',
    '/js/brigada-sync.js',
    '/js/brigada-captura.js',
    '/js/brigada-area.js',
    '/js/brigada-fauna.js',
    '/js/brigada-participantes.js',
    '/pwa/icons/mascote.png',
    '/pwa/icons/mascote-copa.png',
    '/pwa/icons/cbmac.jpg',
    '/data/municipios_acre.geojson',
    '/pwa/icons/fauna/mamifero.png',
    '/pwa/icons/fauna/ave.png',
    '/pwa/icons/fauna/reptil.png',
    '/pwa/icons/fauna/anfibio.png',
    '/pwa/icons/fauna/peixe.png',
    '/pwa/icons/fauna/invertebrado.png',
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  ],
  biomonitor: [
    '/pages/biomonitor.html',
    '/css/biomonitor.css',
    '/css/avatar-foto.css',
    '/css/foto-ajuste.css',
    '/css/pin-baralho.css',
    '/css/luz-nav.css',
    '/css/logos-app.css',
    '/css/barra-vidro.css',
    '/js/config.js',
    '/js/foto-otimizar.js',
    '/js/fotos-privadas.js',
    '/js/avatar-foto.js',
    '/js/foto-ajuste.js',
    '/js/pin-baralho.js',
    '/js/luz-nav.js',
    '/js/logo-justa.js',
    '/js/app-versao.js',
    '/js/lgpd.js',
    '/js/lgpd-campo.js',
    '/js/qrcode-generator.js',
    '/js/guia-app.js',
    '/js/biomonitor-biometria-figura.js',
    '/js/biomonitor-guias.js',
    '/js/biomonitor-offline.js',
    '/js/biomonitor-sync.js',
    '/js/biomonitor-alertas.js',
    '/js/brigada-captura.js',
    '/js/biomonitor-timeline.js',
    '/js/biomonitor-pdf-fonts.js',
    '/js/relatorio-cabecalho-pdf.js',
    '/js/biomonitor-especies.js',
    '/js/biomonitor-fechamento.js',
    '/css/biomonitor-fechamento.css',
    '/js/biomonitor-relatorio-ninho.js',
    '/js/compartilhar-arquivo.js',
    '/js/biomonitor-relatorio-campo.js',
    '/js/biomonitor-equipamentos.js',
    '/js/etiqueta-termica.js',
    '/js/biomonitor-etiqueta.js',
    '/js/biomonitor-quelonios.js',
    '/css/guia-app.css',
    '/pwa/icons/biomonitor-logo.png',
    '/js/vendor/jspdf-2.5.2.umd.min.js',
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  ],
  frota: [
    '/pages/frota-app.html',
    '/css/guia-app.css',
    '/js/guia-app.js',
    '/js/frota-guias.js',
    '/pwa/icons/logo-frota.png',
    '/css/global.css',
    '/css/avatar-foto.css',
    '/css/foto-ajuste.css',
    '/css/pin-baralho.css',
    '/css/luz-nav.css',
    '/css/logos-app.css',
    '/css/barra-vidro.css',
    '/css/frota-app.css',
    '/css/frota-motorista.css',
    '/js/tema.js',
    '/js/observability.js',
    '/js/queryLogger.js',
    '/js/config.js',
    '/js/foto-otimizar.js',
    '/js/qrcode-generator.js',
    '/js/frota-wise.js',
    '/js/app-erros.js', '/js/frota-atualiza.js',
    '/js/leitor-foto.js', '/js/leitor-foto-painel.js', '/js/frota-cupom.js', '/js/vendor/zxing-3.1.9.reader.js', '/js/vendor/ort-1.18.0.wasm-core.min.js',
    '/js/frota-campo.js',
    '/js/frota-offline.js',
    '/js/frota-sync.js',
    '/js/frota-casca.js',
    '/js/frota-cargas.js',
    '/js/frota-registros.js',
    '/js/frota-motorista.js',
    '/js/frota-solicitante.js',
    '/js/frota-gestor.js',
    '/js/frota-perfil.js',
    '/js/frota-acesso.js',
    '/js/frota-notif-local.js',
    '/js/fotos-privadas.js',
    '/js/avatar-foto.js',
    '/js/foto-ajuste.js',
    '/js/pin-baralho.js',
    '/js/luz-nav.js',
    '/js/logo-justa.js',
    '/js/lgpd.js',
    '/js/lgpd-campo.js',
    '/js/frota-consumo.js',
    '/js/frota-passageiros.js',
    '/js/frota-viagens-status.js',
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  ],
  agua: [
    '/pages/agua-app.html',
    '/css/agua-app.css',
    '/css/avatar-foto.css',
    '/css/foto-ajuste.css',
    '/css/pin-baralho.css',
    '/css/guia-app.css',
    '/css/luz-nav.css',
    '/css/logos-app.css',
    '/css/barra-vidro.css',
    '/js/config.js',
    '/js/foto-otimizar.js',
    '/js/fotos-privadas.js',
    '/js/avatar-foto.js',
    '/js/foto-ajuste.js',
    '/js/pin-baralho.js',
    '/js/luz-nav.js',
    '/js/logo-justa.js',
    '/js/app-versao.js',
    '/js/lgpd.js',
    '/js/lgpd-campo.js',
    '/js/qrcode-generator.js',
    '/js/guia-app.js',
    '/js/agua-guias.js',
    '/js/agua-campo.js',
    '/js/agua-campanha.js',
    '/js/agua-offline.js',
    '/js/agua-sync.js',
    '/js/etiqueta-termica.js',
    '/js/agua-etiqueta.js',
    '/js/brigada-captura.js',
    '/js/grafico-teclado.js',
    '/js/agua-iqa-visual.js',
    '/js/agua-alertas.js',
    '/js/agua-rio.js',
    '/pwa/icons/icon-agua-512.png',
    '/js/config-sistema.js',
    '/js/biomonitor-pdf-fonts.js',
    '/js/relatorio-cabecalho-pdf.js',
    '/js/agua-relatorio-dados.js',
    '/js/agua-relatorio-pdf.js',
    '/js/compartilhar-arquivo.js',
    '/js/vendor/jspdf-2.5.2.umd.min.js',
    '/js/vendor/jspdf-autotable-3.8.4.min.js',
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  ],
  // Diagnóstico Socioeconômico (Fase 3). Ainda sem APK: o
  // apk-auto-trigger.yml só avisa e pula app sem workflow mapeado.
  socio: [
    '/pages/socio-app.html',
    '/css/guia-app.css',
    '/js/guia-app.js',
    '/js/socio-guias.js',
    '/css/socio-app.css',
    '/css/pin-baralho.css',
    '/css/luz-nav.css',
    '/css/logos-app.css',
    '/js/config.js',
    '/js/fotos-privadas.js',
    '/js/lgpd.js',
    '/js/lgpd-campo.js',
    '/js/foto-otimizar.js',
    '/js/brigada-captura.js',
    '/js/pin-baralho.js',
    '/js/luz-nav.js',
    '/js/logo-justa.js',
    '/js/socio-regras.js',
    '/js/socio-form.js',
    '/js/socio-offline.js',
    '/js/socio-sync.js',
    '/pwa/manifest-socio.json',
    '/pwa/icons/icon-socio-192.png',
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  ],
  // Pesquisa em campo (docs/pesquisa/plano.md, Fase 4). Sem APK. Base visual css/socio-app.css: mudou ela, subir também aqui.
  pesquisa: [
    '/pages/pesquisa-campo.html',
    '/css/socio-app.css',
    '/css/pesquisa-campo.css',
    '/css/pin-baralho.css',
    '/css/luz-nav.css',
    '/css/logos-app.css',
    '/css/guia-app.css',
    '/js/guia-app.js',
    '/js/pesquisa-campo-guias.js',
    '/js/config.js',
    '/js/pin-baralho.js',
    '/js/luz-nav.js',
    '/js/logo-justa.js',
    '/js/qrcode-generator.js',
    '/js/qr-scanner.js',
    '/js/vendor/jsqr-1.4.0.js',
    '/js/pesquisa-regras.js',
    '/js/pesquisa-impressos.js',
    '/js/foto-otimizar.js',
    '/js/pesquisa-campo-coletas.js',
    '/js/pesquisa-campo-pesquisas.js',
    '/js/pesquisa-campo.js',
    '/pwa/manifest-pesquisa.json',
    '/pwa/icons/icon-pesquisa-192.png',
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  ],
  // Projetos do Mapa das UCs em campo (WebGIS, etapa 7d). Sem APK: o apk-auto-trigger.yml só
  // avisa e pula. Usa a base visual css/socio-app.css: mudou ela, subir também este contador.
  projetos: [
    '/pages/projeto-campo.html',
    '/css/guia-app.css',
    '/js/guia-app.js',
    '/js/projeto-campo-guias.js',
    '/css/socio-app.css',
    '/css/projeto-campo.css',
    '/css/pin-baralho.css',
    '/css/luz-nav.css',
    '/css/logos-app.css',
    '/js/config.js',
    '/js/pin-baralho.js',
    '/js/luz-nav.js',
    '/js/logo-justa.js',
    '/js/vendor/turf-6.5.0.min.js',
    '/js/projeto-campo-offline.js',
    '/js/projeto-campo-sync.js',
    '/js/projeto-campo.js',
    '/data/uc_acre.geojson',
    '/data/municipios_acre.geojson',
    '/pwa/manifest-projetos.json',
    '/pwa/icons/icon-projetos-192.png',
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  ],
}
const APP_SHELL = SHELLS[APP]

// ── Install: pré-cache do app shell (resiliente a falhas de CDN) ─
self.addEventListener('install', ev => ev.waitUntil(instalar()))

// Tudo ou nada: com um arquivo faltando a versão nova não entra e a antiga, inteira, continua valendo.
// O que já baixou fica no cache da versão, e a próxima tentativa só busca o que falta.
async function instalar() {
  const c = await caches.open(CACHE)
  const buscar = async url => { if (!await c.match(url)) await c.add(new Request(url, { cache: 'reload' })) }
  await Promise.all(APP_SHELL.filter(u => u.startsWith('/')).map(u => buscar(u).catch(() => buscar(u))))
  // De fora (biblioteca do Supabase no CDN): se não vier, leva a cópia da versão anterior.
  await Promise.all(APP_SHELL.filter(u => !u.startsWith('/')).map(async u => {
    try { await c.add(u) } catch (e) { const antes = await caches.match(u); if (antes) await c.put(u, antes) }
  }))
  await self.skipWaiting()
}

// ── Mensagem do app: ativar nova versão imediatamente ───────
self.addEventListener('message', ev => {
  if (ev.data?.type === 'SKIP_WAITING') self.skipWaiting()
})

// ── Activate: remove só caches antigos DESTE app (não mexe no
// cache dos outros dois, que compartilham o mesmo Cache Storage
// de origem) ─────────────────────────────────────────────────
self.addEventListener('activate', ev => {
  ev.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k.startsWith(`siguc-${APP}-`) && k !== CACHE).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  )
})

// ── Fetch: cache-first para assets; network-first para API ───
self.addEventListener('fetch', ev => {
  const url = new URL(ev.request.url)

  // Leitor de fotos: quem guarda é js/leitor-foto.js; aqui seriam mais 5,5 MB a cada versão.
  if (url.pathname.startsWith('/js/vendor/leitor/')) return

  // Supabase, config de ambiente e chamadas dinâmicas de API (ex.: POST
  // /api/overpass): network-first sem cache. Tiles GET de /api/ seguem no
  // fluxo cache-first abaixo (bom para /api/mapbiomas-tile e /api/meteo).
  if (url.hostname.endsWith('.supabase.co') || url.pathname === '/api/env'
      || (url.pathname.startsWith('/api/') && ev.request.method !== 'GET')) {
    ev.respondWith(
      fetch(ev.request).catch(() =>
        new Response(JSON.stringify({ error: 'offline' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    )
    return
  }

  // App shell: cache-first, atualiza em background.
  // IMPORTANTE: caches.match(request) sem escopo procura em TODOS os
  // Caches da origem (inclusive dos outros 2 apps, que cacheiam as
  // mesmas URLs compartilhadas como /js/config.js) — isso quebrava o
  // isolamento por app documentado no topo do arquivo, podendo servir
  // um asset velho de um app desatualizado para outro já atualizado.
  // Restringe a busca só ao cache da versão atual DESTE app.
  // Arquivo do shell só muda com a versão: atualizar um a um misturava HTML novo com JS antigo
  // quando o sinal caía no meio.
  ev.respondWith(responder(ev, url))
})

async function responder(ev, url) {
  const c = await caches.open(CACHE)
  const guardado = await c.match(ev.request)
  if (guardado && APP_SHELL.includes(url.origin === self.location.origin ? url.pathname : url.href)) return guardado
  const rede = fetch(ev.request).then(resp => {
    if (resp.ok && ev.request.method === 'GET') {
      const copia = resp.clone()          // antes de entregar: depois o corpo já foi lido
      ev.waitUntil(c.put(ev.request, copia).catch(() => {}))
    }
    return resp
  })
  if (!guardado) return rede
  ev.waitUntil(rede.catch(() => {}))
  return guardado
}

// ── Background Sync: dispara sync nos clientes ───────────────
self.addEventListener('sync', ev => {
  if (ev.tag === 'sync-registros') {
    ev.waitUntil(
      self.clients.matchAll({ includeUncontrolled: true }).then(clients =>
        clients.forEach(c => c.postMessage({ type: 'BACKGROUND_SYNC' }))
      )
    )
  }
})

// ── Push (futuro: notificações de alertas CIGMA) ─────────────
self.addEventListener('push', ev => {
  const data = ev.data?.json() ?? {}
  ev.waitUntil(
    self.registration.showNotification(data.title ?? 'Sigabio', {
      body: data.body ?? '',
      icon: APP === 'brigadas' ? '/pwa/icons/icon-192.png' : `/pwa/icons/icon-${APP}-192.png`,
      badge: APP === 'brigadas' ? '/pwa/icons/icon-192.png' : `/pwa/icons/icon-${APP}-192.png`,
      data: { url: data.url ?? '/', notif: data.notif ?? null, meta: data.meta ?? null },
      ...(data.notif ? { tag: data.notif, renotify: true } : {}), // aviso atualizado troca o anterior na barra do celular
    })
  )
})

// Clique na notificação: se o app já estiver aberto, FOCA a janela e manda
// a notificação por postMessage (o app roteia pelo tipo, sem abrir aba nova
// nem cair no login). Só abre janela nova quando não há app aberto.
// Compat: versões antigas guardavam só a string da URL em `data`.
self.addEventListener('notificationclick', ev => {
  ev.notification.close()
  const d = ev.notification.data
  const url = (d && typeof d === 'object' ? d.url : d) || '/'
  const notif = (d && typeof d === 'object') ? d.notif : null
  const meta = (d && typeof d === 'object') ? d.meta : null
  const base = String(url).split('?')[0]
  ev.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const alvo = wins.find(c => c.url.includes(base))
    if (alvo) {
      await alvo.focus()
      alvo.postMessage({ type: 'NOTIF_OPEN', notif, meta, url })
      return
    }
    await self.clients.openWindow(url)
  })())
})
