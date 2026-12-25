import { defineConfig, loadEnv } from 'vite';
import { mandoLocal } from './servidor/local.ts';

// 5187 y 5194 son de palacio-zhou: así pueden estar los dos abiertos.
export default defineConfig(({ mode }) => {
  const { ANTHROPIC_API_KEY: clave = '' } = loadEnv(mode, process.cwd(), 'ANTHROPIC_');
  return {
    base: process.env.BASE_PATH ?? '/',
    plugins: [mandoLocal(clave)],
    server: { port: 5287, strictPort: true },
    preview: { port: 5294, strictPort: true },
  };
});
