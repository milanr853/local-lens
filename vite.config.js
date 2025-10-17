import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  root: 'src/renderer', // Point Vite to the renderer folder
  base: './',           // <<< ADD THIS LINE
  build: {
    outDir: '../../dist', // Output directory for the build
    emptyOutDir: true,
  }
})
