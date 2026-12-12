import { build, defineConfig, type Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';

// Package a standalone phone client inside the lazy-loaded TV dialog. The LAN
// server serves only this script and stylesheet, never the launcher bundle.
function phoneClient(): Plugin {
  const name = 'virtual:movie-phone';
  return {
    name,
    resolveId(id) {
      if (id === name) return '\0' + name;
    },
    async load(id) {
      if (id !== '\0' + name) return;
      const result = await build({
        configFile: false,
        publicDir: false,
        logLevel: 'error',
        plugins: [vue()],
        define: { 'process.env.NODE_ENV': JSON.stringify('production') },
        build: {
          write: false,
          minify: true,
          target: 'es2020',
          lib: { entry: 'src/movie/phone.ts', formats: ['iife'], name: 'CanapeyPhone' },
        },
      });
      const bundle = Array.isArray(result) ? result[0] : result;
      if (!('output' in bundle)) throw Error('Missing phone bundle');
      const script = bundle.output.find((file) => file.type === 'chunk');
      const style = bundle.output.find((file) => file.type === 'asset' && file.fileName.endsWith('.css'));
      if (script?.type !== 'chunk' || style?.type !== 'asset') throw Error('Missing phone assets');
      for (const file of Object.keys(script.modules)) if (file.includes('/src/')) this.addWatchFile(file);
      return 'export default ' + JSON.stringify({ script: script.code, style: String(style.source) });
    },
  };
}
export default defineConfig({
  plugins: [vue(), phoneClient()],
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  build: { target: 'es2022' },
});
