import { app, BrowserWindow, net, protocol, session } from 'electron'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

// A URL do Vite só é aceita fora de um aplicativo empacotado.
const devServerUrl = app.isPackaged ? undefined : parseDevServerUrl(process.env.VITE_DEV_SERVER_URL)

// O build é servido por um protocolo próprio, restrito à pasta dist/. Com file://,
// a página conseguiria ler e executar arquivos de qualquer lugar do disco.
const rendererDir = path.join(import.meta.dirname, '../dist')
const rendererHost = 'santuario'
const rendererIndex = `app://${rendererHost}/index.html`

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true } },
])

/** Aceita somente o servidor do Vite desta máquina (ver vite.config.ts). */
function parseDevServerUrl(value: string | undefined) {
  if (!value) return undefined
  const url = URL.parse(value)
  const isLocalDevServer =
    url?.protocol === 'http:' && url.hostname === '127.0.0.1' && !url.username && !url.password
  if (isLocalDevServer) return url.href
  console.warn('VITE_DEV_SERVER_URL ignorada: somente http://127.0.0.1 é aceito.')
  return undefined
}

function serveRenderer(request: Request) {
  const url = new URL(request.url)
  const file = path.join(rendererDir, decodeURIComponent(url.pathname))
  const relative = path.relative(rendererDir, file)
  const isOutside = relative.startsWith('..') || path.isAbsolute(relative)
  if (url.host !== rendererHost || isOutside) return new Response(null, { status: 404 })
  return net.fetch(pathToFileURL(file).href)
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    title: 'Santuário',
    // Mesmo tom do fundo em src/index.css, para não haver clarão ao abrir.
    backgroundColor: '#01060f',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  window.once('ready-to-show', () => window.show())

  // O renderer não abre novas janelas nem navega para fora da própria página.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => {
    if (event.url !== window.webContents.getURL()) event.preventDefault()
  })
  window.webContents.on('will-redirect', (event) => event.preventDefault())

  void window.loadURL(devServerUrl ?? rendererIndex)
}

void app.whenReady().then(() => {
  protocol.handle('app', serveRenderer)

  // Nenhuma permissão privilegiada (câmera, notificações etc.) é necessária.
  // O primeiro handler nega pedidos; o segundo, as consultas de permissão.
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false),
  )
  session.defaultSession.setPermissionCheckHandler(() => false)

  createWindow()
})

app.on('window-all-closed', () => app.quit())
