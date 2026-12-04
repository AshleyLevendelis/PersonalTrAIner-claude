import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
const repo = path.resolve(__dirname, '../../../..')
export default defineConfig({
  root: repo, base: './',
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(repo, 'src') } },
  build: { outDir: path.resolve(repo, 'docs/design/logging/mock/.dist'), emptyOutDir: true, rollupOptions: { input: [path.resolve(repo, 'docs/design/logging/mock/logging-mock.html')] } },
})
