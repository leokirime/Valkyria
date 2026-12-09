import { useEffect, useRef } from 'react'
import ambienteInterno from '../../assets/referencias/ambiente-interno.png'
import portalExterno from '../../assets/referencias/portal-externo.png'
import { criarCenaPortal, type CenaPortal } from './cena-portal'
import { limitar, momento } from './linha-do-tempo'

/**
 * Duração PROVISÓRIA da entrada. A duração definitiva depende de validação visual
 * (conforto no uso diário × fidelidade cinematográfica) e ainda não foi decidida.
 */
export const DURACAO_ENTRADA_MS = 4500
/** Esmaecimento usado com prefers-reduced-motion ou se o 3D não puder ser iniciado. */
const DURACAO_ESMAECER_MS = 400

interface Props {
  /** Chamada uma única vez, quando o interior já está totalmente visível. */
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
 * Entrada no Santuário: câmera 3D avança pela escadaria, atravessa o portal e o
 * interior é revelado por fade. Só desenha; o estado (exterior/entrando/interior)
 * pertence ao App.
 */
export function Travessia({ aoConcluir }: Props) {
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
      interior.style.opacity = '1'
      interior.style.transform = 'none'
      aoConcluir()
    }

    // Caminho alternativo: apenas esmaece do exterior para o interior.
    const esmaecer = () => {
      cena?.destruir()
      cena = undefined
      canvas.style.visibility = 'hidden'
      interior.style.transform = 'none'
      cancelar = animar(DURACAO_ESMAECER_MS, (x) => (interior.style.opacity = String(x)), concluir)
    }

    const rodar = async () => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return esmaecer()
      try {
        const [externa] = await Promise.all([carregar(portalExterno), interior.decode()])
        if (!ativo) return
        cena = criarCenaPortal(canvas, externa, () => {
          console.error('Contexto WebGL perdido durante a entrada; concluindo com esmaecimento.')
          cancelar()
          esmaecer()
        })
        // Primeiro quadro: câmera de referência, idêntica à imagem estática.
        cena.desenhar(momento(0), 0)
        cancelar = animar(
          DURACAO_ENTRADA_MS,
          (x, agora) => {
            const m = momento(x)
            cena?.desenhar(m, agora / 1000)
            interior.style.opacity = String(m.interior)
            // O interior chega levemente ampliado e se assenta.
            interior.style.transform = `scale(${1 + 0.14 * (1 - m.interior)})`
          },
          concluir,
        )
      } catch (erro) {
        console.error('Entrada 3D indisponível; concluindo com esmaecimento.', erro)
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
      <img ref={interiorRef} className="travessia__interior" src={ambienteInterno} alt="" draggable={false} />
    </div>
  )
}
