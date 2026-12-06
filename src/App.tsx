import { useCallback, useEffect, useState } from 'react'
import ambienteInterno from '../assets/referencias/ambiente-interno.png'
import portalExterno from '../assets/referencias/portal-externo.png'
import { Travessia } from './travessia/Travessia'

/** Exterior: tela inicial. Entrando: travessia em andamento. Interior: chegada. */
type Estado = 'exterior' | 'entrando' | 'interior'

export function App() {
  const [estado, setEstado] = useState<Estado>('exterior')

  // Deixa o interior pronto antes do clique, para a chegada não engasgar.
  useEffect(() => {
    const imagem = new Image()
    imagem.src = ambienteInterno
  }, [])

  // Só o estado "exterior" aceita o clique: repetições não reiniciam nem sobrepõem a animação.
  const entrar = () => setEstado((atual) => (atual === 'exterior' ? 'entrando' : atual))
  const chegar = useCallback(() => setEstado('interior'), [])

  if (estado === 'interior') {
    return (
      <main className="tela-interna">
        <img
          className="tela-interna__cenario"
          src={ambienteInterno}
          alt="Salão interno do templo, com estátuas de guerreiras, chamas azuis e o portal ao fundo da escadaria"
          draggable={false}
        />
      </main>
    )
  }

  return (
    <main className="tela-externa">
      <img
        className="tela-externa__cenario"
        src={portalExterno}
        alt="Escadaria entre duas estátuas de guerreiras gregas, que conduz a um portal azul em um templo sob o céu estrelado"
        draggable={false}
      />
      {estado === 'entrando' && <Travessia aoConcluir={chegar} />}
      <button
        type="button"
        className={`tela-externa__entrada${estado === 'entrando' ? ' tela-externa__entrada--saindo' : ''}`}
        disabled={estado !== 'exterior'}
        onClick={entrar}
      >
        Acessar o Santuário
      </button>
    </main>
  )
}
