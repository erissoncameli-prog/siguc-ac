// ── App Frota — atualização sem baixar APK ────────────────────────────────────────────────
// O pacote de telas da versão nova é baixado por trás, conferido pela assinatura do próprio APK e usado na próxima abertura.
// APK novo só quando muda a parte do Android. Quem guarda, confere e desfaz é o plugin LiveUpdate (@capawesome, MIT), que não
// fala com servidor nenhum por conta própria.
//
// Este arquivo não depende de nenhum outro do app, de propósito: se uma tela quebrar, é por aqui que chega o conserto.
// Fora do APK nada disto age (o navegador tem o service worker).

const FAT_URL = 'https://siguc-ac.vercel.app/api/apk-latest?app=frota&info=1'
const FAT_CHAVE = 'siguc_frota_atualizacao' // { recusada, visto, oferecida, apk }
const FAT_ESPERA = 60 * 60e3
const fatLer = () => { try { return JSON.parse(localStorage.getItem(FAT_CHAVE)) || {} } catch (e) { return {} } }
const fatGuardar = x => { try { localStorage.setItem(FAT_CHAVE, JSON.stringify(Object.assign(fatLer(), x))) } catch (e) { /* sem espaço: só confere de novo */ } }
const fatPlugin = n => window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.[n] : null

function fCmpVersao(a, b) {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number)
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1
  return 0
}
// FROTA_BUILD = 'v1.1.0 (app)', estampado no pacote pelo build (app-frota/scripts/build-www.mjs)
function fVersaoAtualApp() {
  const m = String(window.FROTA_BUILD || '').match(/(\d+\.\d+\.\d+)/)
  return m ? m[1] : null
}

const fatRelatar = m => { if (typeof aeRegistrar === 'function') aeRegistrar(m, 'frota-atualiza.js') } // Saúde do Sistema

let _fatPronto = false, _fatIndo = null, _fatEstado = null

// A primeira tela apareceu: esta versão abre. Sem este recado em 30 s de tela acesa, o plugin desfaz a troca e volta para o
// pacote que veio no APK; daqui o app ainda volta para a última versão que abriu bem, se for mais nova que a do APK.
async function fatPronto() {
  const LU = fatPlugin('LiveUpdate')
  if (_fatPronto || !LU) return
  _fatPronto = true
  try {
    const { rollback, previousBundleId: falhou } = await LU.ready()
    const { bundleIds: tem } = await LU.getDownloadedBundles(), prox = (await LU.getNextBundle()).bundleId, atual = fVersaoAtualApp()
    if (rollback) fatRelatar(`A versão ${falhou} não abriu e foi desfeita`)
    // Nada marcado para a próxima abertura = troca desfeita (ou APK recém-instalado). Se há no celular outra mais nova que esta e que não
    // foi recusada, é a última boa. Só vale o que o plugin guarda: o localStorage demora a ir para o disco e se perde se o app fechar.
    const ruins = prox ? [] : (await LU.getBlockedBundles()).bundleIds
    const boa = prox ? null : tem.filter(v => !ruins.includes(v) && fCmpVersao(v, atual) > 0).sort(fCmpVersao).pop()
    if (boa) {
      await LU.setNextBundle({ bundleId: boa })
      return LU.reload()
    }
    const emUso = [(await LU.getCurrentBundle()).bundleId, prox]
    for (const id of tem) if (!emUso.includes(id)) await LU.deleteBundle({ bundleId: id })
  } catch (e) { console.warn('[frota] atualização', e) }
  setTimeout(fatProcurar, 20000)
}

// Procura, baixa e deixa pronta. Sozinho: no máximo uma vez por hora e nunca com viagem em andamento.
// Devolve null (não deu ou não era hora) ou { estado: 'em-dia' | 'pronta' | 'apk' | 'recusada', versao, apk }.
function fatProcurar(manual) {
  if (!fatPlugin('App')) return Promise.resolve(null)
  if (_fatIndo) return _fatIndo
  if (manual !== true && (!navigator.onLine || document.hidden || Date.now() - (fatLer().visto || 0) < FAT_ESPERA || fatEmViagem())) return Promise.resolve(null)
  _fatIndo = fatBuscar(manual === true).then(r => { _fatEstado = r; return r }, e => { console.warn('[frota] atualização', e); return null })
    .then(r => { _fatIndo = null; if (r && typeof fatMudou === 'function') fatMudou(r, manual === true); return r })
  return _fatIndo
}
const fatEmViagem = () => { try { return _viagens.some(v => v.status === 'em_andamento') } catch (e) { return false } }

async function fatBuscar(manual) {
  const r = await Promise.race([fetch(FAT_URL), new Promise((_, nao) => setTimeout(() => nao(new Error('sem resposta')), 15000))])
  if (!r.ok) throw new Error('resposta ' + r.status)
  const { versao, apk, web } = await r.json(), atual = fVersaoAtualApp()
  if (!/^\d+\.\d+\.\d+$/.test(versao || '')) throw new Error('resposta sem versão')
  fatGuardar({ visto: Date.now() })
  if (!atual || fCmpVersao(versao, atual) <= 0) return { estado: 'em-dia', versao: atual || versao }
  // Pacote feito para um Android mais novo que o deste APK não serve: aí é preciso baixar o APK.
  const LU = fatPlugin('LiveUpdate')
  if (!LU || !web || fCmpVersao((await fatPlugin('App').getInfo()).version, web.nativo_min) < 0) {
    const r = { estado: 'apk', versao, apk }
    fatGuardar({ apk: r })
    return r
  }
  if (manual) { await LU.clearBlockedBundles(); fatGuardar({ recusada: null }) }
  else if (fatLer().recusada === versao || (await LU.getBlockedBundles()).bundleIds.includes(versao)) return { estado: 'recusada', versao }
  if (!(await LU.getDownloadedBundles()).bundleIds.includes(versao)) {
    try { await LU.downloadBundle({ url: web.url, bundleId: versao, signature: web.assinatura }) } catch (e) {
      // Assinatura que não confere não melhora tentando de novo; queda de rede, sim.
      if (/signature|public key/i.test(e?.message || '')) { fatGuardar({ recusada: versao }); fatRelatar(`Assinatura da versão ${versao} não confere`) }
      throw e
    }
  }
  await LU.setNextBundle({ bundleId: versao })
  return { estado: 'pronta', versao }
}

// O que se sabe agora. A que precisa de APK fica lembrada: o aviso continua na abertura seguinte, sem esperar nova procura.
const fatNova = () => {
  const r = _fatEstado || fatLer().apk
  return r && fCmpVersao(r.versao, fVersaoAtualApp()) > 0 ? r : null
}
const fatUsar = () => fatPlugin('LiveUpdate').reload()

window.addEventListener('online', fatProcurar)
document.addEventListener('visibilitychange', () => { if (!document.hidden) fatProcurar() })
