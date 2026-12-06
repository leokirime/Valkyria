# Experimento #15 — travessia do portal (2.5D × 3D)

> **EXPERIMENTAL.** Spike de estudo da Issue #15. Nada aqui faz parte do aplicativo:
> a interface principal, o botão "Acessar o Santuário" e o processo principal do Electron
> não foram alterados. A técnica final **não** está aprovada; a decisão é do responsável pelo projeto.

O experimento reproduz, em duas técnicas, a travessia mostrada em
`assets/referencias/transicao-portal-referencia.mp4`: aproximação da escadaria, energia do
portal, travessia e revelação do interior (`ambiente-interno.png`). A saída é a mesma
linha do tempo tocada ao contrário.

| Técnica | O que é |
| --- | --- |
| **2.5D** | A imagem original (`portal-externo.png`) recebe `translate`/`scale` por CSS com origem no portal. Um canvas WebGL2 sobreposto desenha a energia em espiral, as linhas de velocidade, o turbilhão e o clarão, em resolução de tela. Opcionalmente, duas colunas recortadas por `clip-path` (sem gerar arquivos de imagem) se movem com parallax. |
| **3D** | WebGL2 puro (sem three.js): cena procedural de blocos (~1,8 mil triângulos) com câmera em perspectiva atravessando o quadrilátero do portal, usando o mesmo shader de energia. É um *blockout*, não o templo real. |

As duas técnicas compartilham a linha do tempo (`src/linha-do-tempo.ts`) e o shader de
energia, de modo que a comparação não depende de timing ou de efeitos diferentes.

## Como executar

Na raiz do repositório, com `npm install` já feito:

```powershell
node experimental/15-travessia/rodar.mjs
```

O script compila o processo principal do Electron, gera o experimento em
`experimental/15-travessia/dist/` (ignorado pelo Git), serve em `127.0.0.1:4175` e abre o
Electron do próprio projeto apontando para essa URL local (via `VITE_DEV_SERVER_URL`, que
só é aceita em `http://127.0.0.1` fora de build empacotado). Sandbox, isolamento de contexto,
CSP e bloqueios de navegação continuam valendo.

Controles do painel (tecla **H** oculta/mostra): técnica (2.5D/3D), camadas com parallax,
duração (1,8 / 3,5 / 8 s), posição manual (0 = exterior, 1 = interior), **Entrar** e **Sair**.
Com `prefers-reduced-motion`, a travessia vira um esmaecimento de 400 ms.

## Estrutura

```
experimental/15-travessia/
  index.html            página do experimento (com CSP)
  rodar.mjs             compila e abre no Electron
  vite.config.ts        configuração isolada do Vite
  tsconfig.json
  src/main.ts           painel, reprodução e interface de medição
  src/linha-do-tempo.ts progresso -> avanço, energia, velocidade, clarão, interior
  src/gl.ts             utilitários WebGL2 e shaders compartilhados
  src/dois-e-meio.ts    técnica 2.5D
  src/tres-d.ts         técnica 3D
  RELATORIO.md          comparação, medições e recomendação
```

## Limites

* Os efeitos são procedurais; o vídeo de referência tem 500×590 px e só serve de guia de ritmo e cor.
* O vídeo de referência termina escurecendo e **não** mostra o interior nem o *fade* cinematográfico.
* O 3D é um *blockout*: fidelidade 3D real exigiria modelagem e texturas do templo.
* Nenhum arquivo de imagem derivado foi gerado; as imagens e o vídeo originais não foram tocados.
