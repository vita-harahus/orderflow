import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import path from 'node:path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  assetsInclude: ['**/*.xlsx'],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
})
