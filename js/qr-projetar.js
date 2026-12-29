// QR Code em tela cheia, para projetar na reunião, com quantas pessoas já responderam ou assinaram. Pulso da Equipe e lista de presença.
// Fundo sempre claro: a câmera lê melhor, e a projeção não depende do tema de quem apresenta.
//
// o: { link, titulo, passos: [frases], n, frase(n) → o que vem depois do número, contar() → número ou nulo, aoFechar(último número) }
async function qrProjetar(o) {
  const ov = document.createElement('div')
  ov.className = 'mesa-ov aberto qrp'
  ov.innerHTML = `<div class="mesa-claro qrp-folha"><div class="qrp-topo"><span class="qrp-logos"></span><div><button type="button" class="btn btn-secondary" data-cheia>${bico('maximize')} Tela cheia</button> <button type="button" class="btn btn-secondary" data-fechar>${bico('x')} Fechar</button></div></div>
    <div class="qrp-meio"><img class="qrp-img" src="${gerarQRDataURL(o.link, 12, 48)}" alt="QR Code"><div>
      <h2>${esc(o.titulo)}</h2><ol>${o.passos.map(p => `<li>${esc(p)}</li>`).join('')}</ol>
      <p class="qrp-n" role="status"><b></b><span></span></p><p class="qrp-link">${esc(o.link)}</p></div></div></div>`
  document.body.appendChild(ov)
  let ultimo = o.n
  const mostrar = v => { ultimo = v; ov.querySelector('.qrp-n b').textContent = v; ov.querySelector('.qrp-n span').textContent = o.frase(v) }
  mostrar(o.n)
  const relogio = setInterval(async () => {
    if (document.hidden) return
    const v = await o.contar()
    if (v != null) mostrar(v)
  }, 5000)
  ov.addEventListener('click', ev => {
    if (ev.target.closest('[data-cheia]')) { if (document.fullscreenElement) document.exitFullscreen(); else ov.requestFullscreen?.().catch(() => {}) }
    if (!ev.target.closest('[data-fechar]')) return
    clearInterval(relogio)
    if (document.fullscreenElement) document.exitFullscreen()
    ov.remove()
    o.aoFechar(ultimo)
  })
  const logos = await db.from('config_sistema').select('dados').eq('id', 1).maybeSingle().then(({ data }) => logosJustas(data?.dados?.logos)).catch(() => [])
  ov.querySelector('.qrp-logos').innerHTML = logos.map(l => `<img src="${esc(l.src)}" alt="${esc(l.nome)}">`).join('')
}
