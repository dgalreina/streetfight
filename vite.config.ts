import { statSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';
import { mandoLocal } from './servidor/local.ts';

// 5187 y 5194 son de palacio-zhou: así pueden estar los dos abiertos.
export default defineConfig(({ mode }) => {
  const { ANTHROPIC_API_KEY: haiku = '', GEMINI_API_KEY: google = '', GOOGLE_TTS_API_KEY: chirp = '' } = loadEnv(mode, process.cwd(), ['ANTHROPIC_', 'GEMINI_', 'GOOGLE_']);
  return {
    base: process.env.BASE_PATH ?? '/',
    // Para el tanto por ciento de la pantalla de carga.
    define: { __PESO__: statSync('public/modelos/protagonista.glb').size },
    plugins: [mandoLocal({ haiku, google, chirp })],
    server: { port: 5287, strictPort: true },
    preview: { port: 5294, strictPort: true },
  };
});
