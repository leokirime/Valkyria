import { useEffect, useRef } from 'react'
import ambienteInterno from '../../assets/referencias/ambiente-interno.png'
import portalExterno from '../../assets/referencias/portal-externo.png'
import { criarCenaPortal, type CenaPortal } from './cena-portal'
import { limitar, momento } from './linha-do-tempo'

/** Duração da entrada, aprovada na #16. */
export const DURACAO_ENTRADA_MS = 4500
/** Duração PROVISÓRIA da saída: usa a da entrada como referência, ainda sem aprovação visual. */
export const DURACAO_SAIDA_MS = 4500
/** Esmaecimento usado com prefers-reduced-motion ou se o 3D não puder ser iniciado. */
const DURACAO_ESMAECER_MS = 400

export type Sentido = 'entrada' | 'saida'

interface Props {
  /** Entrada: exterior → interior. Saída: interior → exterior (a mesma linha do tempo, de 1 a 0). */
  sentido: Sentido
  /** Chamada uma única vez, quando o destino já está totalmente visível. */
  aoConcluir: () => void
}

async function carregar(url: string) {
  const imagem = new Image()
  imagem.src = url
  await imagem.decode()
  return imagem
}

/** Chama `quadro` com o progresso de 0 a 1; devolve a função que cancela. */
function animar(duracao: number, quadro: (x: number, agora: number) => void, fim: () => void) {
  let id = 0
  let inicio: number | undefined
  const passo = (agora: number) => {
    inicio ??= agora
    const x = limitar((agora - inicio) / duracao)
    quadro(x, agora)
    if (x < 1) id = requestAnimationFrame(passo)
    else fim()
  }
  id = requestAnimationFrame(passo)
  return () => cancelAnimationFrame(id)
}

/**
 * Travessia do portal. Entrada: a câmera 3D avança pela escadaria, atravessa o portal e o
 * interior é revelado por fade. Saída: a mesma linha do tempo percorrida ao contrário, do
 * interior até a cena externa. Só desenha; o estado pertence ao App.
 */
export function Travessia({ sentido, aoConcluir }: Props) {
  const saida = sentido === 'saida'
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const interiorRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const interior = interiorRef.current
    if (!canvas || !interior) return

    let ativo = true
    let cancelar = () => {}
    let cena: CenaPortal | undefined
    let concluida = false

    const concluir = () => {
      if (!ativo || concluida) return
      concluida = true
      interior.style.opacity = saida ? '0' : '1'
      interior.style.transform = 'none'
      aoConcluir()
    }

    // Caminho alternativo: apenas esmaece do exterior para o interior.
    const esmaecer = () => {
      cena?.destruir()
      cena = undefined
      canvas.style.visibility = 'hidden'
      interior.style.transform = 'none'
      cancelar = animar(DURACAO_ESMAECER_MS, (x) => (interior.style.opacity = String(saida ? 1 - x : x)), concluir)
    }

    const rodar = async () => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return esmaecer()
      try {
        const [externa] = await Promise.all([carregar(portalExterno), interior.decode()])
        if (!ativo) return
        cena = criarCenaPortal(canvas, externa, () => {
          console.error('Contexto WebGL perdido durante a travessia; concluindo com esmaecimento.')
          cancelar()
          esmaecer()
        })
        // Primeiro quadro: na entrada, a câmera de referência (idêntica à imagem estática); na
        // saída, o interior ainda cobre tudo.
        cena.desenhar(momento(saida ? 1 : 0), 0)
        cancelar = animar(
          saida ? DURACAO_SAIDA_MS : DURACAO_ENTRADA_MS,
          (x, agora) => {
            const m = momento(saida ? 1 - x : x)
            // Na saída o tempo corre ao contrário: turbilhão e traços fluem no sentido inverso.
            cena?.desenhar(m, (saida ? -agora : agora) / 1000)
            interior.style.opacity = String(m.interior)
            // O interior chega levemente ampliado e se assenta.
            interior.style.transform = `scale(${1 + 0.14 * (1 - m.interior)})`
          },
          concluir,
        )
      } catch (erro) {
        console.error('Travessia 3D indisponível; concluindo com esmaecimento.', erro)
        esmaecer()
      }
    }
    void rodar()

    return () => {
      ativo = false
      cancelar()
      cena?.destruir()
    }
    // aoConcluir é estável no App (setState); a animação não deve reiniciar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="travessia" aria-hidden="true">
      <canvas ref={canvasRef} className="travessia__canvas" />
      <img
        ref={interiorRef}
        className={saida ? 'travessia__interior travessia__interior--visivel' : 'travessia__interior'}
        src={ambienteInterno} alt="" draggable={false} />
    </div>
  )
}
