// Suíte funcional de regressão do Santuário (Electron real, build compilado, app://santuario/).
// Uso: npm run test:regression   (--sem-build reaproveita o build já feito; ver nota abaixo)
// Cada teste abre um Electron novo com perfil temporário. Nada é repetido em silêncio: falhou, falhou.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { compilar, executar, gravarRelatorio, RAIZ } from './lib.mjs'
import { testarLimpeza } from './limpeza.mjs'

const INTERIOR = `document.querySelector('.tela-interna__cenario')`
const semBuild = process.argv.includes('--sem-build')

/** O gatilho de teste da saída só existe em build feito com VITE_TESTE_SAIDA=1. */
function gatilhoNoBuild() {
  const dir = path.join(RAIZ, 'dist/assets')
  return readdirSync(dir).some((a) => a.endsWith('.js') && readFileSync(path.join(dir, a), 'utf8').includes('teste-saida'))
}

async function pronto(app) {
  await app.esperar(`document.readyState === 'complete' && document.querySelector('button')`, { motivo: 'o botão não ficou disponível' })
}
async function chegarAoInterior(app, limite = 15000, permitido) {
  const ms = await app.esperar(INTERIOR, { limite, motivo: 'não chegou ao interior' })
  const estado = await app.instantaneo()
  if (estado.canvas !== 0) throw new Error(`canvas residual no interior: ${estado.canvas}`)
  if (await app.ocultoAlgumaVez()) throw new Error('a janela ficou oculta durante o teste (ambiente, não o app)')
  const inesperados = app.eventos.filter((e) => !permitido?.test(e))
  if (inesperados.length) throw new Error(`erros no renderer: ${inesperados.join(' | ')}`)
  return ms
}

