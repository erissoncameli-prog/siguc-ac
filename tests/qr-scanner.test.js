// ── SIGUC-AC · Leitor de QR por câmera (js/qr-scanner.js) ─────────
// Executar: npx playwright test tests/qr-scanner.test.js
//
// Fonte única reaproveitada por pages/agua-laudos.html (achar a
// coleta pela etiqueta em vez de procurar na tabela). A câmera de
// verdade nunca existe neste ambiente de execução — todo teste aqui
// stuba `navigator.mediaDevices.getUserMedia` e `window.BarcodeDetector`,
// nunca pede permissão real. `tests/fixtures/qr-scanner-harness.html`
// isola o módulo (sem config.js/Supabase), mesmo padrão de
// tests/pin-baralho.test.js.

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500';
const CHROMIUM_PATH = '/opt/pw-browsers/chromium';
if (fs.existsSync(CHROMIUM_PATH)) {
}

test('sem câmera no navegador, não é suportado e resolve null na hora', async ({ page }) => {
  await page.goto(`${BASE}/tests/fixtures/qr-scanner-harness.html`);
  expect(await page.evaluate(() => { delete window.BarcodeDetector; return qrScannerSuportado(); })).toBe(true);
  const r = await page.evaluate(async () => {
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined });
    return [qrScannerSuportado(), await qrScannerAbrir({ titulo: 'Teste' })];
  });
  expect(r).toEqual([false, null]);
});

// Windows, iPhone e Firefox: sem a API nativa (ou com ela sem QR), a jsQR lê um QR de verdade no vídeo.
for (const caso of ['sem BarcodeDetector', 'BarcodeDetector sem QR']) {
  test(`${caso}: lê o QR do vídeo com a jsQR`, async ({ page }) => {
    const pedidos = [];
    page.on('request', r => { if (/jsqr/.test(r.url())) pedidos.push(r.url()); });
    await page.goto(`${BASE}/tests/fixtures/qr-scanner-harness.html`);
    await page.addScriptTag({ url: '/js/qrcode-generator.js' });
    expect(pedidos).toHaveLength(0);
    const texto = 'https://siguc-ac.vercel.app/pages/validar-aap.html?c=' + 'a1'.repeat(18);
    const r = await page.evaluate(async ([caso, texto]) => {
      delete window.BarcodeDetector;
      if (caso !== 'sem BarcodeDetector') window.BarcodeDetector = class { static async getSupportedFormats() { return []; } async detect() { return []; } };
      const qr = qrcode(0, 'M'); qr.addData(texto); qr.make();
      const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720;
      const cx = cv.getContext('2d'), n = qr.getModuleCount(), m = 9, x0 = 640 - n * m / 2, y0 = 360 - n * m / 2;
      const desenha = () => {
        cx.fillStyle = '#ddd'; cx.fillRect(0, 0, 1280, 720); cx.save(); cx.translate(640, 360); cx.rotate(0.12); cx.translate(-640, -360);
        cx.fillStyle = '#fff'; cx.fillRect(x0 - 36, y0 - 36, n * m + 72, n * m + 72); cx.fillStyle = '#111';
        for (let l = 0; l < n; l++) for (let c = 0; c < n; c++) if (qr.isDark(l, c)) cx.fillRect(x0 + c * m, y0 + l * m, m, m);
        cx.restore();
      };
      desenha(); setInterval(desenha, 50);
      const st = cv.captureStream(20);
      navigator.mediaDevices.getUserMedia = async () => st;
      return [await qrScannerAbrir({}), st.getTracks()[0].readyState];
    }, [caso, texto]);
    expect(r).toEqual([texto, 'ended']);
    expect(pedidos).toHaveLength(1);
  });
}

// qrScannerSeguido: a câmera fica na página e lê um atrás do outro (inventário do Patrimônio).
test('leitura seguida: QR parado na frente conta uma vez, o próximo conta, e parar desliga a câmera', async ({ page }) => {
  await page.goto(`${BASE}/tests/fixtures/qr-scanner-harness.html`);
  const r = await page.evaluate(async () => {
    let agora = 'SEMA-000001'; const lidos = [], espera = ms => new Promise(ok => setTimeout(ok, ms));
    window.BarcodeDetector = class { static async getSupportedFormats() { return ['qr_code']; } async detect() { return agora ? [{ rawValue: agora }] : []; } };
    const cv = document.createElement('canvas'); cv.getContext('2d'); const st = cv.captureStream(10); navigator.mediaDevices.getUserMedia = async () => st;
    const video = document.body.appendChild(Object.assign(document.createElement('video'), { muted: true }));
    Object.defineProperty(video, 'readyState', { value: 4 }); Object.defineProperty(video, 'videoWidth', { value: 640 }); Object.defineProperty(video, 'videoHeight', { value: 480 });
    const parar = await qrScannerSeguido(video, t => lidos.push(t));
    await espera(900); const parado = lidos.length; agora = 'SEMA-000002'; await espera(500); parar(); agora = 'SEMA-000003'; await espera(400);
    return [parado, lidos, st.getTracks()[0].readyState];
  });
  expect(r).toEqual([1, ['SEMA-000001', 'SEMA-000002'], 'ended']);
});

test('leitura seguida: câmera negada vira uma frase, sem travar', async ({ page }) => {
  await page.goto(`${BASE}/tests/fixtures/qr-scanner-harness.html`);
  const r = await page.evaluate(async () => { navigator.mediaDevices.getUserMedia = async () => { throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); }; try { await qrScannerSeguido(document.createElement('video'), () => {}); return 'ligou'; } catch (e) { return e.message; } });
  expect(r).toMatch(/Permissão de câmera negada/);
});

