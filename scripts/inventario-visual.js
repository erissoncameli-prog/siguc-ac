#!/usr/bin/env node
// ── Inventário visual das telas de mesa (migração para o visual do DIMA) ──
// Plano: docs/visual/plano.md. Mede, para cada página que usa gerarLayout(),
// quanto visual ainda está "solto" dentro do HTML — é o placar da conversão.
//
//   node scripts/inventario-visual.js            → reescreve docs/visual/inventario.md
//   node scripts/inventario-visual.js --json     → imprime o JSON (para testes/CI)
//
// Colunas:
//   linhas_css     linhas dentro de <style> na própria página (meta: 0)
//   style_inline   atributos style="…" no HTML (meta: o menor possível)
//   cores_fixas    #RRGGBB/#RGB no HTML (inclusive no JS inline) — cor deve ser token
//   emojis         emojis no HTML (regra do projeto: ícone SVG, nunca emoji)
//   tema_modulo    tema próprio de módulo ainda carregado (frota-wise / bio-mesa)
//   mesa           a página já entrou no design system (body.mesa)
//   js_inline      linhas de <script> sem src (código que devia estar em js/<página>.js)
//
// Só lê arquivos: não abre navegador nem banco.

const fs = require('node:fs')
const path = require('node:path')

const RAIZ = path.resolve(__dirname, '..')
const PAGINAS = path.join(RAIZ, 'pages')
const SAIDA = path.join(RAIZ, 'docs', 'visual', 'inventario.md')

// Ondas da Parte 4 do plano (docs/visual/plano.md). Página fora da lista = 'sem onda'.
const ONDAS = {
  A: ['usuarios', 'configuracoes', 'historico-acessos', 'saude-sistema', 'meus-dados', 'socio-questionarios',
      'agua-conferencia', 'agua-laudos', 'agua-pontos', 'agua-relatorios', 'agua-mapa', 'rh-bacias', 'rh-estacoes',
      'rh-boletim', 'ar-qualidade'],
  B: ['dashboard', 'dashboard-executivo', 'painel-gestor', 'painel-fogo-desmatamento',
      'relatorios', 'unidades', 'pesquisas', 'estrutura-organizacional',
      'brigadas'],
  C: ['frota-abastecimentos', 'frota-administrar', 'frota-contratos', 'frota-dashboard', 'frota-desempenho',
      'frota-inspecoes', 'frota-manutencao', 'frota-solicitar', 'frota-tarefas', 'frota-veiculos', 'frota-viagens',
      'admin-biomonitor', 'biomonitor-bercarios', 'biomonitor-equipamentos', 'biomonitor-transferencias',
      'biomonitor-validacao', 'admin-brigadas'],
  D: ['mapa', 'relatorios-biomonitor', 'analise-cientifica-biomonitor', 'validacao-campo', 'relatorios-brigadas'],
}
const ondaDe = nome => Object.keys(ONDAS).find(k => ONDAS[k].includes(nome)) || '—'

// Emoji "de verdade" (pictográfico), sem contar setas/símbolos tipográficos (›, ·, —, ✓ simples).
const RE_EMOJI = /\p{Extended_Pictographic}/gu
const RE_COR = /#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g

function blocos(html, tag, comSrc) {
  const re = new RegExp(`<${tag}(\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'gi')
  const out = []
  let m
  while ((m = re.exec(html))) {
    const attrs = m[1] || ''
    if (tag === 'script' && !comSrc && /\ssrc\s*=/.test(attrs)) continue
    out.push(m[2])
  }
  return out
}
// classes do <body> como lista (bio-mesa-theme NÃO é 'mesa' — \b casaria no hífen)
function classesDoBody(html) {
  const c = (html.match(/<body[^>]*\sclass\s*=\s*["']([^"']*)["']/i) || [])[1] || ''
  return c.split(/\s+/).filter(Boolean)
}
const linhas = txt => txt.split('\n').filter(l => l.trim()).length

function medir(arquivo) {
  const html = fs.readFileSync(arquivo, 'utf8')
  const nome = path.basename(arquivo, '.html')
  const css = blocos(html, 'style').map(linhas).reduce((a, b) => a + b, 0)
  const js = blocos(html, 'script').map(linhas).reduce((a, b) => a + b, 0)
  return {
    pagina: nome,
    onda: ondaDe(nome),
    linhas_css: css,
    style_inline: (html.match(/\sstyle\s*=\s*["'`]/g) || []).length,
    cores_fixas: (html.match(RE_COR) || []).length,
    emojis: (html.match(RE_EMOJI) || []).length,
    tema_modulo: [/frota-wise-theme\.css/.test(html) && 'frota-wise', /biomonitor-mesa-theme\.css/.test(html) && 'bio-mesa']
      .filter(Boolean).join(', ') || '',
    mesa: classesDoBody(html).includes('mesa') ||
          /document\.body\.classList\.add\([^)]*['"]mesa['"]/.test(html),
    js_inline: js,
  }
}

