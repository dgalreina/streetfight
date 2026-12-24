import { defineConfig } from 'vite';

// 5187 y 5194 son de palacio-zhou: así pueden estar los dos abiertos.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  server: { port: 5287, strictPort: true },
  preview: { port: 5294, strictPort: true },
});
