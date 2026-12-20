// Config do Playwright para ambientes onde o Chromium já vem instalado em /opt/pw-browsers
// (sessões do Claude Code na nuvem). Uso, na raiz do repositório, com o servidor local no ar:
//   npx playwright test tests/<arquivo>.test.js --config scripts/visual/pw.config.js --reporter=line
const fs = require('fs')
const path = require('path')
const base = require('../../playwright.config.js')
const CHROMIUM = '/opt/pw-browsers/chromium'
module.exports = {
  ...base,
  testDir: path.join(__dirname, '..', '..', 'tests'),
  use: { ...base.use, ...(fs.existsSync(CHROMIUM) ? { launchOptions: { executablePath: CHROMIUM } } : {}) },
}
