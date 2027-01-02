import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { assetManifest } from '../vite-asset-manifest'
const repo = path.resolve(__dirname, '..')
export default defineConfig({
  // Root is the REPO, not this folder. Tailwind v4 auto-detects its sources
  // from the vite root; rooted here it never scanned src/, so utilities used
  // only inside AppTour.tsx (inset-0, z-[60]) were absent from the bundle and
  // the overlay rendered unpositioned. The harness has to be built the way the
  // app is or its verdict is about the harness.
  root: repo,
  // The app's own list of built files (vite-asset-manifest.ts), so verify:gym-offline can run the real service worker.
  plugins: [react(), tailwindcss(), assetManifest()],
  // (PLAN_SOURCE=scored drives a screen with the old generator, as the app's own build does.)
  define: { __PLAN_SOURCE__: JSON.stringify(process.env.PLAN_SOURCE === 'scored' ? 'scored' : 'blueprint') },
  resolve: { alias: { '@': path.resolve(repo, 'src') } },
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
    rollupOptions: { input: [path.resolve(__dirname, 'tour-harness.html'), path.resolve(__dirname, 'real.html'), path.resolve(__dirname, 'chat.html'), path.resolve(__dirname, 'profile.html'), path.resolve(__dirname, 'grocery.html'), path.resolve(__dirname, 'app-boot.html'), path.resolve(__dirname, 'muscle-map.html'), path.resolve(__dirname, 'tidy-mock.html')] },
  },
})
