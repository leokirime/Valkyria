/**
 * Cena 3D da entrada no Santuário (WebGL2 puro, sem bibliotecas).
 *
 * Técnica: mapeamento por projeção a partir da câmera de referência. A geometria é
 * tridimensional de verdade (piso, rampa da escadaria, painéis do templo e das estátuas
 * em profundidades distintas) e a câmera de render se move em perspectiva real. A cor de
 * cada ponto vem do próprio `portal-externo.png`, projetado pela câmera de referência;
 * por isso, com a câmera na posição inicial, o quadro reproduz a arte aprovada sem salto.
 *
 * Limite assumido: só existe o que a imagem mostra. Ao se aproximar, as superfícies
 * ficam mais suaves (a imagem é ampliada) e o que estava oculto não é inventado; a
 * energia, o turbilhão e o fade cobrem esse trecho.
 */
import { ajustarTamanho, criarContexto, criarPrograma, EFEITOS_GLSL, ENERGIA_GLSL, TRIANGULO_DE_TELA } from './gl'
import { fase, type Momento } from './linha-do-tempo'

/** Tamanho da arte externa, em pixels. */
export const IMAGEM = { l: 1672, a: 941 }

// Câmera de referência (a que "fotografou" a imagem). As distâncias foram estimadas a
// partir da própria imagem: horizonte em y = 560 px, distância focal de 1100 px, olho a
// 3,04 sobre o piso. Unidades arbitrárias; z negativo é a frente da câmera.
const F = 1100
const CX = 836
const HORIZONTE = 560
const OLHO = 3.04
/** Deslocamento da lente que põe o horizonte em y = 560 px na tela inicial. */
const DESVIO_INICIAL = (HORIZONTE - IMAGEM.a / 2) / (IMAGEM.a / 2)

const Z_ESCADA = 15.2
const Z_TEMPLO = 55
const Z_ENERGIA = 55.4
const TOPO_ESCADA = 2.44
const Z_FUNDO = 90
const PROFUNDIDADE_TOTAL = 58.5

const PORTAL_PX = { x: 840, y: 427, rx: 72, ry: 145 }
const PORTAL_Y = OLHO - ((PORTAL_PX.y - HORIZONTE) * Z_ENERGIA) / F

interface Camada {
  /** Profundidade do painel (distância à câmera de referência). */
  z: number
  /** Retângulo na imagem, em pixels: esquerda, topo, direita, base. */
  r: [number, number, number, number]
  pena: number
  furo?: [number, number, number, number]
  /** Preenchimento do que a camada deixa para trás ao se afastar do fundo. */
  remendo?: { ext: number; int: number; fixoV: number; pena?: number }
}

const CAMADAS: Camada[] = [
  // Templo, com o vão do portal aberto para a energia.
  {
    z: Z_TEMPLO, r: [640, 140, 1032, 578], pena: 22,
    furo: [PORTAL_PX.x, PORTAL_PX.y, 84, 156],
    remendo: { ext: 0, int: 0, fixoV: 30, pena: 44 },
  },
  // Estátuas com pedestal e lança. `ext` é a borda voltada para a margem da imagem e `int`
  // a voltada para o templo; o remendo espelha o terreno vizinho (ver `preencher`).
  { z: 21.6, r: [335, 70, 600, 722], pena: 30, remendo: { ext: 335, int: 600, fixoV: -1, pena: 20 } },
  { z: 21.6, r: [1070, 70, 1336, 722], pena: 30, remendo: { ext: 1336, int: 1070, fixoV: -1, pena: 20 } },
  // Bases com as piras da frente.
  { z: 14, r: [222, 588, 442, 818], pena: 22, remendo: { ext: 222, int: 442, fixoV: -1, pena: 14 } },
  { z: 14, r: [1228, 588, 1452, 818], pena: 22, remendo: { ext: 1452, int: 1228, fixoV: -1, pena: 14 } },
]

