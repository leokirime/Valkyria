// Biblioteca dos testes de ponta a ponta do Santuário.
//
// Sem dependências novas: usa o Electron do próprio projeto, o DevTools Protocol (WebSocket e fetch
// nativos do Node) e um perfil temporário isolado por execução (nunca toca nos dados do usuário).
// O aplicativo testado é o build real, carregado por app://santuario/, com a segurança intacta:
// nenhum teste desativa CSP, sandbox, isolamento de contexto ou restrições de navegação.
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import electronPath from 'electron'

export const RAIZ = path.resolve(import.meta.dirname, '../..')
export const RESULTADOS = path.join(RAIZ, '.test-results')
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const agora = () => performance.now()

/** Flags proibidas: os testes não podem enfraquecer a segurança do aplicativo. */
const FLAGS_PROIBIDAS = ['--no-sandbox', '--disable-web-security', '--disable-site-isolation-trials', '--allow-file-access-from-files']

/**
 * Flags de AMBIENTE (não de segurança). Causa encontrada na investigação da falha a frio: o Chromium
 * calcula a oclusão da janela no Windows; quando o Electron abre atrás de outra janela, o documento
 * vira 'hidden', o requestAnimationFrame pausa e a travessia só termina quando a janela reaparece
 * (partidas de ~10 s em vez de ~4,8 s). Os testes precisam medir o aplicativo, não a janela por cima.
 */
// E2E_SEM_FLAGS_AMBIENTE=1 remove essas flags (diagnóstico: reproduz a oclusão e prova que o teste a detecta).
const FLAGS_DE_AMBIENTE = ['--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding']

/** Compila o projeto. `testeSaida` embute o gatilho de teste da saída (apenas build local). */
export function compilar({ testeSaida = false } = {}) {
  const r = spawnSync('cmd.exe', ['/d', '/s', '/c', 'npm run build'], {
    cwd: RAIZ,
    encoding: 'utf8',
    env: { ...process.env, VITE_TESTE_SAIDA: testeSaida ? '1' : '' },
  })
  if (r.status !== 0) throw new Error(`npm run build falhou (${r.status}):\n${r.stdout}\n${r.stderr}`)
}

