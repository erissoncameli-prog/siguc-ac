// ── SIGUC Qualidade da Água · números do painel legíveis no claro e no escuro ──
// Executar: npx playwright test tests/agua-painel-tema.test.js
// Falha real: o cartão azul de destaque ficava branco com letra branca, e o número da rosca, do medidor e das
// legendas saía em #111827 no fundo escuro. Mede a cor DESENHADA, não a escrita no CSS.
const { test, expect } = require('@playwright/test');
const { camp } = require('./fixtures/agua-campanha.js');
const fs = require('node:fs');
const path = require('node:path');

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500';
if (fs.existsSync('/opt/pw-browsers/chromium')) test.use({ launchOptions: { executablePath: '/opt/pw-browsers/chromium' } });

const c = (id, iqa, iqa_faixa, status, conama_violacoes) => ({
  id, codigo_amostra: id, ponto_id: 'p' + id, ponto_nome: 'Ponto ' + id, codigo_ana: id, ponto_rio: 'Rio Acre', ponto_municipio: 'Xapuri', ponto_bacia: 'Purus', classe_enquadramento: 'classe_2',
  ...camp('k', '2025-03-10'), data_coleta: '2025-03-10', status, iqa, iqa_faixa, conama_violacoes,
  agua_pontos_coleta: { nome: 'Ponto ' + id, codigo_ana: id, rio: 'Rio Acre', bacia: 'Purus', municipio: 'Xapuri' }, agua_campanhas: { ano: 2025, ordem: 'primeira' },
});
const COLETAS = [c('1', 82, 'Ótima', 'completo', []), c('2', 60, 'Boa', 'aguardando_lab', ['ph']), c('3', 12, 'Péssima', 'quarentena', ['ph', 'od']), c('4', 30, 'Ruim', 'completo', null)];

for (const pagina of ['agua-relatorios', 'agua-laudos', 'agua-conferencia', 'rh-bacias']) for (const tema of ['claro', 'escuro']) {
  test(`${pagina} no tema ${tema}: textos e marcas dos cartões com contraste`, async ({ page }) => {
    await page.route('**/*', r => {
      const u = new URL(r.request().url());
      const m = /unpkg\.com\/leaflet@[^/]+\/dist\/leaflet\.(js|css)$/.exec(u.href);
      if (m) return r.fulfill({ path: path.join(__dirname, 'fixtures/vendor/leaflet.' + m[1]) });
      return u.hostname === 'localhost' ? r.continue() : r.abort();
    });
    await page.addInitScript({ path: path.join(__dirname, 'fixtures/supabase-falso.js') });
    await page.addInitScript(([t, coletas]) => {
      localStorage.setItem('siguc_tema', t);
      const criar = window.supabase.createClient;
      const lista = l => new Proxy({}, { get: (_, k) => k === 'then' ? r => Promise.resolve({ data: l, error: null }).then(r) : () => lista(l) });
      window.supabase.createClient = () => new Proxy(criar(), { get: (a, k) => k === 'from' ? t => /coletas/.test(t) ? lista(coletas) : a.from(t) : a[k] });
    }, [tema, COLETAS]);
    await page.goto(`${BASE}/pages/${pagina}.html?ver=numeros`);   // Laudos e Conferência: os cartões ficam na aba Números
    await page.locator('.adash-card svg text').first().waitFor({ timeout: 20_000 });
    await page.waitForTimeout(500);   // entrada da página

    const r = await page.evaluate(() => {
      const tela = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const rgba = cor => { tela.clearRect(0, 0, 1, 1); tela.fillStyle = cor; tela.fillRect(0, 0, 1, 1); return [...tela.getImageData(0, 0, 1, 1).data] };
      const luz = k => { const f = k.map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2] };
      const sobre = (k, f) => [0, 1, 2].map(i => k[i] * k[3] / 255 + f[i] * (1 - k[3] / 255));
      const fundo = e => {
        if (!e) return [255, 255, 255];
        const s = getComputedStyle(e), k = rgba(s.backgroundImage.includes('gradient') ? /rgba?\([^)]+\)/.exec(s.backgroundImage)[0] : s.backgroundColor);
        return k[3] === 255 ? k.slice(0, 3) : sobre(k, fundo(e.parentElement));
      };
      const razao = (k, f) => { const a = luz(sobre(k, f)), b = luz(f); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05) };
      let textos = 0, marcas = 0; const ruins = [];
      for (const e of document.querySelectorAll('.adash-card *')) {
        if (e.closest('.leaflet-container, .adash-card-mais') || !e.checkVisibility()) continue;
        const svg = e.ownerSVGElement, s = getComputedStyle(e);
        const marca = svg && (e.matches('circle[stroke-dasharray], circle[fill-opacity], line[stroke-linecap]') || (e.tagName === 'rect' && e.matches('.agv-fill')));
        const texto = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data.trim()).join('');
        if (!marca && (!texto || (svg && e.tagName !== 'text'))) continue;
        const atras = svg && e.tagName === 'text' && e.previousElementSibling?.tagName === 'rect' ? rgba(getComputedStyle(e.previousElementSibling).fill).slice(0, 3) : fundo(svg || e);
        const n = razao(rgba(marca && s.fill === 'none' ? s.stroke : svg ? s.fill : s.color), atras);
        marca ? marcas++ : textos++;
        if (texto && !marca && n < 3.5) ruins.push(`${n.toFixed(1)} "${texto.slice(0, 40)}"`);
        // trilho vazio do medidor e barra de valor baixo são discretos de propósito: cobra só as cores de faixa e de situação
        // o cinza (#9CA3AF) é "sem faixa", apagado de propósito
        if (marca && e.matches('circle') && n < 2.9 && ![s.fill, s.stroke].includes('rgb(156, 163, 175)')) ruins.push(`${n.toFixed(1)} marca ${s.stroke} ${s.fill}`);
      }
      return { textos, marcas, ruins };
    });
    expect(r.textos).toBeGreaterThan(8);
    expect(r.marcas).toBeGreaterThan(1);
    expect(r.ruins).toEqual([]);
  });
}
