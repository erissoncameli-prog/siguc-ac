// Fotografa uma tela de mesa com o Supabase falso (banco vazio), para conferir a conversão a olho.
// Rodar na RAIZ do repositório, com o servidor local no ar (python3 -m http.server 5500):
//   NODE_PATH=node_modules node scripts/visual/foto.js <pagina> [largura=1280] [tema=claro|escuro] ["js a rodar na página"]
// O 4º argumento serve para pôr dados de exemplo (ex.: preencher a lista global da tela e chamar o render).
// Leaflet e Chart.js vêm da cópia de tests/fixtures/vendor; o resto da internet é bloqueado. Saída: tests/visual/saida/ (fora do git).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [,, pagina, largura='1280', tema='claro', injetar=''] = process.argv;
(async () => {
  const CHROMIUM = '/opt/pw-browsers/chromium';
  const b = await chromium.launch(fs.existsSync(CHROMIUM) ? { executablePath: CHROMIUM } : {});
  const p = await (await b.newContext({ viewport: { width: +largura, height: 860 } })).newPage();
  const erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.route('**/*', r => {
    const u = new URL(r.request().url());
    const m = /unpkg\.com\/leaflet@[^/]+\/dist\/leaflet\.(js|css)$/.exec(u.href);
    if (m) return r.fulfill({ path: path.join('tests/fixtures/vendor', 'leaflet.' + m[1]) });
    if (/chart\.js@[^/]+\/dist\/chart\.umd(\.min)?\.js$/.test(u.href)) return r.fulfill({ path: 'tests/fixtures/vendor/chart-4.5.1.umd.min.js' });
    return (u.hostname === 'localhost' || /fonts\.(googleapis|gstatic)/.test(u.hostname)) ? r.continue() : r.abort();
  });
  await p.addInitScript({ path: 'tests/fixtures/supabase-falso.js' });
  await p.addInitScript(t => localStorage.setItem('siguc_tema', t), tema);
  await p.goto('http://localhost:5500/pages/' + pagina + '.html');
  await p.waitForSelector('#sidebar', { timeout: 15000 }); await p.waitForTimeout(800);
  if (injetar) { await p.evaluate(injetar); await p.waitForTimeout(300); }
  fs.mkdirSync('tests/visual/saida', { recursive: true });
  const nome = `tests/visual/saida/foto-${pagina}-${largura}-${tema}.png`;
  await p.screenshot({ path: nome, fullPage: +largura < 700 });
  console.log(nome, 'erros:', erros.join(' | ').slice(0, 300), 'scrollW', await p.evaluate(() => document.documentElement.scrollWidth));
  await b.close();
})();
