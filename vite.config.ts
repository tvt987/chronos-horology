import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { filterEagerModulePreloadDeps } from './src/utils/bundlePreloadPolicy';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 750,
    modulePreload: {
      resolveDependencies(_filename, deps) {
        return filterEagerModulePreloadDeps(deps);
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          const n = id.split('\\').join('/');

          if (
            n.includes('/src/components/ProjectDocsDrawer') ||
            n.includes('/docs/0')
          ) {
            return 'project-docs';
          }

          if (
            n.includes('/src/scene/magnetLab3D') ||
            n.includes('/src/scene/MiniWitschiOscilloscope') ||
            n.includes('/src/scene/WatchmakerLoupeOverlay')
          ) {
            return 'magnet-loupe-lab';
          }

          if (
            n.includes('node_modules/three') ||
            n.includes('/src/scene/') ||
            n.includes('/src/engines/watchmakerBenchEngine') ||
            n.includes('/src/engines/atelierActivityDirector') ||
            n.includes('/src/engines/horologyTourEngine') ||
            n.includes('/src/utils/clientPerfTelemetryGuard')
          ) {
            return 'three-stage';
          }

          if (
            n.includes('/src/components/WorkbenchDeep') ||
            n.includes('/src/components/WatchmakerTimegrapher') ||
            n.includes('/src/engines/timegrapherEngine')
          ) {
            return 'workbench-deep';
          }

          if (
            n.includes('/src/components/ChronometerLab') ||
            n.includes('/src/components/IsochronismTorqueLab') ||
            n.includes('/src/components/AuctionProvenancePanel') ||
            n.includes('/src/components/CalibreSpecsSection') ||
            n.includes('/src/engines/isochronismEngine') ||
            n.includes('/src/engines/auctionProvenanceEngine')
          ) {
            return 'workbench-labs';
          }

          if (
            n.includes('node_modules/qrcode') ||
            n.includes('node_modules/dijkstrajs') ||
            n.includes('/src/engines/vietQr') ||
            n.includes('/src/components/QrSvg') ||
            n.includes('/src/components/CertificateModal') ||
            n.includes('/src/components/CheckoutModal')
          ) {
            return 'modals-qr';
          }

          if (
            n.includes('node_modules/react-dom') ||
            n.includes('node_modules/react/') ||
            n.includes('node_modules/scheduler') ||
            n.includes('preload-helper') ||
            n.includes('commonjsHelpers') ||
            n.includes('/src/data/') ||
            n.includes('/src/audio/') ||
            n.includes('/src/components/Icons') ||
            n.includes('/src/utils/studioMotion') ||
            n.includes('/src/engines/horologyEngine') ||
            n.includes('/src/engines/boutiqueEngine') ||
            n.includes('/src/engines/escapementSynth')
          ) {
            return 'react';
          }

          return undefined;
        },
      },
    },
  },
});
