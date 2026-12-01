import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { devvit } from '@devvit/start/vite';

export default defineConfig({
  plugins: [react(), devvit()],
  build: {
    // Keep sounds as real files: the Reddit webview may not let fetch() read data: URLs.
    assetsInlineLimit: (file: string) => (file.endsWith('.mp3') ? false : undefined)
  }
});
