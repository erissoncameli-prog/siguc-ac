// ── Dashboard Executivo: os alertas aparecem ─────────────────────────
// Bug real (até 25/12/2026): a tela pedia `status` e `detectado_em`, que
// não existem em alertas_ambientais; a consulta falhava calada e tudo
// saía 0. Aqui o banco falso RECUSA coluna inexistente, como o de verdade.
// Servidor estático na raiz: python3 -m http.server 5500
const { test, expect } = require('@playwright/test');
const BASE = process.env.BASE_URL || 'http://localhost:5500';

const COLUNAS = ['id', 'fonte', 'tipo', 'severidade', 'uc_id', 'uc_nome', 'area_ha', 'data_referencia', 'data_deteccao', 'ativo'];

async function abrir(page, { quebrar = false } = {}) {
  await page.route('**/*supabase-js*', r => r.fulfill({ contentType: 'application/javascript', body: '' }));
  await page.addInitScript({ path: __dirname + '/fixtures/filtro-or.js' });
  await page.addInitScript(([colunas, quebrar]) => {
    localStorage.setItem('siguc_tema', 'claro');
    window.loadEnv = () => Promise.resolve({ supabaseUrl: 'http://supabase.falso', supabaseKey: 'chave-falsa' });
    const usuario = { id: 'u1', nome_completo: 'Gestora Teste', email: 'g@x.invalid', perfil: 'gestor', ativo: true };
    // 1.250 alertas: passa do teto de 1.000 linhas por consulta
    const alertas = Array.from({ length: 1250 }, (_, i) => ({ id: i, tipo: 'desmatamento', severidade: 'baixa', uc_id: i < 30 ? 'uc1' : null, data_referencia: '2026-12-20' }));
    // 40 alertas de ninho e 1 viagem vencidos (outros departamentos); do DEUC, 2 vencidos e 1 no prazo
    const av = (tipo, sla_prazo, meta) => ({ tipo, sla_prazo, meta });
    const avisos = [...Array.from({ length: 40 }, () => av('alerta_quelonios', '2026-01-01')), av('frota', '2026-01-01'),
      av('car', '2026-01-01'), av('sistema', '2026-01-01', { modulo: 'imac' }), av('car', '2999-01-01')];
    const consulta = tabela => {
      let sel = '', de = 0, ate = 999, filtro = () => true, prazo = null;
      const q = new Proxy({}, { get: (_, m) => {
        if (m === 'select') return s => { sel = s; return q; };
        if (m === 'range') return (a, b) => { de = a; ate = b; return q; };
        if (m === 'or') return f => { filtro = window.filtroOr(f); return q; };
        if (m === 'lt') return (_c, v) => { prazo = v; return q; };
        if (m === 'single' || m === 'maybeSingle') return () => Promise.resolve({ data: tabela === 'usuarios' ? usuario : null, error: null });
        if (m === 'then') return (ok, ko) => {
          let r = { data: [], error: null };
          if (tabela === 'unidades_conservacao') r.data = [{ id: 'uc1', nome: 'UC Teste', categoria: 'APA', grupo: 'uso_sustentavel', area_ha: 10, status: 'criada' }];
          if (tabela === 'alertas_ambientais') {
            const ruim = sel.split(',').find(c => !colunas.includes(c.trim()));
            r = quebrar || ruim ? { data: null, error: { message: `column ${ruim} does not exist` } } : { data: alertas.slice(de, Math.min(ate, de + 999) + 1), error: null };
          }
          // só devolve aap_numero se a tela pedir a coluna, como o banco de verdade
          if (tabela === 'pesquisas') r.data = [['submetida'], ['pareceres'], ['arquivada'], ['em_campo', 'AAP-TESTE-1']].map(([etapa, aap], i) => ({
            id: 'p' + i, etapa, uc_id: 'uc1', inadimplente: false, ...(sel.includes('aap_numero') ? { aap_numero: aap || null } : {}) }));
          if (tabela === 'notificacoes') {
            const l = avisos.filter(filtro).filter(n => !prazo || n.sla_prazo < prazo);
            r = { data: null, count: l.length, error: null };
          }
          return Promise.resolve(r).then(ok, ko);
        };
        return () => q;
      } });
      return q;
    };
    window.supabase = { createClient: () => ({
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), getUser: async () => ({ data: { user: { id: 'u1' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      from: consulta, rpc: async () => ({ data: null, error: null }),
      storage: { from: () => ({ createSignedUrl: async () => ({ data: null, error: null }) }) },
    }) };
  }, [COLUNAS, quebrar]);
  await page.goto(`${BASE}/pages/dashboard-executivo.html`);
}

test('conta todos os alertas dos últimos 30 dias, além de 1.000, e por UC', async ({ page }) => {
  await abrir(page);
  await expect(page.locator('.kpi-card', { hasText: 'Alertas (30 dias)' }).locator('.kpi-val')).toHaveText('1250', { timeout: 20_000 });
  await expect(page.locator('.bar-item', { hasText: 'UC Teste' }).locator('.bar-val')).toHaveText('30');
  await expect(page.locator('.alerta-mini').first()).toContainText('20/12/2026');
});

test('consulta que falha avisa em vez de mostrar zero calado', async ({ page }) => {
  await abrir(page, { quebrar: true });
  await expect(page.getByText(/Não foi possível carregar: alertas/)).toBeVisible({ timeout: 20_000 });
});

test('SLA Vencidos conta só avisos do DEUC com prazo passado', async ({ page }) => {
  await abrir(page);
  await expect(page.locator('.kpi-card', { hasText: 'SLA Vencidos' }).locator('.kpi-val')).toHaveText('2', { timeout: 20_000 });
});

test('"com AAP" conta só pesquisa que tem o número da autorização', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Secretaria (SEMA)' }).click();
  await expect(page.locator('.kpi-card', { hasText: 'Pesquisas (total)' })).toContainText('4');
  await expect(page.getByText('1 com AAP', { exact: true })).toBeVisible({ timeout: 20_000 });
});
