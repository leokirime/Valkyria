// Inicia o Vite e abre o Electron apontando para ele.
// Argumentos extras são repassados ao Electron.
import { spawn } from 'node:child_process'
import electronPath from 'electron'
import { createServer } from 'vite'

const server = await createServer()
await server.listen()
server.printUrls()

const url = server.resolvedUrls?.local[0]
if (!url) {
  await server.close()
  throw new Error('O servidor do Vite não informou uma URL local.')
}

const electron = spawn(electronPath, ['.', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, VITE_DEV_SERVER_URL: url },
})

electron.on('close', async (code) => {
  await server.close()
  process.exit(code ?? 1)
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => electron.kill())
}
