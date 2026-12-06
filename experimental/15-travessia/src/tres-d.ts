/**
 * Técnica B (3D real): câmera em perspectiva percorrendo uma cena tridimensional.
 * São volumes provisórios, sem texturas: servem para avaliar movimento e custo,
 * não para reproduzir a aparência da referência. WebGL2 puro, sem bibliotecas.
 */
import {
  ajustarTamanho, criarContexto, criarPrograma, EFEITOS_GLSL, ENERGIA_GLSL, TRIANGULO_DE_TELA,
} from './gl'
import type { Momento } from './linha-do-tempo'
import type { Cenario } from './main'

type V3 = [number, number, number]

const PORTAL = { y: 6.2, z: -1.6, rx: 1.55, ry: 3.1 }
const PEDRA: V3 = [0.2, 0.22, 0.28]
const BRONZE: V3 = [0.42, 0.33, 0.2]

/** Triângulos com posição, normal, cor e brilho próprio (10 números por vértice). */
function construirCena() {
  const v: number[] = []
  const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  function triangulo(a: V3, b: V3, c: V3, cor: V3, brilho = 0) {
    const [x, y] = [sub(b, a), sub(c, a)]
    const n: V3 = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]
    const t = Math.hypot(...n) || 1
    for (const p of [a, b, c]) v.push(...p, n[0] / t, n[1] / t, n[2] / t, ...cor, brilho)
  }
  const quadra = (a: V3, b: V3, c: V3, d: V3, cor: V3, brilho = 0) => {
    triangulo(a, b, c, cor, brilho)
    triangulo(a, c, d, cor, brilho)
  }
  /** Tronco de prisma vertical; 4 lados formam uma caixa, 12 uma coluna. */
  function prisma(x: number, y: number, z: number, rBase: number, rTopo: number, h: number, lados: number, cor: V3, brilho = 0, achatar = 1) {
    const k = lados === 4 ? Math.SQRT2 : 1
    const ponto = (i: number, r: number, altura: number): V3 => {
      const a = ((i + 0.5) / lados) * Math.PI * 2
      return [x + Math.cos(a) * r * k, altura, z + Math.sin(a) * r * k * achatar]
    }
    for (let i = 0; i < lados; i++) {
      quadra(ponto(i, rBase, y), ponto(i, rTopo, y + h), ponto(i + 1, rTopo, y + h), ponto(i + 1, rBase, y), cor, brilho)
      triangulo([x, y + h, z], ponto(i + 1, rTopo, y + h), ponto(i, rTopo, y + h), cor, brilho)
    }
  }
  const caixa = (x: number, y: number, z: number, l: number, h: number, p: number, cor: V3, brilho = 0) =>
    prisma(x, y, z, l / 2, l / 2, h, 4, cor, brilho, p / l)

  caixa(0, -0.4, 4, 80, 0.4, 60, [0.05, 0.065, 0.1])
  // Escadaria e corrimãos.
  for (let i = 0; i < 24; i++) caixa(0, 0, 11 - i * 0.46, 9.4 - i * 0.2, 0.13 * (i + 1), 0.48, PEDRA)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) caixa(s * (5.2 - i * 0.2), 0, 11 - i * 0.92, 0.45, 0.26 * (i + 1) + 0.5, 0.92, PEDRA)
    // Templo.
    for (const x of [2.3, 3.5]) {
      prisma(s * x, 3.1, -1.4, 0.38, 0.32, 6, 12, [0.3, 0.33, 0.42])
      caixa(s * x, 9.1, -1.4, 0.95, 0.35, 0.95, PEDRA)
    }
    // Estátuas (volumes), lanças, escudos e piras.
    caixa(s * 7.4, 0, 8, 2.6, 2.2, 2.6, PEDRA)
    prisma(s * 7.4, 2.2, 8, 0.95, 0.4, 3.4, 10, BRONZE)
    prisma(s * 7.4, 5.6, 8, 0.3, 0.45, 0.9, 10, BRONZE)
    prisma(s * 7.4, 6.5, 8, 0.45, 0.05, 0.75, 10, BRONZE)
    caixa(s * 8.5, 2.2, 8.3, 0.09, 6.4, 0.09, BRONZE)
    prisma(s * 6.4, 3.1, 8.9, 0.75, 0.75, 0.12, 16, BRONZE, 0.15)
    for (const [x, z, y] of [[6.2, 11.5, 1.2], [3.6, 0.6, 3.6]] as const) {
      caixa(s * x, 0, z, 0.9, y, 0.9, PEDRA)
      prisma(s * x, y, z, 0.28, 0.55, 0.35, 10, BRONZE)
      prisma(s * x, y + 0.35, z, 0.28, 0.01, 0.8, 6, [1, 0.55, 0.15], 1)
    }
    // Ruínas ao longe.
    for (let i = 0; i < 6; i++) {
      caixa(s * (13 + i * 2.4), 0, -6 - (i % 3) * 5, 3.5, 1.5 + (i % 4), 3, [0.08, 0.1, 0.16])
      prisma(s * (13 + i * 2.4), 1.5 + (i % 4), -6 - (i % 3) * 5, 0.3, 0.26, 2.5, 8, [0.13, 0.16, 0.24])
    }
  }
  caixa(0, 9.45, -1.4, 8.4, 0.75, 1.3, PEDRA)
  const [e, d, t]: V3[] = [[-4.4, 10.2, -0.75], [4.4, 10.2, -0.75], [0, 12.2, -0.75]]
  triangulo(e!, d!, t!, [0.26, 0.29, 0.38])
  return new Float32Array(v)
}