/** Processos cuja linha de comando cita o perfil temporário (restos de uma execução). */
function processosDoPerfil(perfil) {
  const alvo = perfil.replaceAll('\\', '\\\\')
  const r = spawnSync(
    'powershell',
    ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='electron.exe'" | Where-Object { $_.CommandLine -like '*${alvo.replaceAll("'", "''")}*' } | ForEach-Object { $_.ProcessId }`],
    { encoding: 'utf8' },
  )
  return r.stdout.split(/\s+/).filter(Boolean).map(Number)
}

/**
 * Inicia o Electron em partida a frio (perfil novo e vazio) e conecta o DevTools Protocol.
 * `marcas` registra os instantes (ms desde o início) de cada etapa.
 */
export async function iniciar({ args = [], rotulo = 'app' } = {}) {
  for (const a of args) if (FLAGS_PROIBIDAS.includes(a)) throw new Error(`flag proibida nos testes: ${a}`)
  const perfil = mkdtempSync(path.join(tmpdir(), 'santuario-e2e-'))
  const t0 = agora()
  const marcas = { inicio: 0 }
  const marcar = (nome) => (marcas[nome] ??= Math.round(agora() - t0))
  const env = { ...process.env }
  delete env.VITE_DEV_SERVER_URL // sempre o build real em app://santuario/
  const child = spawn(electronPath, ['.', `--user-data-dir=${perfil}`, '--remote-debugging-port=0', ...(process.env.E2E_SEM_FLAGS_AMBIENTE ? [] : FLAGS_DE_AMBIENTE), ...args], {
    cwd: RAIZ,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const principal = []
  child.stdout.on('data', (d) => principal.push(String(d)))
  child.stderr.on('data', (d) => principal.push(String(d)))
  let saiuCodigo
  child.once('exit', (codigo) => (saiuCodigo = codigo ?? 'sinal'))

  const eventos = [] // console/erros/rede do renderer
  const falhaDe = (msg) => Object.assign(new Error(msg), { eventos, principal })

  // Porta do DevTools: o Electron a grava no perfil.
  let porta
  const arquivoPorta = path.join(perfil, 'DevToolsActivePort')
  while (!porta) {
    if (saiuCodigo !== undefined) throw falhaDe(`o Electron encerrou antes de abrir o DevTools (código ${saiuCodigo})`)
    if (agora() - t0 > 30000) throw falhaDe('o DevTools não abriu em 30 s')
    try { porta = Number(readFileSync(arquivoPorta, 'utf8').split('\n')[0]) } catch { await sleep(25) }
  }
  marcar('devtools')

  let alvo
  while (!alvo) {
    if (saiuCodigo !== undefined) throw falhaDe(`o Electron encerrou antes de criar a janela (código ${saiuCodigo})`)
    if (agora() - t0 > 30000) throw falhaDe('a janela do aplicativo não apareceu em 30 s')
    try {
      const lista = await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json()
      alvo = lista.find((t) => t.type === 'page')
    } catch {}
    if (!alvo) await sleep(25)
  }
  marcar('janela')

  const ws = new WebSocket(alvo.webSocketDebuggerUrl)
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(falhaDe('falha ao conectar ao DevTools')) })
  let seq = 0
  const pend = new Map()
  const ouvintes = []
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data)
    if (m.id) pend.get(m.id)?.(m)
    else ouvintes.forEach((f) => f(m))
  }
  // Toda chamada ao DevTools tem prazo e falha se a conexão cair: nada fica pendurado em silêncio.
  ws.onclose = () => { for (const f of pend.values()) f({ erroDeConexao: true }) }
  const enviar = (method, params = {}) =>
    new Promise((res, rej) => {
      if (ws.readyState !== WebSocket.OPEN) return rej(falhaDe(`DevTools desconectado (${method})`))
      const id = ++seq
      const prazo = setTimeout(() => { pend.delete(id); rej(falhaDe(`DevTools não respondeu a ${method} em 10 s`)) }, 10000)
      pend.set(id, (m) => { clearTimeout(prazo); pend.delete(id); m.erroDeConexao ? rej(falhaDe(`DevTools desconectado (${method})`)) : res(m) })
      ws.send(JSON.stringify({ id, method, params }))
    })
  const avaliar = async (expressao) => {
    const r = await enviar('Runtime.evaluate', { expression: expressao, returnByValue: true, awaitPromise: true })
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text)
    return r.result?.result?.value
  }
  ouvintes.push((m) => {
    if (m.method === 'Runtime.exceptionThrown') eventos.push(`exceção: ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`)
    else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type))
      eventos.push(`console.${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300)}`)
    else if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level))
      eventos.push(`log.${m.params.entry.level}: ${m.params.entry.text} ${m.params.entry.url ?? ''}`.slice(0, 300))
    else if (m.method === 'Network.loadingFailed') eventos.push(`rede: falha ao carregar (${m.params.errorText}${m.params.blockedReason ? `, ${m.params.blockedReason}` : ''})`)
    else if (m.method === 'Page.loadEventFired') marcar('load')
  })
  // Contador de quadros de animação: distingue "animação parada" de "animação que não começou".
  // Instalado no documento atual (sem recarregar: a partida a frio precisa ser a original) e nos próximos.
  const contador = `(() => { if (window.__quadros !== undefined) return; window.__quadros = 0; window.__vis = [[0, document.visibilityState]]; document.addEventListener('visibilitychange', () => window.__vis.push([Math.round(performance.now()), document.visibilityState])); const o = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => o((t) => { window.__quadros++; f(t) }) })()`
  await Promise.all(['Runtime', 'Page', 'Log', 'Network'].map((d) => enviar(`${d}.enable`)))
  await enviar('Page.addScriptToEvaluateOnNewDocument', { source: contador })
  await avaliar(contador)

  const app = {
    marcas,
    marcar,
    eventos,
    principal,
    perfil,
    enviar,
    avaliar,
    get saiuCodigo() { return saiuCodigo },

    /** true se o documento ficou oculto (janela ocluída/minimizada) em algum momento. */
    ocultoAlgumaVez: () => avaliar(`window.__vis.some(([, v]) => v !== 'visible')`),

    /** Estado observável da página, para diagnóstico. */
    instantaneo: () =>
      avaliar(`JSON.stringify({ url: location.href, pronto: document.readyState, visibilidade: document.visibilityState,
        botao: !!document.querySelector('button'), botaoDesativado: document.querySelector('button')?.disabled ?? null,
        canvas: document.querySelectorAll('canvas').length, interior: !!document.querySelector('.tela-interna__cenario'),
        quadros: window.__quadros, mudancasDeVisibilidade: window.__vis, foco: document.hasFocus() })`).then(JSON.parse, (e) => ({ erro: String(e) })),

    /** Espera uma condição (avaliada na página) por eventos de polling curto; falha com diagnóstico. */
    async esperar(expressao, { limite = 15000, motivo } = {}) {
      const ini = agora()
      while (agora() - ini < limite) {
        if (saiuCodigo !== undefined) throw falhaDe(`${motivo}: o Electron encerrou (código ${saiuCodigo})`)
        try { if (await avaliar(`!!(${expressao})`)) return Math.round(agora() - ini) } catch {}
        await sleep(25)
      }
      const estado = await app.instantaneo()
      throw falhaDe(`${motivo}: não ocorreu em ${limite} ms. Estado: ${JSON.stringify(estado)}`)
    },

    /** Clique real de automação (mouse do navegador) no centro do botão. */
    async clicarNoBotao() {
      const r = await avaliar(`(() => { const b = document.querySelector('button'); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
      if (!r) throw falhaDe('botão inexistente no momento do clique')
      await enviar('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y })
      await enviar('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', clickCount: 1 })
      await enviar('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x, y: r.y, button: 'left', clickCount: 1 })
    },

    async teclar(key, code, codigoVirtual) {
      await enviar('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: codigoVirtual, text: key === 'Enter' ? '\r' : key })
      await enviar('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: codigoVirtual })
    },

    async capturar(arquivo) {
      const r = await enviar('Page.captureScreenshot', { format: 'png' })
      if (r.result?.data) writeFileSync(arquivo, Buffer.from(r.result.data, 'base64'))
    },

    /** Encerra pelo DevTools (Browser.close) e confirma que nada ficou para trás. */
    async encerrar() {
      let limpo = true
      const detalhes = []
      try {
        const info = await (await fetch(`http://127.0.0.1:${porta}/json/version`)).json()
        const nav = new WebSocket(info.webSocketDebuggerUrl)
        await new Promise((res) => { nav.onopen = res; nav.onerror = res })
        nav.send(JSON.stringify({ id: 1, method: 'Browser.close' }))
      } catch {}
      const ini = agora()
      while (saiuCodigo === undefined && agora() - ini < 8000) await sleep(50)
      if (saiuCodigo === undefined) {
        limpo = false
        detalhes.push('o Electron não encerrou em 8 s; encerrado à força')
        spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'])
      }
      try { ws.close() } catch {}
      await sleep(300)
      const restos = processosDoPerfil(perfil)
      if (restos.length) {
        limpo = false
        detalhes.push(`processos residuais: ${restos.join(', ')}`)
        for (const pid of restos) spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'])
      }
      try { rmSync(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) } catch (e) { detalhes.push(`perfil temporário não removido: ${e.code}`) }
      return { limpo, detalhes, codigoDeSaida: saiuCodigo }
    },
  }
  return app
}

/** Guarda logs e captura de uma falha em .test-results/falhas/. */
export async function preservarFalha(nome, erro, app) {
  const dir = path.join(RESULTADOS, 'falhas', `${new Date().toISOString().replaceAll(':', '-')}-${nome}`)
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, 'erro.txt'), String(erro?.stack ?? erro))
  const eventos = erro?.eventos ?? app?.eventos ?? []
  const principal = erro?.principal ?? app?.principal ?? []
  writeFileSync(path.join(dir, 'renderer.log'), eventos.join('\n'))
  writeFileSync(path.join(dir, 'processo-principal.log'), principal.join(''))
  if (app) {
    try { writeFileSync(path.join(dir, 'estado.json'), JSON.stringify({ marcas: app.marcas, instantaneo: await app.instantaneo() }, null, 2)) } catch {}
    try { await app.capturar(path.join(dir, 'captura.png')) } catch {}
  }
  return dir
}

