import { useCallback, useEffect, useState } from 'react'
import ambienteInterno from '../assets/referencias/ambiente-interno.png'
import portalExterno from '../assets/referencias/portal-externo.png'
import { Travessia } from './travessia/Travessia'

/**
 * Exterior: tela inicial. Entrando/saindo: travessia em andamento. Interior: chegada.
 * Transições permitidas: exterior → entrando → interior → saindo → exterior.
 */
type Estado = 'exterior' | 'entrando' | 'interior' | 'saindo'

/**
 * Gatilho de TESTE da saída. O controle definitivo do ambiente interno ainda não foi definido
 * (decisão de produto pendente), então não há botão, menu nem atalho: a saída só é pedida
 * pelo evento `santuario:solicitar-saida` na janela, e apenas (a) em `npm run dev` ou (b) em um
 * build LOCAL de teste (`VITE_TESTE_SAIDA=1`) com a página em `#teste-saida`. Um build normal
 * (sem a variável) não contém o gatilho: a condição é resolvida em tempo de compilação.
 * Veja src/travessia/LEIAME.md.
 */
export const EVENTO_SAIDA_TESTE = 'santuario:solicitar-saida'
const gatilhoDeTesteAtivo = () =>
  import.meta.env.DEV || (import.meta.env.VITE_TESTE_SAIDA === '1' && location.hash === '#teste-saida')

export function App() {
  const [estado, setEstado] = useState<Estado>('exterior')

  // Deixa as duas cenas prontas antes de usá-las, para as chegadas não engasgarem.
  useEffect(() => {
    for (const src of [ambienteInterno, portalExterno]) new Image().src = src
  }, [])

  // Cada transição só parte do estado esperado: repetições e eventos fora de hora não reiniciam
  // nem sobrepõem animações.
  const entrar = () => setEstado((atual) => (atual === 'exterior' ? 'entrando' : atual))
  const sair = useCallback(() => setEstado((atual) => (atual === 'interior' ? 'saindo' : atual)), [])
  const chegarAoInterior = useCallback(() => setEstado('interior'), [])
  const chegarAoExterior = useCallback(() => setEstado('exterior'), [])

  useEffect(() => {
    // A permissão é checada a cada evento: sem o modo de teste, o evento é ignorado.
    const aoSolicitar = () => {
      if (gatilhoDeTesteAtivo()) sair()
    }
    window.addEventListener(EVENTO_SAIDA_TESTE, aoSolicitar)
    return () => window.removeEventListener(EVENTO_SAIDA_TESTE, aoSolicitar)
  }, [sair])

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

  const emTravessia = estado === 'entrando' || estado === 'saindo'
  return (
    <main className="tela-externa">
      <img
        className="tela-externa__cenario"
        src={portalExterno}
        alt="Escadaria entre duas estátuas de guerreiras gregas, que conduz a um portal azul em um templo sob o céu estrelado"
        draggable={false}
      />
      {estado === 'entrando' && <Travessia key="entrada" sentido="entrada" aoConcluir={chegarAoInterior} />}
      {estado === 'saindo' && <Travessia key="saida" sentido="saida" aoConcluir={chegarAoExterior} />}
      <button
        type="button"
        className={`tela-externa__entrada${emTravessia ? ' tela-externa__entrada--saindo' : ''}`}
        disabled={estado !== 'exterior'}
        onClick={entrar}
      >
        Acessar o Santuário
      </button>
    </main>
  )
}
