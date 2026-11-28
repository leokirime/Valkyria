import { app, BrowserWindow, session } from 'electron'
import path from 'node:path'

// A URL do Vite só é aceita fora de um aplicativo empacotado.
const devServerUrl = app.isPackaged ? undefined : process.env.VITE_DEV_SERVER_URL
const rendererIndex = path.join(import.meta.dirname, '../dist/index.html')

function createWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    title: 'Valkyria',
    backgroundColor: '#121212',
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

  if (devServerUrl) {
    void window.loadURL(devServerUrl)
  } else {
    void window.loadFile(rendererIndex)
  }
}

void app.whenReady().then(() => {
  // Nenhuma permissão privilegiada (câmera, notificações etc.) é necessária.
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false),
  )
  createWindow()
})

app.on('window-all-closed', () => app.quit())
