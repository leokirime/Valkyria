# Travessia de entrada (Issue #16)

Entrada no Santuário: ao clicar em **Acessar o Santuário**, a câmera 3D avança pela escadaria,
atravessa o portal e o ambiente interno (`ambiente-interno.png`) é revelado por fade. Só a entrada
existe; a saída é a Issue #17. A técnica foi decidida na Issue #15 (3D real).

## Estados

`exterior` → `entrando` → `interior` (em `src/App.tsx`). Só `exterior` aceita o clique; no estado
`entrando` o botão fica desativado e some, e não há como disparar uma segunda animação.
`interior` é a imagem estática, sem controles.

## Como funciona

* `cena-portal.ts`: WebGL2 puro, sem bibliotecas. Geometria 3D real (fundo, piso, rampa da
  escadaria e painéis do templo, das estátuas e das piras em profundidades diferentes) com câmera
  em perspectiva. A cor vem de `portal-externo.png` **projetada pela câmera de referência**
  (mapeamento por projeção). Por isso, com a câmera inicial, o primeiro quadro reproduz a arte
  aprovada e não há salto ao clicar. Nenhuma imagem derivada foi gerada: as camadas são retângulos
  da própria imagem, calculados no shader.
* `linha-do-tempo.ts`, `gl.ts`: reaproveitados de `experimental/15-travessia` (linha do tempo,
  shader de energia, traços de velocidade, turbilhão e pulso de luz). O blockout `tres-d.ts` do
  experimento **não** é usado: não representa o templo aprovado.
* `Travessia.tsx`: orquestra a animação, o fade do interior e a limpeza (cancela e libera o
  contexto WebGL).
* Duração: `DURACAO_ENTRADA_MS` (4500 ms) é **provisória**; depende de validação visual.

## Comportamentos de segurança e conforto

* `prefers-reduced-motion`: esmaecimento simples de 400 ms, sem WebGL.
* Se o WebGL falhar ou o contexto for perdido, a entrada termina com o mesmo esmaecimento.
* O pulso de luz é azul e contido; não há flash branco.
* CSP, sandbox, isolamento de contexto e protocolo `app://valkyria/` permanecem como estavam.

## Limitações de fidelidade

* Só existe o que a imagem mostra: superfícies ocultas não são inventadas e, ao se aproximar, a
  imagem é ampliada (fica suave). Energia, turbilhão e fade cobrem esse trecho.
* Painéis que se afastam do fundo deixam áreas que a imagem não tinha. Elas são preenchidas por
  "remendos": as laterais espelham o terreno vizinho (rochas e ruínas) e o céu atrás do templo vem
  de uma faixa do próprio céu. O resultado é plausível em movimento, mas há emendas suaves nas
  bordas dos remendos, visíveis em quadro parado entre cerca de 15% e 60% do percurso.
* As distâncias da cena foram estimadas a partir da própria imagem; não há medidas reais.
* A comparação pixel a pixel entre a tela estática e o primeiro quadro 3D mostra diferenças só
  em bordas de alto contraste (reamostragem), com diferença média de 1,5 a 3,2 em 255.
