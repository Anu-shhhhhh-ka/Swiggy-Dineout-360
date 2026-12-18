import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build:single` produces one self-contained dist/index.html
export default defineConfig({
  plugins: process.env.SINGLE ? [react(), viteSingleFile()] : [react()],
  server: { proxy: { '/api': 'http://localhost:8787' } }, // `npm run server` in another terminal for live AI / MCP
})
