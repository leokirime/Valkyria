// Compila o experimento, serve em 127.0.0.1 e abre no Electron da aplicação,
// que mantém as mesmas proteções (a URL local entra por VITE_DEV_SERVER_URL).
// Uso, na raiz do repositório: node experimental/15-travessia/rodar.mjs
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import electronPath from 'electron'
import { build, preview } from 'vite'

const raiz = fileURLToPath(new URL('../..', import.meta.url))
const configFile = fileURLToPath(new URL('vite.config.ts', import.meta.url))

const executar = (comando, args, env) =>
  new Promise((resolver) => {
    spawn(comando, args, { cwd: raiz, stdio: 'inherit', env: { ...process.env, ...env } }).on(
      'close',
      (codigo) => resolver(codigo ?? 1),
    )
  })

// O Electron carrega o processo principal compilado em dist-electron/.
const compilacao = await executar(process.execPath, [
  'node_modules/typescript/bin/tsc', '-p', 'tsconfig.electron.json',
])
if (compilacao !== 0) process.exit(compilacao)

await build({ configFile })
const servidor = await preview({ configFile })
const url = servidor.resolvedUrls?.local[0]
servidor.printUrls()

const codigo = await executar(electronPath, ['.', ...process.argv.slice(2)], {
  VITE_DEV_SERVER_URL: url,
})
await servidor.close()
process.exit(codigo)