const COMUM = /* glsl */ `
uniform sampler2D img;
uniform float forca;
uniform vec3 olho;
const float F = ${F}.0, H0 = ${OLHO.toFixed(2)};
const vec2 TAM = vec2(${IMAGEM.l}.0, ${IMAGEM.a}.0);
const vec3 CENTRO = vec3(0.0, ${PORTAL_Y.toFixed(3)}, -${Z_ENERGIA.toFixed(1)});
/** Pixel da imagem de referência em que o ponto do mundo aparece. */
vec2 pxRef(vec3 p) {
  float d = max(-p.z, 0.01);
  return vec2(${CX}.0 + F * p.x / d, ${HORIZONTE}.0 - F * (p.y - H0) / d);
}
/** Cor da imagem com realce de nitidez que só atua quando ela está sendo ampliada (perto da
    câmera), para compensar o amolecimento; no primeiro quadro (sem ampliação) não muda nada. */
vec3 nitido(vec2 px) {
  vec2 uv = px / TAM;
  vec3 c = texture(img, uv).rgb;
  float ampl = 1.0 - smoothstep(0.45, 0.95, length(fwidth(px)));
  if (ampl <= 0.0) return c;
  vec3 b = textureLod(img, uv, 1.5).rgb;
  return max(c + 0.6 * ampl * (c - b), 0.0);
}
/** A energia do portal ilumina o que está perto dele. */
vec3 brilho(vec3 p, vec3 c) {
  // Medido pelo ângulo de visão (não pela profundidade): painéis que ocupam o mesmo
  // raio de visão recebem o mesmo brilho e não surgem bordas entre eles.
  float ang = acos(clamp(dot(normalize(p - olho), normalize(CENTRO - olho)), -1.0, 1.0));
  float g = forca * exp(-ang * ang / 0.18);
  return c * (1.0 + g * vec3(0.5, 1.0, 1.8));
}
`

const VERTICE_MUNDO = /* glsl */ `
layout(location = 0) in vec3 pos;
uniform mat4 mvp;
out vec3 p;
void main() { p = pos; gl_Position = mvp * vec4(pos, 1.0); }
`

export interface CenaPortal {
  desenhar(m: Momento, tempo: number): void
  destruir(): void
}

type V3 = [number, number, number]

/** Ponto do mundo em que o pixel (u, v) da imagem aparece a uma dada profundidade. */
const mundo = (u: number, v: number, z: number): V3 => [((u - CX) * z) / F, OLHO - ((v - HORIZONTE) * z) / F, -z]

function quadrilatero(a: V3, b: V3, c: V3, d: V3) {
  return [...a, ...b, ...c, ...a, ...c, ...d]
}

function painel(r: Camada['r'], z: number, margem = 0) {
  const [u0, v0, u1, v1] = [r[0] - margem, r[1] - margem, r[2] + margem, r[3] + margem]
  return quadrilatero(mundo(u0, v1, z), mundo(u1, v1, z), mundo(u1, v0, z), mundo(u0, v0, z))
}

function perspectiva(olho: V3, desvio: number) {
  const fx = F / (IMAGEM.l / 2)
  const fy = F / (IMAGEM.a / 2)
  const [perto, longe] = [0.1, 300]
  const A = (longe + perto) / (perto - longe)
  const B = (2 * longe * perto) / (perto - longe)
  // Câmera olhando para -z, com deslocamento vertical da lente.
  return new Float32Array([
    fx, 0, 0, 0,
    0, fy, 0, 0,
    0, desvio, A, -1,
    -fx * olho[0], -fy * olho[1] - desvio * olho[2], -A * olho[2] + B, olho[2],
  ])
}

