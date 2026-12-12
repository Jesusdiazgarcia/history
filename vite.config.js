import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalizedId = id.replace(/\\/g, '/')
          if (normalizedId.includes('/node_modules/react/')
            || normalizedId.includes('/node_modules/react-dom/')
            || normalizedId.includes('/node_modules/react-router')
            || normalizedId.includes('/node_modules/scheduler/')) {
            return 'react-vendor'
          }
          if (normalizedId.includes('/node_modules/@supabase/')) {
            return 'supabase-vendor'
          }
          return undefined
        },
      },
    },
  },
})
