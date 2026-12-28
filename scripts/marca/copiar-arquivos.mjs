// Leva as logos (docs/marca/sigabio, a fonte) para os arquivos que as telas e os aplicativos já usam.
//   node scripts/marca/copiar-arquivos.mjs
// Só troca o conteúdo da imagem, no mesmo lugar e tamanho: cores, letras e desenho das telas não mudam.
// Mudou uma logo? Mude em docs/marca/sigabio e rode de novo; nunca edite as cópias.
import { cpSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const M = 'docs/marca/sigabio'
const cp = (de, para) => { mkdirSync(dirname(para), { recursive: true }); cpSync(`${M}/${de}`, para, { recursive: true }) }

// site: o mapa com o nome e a descrição (menu, entrada e portal), recortados numa cor só e pintados pelo CSS na cor do lugar
for (const n of ['mapa-nome', 'descricao', 'descricao-2-linhas']) cp(`marca/${n}-preto.svg`, `pwa/marca/${n}.svg`)

// ícone de cada aplicativo no celular
const APPS = { brigadas: '', biomonitor: 'biomonitor-', agua: 'agua-', frota: 'frota-', socio: 'socio-', projetos: 'projetos-', pesquisa: 'pesquisa-' }
for (const [app, x] of Object.entries(APPS)) {
  cp(`icones/${app}/web/icon-192.png`, `pwa/icons/icon-${x}192.png`)
  cp(`icones/${app}/web/icon-512.png`, `pwa/icons/icon-${x}512.png`)
}
for (const app of ['biomonitor', 'agua', 'frota', 'socio']) cp(`icones/${app}/web/icon-maskable-512.png`, `pwa/icons/icon-${app}-maskable-512.png`)
for (const app of ['biomonitor', 'agua', 'frota']) cp(`icones/${app}/web/apple-touch-icon-180.png`, `pwa/icons/apple-touch-icon-${app}.png`)

// logo dentro do aplicativo (login, PIN e início). O mascote das Brigadas é personagem, não logo: fica.
cp('icones/agua/web/logo-no-app.png', 'pwa/icons/icon-agua-512.png')
cp('icones/biomonitor/web/logo-no-app.png', 'pwa/icons/biomonitor-logo.png')
cp('icones/frota/web/logo-no-app.png', 'pwa/icons/logo-frota.png')

// ícone no Android (só chega ao celular com APK novo)
const RES = 'android/app/src/main/res'
for (const [app, pasta] of Object.entries({ brigadas: 'app', biomonitor: 'app-biomonitor', agua: 'app-agua', frota: 'app-frota' })) {
  for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) cp(`icones/${app}/android/res/mipmap-${d}`, `${pasta}/${RES}/mipmap-${d}`)
  cp(`icones/${app}/android/res/values/ic_launcher_background.xml`, `${pasta}/${RES}/values/ic_launcher_background.xml`)
}