export function criarCenaPortal(
  canvas: HTMLCanvasElement,
  imagem: HTMLImageElement,
  aoPerderContexto: () => void,
): CenaPortal {
  const gl = criarContexto(canvas, { antialias: true, alpha: false })
  let destruida = false
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    if (!destruida) aoPerderContexto()
  })

  const solido = criarPrograma(
    gl,
    VERTICE_MUNDO,
    `${COMUM} in vec3 p; out vec4 saida;
     void main() { saida = vec4(brilho(p, nitido(pxRef(p))), 1.0); }`,
  )
  const camada = criarPrograma(
    gl,
    VERTICE_MUNDO,
    `${COMUM} in vec3 p; out vec4 saida;
     uniform vec4 rect, furo; uniform vec3 desl; uniform float pena, remendo;
     /* Preenchimento só com o que a imagem já tem: no templo, céu borrado acima e terreno vizinho
        abaixo (espelho comprimido junto às bordas); nas estátuas e bases, espelho pela borda
        externa, que passa a amostrar o terreno junto ao templo perto da borda interna. */
     vec3 preencher(vec2 px) {
       if (desl.z >= 0.0) {
         float uL = rect.x - 0.25 * (px.x - rect.x), uR = rect.z + 0.25 * (rect.z - px.x);
         vec3 ceu = textureLod(img, vec2(px.x, desl.z) / TAM, 5.0).rgb;
         vec3 lado = textureLod(img, vec2(px.x < ${CX}.0 ? uL : uR, px.y) / TAM, 2.0).rgb;
         return mix(ceu, lado, smoothstep(250.0, 380.0, px.y));
       }
       float t = (px.x - desl.x) / (desl.y - desl.x);
       float fora = 2.0 * desl.x - px.x, dentro = desl.y + 0.12 * (desl.y - px.x);
       // Mistura as cores (não as coordenadas): interpolar a coordenada varreria a própria estátua.
       return mix(textureLod(img, vec2(fora, px.y) / TAM, 2.0).rgb,
                  textureLod(img, vec2(dentro, px.y) / TAM, 3.0).rgb, smoothstep(0.66, 1.0, t));
     }
     void main() {
       vec2 px = pxRef(p);
       float d = min(min(px.x - rect.x, rect.z - px.x), min(px.y - rect.y, rect.w - px.y));
       float a = smoothstep(0.0, pena, d);
       if (furo.z > 0.0) { vec2 e = (px - furo.xy) / furo.zw; a *= smoothstep(1.0, 1.3, dot(e, e)); }
       vec3 c;
       if (remendo > 0.0) {
         c = preencher(px); a *= remendo;
       } else c = nitido(px);
       saida = vec4(brilho(p, c) * a, a);
     }`,
  )
  const portal = criarPrograma(
    gl,
    `uniform mat4 mvp; out vec2 q;
     void main() {
       q = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * 1.5;
       float x = ${(((PORTAL_PX.x - CX) * Z_ENERGIA) / F).toFixed(3)} + q.x * ${((PORTAL_PX.rx * Z_ENERGIA) / F).toFixed(3)};
       float y = ${PORTAL_Y.toFixed(3)} + q.y * ${((PORTAL_PX.ry * Z_ENERGIA) / F).toFixed(3)};
       gl_Position = mvp * vec4(x, y, -${Z_ENERGIA.toFixed(1)}, 1.0);
     }`,
    `${ENERGIA_GLSL} in vec2 q; uniform float tempo, forca; out vec4 saida;
     void main() { saida = energia(q, tempo, 0.75 + 0.25 * forca) * smoothstep(0.0, 0.06, forca); }`,
  )
  const frente = criarPrograma(
    gl,
    TRIANGULO_DE_TELA,
    `${ENERGIA_GLSL}${EFEITOS_GLSL} uniform float cobrir; out vec4 saida; void main() { saida = efeitos(vec4(vec3(1.0, 6.0, 15.0) / 255.0, 1.0) * cobrir); }`,
  )

  // Geometria: fundo, piso, rampa da escadaria e um painel por camada (mais o remendo).
  const largo = 4000
  const cenario = [
    ...quadrilatero(mundo(-largo, 3000, Z_FUNDO), mundo(largo, 3000, Z_FUNDO), mundo(largo, -3000, Z_FUNDO), mundo(-largo, -3000, Z_FUNDO)),
    ...quadrilatero([-80, 0, -22], [80, 0, -22], [80, 0, -1], [-80, 0, -1]),
    ...quadrilatero([-6, 0, -Z_ESCADA], [6, 0, -Z_ESCADA], [6, TOPO_ESCADA, -Z_TEMPLO], [-6, TOPO_ESCADA, -Z_TEMPLO]),
  ]
  const lotes = [new Float32Array(cenario)]
  const paineis = CAMADAS.map((c) => ({
    c,
    frente: new Float32Array(painel(c.r, c.z)),
    remendo: new Float32Array(painel(c.r, Z_FUNDO - 0.5, 14)),
  }))
  const criarVao = (dados: Float32Array) => {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, dados, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0)
    return { vao, n: dados.length / 3 }
  }
  const vaoCenario = criarVao(lotes[0]!)
  const vaoPaineis = paineis.map((p) => ({ ...p, vf: criarVao(p.frente), vr: criarVao(p.remendo) }))
  const vazio = gl.createVertexArray()

  const textura = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, textura)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imagem)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8)

  return {
    desenhar(m, tempo) {
      ajustarTamanho(canvas)
      const [cl, ca] = [canvas.width, canvas.height]
      // A cena ocupa o mesmo retângulo que a imagem estática (object-fit: contain).
      const escala = Math.min(cl / IMAGEM.l, ca / IMAGEM.a)
      const [w, h] = [Math.round(IMAGEM.l * escala), Math.round(IMAGEM.a * escala)]
      const [x0, y0] = [Math.floor((cl - w) / 2), Math.floor((ca - h) / 2)]

      // Câmera: avança pela escadaria, sobe até o centro do portal e o atravessa.
      const k = m.avanco
      const dist = k * PROFUNDIDADE_TOTAL
      const seguindo = OLHO + TOPO_ESCADA * Math.min(1, Math.max(0, (dist - Z_ESCADA) / (Z_TEMPLO - Z_ESCADA)))
      const y = seguindo + (PORTAL_Y - seguindo) * fase(k, 0.45, 1)
      const mvp = perspectiva([0, y, -dist], DESVIO_INICIAL * (1 - fase(k, 0.3, 1)))

      gl.disable(gl.SCISSOR_TEST)
      gl.viewport(0, 0, cl, ca)
      gl.clearColor(1 / 255, 6 / 255, 15 / 255, 1)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(x0, y0, w, h)
      gl.viewport(x0, y0, w, h)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, textura)

      // 1. Sólidos opacos.
      gl.enable(gl.DEPTH_TEST)
      gl.disable(gl.BLEND)
      gl.useProgram(solido.programa)
      gl.uniform1i(solido.u('img'), 0)
      gl.uniform1f(solido.u('forca'), m.energia)
      gl.uniform3f(solido.u('olho'), 0, y, -dist)
      gl.uniformMatrix4fv(solido.u('mvp'), false, mvp)
      gl.bindVertexArray(vaoCenario.vao)
      gl.drawArrays(gl.TRIANGLES, 0, vaoCenario.n)

      // 2. Remendos: só aparecem depois que a câmera se move, para a primeira imagem
      // ser idêntica à arte. Escondem as cópias "assadas" no fundo.
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.depthMask(false)
      gl.useProgram(camada.programa)
      gl.uniform1i(camada.u('img'), 0)
      gl.uniform1f(camada.u('forca'), m.energia)
      gl.uniform3f(camada.u('olho'), 0, y, -dist)
      gl.uniformMatrix4fv(camada.u('mvp'), false, mvp)
      const entrada = Math.min(1, k / 0.04)
      const desenharCamada = (p: (typeof vaoPaineis)[number], remendo: boolean) => {
        const c = p.c
        const m = remendo ? 14 : 0
        gl.uniform4f(camada.u('rect'), c.r[0] - m, c.r[1] - m, c.r[2] + m, c.r[3] + m)
        gl.uniform1f(camada.u('pena'), remendo ? (c.remendo?.pena ?? 10) : c.pena)
        const [fa, fb, fc, fd] = remendo || !c.furo ? [0, 0, 0, 0] : c.furo
        gl.uniform4f(camada.u('furo'), fa!, fb!, fc!, fd!)
        gl.uniform3f(camada.u('desl'), c.remendo?.ext ?? 0, c.remendo?.int ?? 0, c.remendo?.fixoV ?? -1)
        gl.uniform1f(camada.u('remendo'), remendo ? entrada : 0)
        const v = remendo ? p.vr : p.vf
        gl.bindVertexArray(v.vao)
        gl.drawArrays(gl.TRIANGLES, 0, v.n)
      }
      for (const p of vaoPaineis) if (p.c.remendo) desenharCamada(p, true)

      // 3. Energia do portal, atrás do vão do templo.
      gl.bindVertexArray(vazio)
      gl.useProgram(portal.programa)
      gl.uniformMatrix4fv(portal.u('mvp'), false, mvp)
      gl.uniform1f(portal.u('tempo'), tempo)
      gl.uniform1f(portal.u('forca'), m.energia)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

      // 4. Painéis, do mais distante ao mais próximo.
      gl.useProgram(camada.programa)
      for (const p of vaoPaineis) desenharCamada(p, false)
      gl.depthMask(true)

      // 5. Efeitos em tela cheia: traços de velocidade, turbilhão e pulso de luz.
      gl.disable(gl.SCISSOR_TEST)
      gl.viewport(0, 0, cl, ca)
      gl.disable(gl.DEPTH_TEST)
      gl.bindVertexArray(vazio)
      gl.useProgram(frente.programa)
      gl.uniform2f(frente.u('tela'), cl, ca)
      gl.uniform1f(frente.u('tempo'), tempo)
      gl.uniform1f(frente.u('velocidade'), m.velocidade)
      gl.uniform1f(frente.u('clarao'), m.clarao)
      gl.uniform1f(frente.u('turbilhao'), m.turbilhao)
      // Ao revelar o interior, esconde a arte externa ampliada (senão suas colunas aparecem em
      // dupla com as do interior durante o cross-fade).
      gl.uniform1f(frente.u('cobrir'), Math.min(1, m.interior * 4))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    destruir() {
      destruida = true
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
