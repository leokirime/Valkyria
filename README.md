# Santuário

> Status: em desenvolvimento. A aplicação exibe a tela externa e, ao clicar em **Acessar o Santuário**, executa a **travessia 3D de entrada** (#16) e chega ao ambiente interno como cena estática. O motor da **saída 3D** (#17) existe, mas ainda não há controle de saída na interface (decisão de produto pendente); ele só é acionável por um gatilho de teste. O ambiente interno funcional não foi implementado.

Santuário é um aplicativo **desktop local de produtividade para Windows**, desenvolvido com React, Vite, TypeScript e Electron, dedicado a organizar tarefas e apoiar sessões de execução. (Valkyria é o nome da assistente pessoal do autor, não do aplicativo.) A experiência foi imaginada como uma travessia por um portal: tela externa, efeito cinematográfico de entrada, ambiente interno e travessia de volta na saída.

## Referências visuais originais

| Referência | Arquivo | Objetivo |
| --- | --- | --- |
| Exterior | [`portal-externo.png`](assets/referencias/portal-externo.png) | Escadaria grega e portal: fundo da tela anterior à entrada. |
| Interior | [`ambiente-interno.png`](assets/referencias/ambiente-interno.png) | Fundo estático da área interna. |
| Travessia | [`transicao-portal-referencia.mp4`](assets/referencias/transicao-portal-referencia.mp4) | Referência cinematográfica de deslocamento de câmera, energia e fade. |

### Tela externa

![Fundo da tela externa](assets/referencias/portal-externo.png)

- Usar esta imagem sem alterar sua composição.
- **Um único elemento de interface**: botão de entrada com gradiente azul e preto.
- **Texto definitivo do único botão:** `Acessar o Santuário`. **Santuário** é o nome do aplicativo e do ambiente acessado.
- Sem menu, cards, informações adicionais ou dashboards na tela externa.

### Entrada e saída

- Entrada: movimento de aproximação/travessia do portal com efeito de profundidade 3D e fade, conforme o vídeo de referência.
- Saída: a mesma linha do tempo percorrida em sentido inverso, retornando ao exterior (motor implementado na #17; o controle de saída na interface ainda não existe).
- A abordagem de travessia escolhida é **3D real**, conforme a Issue #15 (estudo em `experimental/15-travessia`, mantido como histórico).
- Referência adicional: https://pin.it/6rEGvZPZq.

### Ambiente interno

![Fundo do ambiente interno](assets/referencias/ambiente-interno.png)

Confirmações já mencionadas:

- A imagem interna é a base visual da tela após a travessia.
- Relógio central em **contagem regressiva**.
- Indicador de produtividade em **porcentagem derivada do progresso/conclusão das tarefas**.

**Ainda pendente de especificação:** layout exato, módulos internos, regra matemática definitiva da porcentagem, ações do temporizador, navegação e persistência detalhada. Não inventar essas decisões.

## Fluxo conceitual

```text
Tela externa (imagem / botão)
  ↓
Aproximação cinematográfica + fade e travessia 3D
  ↓
Ambiente interno (imagem / UI ainda a detalhar)
  ↓
Efeito inverso de travessia
  ↓
Tela externa
```

## Restrições

- **Local e pessoal:** sem SaaS ou infraestrutura remota obrigatória.
- **Sem integração com IA.**
- Avançar em incrementos pequenos, por issues independentes.
- Preservar imagens e vídeo originais sem edição ou substituição não autorizada.
- **Não executar o escopo inteiro de uma só vez.**
- **Stack confirmada:** React + Vite + TypeScript + Electron. Para a futura implementação desktop, adotar isolamento do contexto (`contextIsolation`) e não habilitar Node.js no renderer (`nodeIntegration: false`); usar bridge/IPC mínima somente quando houver necessidade real.
- A escolha do armazenamento local, ORM e bibliotecas adicionais permanece pendente de necessidade concreta. Até aqui, somente as dependências da stack confirmada foram instaladas.
- Outras funcionalidades discutidas no conceito anterior *Santuário* não são automaticamente parte do novo escopo.

## Desenvolvimento

Requisitos: Windows, Node.js 22.12 ou superior e npm. A internet é necessária para instalar as dependências e, na primeira execução, para o Electron baixar seu binário. Depois disso, a aplicação funciona localmente.

```powershell
npm install
```

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Inicia o Vite em `127.0.0.1` e abre a janela Electron. Alterações no React recarregam sozinhas; alterações em `electron/` exigem reiniciar o comando. |
| `npm run typecheck` | Valida os tipos do renderer, do processo principal e da configuração do Vite. |
| `npm run build` | Valida os tipos e gera `dist/` (renderer) e `dist-electron/` (processo principal). |
| `npm start` | Executa o build e abre o Electron carregando os arquivos locais, sem servidor. |

Ainda não há empacotamento nem instalador.

### Estrutura de pastas

```text
assets/referencias/     Imagens e vídeo originais (não editar)
electron/main.ts        Processo principal do Electron
src/                    Renderer React
scripts/dev.mjs         Inicia o Vite e o Electron em desenvolvimento
index.html              Entrada do renderer
vite.config.ts          Build do renderer e Content-Security-Policy
tsconfig.*.json         Configurações TypeScript por ambiente
```

O renderer roda isolado (`contextIsolation`, `sandbox` e `nodeIntegration: false`). Não há preload, porque nada exige acesso privilegiado por enquanto.

Além disso, o processo principal:

- serve o build por `app://santuario/`, restrito à pasta `dist/` (não use `file://`);
- só aceita `VITE_DEV_SERVER_URL` em `http://127.0.0.1` e a ignora em aplicativo empacotado;
- nega permissões, novas janelas, navegação e redirecionamentos.

Uma funcionalidade que precise de permissão (como tela cheia ou notificações) deve liberar somente essa permissão, em `electron/main.ts`.

## Testes

Dois níveis, separados de propósito:

| Comando | O que faz | Onde roda |
| --- | --- | --- |
| `npm run test:logic` | Lógica pura da travessia (`src/travessia/linha-do-tempo.ts`), sem Electron | qualquer ambiente, inclusive CI |
| `npm run test:cold-start` | 10 partidas a frio independentes (Electron novo, perfil vazio, clique real, chegada ao interior, encerramento sem processos residuais). `COLD_RUNS=n` muda a quantidade | Windows com sessão gráfica |
| `npm run test:cycles` | 20 ciclos independentes de interação + entrada, em rodízio de mouse, Enter e Espaço | Windows com sessão gráfica |
| `npm run test:cleanup` | Teste negativo: falhas durante a inicialização não deixam processo Electron nem perfil temporário | Windows com sessão gráfica |
| `npm run test:regression` | Suíte funcional: clique, cliques repetidos, teclado, movimento reduzido, WebGL indisponível, entrada → saída → nova entrada, segurança do Electron e hashes das referências e limpeza de processos | Windows com sessão gráfica |

Os testes de Electron compilam o projeto, abrem o build real em `app://santuario/` com um perfil temporário (os dados do usuário não são tocados), controlam o app pelo DevTools Protocol, **sem dependências extras**. Nenhum teste desativa CSP, sandbox, isolamento de contexto ou as restrições de navegação. Cada espera é por estado real da página, não por tempo fixo; uma falha nunca é repetida em silêncio e termina com código diferente de zero. Logs do renderer e do processo principal, o estado da página e uma captura de tela das falhas ficam em `.test-results/falhas/` (ignorado pelo Git); o resumo de cada execução, com os instantes de cada etapa, em `.test-results/*.json`.

`npm run test:regression` compila duas vezes: o build normal e, só para o teste de retorno, um build local com `VITE_TESTE_SAIDA=1`, que habilita o gatilho de teste da saída (ver `src/travessia/LEIAME.md`). Ao terminar, o build normal é restaurado, inclusive se algo lançar exceção (`try/finally`), e a suíte confere que o gatilho não ficou no build.

### Janela ocluída (causa da falha intermitente a frio)

No Windows o Chromium calcula a oclusão das janelas. Se o Electron abre atrás de outra janela, o documento passa a `hidden`, o `requestAnimationFrame` pausa e a travessia só termina quando a janela reaparece: uma entrada de ~4,8 s vira 10 s ou mais, e um teste com limite menor acusa "não chegou ao interior". Isso é comportamento esperado do navegador, não defeito da animação. Os testes passam `--disable-features=CalculateNativeWinOcclusion`, `--disable-backgrounding-occluded-windows` e `--disable-renderer-backgrounding` (flags de ambiente, não de segurança) e **falham com motivo explícito** se mesmo assim a janela ficar oculta. As flags reduzem a ocorrência, mas não a eliminam: em 1 de 60 ciclos de entrada a janela ficou oculta e sem foco aos ~3,9 s mesmo com elas (causa não determinada; compatível com minimização ou outra janela trazida à frente durante o teste). Essa execução é registrada como falha, e uma repetição posterior não a apaga. `E2E_SEM_FLAGS_AMBIENTE=1` remove essas flags, para reproduzir o problema.

### CI

O workflow `.github/workflows/verificacao.yml` roda, em runner remoto, apenas `typecheck`, `build` e `test:logic`. Os testes de Electron não rodam no CI: dependem de uma sessão gráfica do Windows e de WebGL, que não foram verificados em runner remoto. Rode-os localmente antes de abrir PR que mexa em `electron/`, `src/App.tsx` ou `src/travessia/`.

## Estado do projeto

Estão no repositório a documentação, as referências originais, a estrutura técnica e a tela externa. O cenário é exibido inteiro e centralizado, sem distorção; em janelas com proporção diferente da imagem, o espaço restante é um fundo escuro. O botão `Acessar o Santuário` acompanha o cenário, no piso abaixo da escadaria, e responde a mouse e teclado e inicia a travessia de entrada (câmera 3D, energia e fade até a imagem interna; ver `src/travessia/LEIAME.md`). Epics e issues GitHub organizam o trabalho futuro; não representam implementações prontas.