// Tela de mesa = a que chama gerarLayout('…'), na própria página ou num script dela (js/<tela>.js).
const RE_LAYOUT = /gerarLayout\(\s*['"`]/   // chamada real (não comentário)
function usaLayout(arquivo) {
  const html = fs.readFileSync(arquivo, 'utf8')
  return RE_LAYOUT.test(html) || [...html.matchAll(/<script[^>]*\ssrc="\.\.\/(js\/[^"?]+)"/g)]
    .some(m => fs.existsSync(path.join(RAIZ, m[1])) && RE_LAYOUT.test(fs.readFileSync(path.join(RAIZ, m[1]), 'utf8')))
}

function paginasDeMesa() {
  return fs.readdirSync(PAGINAS)
    .filter(f => f.endsWith('.html') && usaLayout(path.join(PAGINAS, f)))
    .sort()
    .map(f => path.join(PAGINAS, f))
}

function inventario() {
  return paginasDeMesa().map(medir)
}

function markdown(dados) {
  const soma = k => dados.reduce((a, d) => a + (typeof d[k] === 'number' ? d[k] : 0), 0)
  const conv = dados.filter(d => d.mesa).length
  const ordem = ['A', 'B', 'C', 'D', '—']
  const lin = [...dados].sort((a, b) => ordem.indexOf(a.onda) - ordem.indexOf(b.onda) || b.linhas_css - a.linhas_css || a.pagina.localeCompare(b.pagina))
  const L = []
  L.push('# Inventário visual das telas de mesa')
  L.push('')
  L.push('> Gerado por `node scripts/inventario-visual.js` — não editar à mão. Plano em `docs/visual/plano.md`.')
  L.push('> Placar da migração para o visual do DIMA: cada número da tabela deve cair para zero (ou perto) quando a tela for convertida.')
  L.push('')
  L.push(`**Telas de mesa:** ${dados.length} · **já no design system (body.mesa):** ${conv} · ` +
    `**CSS dentro do HTML:** ${soma('linhas_css')} linhas · **cores fixas:** ${soma('cores_fixas')} · ` +
    `**emojis:** ${soma('emojis')} · **style inline:** ${soma('style_inline')} · **JS inline:** ${soma('js_inline')} linhas`)
  L.push('')
  L.push('| Onda | Página | Mesa | CSS no HTML | Cores fixas | Emojis | style="" | JS inline | Tema de módulo |')
  L.push('|:-:|---|:-:|--:|--:|--:|--:|--:|---|')
  for (const d of lin) {
    L.push(`| ${d.onda} | \`${d.pagina}\` | ${d.mesa ? 'sim' : '—'} | ${d.linhas_css} | ${d.cores_fixas} | ${d.emojis} | ${d.style_inline} | ${d.js_inline} | ${d.tema_modulo || ''} |`)
  }
  L.push('')
  L.push('Ondas (Parte 4 do plano): A = telas simples · B = painéis · C = módulos com tema próprio (Frota, Biomonitor, Brigadas) · D = telas pesadas.')
  L.push('')
  return L.join('\n')
}

if (require.main === module) {
  const dados = inventario()
  if (process.argv.includes('--json')) {
    process.stdout.write(JSON.stringify(dados, null, 2) + '\n')
  } else {
    fs.mkdirSync(path.dirname(SAIDA), { recursive: true })
    fs.writeFileSync(SAIDA, markdown(dados))
    console.log(`inventário: ${dados.length} telas → ${path.relative(RAIZ, SAIDA)}`)
  }
}

module.exports = { inventario, paginasDeMesa, ONDAS }
