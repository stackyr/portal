import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function dynamicCompanyPwaHeadPlugin(useLiveBackend) {
  return {
    name: 'dynamic-company-pwa-head',
    transformIndexHtml(html) {
      if (!useLiveBackend) return html;
      return html
        .replace(
          /<link id="app-favicon-primary"[^>]*>/i,
          '<link id="app-favicon-primary" rel="icon" href="/api/v1/company/app-icon/favicon" />'
        )
        .replace(
          /<link id="app-favicon-192"[^>]*>/i,
          '<link id="app-favicon-192" rel="icon" sizes="192x192" href="/api/v1/company/app-icon/192" />'
        )
        .replace(
          /<link id="app-apple-touch-icon"[^>]*>/i,
          '<link id="app-apple-touch-icon" rel="apple-touch-icon" sizes="180x180" href="/api/v1/company/app-icon/180" />'
        )
        .replace(
          /<link id="app-manifest"[^>]*>/i,
          '<link id="app-manifest" rel="manifest" href="/api/v1/company/manifest.webmanifest" />'
        );
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const useLiveBackend = env.VITE_USE_MOCK_API === 'false';

  return {
    plugins: [react(), tailwindcss(), dynamicCompanyPwaHeadPlugin(useLiveBackend)],
    resolve: {
      alias: {
        '@': '/src',
      },
    },
    server: {
      proxy: {
        '/api': 'http://localhost:5000',
      },
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('react-dom') || id.includes('react-router-dom') || id.includes('/react/')) {
                return 'react-vendor';
              }
              if (id.includes('framer-motion')) {
                return 'motion';
              }
              if (id.includes('recharts')) {
                return 'charts';
              }
              if (id.includes('jspdf')) {
                return 'pdf-vendor';
              }
              if (id.includes('jszip')) {
                return 'zip-vendor';
              }
              if (id.includes('html2canvas')) {
                return 'canvas-vendor';
              }
            }
          },
        },
      },
    },
  };
});
