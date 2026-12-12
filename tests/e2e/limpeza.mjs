// Teste negativo de limpeza: provoca falhas DURANTE a inicialização (quando o chamador nunca recebe o
// objeto do app e, portanto, não pode chamar encerrar()) e confirma que nenhum processo Electron nem
// perfil temporário permanece. Inclui um controle positivo do filtro de processos.
// Uso: npm run test:cleanup
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gravarRelatorio, iniciar, processosDoPerfil, RAIZ } from './lib.mjs'

async function falhaNaInicializacao(nome, opcoes) {
  let erro
  try {
    await iniciar(opcoes)
  } catch (e) {
    erro = e
  }
  const r = { nome, ok: false, ms: 0 }
  if (!erro) return { ...r, motivo: 'iniciar() deveria ter falhado' }
  if (!erro.perfil || !erro.limpeza) return { ...r, motivo: `a falha não trouxe perfil/limpeza: ${erro.message}` }
  const problemas = []
  if (!erro.limpeza.eraVivo) problemas.push('o Electron já tinha encerrado: o teste não exercitou a limpeza de um processo vivo')
  if (!erro.limpeza.limpo) problemas.push(`limpeza incompleta: ${erro.limpeza.detalhes.join('; ')}`)
  if (existsSync(erro.perfil)) problemas.push(`perfil temporário permaneceu: ${erro.perfil}`)
  const restos = processosDoPerfil(erro.perfil)
  if (restos.length) problemas.push(`processos Electron permaneceram: ${restos.join(', ')}`)
  return problemas.length ? { ...r, motivo: problemas.join(' | ') } : { ...r, ok: true, detalhes: { falha: erro.message } }
}

/** O filtro precisa enxergar um Electron vivo; senão "nenhum resto" seria uma afirmação vazia. */
async function controlePositivoDoFiltro() {
  const r = { nome: 'limpeza: controle positivo do filtro de processos', ok: false, ms: 0 }
  const app = await iniciar()
  try {
    const vivos = processosDoPerfil(app.perfil)
    if (!vivos.length) return { ...r, motivo: 'o filtro não encontrou o Electron em execução' }
  } finally {
    const limpeza = await app.encerrar()
    if (!limpeza.limpo) return { ...r, motivo: limpeza.detalhes.join('; ') }
  }
  if (processosDoPerfil(app.perfil).length) return { ...r, motivo: 'restou processo após encerrar()' }
  return { ...r, ok: true }
}

export async function testarLimpeza() {
  return [
    await controlePositivoDoFiltro(),
    await falhaNaInicializacao('limpeza: falha antes de o DevTools abrir (Electron vivo)', { limiteDeInicio: 1 }),
    await falhaNaInicializacao('limpeza: falha depois de conectar ao DevTools', { injetarFalha: 'apos-conexao' }),
  ]
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const resultados = await testarLimpeza()
  for (const r of resultados) console.log(`${r.ok ? 'OK   ' : 'FALHA'} ${r.nome}${r.ok ? '' : `\n      motivo: ${r.motivo}`}`)
  const falhas = resultados.filter((r) => !r.ok)
  const arquivo = gravarRelatorio('limpeza', resultados)
  console.log(`\n${resultados.length - falhas.length}/${resultados.length} testes de limpeza aprovados. Relatório: ${arquivo.replace(RAIZ, '.')}`)
  process.exit(falhas.length ? 1 : 0)
}
