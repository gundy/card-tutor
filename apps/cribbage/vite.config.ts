/// <reference types="vitest/config" />
/// <reference types="node" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  worker: { format: 'es' },
  test: {
    include: process.env.SCRIPTS ? ['scripts/**/*.test.ts'] : ['tests/**/*.test.{ts,tsx}'],
  },
})
