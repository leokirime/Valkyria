# Valkyria

> Status: especificação inicial e referências visuais. **Nenhum código da aplicação foi desenvolvido.**

Valkyria é um projeto **desktop local para Windows**, dedicado a organizar tarefas e apoiar sessões de execução. A experiência foi imaginada como uma travessia por um portal: tela externa, efeito cinematográfico de entrada, ambiente interno e travessia de volta na saída.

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
- **Texto definitivo do único botão:** `Acessar o Santuário`. **Valkyria** é o nome do projeto; **Santuário** é o nome do ambiente acessado.
- Sem menu, cards, informações adicionais ou dashboards na tela externa.

### Entrada e saída

- Entrada: movimento de aproximação/travessia do portal com efeito de profundidade 3D e fade, conforme o vídeo de referência.
- Saída: efeito correspondente em sentido inverso, retornando ao exterior.
- A escolha entre 3D real e simulação 2.5D ainda não está fechada; não superdimensionar a solução sem validação.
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
- A escolha do armazenamento local, ORM e bibliotecas adicionais permanece pendente de necessidade concreta. **Nenhuma dependência foi instalada nesta etapa.**
- Outras funcionalidades discutidas no conceito anterior *Santuário* não são automaticamente parte do novo escopo.

## Estado da preparação

Este repositório conterá nesta primeira etapa somente README, `.gitignore`, duas imagens e o vídeo de referência. Epics e issues GitHub organizam o trabalho futuro; não representam implementações prontas.