function matriz(olho: V3, alvo: V3, campo: number, aspecto: number) {
  const norm = (a: V3): V3 => {
    const t = Math.hypot(...a) || 1
    return [a[0] / t, a[1] / t, a[2] / t]
  }
  const z = norm([olho[0] - alvo[0], olho[1] - alvo[1], olho[2] - alvo[2]])
  const x = norm([z[2], 0, -z[0]])
  const y: V3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]
  const dot = (a: V3) => -(a[0] * olho[0] + a[1] * olho[1] + a[2] * olho[2])
  const vista = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, dot(x), dot(y), dot(z), 1]
  const f = 1 / Math.tan(campo / 2)
  const [perto, longe] = [0.05, 200]
  const proj = [f / aspecto, 0, 0, 0, 0, f, 0, 0, 0, 0, (longe + perto) / (perto - longe), -1, 0, 0, (2 * longe * perto) / (perto - longe), 0]
  const m = new Float32Array(16)
  for (let c = 0; c < 4; c++)
    for (let l = 0; l < 4; l++)
      for (let k = 0; k < 4; k++) m[c * 4 + l]! += proj[k * 4 + l]! * vista[c * 4 + k]!
  return m
}

export function criarTresD(palco: HTMLElement): Cenario {
  const canvas = document.createElement('canvas')
  palco.append(canvas)
  const gl = criarContexto(canvas, { antialias: true, premultipliedAlpha: true })

  const solido = criarPrograma(
    gl,
    `layout(location=0) in vec3 pos; layout(location=1) in vec3 normal; layout(location=2) in vec4 cor;
     uniform mat4 mvp; out vec3 p, n; out vec4 c;
     void main() { p = pos; n = normal; c = cor; gl_Position = mvp * vec4(pos, 1); }`,
    `in vec3 p, n; in vec4 c; uniform float forca; out vec4 saida;
     const vec3 portal = vec3(0.0, ${PORTAL.y}, ${PORTAL.z.toFixed(2)});
     void main() {
       vec3 nn = normalize(n);
       if (!gl_FrontFacing) nn = -nn;
       vec3 l = portal - p; float d = length(l);
       float azul = abs(dot(nn, l / d)) * (1.0 + forca) * 22.0 / (14.0 + d * d);
       float lua = max(dot(nn, normalize(vec3(-0.3, 0.8, 0.5))), 0.0);
       vec3 cor = c.rgb * (0.22 + 0.55 * lua) + vec3(0.08, 0.35, 1.0) * azul * (0.25 + c.rgb);
       cor = mix(cor, c.rgb, c.a);
       float nevoa = 1.0 - exp(-max(length(p.xz - vec2(0, 6)) - 12.0, 0.0) * 0.05);
       saida = vec4(mix(cor, vec3(0.004, 0.024, 0.06), nevoa), 1);
     }`,
  )
  const portal = criarPrograma(
    gl,
    `uniform mat4 mvp; out vec2 q;
     void main() {
       q = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * 1.5;
       gl_Position = mvp * vec4(q.x * ${PORTAL.rx}, ${PORTAL.y} + q.y * ${PORTAL.ry}, ${PORTAL.z.toFixed(2)}, 1);
     }`,
    `${ENERGIA_GLSL} in vec2 q; uniform float tempo, forca; out vec4 saida;
     void main() { saida = energia(q, tempo, 0.75 + 0.25 * forca); }`,
  )
  const ceu = criarPrograma(
    gl,
    TRIANGULO_DE_TELA,
    `uniform vec2 tela; out vec4 saida;
     void main() {
       vec2 uv = gl_FragCoord.xy / tela;
       vec3 h = fract(floor(gl_FragCoord.xy / 2.0).xyx * 0.1031);
       h += dot(h, h.yzx + 33.33);
       float e = step(0.9985, fract((h.x + h.y) * h.z));
       saida = vec4(mix(vec3(0.004, 0.024, 0.06), vec3(0.002, 0.008, 0.025), uv.y) + e * step(0.45, uv.y) * 0.5, 1);
     }`,
  )
  const frente = criarPrograma(
    gl,
    TRIANGULO_DE_TELA,
    `${ENERGIA_GLSL}${EFEITOS_GLSL} out vec4 saida; void main() { saida = efeitos(vec4(0)); }`,
  )

  const dados = construirCena()
  const vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, dados, gl.STATIC_DRAW)
  for (const [i, tamanho, inicio] of [[0, 3, 0], [1, 3, 3], [2, 4, 6]] as const) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, tamanho, gl.FLOAT, false, 40, inicio * 4)
  }
  const vazio = gl.createVertexArray()

  return {
    gl,
    triangulos: dados.length / 30,
    pronto: Promise.resolve(),
    desenhar(m: Momento, tempo: number) {
      ajustarTamanho(canvas)
      const aspecto = canvas.width / canvas.height
      // Mantém o enquadramento horizontal em janelas mais estreitas que 16:9.
      const campo = 2 * Math.atan(Math.tan(0.36) * Math.max(1, 1672 / 941 / aspecto))
      const k = m.avanco
      // A câmera sobe a escadaria e termina além do plano do portal.
      const olho: V3 = [0, 4.2 + (PORTAL.y - 4.2) * Math.min(1, k * 1.25), 28 + (PORTAL.z - 0.4 - 28) * k]
      const alvo: V3 = [0, 5.6 + (PORTAL.y - 5.6) * Math.min(1, k * 1.5), olho[2] - 10]
      const mvp = matriz(olho, alvo, campo, aspecto)

      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.disable(gl.BLEND)
      gl.disable(gl.DEPTH_TEST)
      gl.bindVertexArray(vazio)
      gl.useProgram(ceu.programa)
      gl.uniform2f(ceu.u('tela'), canvas.width, canvas.height)
      gl.drawArrays(gl.TRIANGLES, 0, 3)

      gl.enable(gl.DEPTH_TEST)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.bindVertexArray(vao)
      gl.useProgram(solido.programa)
      gl.uniformMatrix4fv(solido.u('mvp'), false, mvp)
      gl.uniform1f(solido.u('forca'), m.energia)
      gl.drawArrays(gl.TRIANGLES, 0, dados.length / 10)

      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.depthMask(false)
      gl.bindVertexArray(vazio)
      gl.useProgram(portal.programa)
      gl.uniformMatrix4fv(portal.u('mvp'), false, mvp)
      gl.uniform1f(portal.u('tempo'), tempo)
      gl.uniform1f(portal.u('forca'), m.energia)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      gl.depthMask(true)

      gl.disable(gl.DEPTH_TEST)
      gl.useProgram(frente.programa)
      gl.uniform2f(frente.u('tela'), canvas.width, canvas.height)
      gl.uniform1f(frente.u('tempo'), tempo)
      gl.uniform1f(frente.u('velocidade'), m.velocidade)
      gl.uniform1f(frente.u('clarao'), m.clarao)
      gl.uniform1f(frente.u('turbilhao'), m.turbilhao)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    destruir() {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      canvas.remove()
    },
  }
}