/** Executa um teste isolado, registrando resultado, marcas e falhas; nunca repete silenciosamente. */
export async function executar(nome, fn, { args = [] } = {}) {
  const ini = agora()
  let app
  const r = { nome, ok: false, ms: 0 }
  try {
    app = await iniciar({ args, rotulo: nome })
    r.detalhes = await fn(app)
    r.ok = true
  } catch (e) {
    r.ok = false
    r.motivo = String(e.message ?? e)
    r.evidencias = await preservarFalha(nome.replaceAll(/\W+/g, '-'), e, app)
  } finally {
    if (app) {
      r.marcas = app.marcas
      r.limpeza = await app.encerrar()
      if (!r.limpeza.limpo) { r.ok = false; r.motivo = `${r.motivo ?? 'limpeza'} | ${r.limpeza.detalhes.join('; ')}` }
      r.errosDoRenderer = app.eventos
    }
    r.ms = Math.round(agora() - ini)
  }
  return r
}

export function gravarRelatorio(nome, resultados) {
  mkdirSync(RESULTADOS, { recursive: true })
  const arquivo = path.join(RESULTADOS, `${nome}.json`)
  writeFileSync(arquivo, JSON.stringify({ geradoEm: new Date().toISOString(), resultados }, null, 2))
  return arquivo
}
