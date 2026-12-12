// Partidas a frio do Santuário: cada execução abre um Electron novo, com perfil vazio, clica no botão
// com o mouse da automação, confirma a travessia e a chegada ao interior, encerra e confere que
// nenhum processo ficou. Uso: npm run test:cold-start  (COLD_RUNS=10 por padrão; --sem-build pula a compilação)
import { compilar, executar, gravarRelatorio, RAIZ } from './lib.mjs'

const total = Number(process.env.COLD_RUNS ?? 10)
if (!process.argv.includes('--sem-build')) {
  console.log('Compilando o build normal (sem gatilho de teste)...')
  compilar()
}

/** Cenário de uma partida a frio. Cada espera é por estado real da página, não por tempo fixo. */
export async function partidaAFrio(app) {
  await app.esperar(`document.readyState === 'complete' && document.querySelector('button')`, { motivo: 'o botão não ficou disponível' })
  app.marcar('botao')
  const origem = await app.avaliar('location.origin')
  if (origem !== 'app://santuario') throw new Error(`origem inesperada: ${origem}`)
  await app.avaliar(`document.visibilityState`).then((v) => { if (v !== 'visible') throw new Error(`janela não visível (${v})`) })
  await app.clicarNoBotao()
  app.marcar('clique')
  await app.esperar(`document.querySelector('button')?.disabled === true`, { limite: 3000, motivo: 'o clique não foi registrado pelo aplicativo (a entrada não começou)' })
  app.marcar('entrada-iniciada')
  await app.esperar(`document.querySelector('canvas')`, { limite: 5000, motivo: 'a travessia não criou o canvas' })
  app.marcar('canvas')
  await app.esperar(`document.querySelector('.tela-interna__cenario')`, { limite: 15000, motivo: 'a travessia começou mas não chegou ao interior' })
  app.marcar('interior')
  const estado = await app.instantaneo()
  if (estado.canvas !== 0) throw new Error(`canvas residual após a chegada: ${estado.canvas}`)
  if (await app.ocultoAlgumaVez()) throw new Error('a janela ficou oculta (ocluída) durante a partida: o renderer pausa a animação; problema de ambiente, não do app')
  if (app.eventos.length) throw new Error(`erros no renderer: ${app.eventos.join(' | ')}`)
  return { quadros: estado.quadros }
}

const resultados = []
for (let i = 1; i <= total; i++) {
  const r = await executar(`partida-a-frio-${String(i).padStart(2, '0')}`, partidaAFrio)
  resultados.push(r)
  const m = r.marcas ?? {}
  console.log(
    `${r.ok ? 'OK   ' : 'FALHA'} ${r.nome}  janela=${m.janela}ms botão=${m.botao}ms clique=${m.clique}ms entrada=${m['entrada-iniciada']}ms interior=${m.interior}ms total=${r.ms}ms` +
      (r.ok ? '' : `\n      motivo: ${r.motivo}\n      evidências: ${r.evidencias}`),
  )
}
const falhas = resultados.filter((r) => !r.ok)
const arquivo = gravarRelatorio('cold-start', resultados)
console.log(`\n${resultados.length - falhas.length}/${resultados.length} partidas a frio aprovadas. Relatório: ${arquivo.replace(RAIZ, '.')}`)
process.exit(falhas.length ? 1 : 0)
