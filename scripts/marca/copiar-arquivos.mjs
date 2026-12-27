// Leva os arquivos da marca (docs/marca/sigabio, a fonte) para onde as telas e os aplicativos usam.
//   node scripts/marca/copiar-arquivos.mjs
// Mudou um desenho? Mude em docs/marca/sigabio e rode de novo; nunca edite as cópias.
import { cpSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname } from 'node:path'

const M = 'docs/marca/sigabio'
const cp = (de, para) => { mkdirSync(dirname(para), { recursive: true }); cpSync(`${M}/${de}`, para, { recursive: true }) }

// site: aba do navegador, menu, topo e entrada
cp('icones/sigabio/web/favicon.ico', 'favicon.ico')
for (const f of ['menu', 'menu-fundo-escuro', 'horizontal']) cp(`marca/${f}.svg`, `pwa/marca/${f}.svg`)
for (const a of readdirSync(`${M}/assinaturas`)) {
  if (a.endsWith('-em-campo')) continue
  cp(`assinaturas/${a}/curta.svg`, `pwa/marca/topo/${a}.svg`)
  cp(`assinaturas/${a}/curta-fundo-escuro.svg`, `pwa/marca/topo/${a}-escuro.svg`)
}
cp('reduzidos', 'pwa/marca/reduzidos')

// aplicativos: ícones do celular, entrada e taco usado dentro do app
const APPS = { brigadas: '', biomonitor: 'biomonitor-', agua: 'agua-', frota: 'frota-', socio: 'socio-', projetos: 'projetos-', pesquisa: 'pesquisa-' }
for (const [app, x] of Object.entries(APPS)) {
  const web = `icones/${app}/web`
  cp(`${web}/icon-192.png`, `pwa/icons/icon-${x}192.png`)
  cp(`${web}/icon-512.png`, `pwa/icons/icon-${x}512.png`)
  cp(`${web}/icon-maskable-512.png`, `pwa/icons/icon-${x}maskable-512.png`)
  cp(`${web}/apple-touch-icon-180.png`, `pwa/icons/apple-touch-icon-${app}.png`)
  cp(`${web}/favicon.svg`, `pwa/icons/favicon-${app}.svg`)
  cp(`icones/${app}/icone.svg`, `pwa/marca/apps/${app}.svg`)
  cp(`entrada/${app}.svg`, `pwa/marca/entrada/${app}.svg`)
  cp(`icones/${app}/android/res/drawable-xxxhdpi/ic_stat_sigabio.png`, `pwa/marca/aviso/${app}.png`)
}

// Android (exige APK novo)
for (const [app, pasta] of Object.entries({ brigadas: 'app', biomonitor: 'app-biomonitor', agua: 'app-agua', frota: 'app-frota' }))
  cp(`icones/${app}/android/res`, `${pasta}/android/app/src/main/res`)
