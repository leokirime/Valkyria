import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Em desenvolvimento, o recarregamento rápido do React depende de script e
// estilos inline injetados pelo Vite. O build não permite nada inline.
function contentSecurityPolicy(): Plugin {
  let inline = ''
  return {
    name: 'santuario:content-security-policy',
    configResolved(config) {
      if (config.command === 'serve') inline = " 'unsafe-inline'"
    },
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: {
          'http-equiv': 'Content-Security-Policy',
          content: [
            "default-src 'self'",
            `script-src 'self'${inline}`,
            `style-src 'self'${inline}`,
            // O build não faz conexões; o Vite precisa do próprio servidor local.
            `connect-src ${inline ? "'self'" : "'none'"}`,
            "object-src 'none'",
            "base-uri 'none'",
            "form-action 'none'",
          ].join('; '),
        },
        injectTo: 'head-prepend',
      },
    ],
  }
}

export default defineConfig({
  // Caminhos relativos para o build funcionar sob app://santuario/.
  base: './',
  plugins: [react(), contentSecurityPolicy()],
  server: {
    // Servidor de desenvolvimento acessível apenas nesta máquina.
    host: '127.0.0.1',
  },
})
