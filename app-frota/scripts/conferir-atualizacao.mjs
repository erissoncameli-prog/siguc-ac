// ── SIGUC Frota — confere a atualização sem APK num Android de verdade (emulador do GitHub Actions) ──
// Uso: node scripts/conferir-atualizacao.mjs <pasta>, com o emulador no ar. A pasta tem app-1.apk (0.0.1), app-6.apk (0.0.6) e, para
// cada pacote, web-N.zip + web-N.md: 2 = boa, 3 = não abre e mexe no banco interno, 4 = assinada por outra chave.
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const PASTA = process.argv[2], PKG = 'br.gov.ac.sema.siguc.frota', PORTA = 8099
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 256e6, stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const vivo = () => { try { return adb('shell', 'pidof', PKG) } catch { return '' } }
const espera = ms => new Promise(r => setTimeout(r, ms))
let n = 0
const ok = (c, nome) => { if (!c) throw new Error('FALHOU: ' + nome); console.log(`ok ${++n}  ${nome}`) }
const servidor = createServer((q, r) => { try { r.end(readFileSync(join(PASTA, q.url.replace(/[^\w.-]/g, '')))) } catch { r.statusCode = 404; r.end() } }).listen(PORTA)

// Fala com a WebView pelo protocolo de depuração (só o APK de debug o abre)
async function naTela(codigo) {
  const pid = adb('shell', 'pidof', PKG)
  adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`)
  // http de propósito: é a porta do adb nesta máquina, nada sai para a rede, e a depuração da WebView não oferece https
  // nosemgrep: typescript.react.security.react-insecure-request.react-insecure-request
  const alvo = (await (await fetch('http://127.0.0.1:9333/json')).json()).find(p => p.type === 'page')
  const ws = new WebSocket(alvo.webSocketDebuggerUrl)
  await new Promise((s, e) => { ws.onopen = s; ws.onerror = () => e(new Error('sem depuração')) })
  try {
    return await new Promise((s, e) => {
      setTimeout(() => e(new Error('a tela não respondeu')), 60000).unref()
      ws.onclose = () => e(new Error('a tela mudou'))
      ws.onmessage = m => { const { id, result } = JSON.parse(m.data); if (id === 1) result.exceptionDetails ? e(new Error(result.exceptionDetails.exception?.description || 'erro na tela')) : s(result.result.value) }
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: codigo, awaitPromise: true, returnByValue: true } }))
    })
  } finally { ws.onclose = null; ws.close() }
}
async function ate(codigo, nome, prazo = 60000) {
  const t0 = Date.now(); let ultimo
  while (Date.now() - t0 < prazo) {
    if (!vivo()) throw new Error(`FALHOU: ${nome}. O Android fechou o app`)
    try { ultimo = await naTela(codigo); if (ultimo) return ok(true, `${nome} (${((Date.now() - t0) / 1000).toFixed(0)} s)`) } catch (e) { ultimo = e.message }
    await espera(500)
  }
  throw new Error(`FALHOU: ${nome}. Último retorno: ${JSON.stringify(ultimo)}`)
}
const abrir = () => adb('shell', 'am', 'start', '-W', '-n', `${PKG}/.MainActivity`)
const reabrir = async () => { adb('shell', 'am', 'force-stop', PKG); await espera(800); abrir() }
const noLogin = v => `window.FROTA_BUILD === 'v${v} (app)' && typeof fVersaoAtualApp === 'function' && document.getElementById('tela-login-frota').hidden === false`
// Responde no lugar do site: esta é a versão nova
const oferecer = (v, i, min) => {
  const web = { ...JSON.parse(readFileSync(join(PASTA, `web-${i}.md`), 'utf8').match(/<!-- web (\{.*?\}) -->/)[1]), url: `http://10.0.2.2:${PORTA}/web-${i}.zip` }
  if (min) web.nativo_min = min
  return `window.fetch = (f => (u, o) => String(u).startsWith(FAT_URL) ? Promise.resolve(new Response(${JSON.stringify(JSON.stringify({ versao: v, apk: 'x', web }))})) : f(u, o))(window.fetch);`
}
const baixados = `Capacitor.Plugins.LiveUpdate.getDownloadedBundles().then(r => r.bundleIds.sort().join())`

