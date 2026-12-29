// ── Mapa das UCs · painéis em tela cheia ─────────────────────────
// Executar: npx playwright test tests/mapa-telacheia.test.js
// (precisa de um servidor estático na raiz do repo — por padrão
//  http://localhost:5500, igual ao tests/frota-app-barra.test.js)
//
// POR QUE ESTE TESTE EXISTE: em tela cheia, TODOS os painéis do nível
// do <body> sumiam — CAR, PRODES, projeto de análise, análise do
// alerta, painel-resumo e até a barra de progresso. Eram DUAS causas
// independentes, e corrigir só uma não resolvia:
//
//  1. EMPILHAMENTO — .mapa-wrapper.imersivo tinha z-index 2000 e os
//     painéis vão de 600 a 800, então o wrapper pintava por cima. Isso
//     acontecia ANTES de qualquer fullscreen (por isso o sintoma
//     aparecia até no Safari do iPad, que não tem fullscreen nativo
//     fora de <video>).
//  2. TOP LAYER — requestFullscreen() era chamado no wrapper, o que o
//     promove à top layer, onde só ele e seus DESCENDENTES são
//     pintados. Um irmão não renderiza nem com z-index 99999.
//
// A verificação é por PIXEL de propósito: foi só medindo pixel que as
// duas causas apareceram separadas. `checkVisibility`, getBoundingClientRect
// e elementFromPoint reportam o painel como perfeitamente visível nos
// dois casos — eles descrevem o layout, não o que foi pintado.
//
// Não é preciso decodificar PNG: basta comparar o recorte de 1×1 do
// painel com o do fundo do mapa. Bytes iguais = o painel não pintou
// nada ali, ou seja, sumiu.

const { test, expect } = require('@playwright/test');
const { PONTO, alerta, abrirAlertas } = require('./fixtures/mapa-alertas.js');

const BASE = process.env.TEST_BASE_URL || 'http://localhost:5500';

// Um pixel da tela, como Buffer PNG cru.
const pixel = (page, x, y) => page.screenshot({ clip: { x, y, width: 1, height: 1 } });

// A página só monta .mapa-wrapper depois do login Supabase. Onde não
// há sessão (CI sem rede, sandbox), injetamos o wrapper mínimo: o que
// este teste exercita é o CSS real do modo imersivo e as funções reais
// entrarTelaCheia/_setDrawer, não o conteúdo do mapa.
async function prepararMapa(page) {
  await page.goto(`${BASE}/pages/mapa.html`);
  await page.waitForFunction(() => typeof window.entrarTelaCheia === 'function', null, { timeout: 20_000 });
  await page.evaluate(() => {
    if (!document.querySelector('.mapa-wrapper')) {
      const w = document.createElement('div');
      w.className = 'mapa-wrapper';
      w.innerHTML = '<div class="mapa-container" style="flex:1"><div id="mapa" style="height:100%"></div></div>';
      (document.getElementById('app') || document.body).appendChild(w);
    }
    // Fullscreen exige gesto do usuário; um botão real dá a ativação.
    if (!document.getElementById('__fsbtn')) {
      const b = document.createElement('button');
      b.id = '__fsbtn';
      b.textContent = 'fs';
      b.style.cssText = 'position:fixed;left:4px;bottom:4px;z-index:99999';
      b.onclick = () => window.entrarTelaCheia();
      document.body.appendChild(b);
    }
  });
}

async function entrarImersivo(page) {
  await page.click('#__fsbtn');
  await page.waitForFunction(() => document.body.classList.contains('mapa-imersivo'), null, { timeout: 5_000 });
  await page.waitForTimeout(700); // animação mapa-fs-in (.28s) + fullscreen
}

test('o resumo dos alertas continua PINTADO em tela cheia', async ({ page }) => {
  await abrirAlertas(page, { deter: [alerta('desmatamento', 'baixa', 10, 3, PONTO.fora)] });
  await expect(page.locator('#resumo-panel')).toBeVisible();
  await page.locator('.wg-topo').getByRole('button', { name: 'Tela cheia' }).click();
  await page.waitForFunction(() => document.body.classList.contains('mapa-imersivo'), null, { timeout: 5_000 });
  await page.waitForTimeout(700); // animação mapa-fs-in (.28s) + fullscreen
  const r = await page.locator('#resumo-panel').boundingBox();
  // dentro do painel, com e sem ele: bytes iguais = não pintou nada ali
  const x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height - 30);
  const com = await pixel(page, x, y);
  await page.evaluate(() => { document.getElementById('resumo-panel').style.visibility = 'hidden' });
  const sem = await pixel(page, x, y);
  await page.evaluate(() => { document.getElementById('resumo-panel').style.visibility = '' });
  expect(com.equals(sem), 'o resumo não pintou nada em tela cheia — voltou a ficar fora da top layer ou abaixo do wrapper').toBe(false);
  // com ele aberto, o Esc é dele; a tela cheia só sai na tecla seguinte
  await page.keyboard.press('Escape');
  await expect(page.locator('#resumo-panel')).toBeHidden();
  expect(await page.evaluate(() => document.body.classList.contains('mapa-imersivo'))).toBe(true);
});

test('tela cheia é pedida na raiz do documento, não no wrapper', async ({ page }) => {
  await prepararMapa(page);
  await entrarImersivo(page);

  const alvo = await page.evaluate(() => {
    const el = document.fullscreenElement || document.webkitFullscreenElement;
    if (!el) return 'sem-fullscreen';           // navegador negou: só o imersivo CSS
    return el === document.documentElement ? 'html'
         : el.classList.contains('mapa-wrapper') ? 'wrapper' : (el.id || el.tagName);
  });
  // 'sem-fullscreen' é aceitável (headless/iOS podem negar); 'wrapper'
  // é o bug de volta — seria a top layer engolindo todos os painéis.
  expect(alvo, 'fullscreen pedido no wrapper enterra os painéis na top layer').not.toBe('wrapper');
});

test('wrapper imersivo não enterra a faixa de z-index dos painéis', async ({ page }) => {
  await prepararMapa(page);
  await entrarImersivo(page);

  const z = await page.evaluate(() => {
    const w = document.querySelector('.mapa-wrapper');
    // Consultar, Gerar relatório e projeto nascem ao abrir: aqui basta a moldura deles (o painel do imóvel, da zona, do
    // alerta e o resumo moram dentro do mapa, tests/mapa-car-painel.test.js)
    document.body.insertAdjacentHTML('beforeend', '<div id="t-car-ov" class="modal-overlay car-ov"></div><div id="t-pj-ov" class="modal-overlay pj-ov"></div>');
    const alvos = ['modal-nova-camada', 't-car-ov', 't-pj-ov'];
    return {
      wrapper: parseInt(getComputedStyle(w).zIndex, 10),
      painefs: alvos.map(id => {
        const el = document.getElementById(id);
        return { id, z: el ? parseInt(getComputedStyle(el).zIndex, 10) : null };
      }).filter(x => x.z !== null && !Number.isNaN(x.z)),
    };
  });

  expect(z.painefs.length).toBe(3);
  for (const p of z.painefs) {
    expect(p.z, `${p.id} (z=${p.z}) precisa ficar acima do wrapper imersivo (z=${z.wrapper})`)
      .toBeGreaterThan(z.wrapper);
  }
});
