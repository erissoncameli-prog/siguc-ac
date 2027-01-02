// Junta o protótipo num só HTML, que abre com dois cliques e funciona sem internet.
//   node ferramentas/arquivo-unico.cjs [saida.html]
const fs = require('fs'), path = require('path'), raiz = path.join(__dirname, '..'), vendor = path.join(raiz, '../../../js/vendor'), sai = path.resolve(process.argv[2] || path.join(raiz, 'prada-prototipo.html'))
const ler = f => fs.readFileSync(path.join(raiz, f)), TIPO = { '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' }
const js = s => String(s).replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')   // dentro de <script>, estes dois textos quebrariam a página
const bib = n => { const f = [path.join(vendor, n), path.join(raiz, 'lib', n)].find(fs.existsSync); if (!f) throw new Error('falta a biblioteca ' + n); return js(fs.readFileSync(f)) }
const arquivos = {}, anda = d => fs.readdirSync(path.join(raiz, d), { withFileTypes: true }).forEach(e => { const c = `${d}/${e.name}`; if (e.isDirectory()) return anda(c); const t = TIPO[path.extname(c)]; if (t) arquivos[c] = `data:${t};base64,${ler(c).toString('base64')}` })
anda('dados')
let h = String(ler('index.html')); const troca = (a, b) => { const n = h.split(a).length - 1; if (n !== 1) throw new Error(`esperava 1 e achei ${n}: ${a}`); h = h.split(a).join(b) }
h = h.replace(/<link rel="stylesheet" href="https:\/\/fonts[^>]+>\n/, '')   // sem internet, vale a letra do computador
troca('<link rel="stylesheet" href="css/prada.css">', `<style>\n${ler('css/prada.css')}</style>`)
const depois = ['docx-9.19.0.min.js', 'jspdf-2.5.2.umd.min.js', 'svg2pdf-2.9.0.umd.min.js', 'geotiff-2.1.3.js'].map(n => `<script type="text/plain" id="lib:${n}">${bib(n)}</script>`).join('\n')
h = h.replace(/<script src="([^"]+)"><\/script>/g, (_, src) => `<script>${src.startsWith('js/') ? js(ler(src)) : bib(path.basename(src))}</script>`)
troca('<footer>', `<script>window.PRADA_ARQUIVOS = ${JSON.stringify(arquivos)}</script>\n${depois}\n<footer>`)
if (/<script[^>]+src=|href="(css|js|dados|https:\/\/fonts)/.test(h.replace(/(<(script|style)[^>]*>)[^]*?<\/\2>/g, '$1'))) throw new Error('sobrou arquivo de fora')
fs.writeFileSync(sai, h); console.log(sai, (fs.statSync(sai).size / 1e6).toFixed(1), 'MB,', Object.keys(arquivos).length, 'arquivos de dados')
