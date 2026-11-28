import portalExterno from '../assets/referencias/portal-externo.png'

/** Tela externa: somente o cenário original. O botão de entrada pertence à issue #14. */
export function App() {
  return (
    <main className="tela-externa">
      <img
        className="tela-externa__cenario"
        src={portalExterno}
        alt="Escadaria entre duas estátuas de guerreiras gregas, que conduz a um portal azul em um templo sob o céu estrelado"
        draggable={false}
      />
    </main>
  )
}
