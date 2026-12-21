// Astro 构建后的 HTML 后处理（对应 Hexo 的 after_render:html 过滤器）：
// 1. site 模式外链加 target="_blank" rel="noopener"（Hexo 核心 external_link 过滤器）
// 2. 图床（缤纷云）图片 URL 追加 CoreIX 压缩参数（scripts/cdn-image-optimize.js）
// 只处理渲染出来的页面 HTML，不动 admin/ 下的后台静态页。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { isExternalLink } from '../src/lib/vendor/hexo-util/index.js';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

const siteUrl = 'https://charerchou.github.io';
const excludeLinks = '';
const MIN_IMAGE_BYTES = 8 * 1024;
const IMAGE_EXT_RE = /\.(jpe?g|png)$/i;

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

  await optimizeLocalImages(files);
} else {
  console.warn('[postbuild] dist not found');
}

// ---------------------------------------------------------------------------
// 本地图片优化：给 HTML / CSS 引用的本地 jpg/png（/images/...）生成 WebP（质量 82），
// 并把页面引用替换为 WebP；原图保留（供 Open Graph / 不支持 WebP 的场景回退）。
// 缤纷云图床的远程图片已由 CoreIX 参数处理，这里只处理仓库本地图片。
// ---------------------------------------------------------------------------
function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function optimizeLocalImages(htmlFiles) {
  const cssFiles = fs
    .readdirSync(path.join(dist, '_astro'), { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.css'))
    .map((e) => path.join(dist, '_astro', e.name));
  const customCss = path.join(dist, 'css', 'custom.css');
  if (fs.existsSync(customCss)) cssFiles.push(customCss);

  const refRe = /(["'(])(\/images\/[^"'()\s?#]+)(["')])/g;
  const referenced = new Set();
  for (const file of [...htmlFiles, ...cssFiles]) {
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(refRe)) referenced.add(m[2]);
  }

  const rewriteMap = new Map();
  let originBytes = 0;
  let webpBytes = 0;
  await Promise.all(
    [...referenced].map(async (urlPath) => {
      if (!IMAGE_EXT_RE.test(urlPath)) return;
      const file = path.join(dist, decodeURIComponent(urlPath));
      if (!file.startsWith(path.join(dist, 'images')) || !fs.existsSync(file)) return;
      const stat = fs.statSync(file);
      if (stat.size < MIN_IMAGE_BYTES) return;
      const webpFile = file.replace(IMAGE_EXT_RE, '.webp');
      const webpUrl = urlPath.replace(IMAGE_EXT_RE, '.webp');
      try {
        await sharp(file).rotate().webp({ quality: 82, effort: 4 }).toFile(webpFile);
        const webpStat = fs.statSync(webpFile);
        if (webpStat.size < stat.size) {
          rewriteMap.set(urlPath, webpUrl);
          originBytes += stat.size;
          webpBytes += webpStat.size;
          console.log(`[images] ${urlPath} ${(stat.size / 1024).toFixed(1)}KB -> webp ${(webpStat.size / 1024).toFixed(1)}KB`);
        } else {
          fs.rmSync(webpFile, { force: true });
        }
      } catch (err) {
        console.warn(`[images] skip ${urlPath}: ${err.message}`);
      }
    }),
  );

  if (rewriteMap.size) {
    const rules = [...rewriteMap].map(([from, to]) => ({
      re: new RegExp(`(["'(])${escapeRegExp(from)}(["')])`, 'g'),
      to,
    }));
    for (const file of [...htmlFiles, ...cssFiles]) {
      let text = fs.readFileSync(file, 'utf8');
      let next = text;
      for (const { re, to } of rules) next = next.replace(re, (m, pre, post) => `${pre}${to}${post}`);
      if (next !== text) fs.writeFileSync(file, next);
    }
    // 改过内容的 Vite 哈希 CSS 重新按内容命名并同步 HTML 引用，避免文件名哈希与实际内容不一致
    const astroDir = path.join(dist, '_astro');
    for (const name of fs.readdirSync(astroDir)) {
      if (!name.endsWith('.css') || !cssFiles.includes(path.join(astroDir, name))) continue;
      const file = path.join(astroDir, name);
      const hash = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('base64url').slice(0, 8);
      const newName = name.replace(/\.[^.]+\.css$/, `.${hash}.css`);
      if (newName === name) continue;
      fs.renameSync(file, path.join(astroDir, newName));
      for (const htmlFile of htmlFiles) {
        const html = fs.readFileSync(htmlFile, 'utf8');
        if (html.includes(name)) fs.writeFileSync(htmlFile, html.split(name).join(newName));
      }
    }
    console.log(
      `[images] optimized ${rewriteMap.size} local image(s): ${(originBytes / 1024).toFixed(1)}KB -> ${(webpBytes / 1024).toFixed(1)}KB`,
    );
  } else {
    console.log('[images] no local image above threshold to optimize');
  }
}
