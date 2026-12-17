import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// https://vite.dev/config/
// VITE_API_TARGET (in .env.local or the shell) points the dev server at another backend,
// for example http://localhost:5000. The default is the shared backend.
const DEFAULT_API_TARGET = 'http://10.210.13.22:5000'

// Headers for the HTML/JS the dev and preview servers send. Scripts and styles are not
// restricted here because the dev server injects inline scripts for hot reload, and antd
// writes inline styles; the production web server adds the full CSP (see
// deploy/nginx/snippets/ssi-security-headers.conf).
const SECURITY_HEADERS = {
  'Content-Security-Policy': "frame-ancestors 'self'; object-src 'none'; base-uri 'self'",
  'X-Frame-Options': 'SAMEORIGIN',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
}

export default defineConfig(({ mode }) => {
  // Read .env files next to this config, wherever vite is started from
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), '')
  const apiTarget = env.VITE_API_TARGET || DEFAULT_API_TARGET

  return {
  plugins: [react()],
  server: {
    host: true, // Listens on all local network addresses
    port: 3000, // Optional: specify your preferred port
    headers: SECURITY_HEADERS,
    proxy: {
      '/ws': { target: apiTarget, ws: true, changeOrigin: true, secure: false },
      // Profile photos are served by the backend at /uploads/avatars
      '/uploads/avatars': { target: apiTarget, changeOrigin: true, secure: false },
      '/api': {
        target: apiTarget,
        changeOrigin: true,
        secure: false,
        cookieDomainRewrite: "", // Rewrite domain to current host
        cookiePathRewrite: "/",   // Ensure path is /
        configure: (proxy) => {
          // The session cookie stays HttpOnly and SameSite=Strict, and its value is never copied
          // into a header scripts can read. The client sends X-Requested-With itself; the proxy
          // does not add it, so it still means "sent by this app's code" to the backend.
          proxy.on('proxyRes', (proxyRes) => {
            const setCookie = proxyRes.headers['set-cookie'];
            if (setCookie) {
              const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
              proxyRes.headers['set-cookie'] = cookies.map((c) =>
                c
                  // The dev server is plain HTTP: a Secure cookie would never be stored
                  .replace(/;\s*Secure/gi, '')
                  // Bind the cookie to the dev server's own host
                  .replace(/;\s*Domain=[^;]+/gi, '')
              );
            }
          });
        },
      },
    },
  },
  // `vite preview` serves the built app with the same proxy; give it the same headers
  preview: {
    headers: SECURITY_HEADERS,
  },
}
})
