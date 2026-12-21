// Astro 构建后的 HTML 后处理（对应 Hexo 的 after_render:html 过滤器）：
// 1. site 模式外链加 target="_blank" rel="noopener"（Hexo 核心 external_link 过滤器）
// 2. 图床（缤纷云）图片 URL 追加 CoreIX 压缩参数（scripts/cdn-image-optimize.js）
// 只处理渲染出来的页面 HTML，不动 admin/ 下的后台静态页。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isExternalLink, prettyUrls } from 'hexo-util';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

const siteUrl = 'https://charerchou.github.io';
const excludeLinks = '';

// ---------- 1. external_link (site) ----------
const rATag = /<a(?:\s+?|\s+?[^<>]+?\s+?)href=["']((?:https?:|\/\/)[^<>"']+)["'][^<>]*>/gi;
const rTargetAttr = /target=/i;
const rRelAttr = /rel=/i;
const rRelStrAttr = /rel=["']([^<>"']*)["']/i;

function externalLinkFilter(html) {
  return html.replace(rATag, (str, href) => {
    if (!isExternalLink(href, siteUrl, excludeLinks) || rTargetAttr.test(str)) return str;
    if (rRelAttr.test(str)) {
      str = str.replace(rRelStrAttr, (relStr, rel) => {
        return rel.includes('noopenner') ? relStr : `rel="${rel} noopener"`;
      });
      return str.replace('href=', 'target="_blank" href=');
    }
    return str.replace('href=', 'target="_blank" rel="noopener" href=');
  });
}

// ---------- 2. 图床 URL 优化参数 ----------
const IMG_HOST = 'charerchou-imgbed.s3.bitiful.net';
const IMG_PARAMS = 'w=1280&q=80&fmt=webp';
const pattern = new RegExp(`(https://${IMG_HOST.replace(/\./g, '\\.')}/[^"'\\s)]+?)(?=["'\\s)])`, 'g');
const RASTER_RE = /\.(jpe?g|png|webp)$/i;
const isRasterImage = (url) => RASTER_RE.test(url.split('?')[0]);
const cdnRewrite = (html) =>
  html.replace(pattern, (match) => {
    if (!isRasterImage(match)) return match;
    if (/[?&]w=/.test(match) || match.includes('!')) return match;
    return `${match}${match.includes('?') ? '&' : '?'}${IMG_PARAMS}`;
  });

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (path.relative(dist, full).replace(/\\/g, '/') === 'admin') continue;
      out.push(...walk(full));
    } else if (entry.name.endsWith('.html')) {
      out.push(full);
    }
  }
  return out;
}

if (fs.existsSync(dist)) {
  const files = walk(dist);
  for (const file of files) {
    const raw = fs.readFileSync(file, 'utf8');
    const next = cdnRewrite(externalLinkFilter(raw));
    if (next !== raw) fs.writeFileSync(file, next);
  }
  console.log(`[postbuild] processed ${files.length} html files`);
} else {
  console.warn('[postbuild] dist not found');
}
