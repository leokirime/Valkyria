# Travessia do portal: entrada (#16) e saída (#17)

**Entrada:** ao clicar em **Acessar o Santuário**, a câmera 3D avança pela escadaria, atravessa o
portal e o ambiente interno (`ambiente-interno.png`) é revelado por fade.
**Saída:** a mesma travessia percorrida ao contrário: o interior se dissolve no turbilhão de
energia e a câmera recua pelo portal e pela escadaria até a cena externa. A técnica foi decidida
na Issue #15 (3D real).

## Estados

`exterior` → `entrando` → `interior` → `saindo` → `exterior` (em `src/App.tsx`). Cada transição só
parte do estado esperado (a entrada só do `exterior`, a saída só do `interior`), então cliques ou
eventos repetidos ou fora de hora são ignorados e não há animações simultâneas. Durante `entrando`
e `saindo` o botão fica desativado e invisível; ao voltar ao `exterior` ele reaparece e uma nova
entrada funciona normalmente. `interior` é a imagem estática, sem controles.

## Como a saída reaproveita a entrada

`Travessia` recebe `sentido: 'entrada' | 'saida'`. Na saída, a linha do tempo é a mesma função
`momento(p)` com `p = 1 − x` (câmera, energia, traços, turbilhão e fade do interior), e o tempo do
shader corre ao contrário (o turbilhão gira e os traços fluem no sentido inverso). O interior
começa totalmente visível, idêntico à tela interna estática, e o último quadro 3D equivale à tela
externa estática. Os mesmos tratamentos valem nos dois sentidos: movimento reduzido, falha ou perda
do WebGL (esmaecimento de 400 ms) e limpeza de RAF e contexto. `DURACAO_SAIDA_MS` (4500 ms) usa a
da entrada como referência e é **provisória**, pendente de aprovação visual.

## Como acionar a saída (somente teste)

O controle de saída definitivo do ambiente interno ainda **não foi definido**; por isso não há
botão, menu, ícone nem atalho. A saída só é pedida pelo evento `santuario:solicitar-saida` na
janela, e apenas quando o gatilho de teste está habilitado:

* `npm run dev`: sempre habilitado.
* Build local de teste: gere com `VITE_TESTE_SAIDA=1` (por exemplo, `VITE_TESTE_SAIDA=1 npm run build`
  e depois `electron .`) e use `location.hash = '#teste-saida'`.
* **Build normal (sem `VITE_TESTE_SAIDA`)**: o gatilho não existe no código gerado (a condição é
  resolvida na compilação), então uma versão distribuída não pode acioná-lo; o evento é ignorado.

Não expõe API privilegiada (nada em `preload`/IPC). Exemplo, no console do DevTools após chegar
ao interior:

```js
window.dispatchEvent(new Event('santuario:solicitar-saida'))
```

Quando o controle real for escolhido, basta chamar a mesma transição `sair` de `App.tsx`; remover
o gatilho de teste então.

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
* Duração da entrada: `DURACAO_ENTRADA_MS` (4500 ms) foi comparada com 3,5 s e 6 s e **aprovada pelo revisor**.

## Comportamentos de segurança e conforto

* `prefers-reduced-motion`: esmaecimento simples de 400 ms, sem WebGL.
* Se o WebGL falhar ou o contexto for perdido, a entrada termina com o mesmo esmaecimento.
* O pulso de luz é azul e contido; não há flash branco.
* CSP, sandbox, isolamento de contexto e protocolo `app://santuario/` permanecem como estavam.

## Limitações de fidelidade

* Só existe o que a imagem mostra: superfícies ocultas não são inventadas e, ao se aproximar, a
  imagem é ampliada (fica suave). Energia, turbilhão e fade cobrem esse trecho.
* Painéis que se afastam do fundo deixam áreas que a imagem não tinha. Elas são preenchidas por
  "remendos" feitos só com pixels da própria imagem (nada é inventado): nas estátuas e bases, o
  terreno vizinho espelhado pela borda externa, com mistura de **cores** (não de coordenadas, o
  que varreria a estátua) para o terreno junto ao templo; atrás do templo, céu borrado acima e
  terreno vizinho comprimido abaixo. Os remendos só entram depois que a câmera se move, para o
  primeiro quadro continuar idêntico à arte.
* Limite que vem da imagem 2D: o que estava escondido atrás das estátuas e do templo não existe
  na arte. Restam faixas suavemente borradas ao lado do templo e, às vezes, manchas pequenas perto
  dos corrimãos, visíveis em quadro parado entre cerca de 10% e 50% do percurso e quase
  imperceptíveis em movimento. Eliminá-las exigiria arte nova ou modelagem do templo.
* A nitidez cai conforme a câmera se aproxima (a imagem é ampliada). Um realce (unsharp mask)
  só atua onde há ampliação (derivada do pixel da imagem < 1), então o primeiro quadro não muda;
  energia, traços de velocidade e turbilhão cobrem o trecho final.
* Ao revelar o interior, uma camada escura esconde a arte externa ampliada, para as colunas do
  templo externo não aparecerem em dupla com as do interior durante o cross-fade.
* As distâncias da cena foram estimadas a partir da própria imagem; não há medidas reais.
* A comparação pixel a pixel entre a tela estática e o primeiro quadro 3D mostra diferenças só
  em bordas de alto contraste (reamostragem), com diferença média de 1,5 a 3,2 em 255.
