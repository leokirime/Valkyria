/** Utilitários mínimos de WebGL2 e o sombreador de energia usado nas duas técnicas. */

export function criarContexto(canvas: HTMLCanvasElement, opcoes?: WebGLContextAttributes) {
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: false, ...opcoes })
  if (!gl) throw new Error('WebGL2 indisponível')
  return gl
}

export function criarPrograma(gl: WebGL2RenderingContext, vertice: string, fragmento: string) {
  const programa = gl.createProgram()
  for (const [tipo, fonte] of [
    [gl.VERTEX_SHADER, vertice],
    [gl.FRAGMENT_SHADER, fragmento],
  ] as const) {
    const s = gl.createShader(tipo)!
    gl.shaderSource(s, `#version 300 es\nprecision highp float;\n${fonte}`)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'erro')
    gl.attachShader(programa, s)
  }
  gl.linkProgram(programa)
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(programa) ?? 'erro')
  }
  const cache = new Map<string, WebGLUniformLocation | null>()
  const u = (nome: string) => {
    if (!cache.has(nome)) cache.set(nome, gl.getUniformLocation(programa, nome))
    return cache.get(nome)!
  }
  return { programa, u }
}

export function ajustarTamanho(canvas: HTMLCanvasElement) {
  const l = Math.round(canvas.clientWidth * devicePixelRatio)
  const a = Math.round(canvas.clientHeight * devicePixelRatio)
  if (canvas.width !== l || canvas.height !== a) {
    canvas.width = l
    canvas.height = a
  }
}

/** q: posição em raios do portal (|q| = 1 é a borda). Retorna cor com alfa pré-multiplicado. */
export const ENERGIA_GLSL = /* glsl */ `
float ruido(vec2 v) {
  vec2 i = floor(v), f = fract(v);
  f = f * f * (3.0 - 2.0 * f);
  #define H(c) fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453)
  return mix(mix(H(i), H(i + vec2(1, 0)), f.x), mix(H(i + vec2(0, 1)), H(i + vec2(1, 1)), f.x), f.y);
}
vec4 energia(vec2 q, float tempo, float forca) {
  float r = length(q);
  float a = atan(q.y, q.x);
  float giro = a + 2.6 * log(r + 0.08) - tempo * 1.9;
  vec2 onda = vec2(cos(giro), sin(giro));
  float n = ruido(onda * 2.2 + vec2(r * 4.0 - tempo, 0)) * 0.65 + ruido(onda * 6.0 + r * 9.0) * 0.35;
  float braco = pow(n, 2.2) * 1.9;
  float dentro = 1.0 - smoothstep(0.92, 1.04, r);
  float borda = exp(-pow((r - 1.0) * 11.0, 2.0)) + 0.35 * exp(-pow((r - 1.0) * 3.5, 2.0));
  float nucleo = exp(-r * r * 22.0);
  vec3 cor = mix(vec3(0.0, 0.02, 0.09), vec3(0.05, 0.36, 1.0), braco);
  cor += vec3(0.5, 0.8, 1.0) * pow(braco, 3.0) * 0.45;
  cor = cor * dentro + vec3(0.35, 0.72, 1.0) * borda + vec3(1.0, 0.86, 0.55) * nucleo * forca;
  float alfa = clamp(dentro * (0.35 + 0.65 * braco) + borda * 0.8 + nucleo, 0.0, 1.0) * forca;
  return vec4(cor * forca * clamp(alfa + 0.25, 0.0, 1.0), alfa);
}
`

export const TRIANGULO_DE_TELA = /* glsl */ `
void main() {
  vec2 v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(v * 2.0 - 1.0, 0, 1);
}
`

/** Efeitos em espaço de tela: turbilhão, traços de velocidade e clarão. */
export const EFEITOS_GLSL = /* glsl */ `
uniform vec2 tela;
uniform float tempo, velocidade, clarao, turbilhao;
vec4 sobre(vec4 cima, vec4 baixo) { return cima + baixo * (1.0 - cima.a); }
vec4 efeitos(vec4 base) {
  vec2 c = (gl_FragCoord.xy - tela * 0.5) / (0.5 * length(tela));
  float r = length(c), a = atan(c.y, c.x);
  if (turbilhao > 0.001) {
    vec4 t = energia(c * 1.25, tempo * 1.6, 1.0);
    t = vec4(mix(vec3(0.0, 0.03, 0.12), t.rgb * 0.72, 0.9), 1.0);
    base = sobre(t * turbilhao, base);
  }
  if (velocidade > 0.001) {
    float faixa = floor(a * 90.0);
    float s = fract(sin(faixa * 91.7) * 4371.3);
    float traco = step(0.82, s) * smoothstep(0.0, 0.15, fract(r * 1.4 - tempo * (1.2 + s) + s)) *
      smoothstep(0.45, 0.2, fract(r * 1.4 - tempo * (1.2 + s) + s)) * smoothstep(0.12, 0.7, r);
    base.rgb += mix(vec3(0.4, 0.75, 1.0), vec3(1.0, 0.82, 0.5), step(0.93, s)) * traco * velocidade;
    base.a = clamp(base.a + traco * velocidade, 0.0, 1.0);
  }
  if (clarao > 0.001) {
    // Intensidade contida: um pulso azulado, nunca uma tela branca.
    float k = clarao * 0.5 * (1.0 - 0.6 * smoothstep(0.05, 0.9, r));
    base = sobre(vec4(vec3(0.45, 0.68, 1.0) * k, k), base);
  }
  return base;
}
`
