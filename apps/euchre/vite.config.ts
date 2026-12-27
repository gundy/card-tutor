/// <reference types="vitest/config" />
/// <reference types="node" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  worker: { format: 'es' },
  test: {
    // scripts/ holds slow, on-demand checks (e.g. bot strength matches): run with `npm run strength`.
    include: process.env.SCRIPTS ? ['scripts/**/*.test.ts'] : ['tests/**/*.test.{ts,tsx}'],
  },
})
