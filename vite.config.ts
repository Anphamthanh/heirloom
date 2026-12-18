import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// local run and every Amplify deployment set these two for the build; only the publishable key reaches the
// browser, and row level security decides what it can read.
export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.AMPLIFY_BACKEND_URL': JSON.stringify(process.env.AMPLIFY_BACKEND_URL ?? ''),
    'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': JSON.stringify(process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? ''),
  },
})