const testesNormais = [
  ['T2 clique e navegação até o interior', async (app) => {
    await pronto(app)
    await app.clicarNoBotao()
    await app.esperar(`document.querySelector('canvas')`, { limite: 5000, motivo: 'o clique não iniciou a travessia' })
    const ms = await chegarAoInterior(app)
    return { chegadaMs: ms }
  }],
  ['T3 cliques repetidos não duplicam a animação', async (app) => {
    await pronto(app)
    await app.clicarNoBotao()
    let maxCanvas = 0
    for (let i = 0; i < 12; i++) {
      await app.clicarNoBotao().catch(() => {})
      await app.avaliar(`document.querySelector('button')?.click()`)
      maxCanvas = Math.max(maxCanvas, (await app.instantaneo()).canvas)
    }
    if (maxCanvas > 1) throw new Error(`mais de um canvas simultâneo: ${maxCanvas}`)
    await chegarAoInterior(app)
    return { maxCanvas }
  }],
  ['T4a teclado: Enter no botão focado', async (app) => {
    await pronto(app)
    await app.avaliar(`document.querySelector('button').focus()`)
    await app.teclar('Enter', 'Enter', 13)
    await app.esperar(`document.querySelector('canvas')`, { limite: 5000, motivo: 'Enter não iniciou a travessia' })
    await chegarAoInterior(app)
  }],
  ['T4b teclado: Espaço no botão focado', async (app) => {
    await pronto(app)
    await app.avaliar(`document.querySelector('button').focus()`)
    await app.teclar(' ', 'Space', 32)
    await app.esperar(`document.querySelector('canvas')`, { limite: 5000, motivo: 'Espaço não iniciou a travessia' })
    await chegarAoInterior(app)
  }],
  ['T5 movimento reduzido: esmaecimento sem WebGL', async (app) => {
    await pronto(app)
    await app.enviar('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
    await app.avaliar(`(() => { window.__gl = 0; const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...r) { if (/webgl/.test(t)) window.__gl++; return o.call(this, t, ...r) } })()`)
    await app.clicarNoBotao()
    const ms = await chegarAoInterior(app, 3000)
    if ((await app.avaliar('window.__gl')) !== 0) throw new Error('pediu contexto WebGL com movimento reduzido')
    return { chegadaMs: ms }
  }],
  ['T6 WebGL indisponível: chega ao interior pelo esmaecimento', async (app) => {
    await pronto(app)
    await app.avaliar(`(() => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...r) { return /webgl/.test(t) ? null : o.call(this, t, ...r) } })()`)
    await app.clicarNoBotao()
    // O app registra de propósito um console.error ao cair no esmaecimento; ele é a prova do caminho alternativo.
    const aviso = /Travessia 3D indisponível; concluindo com esmaecimento/
    const ms = await chegarAoInterior(app, 3000, aviso)
    if (!app.eventos.some((e) => aviso.test(e))) throw new Error('o aplicativo não passou pelo caminho alternativo esperado')
    return { chegadaMs: ms }
  }],
  ['T8 segurança: isolamento, CSP, protocolo e navegação intactos', async (app) => {
    await pronto(app)
    const r = JSON.parse(await app.avaliar(`JSON.stringify({
      origem: location.origin, node: [typeof require, typeof process, typeof Buffer],
      csp: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content ?? null,
      janela: window.open('https://example.com') })`))
    if (r.origem !== 'app://santuario') throw new Error(`origem: ${r.origem}`)
    if (r.node.some((t) => t !== 'undefined')) throw new Error(`Node exposto ao renderer: ${r.node}`)
    if (!/default-src 'self'/.test(r.csp ?? '') || !/connect-src 'none'/.test(r.csp)) throw new Error(`CSP inesperada: ${r.csp}`)
    if (r.janela !== null) throw new Error('window.open não foi negado')
    const antes = await app.avaliar('location.href')
    await app.avaliar(`location.assign('https://example.com')`)
    await new Promise((x) => setTimeout(x, 400))
    const depois = await app.avaliar('location.href')
    if (depois !== antes) throw new Error(`navegação externa não bloqueada: ${depois}`)
    const main = readFileSync(path.join(RAIZ, 'dist-electron/main.js'), 'utf8')
    for (const t of ['contextIsolation: true', 'nodeIntegration: false', 'sandbox: true']) if (!main.includes(t)) throw new Error(`main.js sem "${t}"`)
    return { csp: r.csp }
  }],
  ['T9 integridade dos três arquivos de referência', async () => {
    const esperado = { 'ambiente-interno.png': 'f5dfae084426447f8e54947fafd872e42b8c218d6377e555300200a3735c6ace', 'portal-externo.png': '91177ebe24a931f0b363e6d8d39ad0cce2b2f6c8fbc915cb30d3e2497eaee1f4', 'transicao-portal-referencia.mp4': 'cb8228eb7646735ed01fc011ffae55d7b12c75689d123889bd3e6a3aa08f7bb7' }
    for (const [nome, h] of Object.entries(esperado)) {
      const dir = path.join(RAIZ, 'assets/referencias')
      const real = createHash('sha256').update(readFileSync(path.join(dir, nome))).digest('hex')
      if (real !== h) throw new Error(`${nome}: hash alterado (${real})`)
    }
  }],
]

const resultados = []
async function rodar(nome, fn) {
  const r = await executar(nome, fn)
  resultados.push(r)
  console.log(`${r.ok ? 'OK   ' : 'FALHA'} ${nome}${r.ok ? '' : `\n      motivo: ${r.motivo}\n      evidências: ${r.evidencias}`}`)
}

if (!semBuild) { console.log('Compilando o build normal...'); compilar() }
for (const [nome, fn] of testesNormais) await rodar(nome, fn)

// Limpeza de processos e perfis quando a inicialização falha (teste negativo).
for (const r of await testarLimpeza()) {
  resultados.push(r)
  console.log(`${r.ok ? 'OK   ' : 'FALHA'} ${r.nome}${r.ok ? '' : `\n      motivo: ${r.motivo}`}`)
}

// T7 exige o gatilho de teste da saída: build local com VITE_TESTE_SAIDA=1 (a saída não tem controle na interface).
// O build com o gatilho NUNCA pode sobrar: o finally restaura o build normal mesmo se o teste ou a compilação lançarem.
let erroDoBuild
try {
  if (!semBuild) { console.log('Compilando build com o gatilho de teste da saída (apenas local)...'); compilar({ testeSaida: true }) }
  // Gancho de diagnóstico: simula uma exceção com o build de teste ativo, para provar que o finally o restaura.
  if (process.env.E2E_INJETAR_EXCECAO_T7) throw new Error('exceção injetada com o build de teste ativo')
  await rodar('T7 retorno: entrada → saída → nova entrada', async (app) => {
    await pronto(app)
    await app.avaliar(`location.hash = '#teste-saida'`)
    await app.clicarNoBotao()
    await chegarAoInterior(app)
    await app.avaliar(`window.dispatchEvent(new Event('santuario:solicitar-saida'))`)
    await app.esperar(`document.querySelector('canvas')`, { limite: 3000, motivo: 'a saída não iniciou a travessia' })
    await app.esperar(`document.querySelectorAll('canvas').length === 0 && !document.querySelector('.tela-interna__cenario') && document.querySelector('button') && !document.querySelector('button').disabled`, { limite: 15000, motivo: 'a saída não voltou a um exterior utilizável' })
    await app.clicarNoBotao()
    await chegarAoInterior(app)
  })
} catch (e) {
  erroDoBuild = e
  resultados.push({ nome: 'T7 retorno: entrada → saída → nova entrada', ok: false, motivo: String(e.message ?? e) })
  console.log(`FALHA T7 (exceção)\n      motivo: ${e.message ?? e}`)
} finally {
  if (!semBuild) {
    console.log('Restaurando o build normal...')
    try {
      compilar()
      if (gatilhoNoBuild()) throw new Error('o build restaurado ainda contém o gatilho de teste da saída')
    } catch (e) {
      resultados.push({ nome: 'restauração do build normal', ok: false, motivo: String(e.message ?? e) })
      console.log(`FALHA restauração do build normal\n      motivo: ${e.message ?? e}`)
    }
  }
}
if (erroDoBuild) console.log('(a suíte continuou para restaurar o build e gravar o relatório)')

const falhas = resultados.filter((r) => !r.ok)
const arquivo = gravarRelatorio('regression', resultados)
console.log(`\n${resultados.length - falhas.length}/${resultados.length} testes aprovados. Relatório: ${arquivo.replace(RAIZ, '.')}`)
process.exit(falhas.length ? 1 : 0)
