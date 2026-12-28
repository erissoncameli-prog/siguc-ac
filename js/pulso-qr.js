// Pulso da Equipe — o QR Code em tela cheia, para projetar na reunião, com quantas pessoas já responderam.
// Fundo sempre claro: a câmera lê melhor, e a projeção não depende do tema de quem apresenta.
async function puQr(d) {
  const ov = document.createElement('div')
  ov.className = 'mesa-ov aberto pu-qr'
  ov.innerHTML = `<div class="mesa-claro pu-qr-folha"><div class="pu-qr-topo"><span id="pu-qr-logos"></span><div><button type="button" class="btn btn-secondary" data-cheia>${bico('maximize')} Tela cheia</button> <button type="button" class="btn btn-secondary" data-fechar>${bico('x')} Fechar</button></div></div>
    <div class="pu-qr-meio"><img class="pu-qr-img" src="${gerarQRDataURL(pulLink(d), 12, 48)}" alt="QR Code do questionário"><div>
      <h2>${esc(d.titulo)}</h2><ol><li>Aponte a câmera do celular para o código.</li><li>Toque no endereço que aparecer.</li><li>Responda: leva 2 minutos e ninguém fica sabendo quem respondeu.</li></ol>
      <p class="pu-qr-n" role="status"><b>${d.n}</b><span></span></p><p class="pu-qr-link">${esc(pulLink(d))}</p></div></div></div>`
  document.body.appendChild(ov)
  const n = ov.querySelector('.pu-qr-n b'), de = ov.querySelector('.pu-qr-n span')
  const contar = v => { n.textContent = v; de.textContent = d.esperados ? `de ${d.esperados} pessoas já responderam` : v === 1 ? 'pessoa já respondeu' : 'pessoas já responderam' }
  contar(d.n)
  let ultimo = d.n
  const relogio = setInterval(async () => {
    if (document.hidden) return
    const { data } = await puRpc('contagem', { p_ciclo: d.id })
    if (data != null) contar(ultimo = data)
  }, 5000)
  ov.addEventListener('click', ev => {
    if (ev.target.closest('[data-cheia]')) { if (document.fullscreenElement) document.exitFullscreen(); else ov.requestFullscreen?.().catch(() => {}) }
    if (!ev.target.closest('[data-fechar]')) return
    clearInterval(relogio)
    if (document.fullscreenElement) document.exitFullscreen()
    ov.remove()
    if (ultimo !== d.n) puCarregar(d.id)
  })
  const logos = await db.from('config_sistema').select('dados').eq('id', 1).maybeSingle().then(({ data }) => logosJustas(data?.dados?.logos)).catch(() => [])
  ov.querySelector('#pu-qr-logos').innerHTML = logos.map(l => `<img src="${esc(l.src)}" alt="${esc(l.nome)}">`).join('')
}
