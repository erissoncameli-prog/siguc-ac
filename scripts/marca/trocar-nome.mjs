// Troca o nome antigo do sistema pelo novo em tudo que aparece para as pessoas (docs/marca/troca.md).
//   node scripts/marca/trocar-nome.mjs            troca
//   node scripts/marca/trocar-nome.mjs --conferir só lista o que falta; sai com erro se faltar
// Pode rodar quantas vezes precisar: depois de juntar a main, rode de novo.
//
// O que NÃO muda, porque é endereço interno e a troca quebraria o que já está instalado ou gravado:
// siguc_*, siguc-*, _SIGUC_*, SIGUC_MENU_CORES, sigucConfirmar, SigucTema, appId, nome do .apk, siguc-ac.vercel.app.
// Só casa SIGUC e SIGUC-AC em maiúsculas, soltos e fora de comentário.
import { execSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const NOME = 'Sigabio'
export const FRASE = 'Gestão Ambiental e Biodiversidade do Acre'

const ONDE = ['index.html', 'pages/*.html', 'js/*.js', 'js/ajuda/*.js', 'css/*.css', 'api/*.js', 'pwa/*.json', 'pwa/sw.js',
  'app*/capacitor.config.json', 'app*/android/app/src/main/res/values/strings.xml',
  'supabase/functions/*.ts', 'supabase/functions/**/*.ts', 'supabase/templates/*.html']

// trecho que contém o nome antigo e fica como está: [arquivo, texto na mesma linha, motivo]
export const FICA = [
  ['js/perfil.js', 'SIGUC', 'reconhece os aplicativos já instalados pelo nome antigo'],
]

const NOME_ANTIGO = /(?<![\w-])SIGUC(?:-AC)?(?!\w)/g

// a frase por extenso muda junto com o nome; a mais comprida primeiro
const FRASES = [
  [/Sistema de Gestão de Unidades de Conservação Estaduais do Acre/g, FRASE],
  [/Sistema de Gestão de Unidades de Conservação do Acre/g, FRASE],
  [/Sistema de Gestão de Unidades de Conservação/g, FRASE],
  [/Sistema de Gestão de UCs — Acre/g, FRASE],
  [/Sistema de Gestão de UCs/g, 'Gestão Ambiental e Biodiversidade'],
  [/Sistema de Unidades de Conservação Estaduais/g, FRASE],
  [/Gestão de UCs · SEMA\/AC/g, 'SEMA/AC'],
]

// pedaços do arquivo que são comentário: /* */, <!-- --> e // até o fim da linha
export function comentarios(txt, arq) {
  const r = []
  const junta = re => { for (const m of txt.matchAll(re)) r.push([m.index, m.index + m[0].length]) }
  if (/\.(html|xml|js|ts)$/.test(arq)) junta(/<!--[\s\S]*?-->/g)
  if (/\.(html|js|ts|css)$/.test(arq)) junta(/(?<=^|[\s;{}>])\/\*[\s\S]*?\*\//gm)
  if (/\.(html|js|ts)$/.test(arq)) junta(/(?<=^|[\s;{}),])\/\/(?![\w-]+\.[\w-]+\/)[^\n]*/gm)
  return r
}

export function arquivos() {
  const lista = execSync(`git ls-files -- ${ONDE.map(o => `':(glob)${o}'`).join(' ')}`, { encoding: 'utf8' }).trim().split('\n')
  return [...new Set(lista)]
}

export function procurar(txt, arq) {
  const fora = comentarios(txt, arq)
  const visivel = i => !fora.some(([a, b]) => i >= a && i < b)
  const linhaDe = i => txt.slice(txt.lastIndexOf('\n', i) + 1, (txt.indexOf('\n', i) + 1 || txt.length + 1) - 1)
  const achados = []
  const novo = (m, por) => { if (visivel(m.index) && !FICA.some(([f, t]) => f === arq && linhaDe(m.index).includes(t))) achados.push({ i: m.index, de: m[0], por, linha: txt.slice(0, m.index).split('\n').length }) }
  for (const m of txt.matchAll(NOME_ANTIGO)) {
    // número de protocolo é código (SIGUC-{ANO}-{SEQ}, `SIGUC-${ano}-…`), e título em maiúsculas segue em maiúsculas
    const depois = txt.slice(m.index + m[0].length), antes = /[^'"`>\n]*$/.exec(txt.slice(Math.max(0, m.index - 60), m.index))[0]
    novo(m, /^-(\{ANO\}|\$\{ano\})/.test(depois) || (/[A-Z]{4}/.test(antes) && !/[a-z]/.test(antes)) ? 'SIGABIO' : NOME)
  }
  for (const [re, por] of FRASES) for (const m of txt.matchAll(re)) {
    if (!achados.some(a => m.index >= a.i && m.index < a.i + a.de.length)) novo(m, por)
  }
  return achados.sort((a, b) => a.i - b.i)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const so = process.argv.includes('--conferir')
  let n = 0, f = 0
  for (const arq of arquivos()) {
    const txt = readFileSync(arq, 'utf8')
    const a = procurar(txt, arq)
    if (!a.length) continue
    n += a.length; f++
    if (so) { for (const x of a) console.log(`${arq}:${x.linha}: ${txt.split('\n')[x.linha - 1].trim().slice(0, 170)}`); continue }
    let saida = '', de = 0
    for (const x of a) { saida += txt.slice(de, x.i) + x.por; de = x.i + x.de.length }
    writeFileSync(arq, saida + txt.slice(de))
  }
  console.log(so ? `${n} lugares com o nome antigo, em ${f} arquivos` : `${n} trocas em ${f} arquivos`)
  if (so && n) process.exit(1)
}
