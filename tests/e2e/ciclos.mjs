// 20 ciclos independentes de interação + entrada (mouse, Enter e Espaço em rodízio), cada um em partida a frio.
// Uso: npm run test:cycles   (CICLOS=20 por padrão)
import { compilar, executar, gravarRelatorio, RAIZ } from './lib.mjs'

const total = Number(process.env.CICLOS ?? 20)
if (!process.argv.includes('--sem-build')) compilar()
const modos = ['mouse', 'enter', 'espaco']
const resultados = []
for (let i = 1; i <= total; i++) {
  const modo = modos[(i - 1) % 3]
  const r = await executar(`ciclo-${String(i).padStart(2, '0')}-${modo}`, async (app) => {
    await app.esperar(`document.readyState === 'complete' && document.querySelector('button')`, { motivo: 'o botão não ficou disponível' })
    if (modo === 'mouse') await app.clicarNoBotao()
    else {
      await app.avaliar(`document.querySelector('button').focus()`)
      await (modo === 'enter' ? app.teclar('Enter', 'Enter', 13) : app.teclar(' ', 'Space', 32))
    }
    await app.esperar(`document.querySelector('canvas')`, { limite: 5000, motivo: 'a interação não iniciou a travessia' })
    const ms = await app.esperar(`document.querySelector('.tela-interna__cenario')`, { limite: 15000, motivo: 'não chegou ao interior' })
    if (await app.ocultoAlgumaVez()) throw new Error('a janela ficou oculta durante o ciclo (ambiente)')
    if (app.eventos.length) throw new Error(`erros no renderer: ${app.eventos.join(' | ')}`)
    return { chegadaMs: ms }
  })
  resultados.push(r)
  console.log(`${r.ok ? 'OK   ' : 'FALHA'} ${r.nome} ${r.ok ? `chegada=${r.detalhes.chegadaMs}ms` : `\n      motivo: ${r.motivo}\n      evidências: ${r.evidencias}`}`)
}
const falhas = resultados.filter((r) => !r.ok)
const arquivo = gravarRelatorio('ciclos', resultados)
console.log(`\n${resultados.length - falhas.length}/${resultados.length} ciclos aprovados. Relatório: ${arquivo.replace(RAIZ, '.')}`)
process.exit(falhas.length ? 1 : 0)