test('cancelar enquanto a câmera ainda abre desliga a câmera', async ({ page }) => {
  await page.goto(`${BASE}/tests/fixtures/qr-scanner-harness.html`);
  const r = await page.evaluate(async () => {
    const st = document.createElement('canvas').captureStream();
    let abre; navigator.mediaDevices.getUserMedia = () => new Promise(ok => { abre = () => ok(st); });
    const p = qrScannerAbrir({}); document.getElementById('qrscan-fechar').click();
    const v = await p; abre(); await new Promise(ok => setTimeout(ok, 50));
    return [v, st.getTracks()[0].readyState];
  });
  expect(r).toEqual([null, 'ended']);
});

test('lê o QR e fecha o overlay sozinho (caminho feliz)', async ({ page }) => {
  await page.goto(`${BASE}/tests/fixtures/qr-scanner-harness.html`);

  const resultadoPromise = page.evaluate(async () => {
    window.BarcodeDetector = class {
      static async getSupportedFormats() { return ['qr_code']; }
      constructor() {}
      async detect() { await new Promise(r => setTimeout(r, 400)); return [{ rawValue: 'COL-2026-0042' }]; }   // dá tempo de ver a janela aberta
    };
    navigator.mediaDevices.getUserMedia = async () => new MediaStream();
    return qrScannerAbrir({ titulo: 'Escanear etiqueta' });
  });

  // Overlay tem que estar visível ENQUANTO a leitura acontece.
  await page.locator('.qrscan-overlay.aberto').waitFor({ state: 'visible', timeout: 5000 });
  await expect(page.locator('#qrscan-titulo')).toHaveText('Escanear etiqueta');

  const resultado = await resultadoPromise;
  expect(resultado).toBe('COL-2026-0042');
  await expect(page.locator('.qrscan-overlay')).not.toHaveClass(/aberto/);
});

test('cancelar fecha a câmera e resolve null (nunca deixa a câmera ligada)', async ({ page }) => {
  await page.goto(`${BASE}/tests/fixtures/qr-scanner-harness.html`);

  const paradaPromise = page.evaluate(() => {
    window.BarcodeDetector = class {
      static async getSupportedFormats() { return ['qr_code']; }
      constructor() {}
      async detect() { return []; } // nunca acha nada — só o cancelamento resolve
    };
    let parou = false;
    navigator.mediaDevices.getUserMedia = async () => {
      const stream = new MediaStream();
      stream.getTracks = () => [{ stop: () => { parou = true } }];
      return stream;
    };
    window._qrTesteParou = () => parou;
    return qrScannerAbrir({ titulo: 'Teste cancelar' });
  });

  await page.locator('.qrscan-overlay.aberto').waitFor({ state: 'visible', timeout: 5000 });
  await page.locator('#qrscan-fechar').click();

  const resultado = await paradaPromise;
  expect(resultado).toBeNull();
  const parou = await page.evaluate(() => window._qrTesteParou());
  expect(parou).toBe(true);
});

test('erro de câmera (permissão negada) mostra aviso e resolve null', async ({ page }) => {
  await page.goto(`${BASE}/tests/fixtures/qr-scanner-harness.html`);

  const resultadoPromise = page.evaluate(() => {
    delete window.BarcodeDetector;
    navigator.mediaDevices.getUserMedia = async () => {
      const erro = new Error('negado'); erro.name = 'NotAllowedError';
      throw erro;
    };
    return qrScannerAbrir({ titulo: 'Teste erro' });
  });

  await expect(page.locator('#qrscan-erro')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('#qrscan-erro')).toContainText('Permissão de câmera negada');

  const resultado = await resultadoPromise;
  expect(resultado).toBeNull();
});

// O vercel.json bloqueia a câmera no site todo; página que abre a câmera precisa de bloco próprio.
// A página é servida com o cabeçalho que a Vercel manda (o último bloco que casa vence) e a câmera é aberta de verdade (falsa do Chromium).
test.describe('câmera liberada em produção', () => {
  const fs = require('fs'), path = require('path'), raiz = path.join(__dirname, '..');
  const politica = url => JSON.parse(fs.readFileSync(path.join(raiz, 'vercel.json'), 'utf8')).headers
    .filter(b => new RegExp('^' + b.source + '$').test(url)).flatMap(b => b.headers).filter(h => h.key === 'Permissions-Policy').pop()?.value;
  const comLeitor = fs.readdirSync(path.join(raiz, 'pages')).filter(f => /js\/(qr-scanner|pesquisa-campo)\.js/.test(fs.readFileSync(path.join(raiz, 'pages', f), 'utf8')));

  test('toda página com leitor de QR consegue abrir a câmera', async ({ playwright, launchOptions }) => {
    const nav = await playwright.chromium.launch({ ...launchOptions, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
    const page = await nav.newPage();
    expect(comLeitor).toContain('agua-laudos.html');
    const abrir = () => page.evaluate(() => navigator.mediaDevices.getUserMedia({ video: true }).then(s => { s.getTracks().forEach(t => t.stop()); return 'abriu'; }, e => e.name));
    await page.route('**/pages/*', r => r.fulfill({ contentType: 'text/html', body: '<p>ok</p>', headers: { 'Permissions-Policy': politica(new URL(r.request().url()).pathname) } }));
    for (const f of comLeitor) {
      await page.goto(`${BASE}/pages/${f}`);
      expect(await abrir(), f).toBe('abriu');
    }
    await page.goto(`${BASE}/pages/dashboard.html`);   // as demais seguem bloqueadas
    expect(await abrir()).toBe('NotAllowedError');
    await nav.close();
  });
});
