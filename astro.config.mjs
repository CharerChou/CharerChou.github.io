import { defineConfig } from 'astro/config';

// 站点配置继续沿用根目录 _config.yml 与 themes/butterfly/_config.yml（由 src/lib/config.ts 读取）。
export default defineConfig({
  site: 'https://charerchou.github.io',
  trailingSlash: 'always',
  build: {
    format: 'directory',
    assets: '_astro',
  },
  devToolbar: { enabled: false },
  server: { host: true, port: 4321 },
});
