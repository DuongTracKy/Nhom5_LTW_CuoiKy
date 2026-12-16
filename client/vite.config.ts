import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const proxy = { '^/api(?:/|\\?|$)': 'http://127.0.0.1:5000' };

export default defineConfig(({ command, mode }) => {
  const { VITE_API_URL } = loadEnv(mode, process.cwd(), 'VITE_API_URL');
  if (command === 'build' && process.env.VERCEL === '1') {
    const url = VITE_API_URL && URL.canParse(VITE_API_URL) ? new URL(VITE_API_URL) : null;
    if (!url || url.protocol !== 'https:' || !/^\/api\/?$/.test(url.pathname) ||
        url.username || url.password || url.search || url.hash ||
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
      throw new Error('Vercel cần VITE_API_URL dạng https://<backend>/api trước khi build.');
    }
  }

  return {
    plugins: [react()],
    server: { proxy },
    preview: { proxy },
  };
});
