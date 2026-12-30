import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import shelf from './plugins/shelf'

export default defineConfig({
  plugins: [react(), tailwindcss(), shelf()],
  base: '/',
})
