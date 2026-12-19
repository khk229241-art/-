import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          // Auto-index any photo/video files placed in public/media/ for GitHub Pages
          const publicMediaDir = path.resolve(__dirname, 'public/media');
          if (fs.existsSync(distDir) && fs.existsSync(publicMediaDir)) {
            const imageExts = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif']);
            const videoExts = new Set(['.mp4', '.webm', '.mov', '.m4v', '.ogv']);
            const files = fs.readdirSync(publicMediaDir, {withFileTypes: true});
            const manifest = files
              .filter((entry) => entry.isFile())
              .map((entry) => {
                const ext = path.extname(entry.name).toLowerCase();
                const isImage = imageExts.has(ext);
                const isVideo = videoExts.has(ext);
                if (!isImage && !isVideo) return null;
                const fullPath = path.join(publicMediaDir, entry.name);
                const stat = fs.statSync(fullPath);
                const kind = isVideo ? 'video' : 'image';
                const mimeMap: Record<string, string> = {
                  '.jpg': 'image/jpeg',
                  '.jpeg': 'image/jpeg',
                  '.png': 'image/png',
                  '.webp': 'image/webp',
                  '.gif': 'image/gif',
                  '.avif': 'image/avif',
                  '.mp4': 'video/mp4',
                  '.webm': 'video/webm',
                  '.mov': 'video/quicktime',
                  '.m4v': 'video/mp4',
                  '.ogv': 'video/ogg',
                };
                return {
                  fileName: entry.name,
                  url: `./media/${encodeURIComponent(entry.name)}`,
                  kind,
                  size: stat.size,
                  mimeType: mimeMap[ext] || (isVideo ? 'video/mp4' : 'image/jpeg'),
                };
              })
              .filter(Boolean);
            fs.writeFileSync(
              path.join(distDir, 'media-manifest.json'),
              JSON.stringify(manifest, null, 2)
            );
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
