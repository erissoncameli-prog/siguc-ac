// Fotos desenhadas para testar js/leitor-foto.js dentro da página (usam o qrcode() de js/qrcode-generator.js). Devolvem data URL.
// Quem usa: tests/frota-cupom.test.js e app-frota/scripts/conferir-atualizacao.mjs (Android de verdade).

// Cupom comprido, meio torto, com o QR embaixo. Sem texto = cupom sem QR.
const cupom = texto => {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 1500; c.height = 2000
  x.fillStyle = '#6b6b6b'; x.fillRect(0, 0, 1500, 2000); x.translate(750, 1000); x.rotate(0.06); x.fillStyle = '#f3f1ea'; x.fillRect(-420, -900, 840, 1800)
  x.fillStyle = '#444'; x.font = '26px monospace'; for (let i = 0; i < 26; i++) x.fillText('DIESEL S10   40,000 L x 6,50   260,00', -380, -850 + i * 42)
  if (texto) { const q = qrcode(0, 'M'); q.addData(texto); q.make(); const n = q.getModuleCount(), t = 420 / n; x.fillStyle = '#222'; for (let l = 0; l < n; l++) for (let k = 0; k < n; k++) if (q.isDark(l, k)) x.fillRect(-210 + k * t, 330 + l * t, t + 0.6, t + 0.6) }
  return c.toDataURL('image/jpeg', 0.8)
}

// Velocímetro com as marcas, parcial em cima e o total embaixo.
const painel = total => {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 1600; c.height = 1200
  x.fillStyle = '#101214'; x.fillRect(0, 0, 1600, 1200); x.strokeStyle = '#ddd'; x.lineWidth = 8; x.beginPath(); x.arc(800, 600, 520, 0, 7); x.stroke()
  x.fillStyle = '#eee'; x.font = 'bold 58px sans-serif'; x.textAlign = 'center'
  for (let i = 0; i <= 10; i++) { const a = Math.PI * (0.8 + i * 0.14); x.fillText(String(i * 20), 800 + Math.cos(a) * 430, 620 + Math.sin(a) * 430) }
  x.fillText('km/h', 800, 480); x.fillStyle = '#c9d8b0'; x.fillRect(600, 730, 400, 200); x.fillStyle = '#1b2414'; x.font = 'bold 60px monospace'; x.fillText('218.4', 860, 805); x.font = 'bold 84px monospace'; x.fillText(total, 800, 905)
  return c.toDataURL('image/jpeg', 0.85)
}

module.exports = { cupom, painel }
