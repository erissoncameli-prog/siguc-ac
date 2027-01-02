// Mapa em relevo do vídeo das unidades (three.js), o mesmo efeito do filme: a unidade se ergue do chão com a imagem de satélite no topo.
// Medidas em km. A câmera olha um ponto do mapa (mx, my), com k pontos de tela por km, inclinada (el) e girada (az), e põe esse ponto em (ax, ay).
import * as THREE from 'three'
import { W, H, CHAO, im, tela, lim, io } from '../filme/src/nucleo.js'
THREE.ColorManagement.enabled = false
const CAMPO = 28, F = H / 2 / Math.tan(CAMPO / 2 * Math.PI / 180), RAD = Math.PI / 180, v3 = new THREE.Vector3(); let r, cena, cam, chao, us
export const alvo = tela()
export const NITIDEZ = { filtro: 8, tamanho: 1 } // filtro das imagens vistas de lado; tamanho menor = fundo que fica sob véu (drawImage tem de esticar)
const LADO = { vertexShader: 'varying float z; varying vec3 n; void main(){ z=position.z; n=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform float luz; varying float z; varying vec3 n; void main(){ float l=.42+.58*max(dot(normalize(n),normalize(vec3(-.55,-.8,.2))),0.); vec3 c=mix(vec3(.10,.17,.05),vec3(.80,.91,.42),pow(z,1.4))*l; gl_FragColor=vec4(c*luz,1.); }' }
const plano = (l, a, mat, ordem) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(l, a), mat); m.renderOrder = ordem; cena.add(m); return m }
const textura = i => { const x = new THREE.Texture(i); x.needsUpdate = true; x.anisotropy = NITIDEZ.filtro; x.colorSpace = THREE.NoColorSpace; return x }
const base = (map, extra) => new THREE.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false, ...extra })
export function montaRelevo(geo, ucs) {
  r = new THREE.WebGLRenderer({ canvas: alvo, antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H, false); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.setClearColor(CHAO)
  cena = new THREE.Scene(); cena.fog = new THREE.Fog(CHAO, 1, 2); cam = new THREE.PerspectiveCamera(CAMPO, W / H, .1, 100)
  const [cx, cy, l, a] = geo.nivel.acre; chao = plano(l, a, base(textura(im.acre)), 0); chao.position.set(cx, cy, 0)
  us = ucs.map((u, i) => {
    const map = textura(im['uc' + i]), [ql, qa] = u.quadro, foto = plano(ql, qa, base(map), 1 + 1 / u.m); /* a imagem mais fina por cima */ foto.position.set(u.c[0], u.c[1], 0)
    // sombra no chão: a forma da unidade, borrada
    const L = u.m * .8, c = tela(320, 240), z = c.getContext('2d'), e = 320 / L; z.filter = 'blur(9px)'; z.fillStyle = '#000'; z.beginPath(); for (let k = 0; k < u.q.length; k += 2) z[k ? 'lineTo' : 'moveTo'](160 + (u.q[k] - u.c[0]) * e, 120 - (u.q[k + 1] - u.c[1]) * e); z.fill()
    const sombra = plano(L, L * .75, base(new THREE.CanvasTexture(c), { fog: false }), 2)
    const s = new THREE.Shape(); for (let k = 0; k < u.q.length - 2; k += 2) s[k ? 'lineTo' : 'moveTo'](u.q[k], u.q[k + 1]); s.closePath()
    const G = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }), uv = G.attributes.uv, P = G.attributes.position; for (let k = 0; k < uv.count; k++) uv.setXY(k, (P.getX(k) - u.c[0]) / ql + .5, (P.getY(k) - u.c[1]) / qa + .5)
    const topo = new THREE.MeshBasicMaterial({ map, fog: false, transparent: true, depthWrite: true }), lado = new THREE.ShaderMaterial({ ...LADO, transparent: true, depthWrite: true, uniforms: { luz: { value: 1 } } }), bloco = new THREE.Mesh(G, [topo, lado]); bloco.renderOrder = 3; cena.add(bloco)
    return { foto, sombra, bloco, topo, lado }
  })
}
export function posiciona(c) {
  const d = F / c.k, e = c.el * RAD, z = c.az * RAD; cam.position.set(c.mx + d * Math.cos(e) * Math.sin(z), c.my - d * Math.cos(e) * Math.cos(z), d * Math.sin(e)); cam.up.set(0, 0, 1); cam.lookAt(c.mx, c.my, 0)
  cam.near = d * .2; cam.far = d * 12; cam.setViewOffset(W, H, W / 2 - c.ax, H / 2 - c.ay, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); cena.fog.near = d * 1.02; cena.fog.far = d * 1.75
}
export const naTela = (x, y, z = 0) => { v3.set(x, y, z).project(cam); return [(v3.x + 1) / 2 * W, (1 - v3.y) / 2 * H] }
// blocos[i] = { h: altura em pontos de tela, luz: 0 a 1 }; claro: quanto o chão aparece
export function relevo(c, ucs, blocos, claro) {
  const l = Math.round(W * NITIDEZ.tamanho); if (alvo.width !== l) r.setSize(l, Math.round(H * NITIDEZ.tamanho), false)
  chao.material.color.setScalar(claro); us.forEach((q, i) => {
    const u = ucs[i], b = blocos[i], h = b.h / c.k, perto = io(lim((c.k / u.k0 - .3) / .45)); q.foto.visible = perto > .01; q.foto.material.opacity = perto; q.foto.material.color.setScalar(claro)
    q.bloco.visible = b.h > .4; q.bloco.scale.z = Math.max(h, 1e-4); q.bloco.position.z = 0; const g = 1.12 + b.brilho; const m = v => claro + (v - claro) * b.luz; /* ao descer, volta à luz do chão */ q.topo.color.setRGB(m(g), m(g * .98), m(g * .9)); q.lado.uniforms.luz.value = Math.max(.3, b.luz) * (1 + b.brilho * .5)
    q.sombra.visible = b.h > .4; q.sombra.position.set(u.c[0] + h * .55, u.c[1] + h * .2, 0); q.sombra.material.opacity = .62 * lim(b.h / 40) * b.luz
  }); r.render(cena, cam); return alvo
}
