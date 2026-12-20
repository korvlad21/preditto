import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command, mode, isPreview }) => ({
  plugins: [react()],
  publicDir: 'images',
  // Fall back to the file on disk before Vite's public directory watcher sees a new upload.
  resolve: command === 'serve' && !isPreview ? {
    alias: [{ find: /^\/users\/([a-f0-9-]+\.jpg)$/, replacement: '/images/users/$1' }],
  } : undefined,
  server: command === 'serve' && !isPreview ? {
    proxy: {
      '/api': {
        target: loadEnv(mode, process.cwd(), 'API_PROXY_').API_PROXY_TARGET || 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  } : undefined,
}))