try {
  adb('install', '-r', join(PASTA, 'app-1.apk')); abrir()
  await ate(noLogin('0.0.1'), 'APK 0.0.1 abre com as telas que vieram nele')
  await naTela(`fOfflineSetConfig('conferencia', 'guardado')`)

  ok((await naTela(oferecer('0.0.2', 2) + `fatProcurar(true).then(r => r && r.estado)`)) === 'pronta', 'baixa, confere a assinatura e deixa a 0.0.2 pronta')
  ok(await naTela(noLogin('0.0.1')), 'não troca com o app aberto')
  await reabrir()
  await ate(noLogin('0.0.2'), 'na abertura seguinte entra a 0.0.2')
  ok((await naTela(`fOfflineGetConfig('conferencia')`)) === 'guardado', 'o que estava guardado no celular continua lá')

  ok((await naTela(oferecer('0.0.3', 3) + `fatProcurar(true).then(r => r && r.estado)`)) === 'pronta', 'baixa a 0.0.3, que não abre')
  await reabrir()
  await ate(`window.FROTA_BUILD === 'v0.0.3 (app)'`, 'a 0.0.3 entra e fica parada', 20000)
  await reabrir() // o que a pessoa faz quando o app fica em branco
  await ate(noLogin('0.0.2'), 'sozinho, o app volta para a 0.0.2, e não para a do APK', 90000)
  ok((await naTela(`fOfflineGetConfig('conferencia')`)) === 'guardado', 'mesmo com o banco interno mexido pela 0.0.3, o que estava guardado abre')
  ok((await naTela(oferecer('0.0.3', 3) + `fatGuardar({ visto: 0 }), fatProcurar().then(r => r && r.estado)`)) === 'recusada', 'não tenta a 0.0.3 de novo sozinho')
  await reabrir()
  await ate(noLogin('0.0.2'), 'e segue abrindo na 0.0.2')

  ok((await naTela(oferecer('0.0.4', 4) + `fatProcurar(true).then(r => r === null ? 'nada' : r.estado)`)) === 'nada', 'pacote assinado por outra chave é recusado')
  ok((await naTela(`fatLer().recusada`)) === '0.0.4' && !(await naTela(baixados)).includes('0.0.4'), 'e não fica no celular')
  ok((await naTela(oferecer('0.0.5', 2, '0.0.9') + `fatProcurar(true).then(r => r.estado)`)) === 'apk', 'pacote que precisa de Android novo oferece o APK')

  adb('install', '-r', join(PASTA, 'app-6.apk')); abrir()
  await ate(noLogin('0.0.6'), 'APK novo por cima: valem as telas dele')
  await ate(`${baixados}.then(b => b === '')`, 'e os pacotes antigos saem do celular')
  ok((await naTela(`fOfflineGetConfig('conferencia')`)) === 'guardado', 'com tudo o que estava guardado')
  console.log(`${n} conferências ok`)
} catch (e) {
  console.error(e.message)
  // O que o Android registrou do app: queda, morte do processo e o que o plugin fez
  const linhas = adb('logcat', '-d', '-b', 'main,system,crash,events', '-v', 'time').split('\n')
  console.error(linhas.filter(l => /LiveUpdate|AndroidRuntime|\bDEBUG\b|libc  |lowmemory|lmkd|am_(kill|proc_died|crash|anr|low_memory)|ActivityManager.*Killing|Capacitor\/Console/.test(l) || (/siguc/.test(l) && !/local request|\/Capacitor/.test(l))).slice(-140).map(l => l.slice(0, 260)).join('\n'))
  process.exitCode = 1
} finally { servidor.close() }
