# Relatório técnico — Issue #15: travessia do portal (2.5D × 3D)

Status: **decisão do responsável pelo projeto: abordagem 3D real** (registrada na Issue #15 e no PR #30).
A recomendação preliminar deste relatório (seção 6) era 2.5D e foi mantida abaixo como registro da análise;
prevalece a escolha pelo 3D. O protótipo 3D é só um *blockout*: o trabalho definitivo exige modelagem e
texturas do templo, e o uso de GPU é maior (ver seções 3 e 5).

Legenda: **[medido]** = obtido neste experimento; **[estimado]** = julgamento técnico, sem medição.

## 1. Vídeo de referência

`transicao-portal-referencia.mp4` — 500×590 px, 8,2 s, 30 fps, com áudio **[medido]**.
Métricas por amostragem (luminância média 0–255 / luminância do centro):

| Instante | Observação **[medido]** |
| --- | --- |
| 0–1,5 s | Cena estável (luz ≈47, centro ≈126): ativação sutil da energia. |
| 1,5–3,5 s | Aproximação gradual: centro escurece (126→94) e luz sobe (47→58). |
| 3,5–4,5 s | Pausa e começo do avanço (mudança entre quadros cresce de 0 a 17). |
| 4,5–6,2 s | Aceleração: centro clareia (129→197), luz média sobe até **pico 100 em 6,2 s**. |
| 6,2–7,5 s | Travessia: luz cai (98→77), azul sobe (3%→32% dos pixels), maior variação entre quadros. |
| 7,5–8,2 s | Escurecimento final (luz 11 aos 8 s). |

Leitura: ativação → aproximação progressiva → aceleração com profundidade → espiral/intensificação
de luz → travessia → transição. **O vídeo não mostra o interior** nem um *fade* cinematográfico para
ele; essa parte foi criada no experimento. O vídeo é de baixa resolução, tem interface de
plataforma e foi gerado por IA de terceiros: serve só de guia, não deve ser incorporado ao produto
sem verificar direitos.

Reprodutível diretamente: zoom progressivo, aceleração, energia em espiral, intensificação de luz,
clarão curto, *fade* para o interior (todos feitos). Exige recursos extras: parallax real das
escadas/colunas (exigiria separar camadas da arte ou modelá-las), trilha sonora e profundidade
verdadeira do templo.

## 2. Protótipos

* **2.5D**: imagem original com `translate/scale` por CSS (zoom ×9 com origem no portal),
  canvas WebGL2 por cima com espiral, linhas de velocidade, turbilhão e clarão. Camadas por
  `clip-path` opcionais.
* **3D**: WebGL2 puro, cena procedural (~1,8 mil triângulos), câmera real em perspectiva
  atravessando o portal. Não modela o templo real; 2D como referência não basta para 3D
  verdadeiro, e uma imagem ampliada não é apresentada como 3D.
* Linha do tempo e shader de energia compartilhados; saída = mesma linha do tempo invertida.
* Clarão limitado a pulso azul de intensidade moderada (conforto/fotossensibilidade). Pico de
  luminância média: **113** nos dois protótipos contra **100** no vídeo **[medido]**.
* Controles do painel (Entrar, Sair, posição, duração) e *reduced motion* (esmaecimento de 400 ms)
  funcionam **[medido]**.

## 3. Medições de desempenho

Máquina: Windows 11, Ryzen 5 5500, Radeon RX 550, tela 1440×900 @ 60 Hz, Electron 45.5.0 do projeto.
Resoluções 1280×800 e 1366×768 via emulação de viewport; **1920×1080 é emulada** (a tela física
é menor), então o custo de GPU nessa resolução pode diferir de uma tela real **[limitação]**.
Animação de 3,5 s, 3 rodadas por sentido (≈630 quadros por linha), GPU real:

| Resolução | Técnica | FPS | p99 do quadro | Pior quadro | Quadros >25 ms | CPU (% de um núcleo) | GPU 3D do app |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1280×800 | 2.5D | 60,0 | 17,1 ms | 17,3 ms | 0 | 13 | 29,5% |
| 1280×800 | 3D | 59,9 | 17,1 ms | 34,3 ms | 1 por sentido | 12 | 32,5% |
| 1366×768 | 2.5D | 60,0 | 17,1 ms | 17,3 ms | 0 | 13 | 29,6% |
| 1366×768 | 3D | 59,8–59,9 | 17,1–17,2 ms | 33,7 ms | 1–2 | 12–13 | 33,0% |
| 1920×1080 | 2.5D | 60,0 | 17,1 ms | 17,2 ms | 0 | 13 | 36,9% |
| 1920×1080 | 3D | 60,0 | 17,0 ms | 17,1 ms | 0 | 15 | 46,3% |

* Tempo de JavaScript por quadro ≤ 0,15 ms nas duas técnicas **[medido]**; o custo está na GPU.
* Página parada: 0,2% de um núcleo de CPU. Memória (todos os processos do app): 491–509 MB **[medido]**.
* A GPU é uma RX 550 (entrada de gama): a margem existe (≈30–46% de uso), mas não é grande em
  telas maiores com o 3D.
* Renderização por software (SwiftShader, 1280×800, **sem GPU**, pior caso artificial): 2.5D 31–35 fps,
  3D ≈27 fps, ~750% de CPU **[medido]**. Não representa um uso normal.
* **Travamento não explicado**: em 2 de 3 execuções completas do teste por software, uma reprodução
  2.5D ficou ~200 s sem quadros. Não se repetiu na terceira execução nem em 24 reproduções
  isoladas, e **nunca ocorreu com GPU**. A causa não foi identificada; está registrada como
  risco aberto (só observado em renderização por software).
* Sem engasgos perceptíveis nas medições com GPU; as raras quedas do 3D (um quadro de ~34 ms)
  são isoladas.

## 4. Comparação (10 critérios)

| Critério | 2.5D | 3D real (blockout) |
| --- | --- | --- |
| Fidelidade ao vídeo | Alta: usa a arte original do templo **[estimado, visual]** | Baixa/média: cena genérica; templo exigiria modelagem **[estimado]** |
| Sensação de movimento 3D | Boa no eixo de aproximação; sem parallax real de profundidade (camadas por recorte geram *ghosting*) **[visual]** | Melhor: paralaxe e perspectiva reais **[visual]** |
| Complexidade de implementação | Baixa/média | Alta (geometria, câmera, texturas, assets) **[estimado]** |
| Desempenho no Windows | 60 fps, GPU 30–37% **[medido]** | 60 fps, GPU 33–46% **[medido]** |
| CPU/GPU | CPU ≈13%, GPU menor | CPU ≈12–15%, GPU maior em 1080p **[medido]** |
| Fluidez/estabilidade | Sem quedas **[medido]** | Quedas isoladas de 1 quadro **[medido]** |
| Manutenibilidade | Boa: imagem + CSS + um shader | Pior: pipeline de assets 3D e cena a manter **[estimado]** |
| Dependências extras | Nenhuma (WebGL2 do Chromium) | Nenhuma no blockout; um modelo real pediria ferramenta de modelagem e talvez uma biblioteca 3D **[estimado]** |
| Compatibilidade Electron/React | Total; experimento rodou sob o Electron endurecido sem alterar segurança | Total, idem **[medido]** |
| Transição inversa | Excelente: mesma linha do tempo invertida **[medido]** | Excelente, idem; câmera simétrica **[medido]** |

## 5. Limitações

* **2.5D**: a profundidade é simulada; imagem ampliada ×9 perde nitidez (mitigado porque a energia é
  desenhada em resolução de tela e a imagem é suavizada pelo movimento); parallax por camadas exigiria arte separada.
* **3D**: depende de assets que não existem; um blockout não casa com a arte aprovada; custo de
  GPU maior; risco de divergência visual com o resto da interface 2D.
* Ambos: duração e intensidade ainda precisam de validação subjetiva no uso diário.

## 6. Recomendação preliminar (superada pela decisão pelo 3D)

Recomenda-se a **abordagem 2.5D com camada WebGL de energia** para a Valkyria: preserva a arte
aprovada, roda a 60 fps na máquina de teste sem dependências novas, é simples de manter e a
saída é a mesma linha do tempo invertida. O 3D real só se justificaria se houver orçamento
para modelar o templo; hoje não há assets e ele não traz ganho que compense. Duração de
conforto: 3,5 s foi a base testada; 1,8 s (uso diário) e 8 s (cinema, igual ao vídeo) estão
disponíveis no painel e **não foram fixadas**.

Antes de decidir: assistir aos vídeos de evidência, avaliar o conforto do clarão e confirmar
em uma tela de 1920×1080 real.

## 7. Evidências

Capturas em 8 posições por técnica e por resolução, folhas de contato e vídeos curtos
(entrada, pausa, saída; 960×600, 30 fps) estão na branch **`evidencias/15-travessia`**
(não deve ser mesclada na `main`).
