// ── SIGUC Frota — pacote de telas para atualizar sem APK (js/frota-atualiza.js) ───────────
// A chave é a MESMA que assina o APK: quem aceita um aceita o outro, e não há segredo novo para guardar.
//   node scripts/pacote-web.mjs chave  <chave.pem>                       põe a chave pública em capacitor.config.json (antes do cap sync)
//   node scripts/pacote-web.mjs montar <chave.pem> <saida.zip> [antes]   zipa www/, assina e escreve a linha que vai nas notas do Release
// `antes` = notas do último Release: se a parte do Android não mudou, o pacote continua servindo aos APKs que já serviam.
// Sem chave, capacitor.config.json fica com SEM-CHAVE e o app recusa qualquer pacote.

import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const APP = dirname(dirname(fileURLToPath(import.meta.url)))
const CONFIG = join(APP, 'capacitor.config.json')
const [acao, arqChave, saida, arqAntes] = process.argv.slice(2)
const parar = m => { console.error('ERRO: ' + m); process.exit(1) }
if (!['chave', 'montar'].includes(acao) || !arqChave || (acao === 'montar' && !saida)) parar('uso: chave <pem> | montar <pem> <zip> [notas]')

const chave = createPrivateKey(readFileSync(arqChave))
if (chave.asymmetricKeyType !== 'rsa') parar('o plugin só confere assinatura RSA')
const publica = createPublicKey(chave)

// O que faz um pacote servir ou não num APK: o projeto Android, a configuração (menos a chave) e a versão dos plugins.
function impressaoNativa() {
  const h = createHash('sha256')
  for (const f of execFileSync('git', ['ls-files', '-z', 'android'], { cwd: APP }).toString().split('\0').filter(Boolean).sort()) h.update(f + '\0').update(readFileSync(join(APP, f)))
  const cfg = JSON.parse(readFileSync(CONFIG, 'utf8')); delete cfg.plugins.LiveUpdate.publicKey
  h.update(JSON.stringify(cfg))
  const { packages } = JSON.parse(readFileSync(join(APP, 'package-lock.json'), 'utf8')), { dependencies } = JSON.parse(readFileSync(join(APP, 'package.json'), 'utf8'))
  for (const d of Object.keys(dependencies).filter(d => /^@capa/.test(d)).sort()) h.update(`${d}@${packages['node_modules/' + d].version}\0`)
  return h.digest('hex').slice(0, 16)
}

if (acao === 'chave') {
  const cfg = JSON.parse(readFileSync(CONFIG, 'utf8'))
  cfg.plugins.LiveUpdate.publicKey = publica.export({ type: 'spki', format: 'pem' }).toString().trim()
  writeFileSync(CONFIG, JSON.stringify(cfg, null, 2) + '\n')
  console.log('Chave pública gravada em capacitor.config.json')
} else {
  const versao = process.env.APP_VERSION_NAME
  if (!/^\d+\.\d+\.\d+$/.test(versao || '')) parar('APP_VERSION_NAME precisa ser X.Y.Z')
  if (!readFileSync(join(APP, 'www/index.html'), 'utf8').includes(`FROTA_BUILD='v${versao} (app)'`)) parar('www/ não é da versão ' + versao)
  const zip = resolve(saida)
  rmSync(zip, { force: true })
  execFileSync('zip', ['-q', '-r', '-X', zip, '.'], { cwd: join(APP, 'www') })
  const dados = readFileSync(zip), assinatura = sign('sha256', dados, chave)
  if (!verify('sha256', dados, publica, assinatura)) parar('assinatura não confere')
  const nativo = impressaoNativa()
  let antes = null
  try { antes = JSON.parse(readFileSync(arqAntes, 'utf8').match(/<!-- web (\{.*?\}) -->/)[1]) } catch { /* primeiro pacote, ou Release anterior sem ele */ }
  const nativo_min = antes?.nativo === nativo && antes.nativo_min ? antes.nativo_min : versao
  console.error(`Pacote ${versao}: ${(dados.length / 1024).toFixed(0)} KB, serve a partir do APK ${nativo_min}`)
  console.log(`<!-- web ${JSON.stringify({ nativo_min, nativo, bytes: dados.length, assinatura: assinatura.toString('base64') })} -->`)
}
