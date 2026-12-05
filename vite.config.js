import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const tunnelHost = env.TUNNEL_HOST
    ? env.TUNNEL_HOST.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '')
    : ''

  return {
    plugins: [vue(), tailwindcss()],
    server: {
      ...(tunnelHost ? { host: '::', allowedHosts: [tunnelHost] } : {}),
      proxy: {
        '/api': 'http://localhost:3001',
      },
    },
  }
})
