#!/usr/bin/env node
// ── SIGUC-AC · Camadas grandes mais leves (WebGIS, etapa 7, docs/mapa-ucs/plano-webgis.md) ──
// Uso: node scripts/camadas-leves.js            (faz as duas coisas)
//      node scripts/camadas-leves.js --conferir (só confere; sai com erro se algo estiver fora)
//
// Medido em 20/12/2026 (navegador, servidor local):
//   • ZEE Fase III (data/zee/fase3_gestao.geojson): 14,8 MB, 716 mil vértices (veio de raster
//     vetorizado). Ligar levava ~470 ms e CADA zoom ~300–480 ms com a tela parada. Desenhar em
//     canvas não ajudou (arrastar ficou 4× mais lento). O que pesa é o número de vértices.
//   • data/uc_acre.geojson guarda 13 casas decimais (décimo de milímetro); ti_acre, 8.
//
// O que este script faz (reprodutível; nunca editar os arquivos à mão):
//   1. Arredonda as coordenadas de uc_acre e ti_acre a 6 casas (≈ 11 cm) — o resto não muda.
//   2. Gera data/zee/fase3_gestao_visual.geojson, a versão de DESENHO do ZEE Fase III para zoom
//      até 10: simplificação que preserva a topologia (divisas comuns continuam comuns) com o
//      mapshaper 0.6.102 (ferramenta de linha de comando, MPL-2.0, só aqui; não vai para o site),
//      -simplify 20% keep-shapes, 5 casas. Mesmas feições, na mesma ordem, com as mesmas
//      propriedades (o script confere). Conferência contra o original: área de cada feição
//      ±2,5%, desvio médio da borda ≈ 75 m — abaixo de 1 pixel até o zoom 10 e muito abaixo do
//      que a escala 1:250 mil resolve. De zoom 11 em diante o mapa desenha o arquivo inteiro;
//      cliques, áreas, relatórios e a análise usam SEMPRE o arquivo inteiro.
//   Rodar de novo sempre que o ZEE Fase III for regerado (workflow zee-acre.yml faz isso).

const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { execFileSync } = require('child_process')

const RAIZ = path.join(__dirname, '..')
const DATA = path.join(RAIZ, 'data')
const CASAS = 6
const ZEE_ORIGEM = path.join(DATA, 'zee', 'fase3_gestao.geojson')
const ZEE_VISUAL = path.join(DATA, 'zee', 'fase3_gestao_visual.geojson')
const MAPSHAPER = 'mapshaper@0.6.102'
const SIMPLIFICACAO = '20%'
const conferir = process.argv.includes('--conferir')

const ler = f => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''))
const kb = f => Math.round(fs.statSync(f).size / 1024)
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')

function vertices(gj) {
  let n = 0
  const c = x => { if (typeof x[0] === 'number') n++; else x.forEach(c) }
  ;(gj.features || []).forEach(f => f.geometry && c(f.geometry.coordinates))
  return n
}

function maxCasas(gj) {
  let m = 0
  const c = x => { if (typeof x[0] === 'number') { for (const v of x) { const s = String(v), i = s.indexOf('.'); if (i >= 0 && s.length - i - 1 > m) m = s.length - i - 1 } } else x.forEach(c) }
  ;(gj.features || []).forEach(f => f.geometry && c(f.geometry.coordinates))
  return m
}

function arredondar(nome) {
  const f = path.join(DATA, nome), gj = ler(f), antes = kb(f), casas = maxCasas(gj)
  if (casas <= CASAS) { console.log(`${nome}: já tem até ${casas} casas (${antes} KB)`); return true }
  if (conferir) { console.error(`${nome}: tem ${casas} casas decimais; rode node scripts/camadas-leves.js`); return false }
  const r = x => typeof x[0] === 'number' ? x.map(v => Math.round(v * 10 ** CASAS) / 10 ** CASAS) : x.map(r)
  gj.features.forEach(ft => { if (ft.geometry) ft.geometry.coordinates = r(ft.geometry.coordinates) })
  fs.writeFileSync(f, JSON.stringify(gj))
  console.log(`${nome}: ${casas} → ${CASAS} casas, ${antes} → ${kb(f)} KB`)
  return true
}

function zeeVisual() {
  if (!fs.existsSync(ZEE_ORIGEM)) { console.log('ZEE Fase III ainda não existe; nada a fazer'); return true }
  const origemSha = sha(ZEE_ORIGEM)
  if (fs.existsSync(ZEE_VISUAL)) {
    const v = ler(ZEE_VISUAL)
    if (v.gerado && v.gerado.origem_sha256 === origemSha) { console.log(`ZEE visual em dia (${kb(ZEE_VISUAL)} KB, ${vertices(v)} vértices)`); return true }
  }
  if (conferir) { console.error('ZEE visual ausente ou de outra versão do arquivo inteiro; rode node scripts/camadas-leves.js'); return false }
  const tmp = ZEE_VISUAL + '.tmp.geojson'
  execFileSync('npx', ['--yes', MAPSHAPER, ZEE_ORIGEM, '-simplify', SIMPLIFICACAO, 'keep-shapes', '-o', tmp, 'precision=0.00001', 'format=geojson'], { stdio: 'inherit' })
  const o = ler(ZEE_ORIGEM), v = ler(tmp)
  fs.unlinkSync(tmp)
  if (o.features.length !== v.features.length) throw new Error(`feições: ${o.features.length} no original, ${v.features.length} na versão visual`)
  o.features.forEach((f, i) => {
    if (JSON.stringify(f.properties) !== JSON.stringify(v.features[i].properties)) throw new Error(`propriedades da feição ${i} mudaram`)
    if (!v.features[i].geometry) throw new Error(`feição ${i} ficou sem desenho`)
  })
  const saida = { type: 'FeatureCollection',
    gerado: { por: 'scripts/camadas-leves.js', ferramenta: MAPSHAPER, simplificacao: SIMPLIFICACAO + ' keep-shapes', origem: 'fase3_gestao.geojson', origem_sha256: origemSha, uso: 'só desenho até o zoom 10' },
    features: v.features }
  fs.writeFileSync(ZEE_VISUAL, JSON.stringify(saida))
  console.log(`ZEE visual: ${kb(ZEE_ORIGEM)} KB / ${vertices(o)} vértices → ${kb(ZEE_VISUAL)} KB / ${vertices(v)} vértices`)
  return true
}

let ok = true
ok = arredondar('uc_acre.geojson') && ok
ok = arredondar('ti_acre.geojson') && ok
ok = zeeVisual() && ok
process.exit(ok ? 0 : 1)
