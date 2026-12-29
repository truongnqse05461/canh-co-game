import { hostname } from 'os';
import { defineConfig } from 'vite';
// Nghe mọi địa chỉ để chơi từ máy khác qua Tailscale; tên máy phải khai báo thì Vite mới nhận.
const mang = { host: '0.0.0.0', allowedHosts: ['.ts.net', hostname().toLowerCase()] };
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1500, assetsInlineLimit: 0 },
  server: mang,
  preview: mang,
});
