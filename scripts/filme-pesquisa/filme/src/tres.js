// Cenas em três dimensões (three.js): os papéis soltos que entram no caminho e o mapa do Acre com as nove unidades em relevo.
import * as THREE from 'three'
import { Line2 } from 'three/examples/jsm/lines/Line2.js'
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { W, H, EM_PE, lim, mix, io, sai, entra, mola, p, im, tela, ruido } from './nucleo.js'
import { geo, ORDEM } from './geo.js'
import { T } from './tempo.js'
const cv = document.getElementById('gl'); let r, mapa, papeis
const papel = (tit, sub, cor, ordem) => { const c = tela(900, 1270), g = c.getContext('2d'); g.fillStyle = '#f7f5ee'; g.fillRect(0, 0, 900, 1270); if (tit) { g.fillStyle = cor; g.fillRect(0, 0, 900, 26); g.font = '700 104px "DM Sans"'; g.letterSpacing = '-4px'; g.fillStyle = '#10241a'; g.fillText(tit, 78, 210); g.letterSpacing = '0px'; g.font = '500 40px "DM Sans"'; g.fillStyle = '#4f6a5a'; g.fillText(sub, 82, 276) } let y = tit ? 380 : 120, k = 0; while (y < 1090) { g.fillStyle = k % 6 === 0 ? '#b9c6bc' : '#dde3da'; const w = k % 6 === 5 ? 380 : 620 + ruido(k + ordem * 9) * 116; g.beginPath(); g.roundRect(80, y, k % 6 === 0 ? 320 : w, k % 6 === 0 ? 24 : 16, 8); g.fill(); y += k % 6 === 5 ? 78 : 44; k++ } return new THREE.CanvasTexture(c) }
const VS = `uniform float dobra, onda, fase; varying vec2 u; varying vec3 v; void main(){ u=uv; vec3 q=position; float a=(q.x*.8+q.y*.45); q.z+=dobra*(a*a)*.55 + onda*sin(q.y*2.6+fase)*.10*(1.+q.x) + onda*cos(q.x*3.1-fase*.8)*.07; vec4 m=modelViewMatrix*vec4(q,1.); v=m.xyz; gl_Position=projectionMatrix*m; }`
const FS = `uniform sampler2D mapa; uniform float alfa, nevoa; varying vec2 u; varying vec3 v; void main(){ vec3 n=normalize(cross(dFdx(v),dFdy(v))); if(!gl_FrontFacing) n=-n; float d=max(dot(n,normalize(vec3(-.45,.65,.75))),0.); vec3 c=texture2D(mapa, gl_FrontFacing?u:vec2(.04,.05)).rgb; c*=.38+.72*d; c=mix(c, vec3(.02,.06,.04), nevoa); gl_FragColor=vec4(pow(c,vec3(1.)),alfa); }`
export function preparaTres() {
  r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(W, H, false); r.outputColorSpace = THREE.LinearSRGBColorSpace
  /* papéis */
  papeis = { cena: new THREE.Scene(), cam: new THREE.PerspectiveCamera(32, W / H, .1, 100), l: [] }; const geoP = new THREE.PlaneGeometry(1.8, 2.54, 26, 36), branco = papel('', '', '', 3)
  const tx = [papel('Pedido', 'de pesquisa', '#1b6b45', 0), papel('Parecer', 'técnico', '#c98f55', 1), papel('Resultado', 'da pesquisa', '#5ba7b4', 2)]
  for (let i = 0; i < 17; i++) { const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide, transparent: true, uniforms: { mapa: { value: tx[i] || branco }, dobra: { value: 0 }, onda: { value: 0 }, fase: { value: 0 }, alfa: { value: 1 }, nevoa: { value: 0 } } }), o = new THREE.Mesh(geoP, m); papeis.l.push(o); papeis.cena.add(o) }
  /* mapa em relevo */
  const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, W / H, .1, 100), grupo = new THREE.Group(); cena.add(grupo); const [cx, cy, l, a] = geo.nivel.acre, E = 100
  const te = tela(im.acre.width, im.acre.height), z = te.getContext('2d'); z.filter = 'grayscale(.6) brightness(.62)'; z.drawImage(im.acre, 0, 0); const tEsc = new THREE.CanvasTexture(te), tCl = new THREE.Texture(im.acre); tCl.needsUpdate = true; for (const q of [tEsc, tCl]) q.anisotropy = 8
  const al = tela(256, 144), za = al.getContext('2d'), dg = za.createRadialGradient(128, 72, 20, 128, 72, 128); dg.addColorStop(0, '#fff'); dg.addColorStop(1, '#fff'); za.fillStyle = dg; za.fillRect(0, 0, 256, 144)
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(l / E, a / E), new THREE.MeshBasicMaterial({ map: tEsc, transparent: true })); chao.position.set(cx / E, cy / E, 0); grupo.add(chao)
  cena.add(new THREE.AmbientLight(0xffffff, .55)); const sol = new THREE.DirectionalLight(0xffffff, 1.5); sol.position.set(-3, -5, 6); cena.add(sol)
  const us = ORDEM.map(n => { const q = geo.ucs[n][2], s = new THREE.Shape(); for (let i = 0; i < q.length; i += 2) s[i ? 'lineTo' : 'moveTo'](q[i] / E, q[i + 1] / E); s.closePath(); const G = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }), uv = G.attributes.uv, P = G.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (P.getX(i) * E - cx + l / 2) / l, (P.getY(i) * E - cy + a / 2) / a)
    const topo = new THREE.MeshBasicMaterial({ map: tCl, color: new THREE.Color(1.9, 1.75, 1.4) }), lado = new THREE.MeshStandardMaterial({ color: 0xa9c94a, emissive: 0x7f9c2c, emissiveIntensity: .5, roughness: .6 }), m = new THREE.Mesh(G, [topo, lado]); grupo.add(m)
    const pts = []; for (let i = 0; i < q.length; i += 2) pts.push(q[i] / E, q[i + 1] / E, 0); pts.push(q[0] / E, q[1] / E, 0); const lg = new LineGeometry(); lg.setPositions(pts); const lm = new LineMaterial({ color: 0xd9f27a, linewidth: 3.2, transparent: true }); lm.resolution.set(W, H); const li = new Line2(lg, lm); grupo.add(li); return { m, li, topo, lado } })
  const np = 420, pp = new Float32Array(np * 3); for (let i = 0; i < np; i++) { pp[i * 3] = (ruido(i) - .5) * 10; pp[i * 3 + 1] = (ruido(i + 500) - .5) * 6.5; pp[i * 3 + 2] = ruido(i + 900) * 2.4 } const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); const pt = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xc9e265, size: .018, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false })); grupo.add(pt)
  mapa = { cena, cam, grupo, us, pt, chao }
}
function desenhaMapa(t) {
  const abre = t < T.c2 + 1, ini = abre ? T.virada : T.i1 - .9, dt = t - ini, v = p(dt, 0, abre ? 2.6 : 2, sai), el = mix(abre ? 89 : 62, abre ? 44 - dt * .5 : 50 - dt * .9, v) * Math.PI / 180, az = (abre ? mix(0, -20 + dt * 1.7, v) : 16 - dt * 1.9) * Math.PI / 180, d = (abre ? mix(16, 12.1, v) - dt * .06 : 11.9 - dt * .08) * (EM_PE ? 1.95 : 1), al = abre ? p(dt, -.02, .25) * (1 - p(t, T.c2 - .35, T.c2 + .35)) : p(dt, 0, 1) * (1 - p(t, T.i2 - 1.9, T.i2 - .9))
  const { cam, us, pt, cena } = mapa, alvo = new THREE.Vector3(-.12, -.25, .1); cam.position.set(alvo.x + d * Math.cos(el) * Math.sin(az), alvo.y - d * Math.cos(el) * Math.cos(az), d * Math.sin(el)); cam.up.set(0, .001 + Math.cos(el), Math.sin(el)).normalize(); if (el > 1.5) cam.up.set(0, 1, 0); cam.lookAt(alvo)
  if (!EM_PE) cam.setViewOffset(W, H, -W * (abre ? .205 : .185), -H * (abre ? .075 : .03), W, H); else cam.setViewOffset(W, H, W * .02, H * .175, W, H); cam.updateProjectionMatrix()
  us.forEach((u, i) => { const s = abre ? mola(lim((dt - .12 - i * .09) / 1.5)) : mola(lim((dt - .1 - i * .05) / 1.2)), h = Math.max(.003, .34 * s); u.m.scale.z = h; u.li.position.z = h + .004; const br = 1 + 1.6 * Math.max(0, 1 - (dt - .1 - i * .09) / .9) * (dt > .1 ? 1 : 0); u.topo.color.setRGB(1.9 * br, 1.75 * br, 1.4 * br) })
  pt.position.z = dt * .03; pt.material.opacity = .5 * v; cv.style.opacity = al; r.render(cena, cam)
}
function desenhaPapeis(t) {
  const { cena, cam, l } = papeis, ent = p(t, T.d1 - .5, T.d1 + 1.4, sai), enc = i => p(t, T.d2 - .1 + i * .3, T.d2 + .85 + i * .3), fim = p(t, T.relatorio + .1, T.e1 + .1, entra); cam.position.set(fim * 7.5, 0, 9.4 * (EM_PE ? 1.5 : 1)); cam.lookAt(fim * 7.5, 0, 0)
  const voz = [T.pedidos, T.pareceres, T.resultados], solta = p(t, T.nao - .1, T.d2 - .2, io)
  l.forEach((o, i) => {
    const u = o.material.uniforms, s = t * .55 + i * 1.7; let x, y, z, rx, ry, rz, nev = 0, al = ent
    if (i < 3) { // os três que importam: cada um vem à frente quando é dito e depois se perde
      const f = p(t, voz[i] - .3, voz[i] + .35, sai) * (1 - p(t, voz[i] + .55, voz[i] + 1.5)), bx = EM_PE ? [-.9, .95, -.2][i] : [-1.4, 1.5, 3.4][i], by = [.75, -.55, .7][i]
      x = mix(bx + Math.sin(s) * .25, EM_PE ? 0 : .95 + i * .45, f) + solta * [-3.4, 1.2, 3.1][i]; y = mix(by + Math.cos(s * .9) * .2, 0, f) + solta * [1.5, -2.2, 1.7][i]; z = mix(-1.6 - i * .4, 1.9, f) - solta * 3.2; rx = mix(-.35 + Math.sin(s * .8) * .3, -.05, f) + solta * .7; ry = mix(.5 * Math.sin(s * .7 + i), -.12, f) + solta * [1.3, -1.1, .9][i]; rz = mix([.4, -.35, .25][i] + Math.sin(s * .5) * .2, [-.06, .05, -.03][i], f) + solta * [.8, -.9, .6][i]; nev = mix(.32, 0, f) + solta * .35
      const e = enc(i), X = EM_PE ? 0 : (i - 1) * 2.75, Y = EM_PE ? (1 - i) * 2.6 + .4 : .42; x = mix(x, X, e); y = mix(y, Y, e) + Math.sin(e * Math.PI) * .5; z = mix(z, 0, e); rx = mix(rx, 0, e); ry = mix(ry, -.16 + (i - 1) * .06, e) + (1 - e) * e * 6; rz = mix(rz, 0, e); nev = mix(nev, 0, e); u.dobra.value = mix(.42 * Math.sin(s + i), .02, Math.max(e, f * .75)); u.onda.value = mix(1, .05, Math.max(e, f * .7)); o.scale.setScalar(mix(1, EM_PE ? .78 : .9, e))
    } else { const q = ruido(i), an = i * 2.4, raio = 2.3 + q * 3.3; x = Math.cos(an + t * .07) * raio * (EM_PE ? .7 : 1.35) + (EM_PE ? 0 : 1); y = Math.sin(an + t * .07) * raio * .8 + Math.sin(s) * .3; z = -4.5 - ruido(i + 20) * 6; rx = Math.sin(s * .6) * 1.2; ry = s * .5; rz = Math.cos(s * .4) * 1.1; nev = .5 + ruido(i + 5) * .25; u.dobra.value = .5 * Math.sin(s); u.onda.value = 1.3; const e = p(t, T.d2 - .1, T.d2 + 1); al *= (1 - e) * .8; y += e * 5; o.scale.setScalar(1) }
    x += (1 - ent) * (i % 2 ? 5 : -5); y += (1 - ent) * 3; o.position.set(x, y, z); o.rotation.set(rx, ry, rz); u.fase.value = s * 2.4; u.alfa.value = al; u.nevoa.value = lim(nev); o.visible = al > .01
  })
  cv.style.opacity = 1 - p(t, T.e1 - .5, T.e1); r.render(cena, cam)
}
export function tres(t) {
  const m1 = t > T.virada - .02 && t < T.c2 + .4, m2 = t > T.i1 - .9 && t < T.i2 - .85, pa = t > T.d1 - .6 && t < T.e1; cv.style.visibility = m1 || m2 || pa ? 'visible' : 'hidden'; if (m1 || m2) desenhaMapa(t); else if (pa) desenhaPapeis(t)
}
// posição na tela dos três papéis já no caminho (para os nós e os nomes)
export const ondePapel = i => { const v = new THREE.Vector3(EM_PE ? 0 : (i - 1) * 2.75, EM_PE ? (1 - i) * 2.6 + .4 : .42, 0); papeis.cam.position.set(0, 0, 9.4 * (EM_PE ? 1.5 : 1)); papeis.cam.lookAt(0, 0, 0); papeis.cam.updateMatrixWorld(); v.project(papeis.cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H] }
