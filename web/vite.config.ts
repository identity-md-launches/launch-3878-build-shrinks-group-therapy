import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Link previews need an absolute image URL. Set SITE_URL once the public address is known:
//   SITE_URL=https://example.org/ npm run build
const siteUrl = process.env.SITE_URL?.replace(/\/*$/, '/');

export default defineConfig({
  base: './',
  plugins: [react(), {
    name: 'absolute-share-image',
    transformIndexHtml: (html) => siteUrl
      ? html.replace('content="./og.png"', `content="${siteUrl}og.png"`)
        .replace('</title>', `</title>\n    <meta property="og:url" content="${siteUrl}" />`)
      : html,
  }],
  build: { outDir: '../dist', emptyOutDir: true, chunkSizeWarningLimit: 700 },
});
