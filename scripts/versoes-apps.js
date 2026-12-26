// Arquivo guardado no aparelho mudou e o contador do app não subiu? (pwa/sw.js, "Versionamento" no CLAUDE.md)
// O service worker entrega o que baixou com a versão; sem subir o contador, o aparelho fica com o arquivo antigo.
//   node scripts/versoes-apps.js [base]   base = commit de comparação (padrão: origin/main)
const { execFileSync } = require('node:child_process')
const vm = require('node:vm')
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 26 })

function lerSW(fonte) {
  const app = { self: { registration: { scope: '' }, addEventListener() {} } }
  vm.runInNewContext(fonte + '\n;self.saida = { VERSOES, SHELLS }', app)
  return app.self.saida
}

const base = process.argv[2] || 'origin/main'
let antes, mudaram
try {
  antes = lerSW(git('show', `${base}:pwa/sw.js`))
  mudaram = new Set(git('diff', '--name-only', base).split('\n').filter(Boolean).map(f => '/' + f))
} catch {
  console.log(`Sem o commit de comparação (${base}): contadores dos apps não conferidos.`)
  process.exit(0)
}
const agora = lerSW(require('node:fs').readFileSync('pwa/sw.js', 'utf8'))
const esquecidos = Object.keys(agora.VERSOES).map(app => ({ app, arquivos: agora.SHELLS[app].filter(f => mudaram.has(f)) }))
  .filter(({ app, arquivos }) => arquivos.length && agora.VERSOES[app] === antes.VERSOES[app])
for (const { app, arquivos } of esquecidos) console.log(`${app} continua na ${agora.VERSOES[app]}, mas mudou: ${arquivos.join(', ')}`)
process.exit(esquecidos.length ? 1 : 0)
