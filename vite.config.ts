import fs from 'node:fs';
import {createHash} from 'node:crypto';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), {
      name: 'lasem-offline', apply:'build',
      writeBundle(options,bundle) {
        const sw=path.resolve(options.dir || 'dist','sw.js');
        const assets=Object.keys(bundle).filter(p=>p.startsWith('assets/') && !p.includes('exceljs')).sort();
        const contents=fs.readFileSync('public/sw.js','utf8').replace('/* LASEM_ASSETS */',assets.map(p=>JSON.stringify('/'+p)).join(','));
        fs.writeFileSync(sw,contents.replace('__LASEM_BUILD__',createHash('sha256').update(contents).digest('hex').slice(0,12)));
      }
    }],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
