import { execSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';
import { mandoLocal } from './servidor/local.ts';

/** Qué versión es, para los registros. */
function version() {
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    return 'sin git';
  }
}

// 5187 y 5194 son de palacio-zhou: así pueden estar los dos abiertos.
export default defineConfig(({ mode }) => {
  const { ANTHROPIC_API_KEY: haiku = '', GEMINI_API_KEY: google = '', GOOGLE_TTS_API_KEY: chirp = '', ELEVENLABS_API_KEY: eleven = '' } = loadEnv(mode, process.cwd(), ['ANTHROPIC_', 'GEMINI_', 'GOOGLE_', 'ELEVENLABS_']);
  return {
    base: process.env.BASE_PATH ?? '/',
    // Para el tanto por ciento de la pantalla de carga.
    define: { __PESO__: statSync('public/modelos/protagonista.glb').size, __VERSION__: JSON.stringify(version()) },
    plugins: [mandoLocal({ haiku, google, chirp, eleven })],
    // robot.html: el soldado robot y sus movimientos, para verlo en el móvil antes de meterlo en la partida.
    build: { rollupOptions: { input: ['index.html', 'robot.html'] } },
    server: { port: 5287, strictPort: true },
    preview: { port: 5294, strictPort: true },
  };
});
