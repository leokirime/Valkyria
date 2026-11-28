import portalExterno from '../assets/referencias/portal-externo.png'

/** Tela externa: o cenário original e o botão de entrada, seu único controle. */
export function App() {
  return (
    <main className="tela-externa">
      <img
        className="tela-externa__cenario"
        src={portalExterno}
        alt="Escadaria entre duas estátuas de guerreiras gregas, que conduz a um portal azul em um templo sob o céu estrelado"
        draggable={false}
      />
      {/* A ação de entrada está pendente: será ligada à travessia na issue #16. */}
      <button type="button" className="tela-externa__entrada">
        Acessar o Santuário
      </button>
    </main>
  )
}
