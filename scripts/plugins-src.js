'use strict';

/**
 * 生成本地第三方插件静态文件（替代 hexo-butterfly-extjs）。
 *
 * 主题配置里 CDN.third_party_provider = local 时，主题会把第三方库指向
 * /pluginsSrc/<模块名>/<文件路径>。官方插件 hexo-butterfly-extjs 要求
 * plugins.yml 里列出的**所有**依赖都装全，否则直接 process.exit，过于脆弱；
 * 这里只拷贝本站实际启用的几个（fancybox + sharejs + fjGallery），
 * 缺文件就跳过，不影响构建。
 */

const fs = require('fs');
const path = require('path');

const nodeModules = path.join(hexo.base_dir, 'node_modules');

// 单个文件：[模块名, 模块内相对路径]
const FILES = [
  ['@fancyapps/ui', 'dist/fancybox.umd.js'],
  ['@fancyapps/ui', 'dist/fancybox.css'],
  ['butterfly-extsrc', 'sharejs/dist/js/social-share.min.js'],
  ['butterfly-extsrc', 'sharejs/dist/css/share.min.css'],
  ['flickr-justified-gallery', 'dist/fjGallery.min.js'],
  ['flickr-justified-gallery', 'dist/fjGallery.css'],
  ['@fortawesome/fontawesome-free', 'css/all.min.css'],
];

// 整个目录：[模块名, 模块内相对目录]
const DIRS = [
  ['butterfly-extsrc', 'sharejs/dist/fonts'],
  ['@fortawesome/fontawesome-free', 'webfonts'],
];

hexo.extend.generator.register('pluginsSrc', () => {
  const routes = [];
  const addFile = (mod, rel) => {
    const abs = path.join(nodeModules, mod, rel);

    if (!fs.existsSync(abs)) {
      hexo.log.debug(`[plugins-src] skip missing: ${mod}/${rel}`);

      return;
    }

    routes.push({ path: `pluginsSrc/${mod}/${rel}`, data: fs.readFileSync(abs) });
  };

  for (const [mod, rel] of FILES) {
    addFile(mod, rel);
  }

  for (const [mod, rel] of DIRS) {
    const dir = path.join(nodeModules, mod, rel);

    if (!fs.existsSync(dir)) continue;

    const walk = (current, prefix) => {
      fs.readdirSync(current, { withFileTypes: true }).forEach((entry) => {
        const abs = path.join(current, entry.name);
        const sub = prefix ? `${prefix}/${entry.name}` : entry.name;

        if (entry.isDirectory()) walk(abs, sub);
        else routes.push({ path: `pluginsSrc/${mod}/${rel}/${sub}`, data: fs.readFileSync(abs) });
      });
    };

    walk(dir, '');
  }

  return routes;
});
