/** Controle do experimento: escolha da técnica, reprodução, posição manual e medição. */
import interiorUrl from '../../../assets/referencias/ambiente-interno.png'
import { criarDoisEMeio } from './dois-e-meio'
import './estilo.css'
import { limitar, momento, type Momento } from './linha-do-tempo'
import { criarTresD } from './tres-d'

export interface Cenario {
  gl: WebGL2RenderingContext
  triangulos?: number
  pronto: Promise<unknown>
  desenhar(m: Momento, tempo: number): void
  destruir(): void
}

const palco = document.querySelector<HTMLElement>('#palco')!
const painel = document.querySelector<HTMLFormElement>('#painel')!
const campo = <T extends Element = HTMLInputElement>(nome: string) =>
  painel.elements.namedItem(nome) as unknown as T

const interior = new Image()
interior.src = interiorUrl
interior.className = 'interior'

let cenario: Cenario
let p = 0
let tocando = false

function desenhar(tempo = performance.now() / 1000) {
  const m = momento(p)
  cenario.desenhar(m, tempo)
  interior.style.opacity = String(m.interior)
  // O interior chega levemente ampliado e se assenta, continuando o movimento.
  interior.style.transform = `scale(${1 + 0.14 * (1 - m.interior)})`
}

async function montar(modo: string, camadas: boolean) {
  cenario?.destruir()
  palco.replaceChildren()
  cenario = modo === '3d' ? criarTresD(palco) : criarDoisEMeio(palco, { camadas })
  palco.append(interior)
  await Promise.all([cenario.pronto, interior.decode()])
  desenhar()
}

/** Anima de uma ponta à outra e devolve os intervalos entre quadros, em ms. */
function tocar(sentido: 1 | -1, duracao: number) {
  if (tocando) return Promise.resolve(null)
  tocando = true
  const intervalos: number[] = []
  const cpu: number[] = []
  const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches
  return new Promise<{ intervalos: number[]; cpu: number[] }>((resolver) => {
    let inicio: number | undefined
    let anterior = 0
    const quadro = (agora: number) => {
      inicio ??= agora
      if (anterior) intervalos.push(agora - anterior)
      anterior = agora
      const x = limitar((agora - inicio) / (reduzido ? 400 : duracao))
      // Com movimento reduzido, só há um esmaecimento entre as duas cenas.
      p = sentido === 1 ? x : 1 - x
      const antes = performance.now()
      if (reduzido) {
        cenario.desenhar(momento(0), agora / 1000)
        interior.style.transform = 'none'
        interior.style.opacity = String(p)
      } else desenhar(agora / 1000)
      cpu.push(performance.now() - antes)
      campo('posicao').value = String(p)
      if (x < 1) requestAnimationFrame(quadro)
      else {
        tocando = false
        resolver({ intervalos, cpu })
      }
    }
    requestAnimationFrame(quadro)
  })
}

const modoAtual = () => campo<HTMLSelectElement>('modo').value
const remontar = () => montar(modoAtual(), campo('camadas').checked)
const duracao = () => Number(campo<HTMLSelectElement>('duracao').value)

campo('modo').addEventListener('change', () => void remontar())
campo('camadas').addEventListener('change', () => void remontar())
campo('posicao').addEventListener('input', () => {
  if (tocando) return
  p = Number(campo('posicao').value)
  desenhar()
})
campo('entrar').addEventListener('click', () => void tocar(1, duracao()))
campo('sair').addEventListener('click', () => void tocar(-1, duracao()))
addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'h') painel.hidden = !painel.hidden
})
addEventListener('resize', () => !tocando && desenhar())

/** Interface usada pelos scripts de captura e medição. */
const api = {
  pronto: remontar(),
  async preparar(modo: string, camadas = false) {
    campo<HTMLSelectElement>('modo').value = modo
    campo('camadas').checked = camadas
    p = 0
    await remontar()
  },
  /** Desenha uma posição fixa; o relógio dos efeitos é informado para repetir o quadro. */
  posicionar(valor: number, tempo: number) {
    p = valor
    desenhar(tempo)
  },
  tocar,
  informacoes() {
    const gl = cenario.gl
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      renderizador: ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'não informado',
      triangulos: cenario.triangulos ?? 0,
      canvas: `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}`,
    }
  },
}
Object.assign(window, { experimento: api })
