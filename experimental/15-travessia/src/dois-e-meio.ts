/**
 * Técnica A (2.5D): a imagem original é aproximada por transformações CSS, e um
 * canvas WebGL por cima desenha a energia do portal na resolução da tela.
 */
import exterior from '../../../assets/referencias/portal-externo.png'
import {
  ajustarTamanho, criarContexto, criarPrograma, EFEITOS_GLSL, ENERGIA_GLSL, TRIANGULO_DE_TELA,
} from './gl'
import type { Momento } from './linha-do-tempo'
import type { Cenario } from './main'

// Medidas feitas sobre a imagem original (1672 × 941).
const IMAGEM = { l: 1672, a: 941 }
const PORTAL = { x: 840, y: 427, rx: 70, ry: 140 }
const ZOOM_FINAL = 9

export function criarDoisEMeio(palco: HTMLElement, opcoes: { camadas: boolean }): Cenario {
  const cena = document.createElement('div')
  cena.className = 'cena'
  const nomes = opcoes.camadas ? ['', 'camada camada--esquerda', 'camada camada--direita'] : ['']
  const imagens = nomes.map((classe) => {
    const img = new Image()
    img.src = exterior
    img.className = classe
    cena.append(img)
    return img
  })
  const canvas = document.createElement('canvas')
  palco.append(cena, canvas)

  const gl = criarContexto(canvas, { premultipliedAlpha: true, antialias: false })
  const { programa, u } = criarPrograma(
    gl,
    TRIANGULO_DE_TELA,
    `${ENERGIA_GLSL}${EFEITOS_GLSL}
    uniform vec2 centro, raio; uniform float forca;
    out vec4 saida;
    void main() {
      vec2 q = (gl_FragCoord.xy - centro) / raio;
      vec4 cor = length(q) < 2.0 && forca > 0.001 ? energia(q, tempo, forca) : vec4(0);
      saida = efeitos(cor);
    }`,
  )

  return {
    gl,
    pronto: Promise.all(imagens.map((i) => i.decode())),
    desenhar(m: Momento, tempo: number) {
      const escala = Math.min(innerWidth / IMAGEM.l, innerHeight / IMAGEM.a)
      const x0 = (innerWidth - IMAGEM.l * escala) / 2 + PORTAL.x * escala
      const y0 = (innerHeight - IMAGEM.a * escala) / 2 + PORTAL.y * escala
      const zoom = Math.pow(ZOOM_FINAL, m.avanco)
      // O portal caminha para o centro da tela conforme a câmera se aproxima.
      const peso = Math.min(1, m.avanco * 2.2)
      const dx = (innerWidth / 2 - x0) * peso
      const dy = (innerHeight / 2 - y0) * peso

      cena.style.transformOrigin = `${x0}px ${y0}px`
      cena.style.transform = `translate(${dx}px, ${dy}px) scale(${zoom})`
      cena.style.visibility = m.interior >= 1 ? 'hidden' : 'visible'
      // Camadas mais próximas crescem mais depressa (paralaxe).
      for (const img of imagens.slice(1)) {
        img.style.transformOrigin = `${x0}px ${y0}px`
        img.style.transform = `scale(${Math.pow(zoom, 0.45)})`
      }

      ajustarTamanho(canvas)
      const d = devicePixelRatio
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.useProgram(programa)
      gl.uniform2f(u('tela'), canvas.width, canvas.height)
      gl.uniform2f(u('centro'), (x0 + dx) * d, canvas.height - (y0 + dy) * d)
      gl.uniform2f(u('raio'), PORTAL.rx * escala * zoom * d, PORTAL.ry * escala * zoom * d)
      gl.uniform1f(u('forca'), m.energia * (1 - m.interior))
      gl.uniform1f(u('tempo'), tempo)
      gl.uniform1f(u('velocidade'), m.velocidade)
      gl.uniform1f(u('clarao'), m.clarao)
      gl.uniform1f(u('turbilhao'), m.turbilhao)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    destruir() {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      cena.remove()
      canvas.remove()
    },
  }
}
