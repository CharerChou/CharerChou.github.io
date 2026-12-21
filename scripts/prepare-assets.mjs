// 在 astro dev / build 之前准备静态资源：
// - 主题自定义样式 themes/butterfly/source/css/custom.css -> public/css/custom.css
// - 后台 CMS source/admin -> public/admin（Sveltia CMS 静态文件）
// - 文章图片 source/images -> public/images（在线 CMS / App 上传到 source/images/uploads）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function copyClean(srcRel, destRel) {
  const src = path.join(root, srcRel);
  const dest = path.join(root, destRel);
  if (!fs.existsSync(src)) {
    console.warn(`[prepare-assets] skip missing ${srcRel}`);
    return;
  }
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
  console.log(`[prepare-assets] ${srcRel} -> ${destRel}`);
}

copyClean('themes/butterfly/source/css/custom.css', 'public/css/custom.css');
copyClean('source/admin', 'public/admin');
copyClean('source/images', 'public/images');

// 文章资源文件夹（source/_posts/<slug>/*）按文章永久链接发布到 public/YYYY/MM/DD/<slug>/
// 对应 Hexo 的 post_asset_folder: true
const postsDir = path.join(root, 'source/_posts');
if (fs.existsSync(postsDir)) {
  for (const entry of fs.readdirSync(postsDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    const slug = entry.name.replace(/\.md$/, '');
    const assetDir = path.join(postsDir, slug);
    if (!fs.existsSync(assetDir) || !fs.statSync(assetDir).isDirectory()) continue;
    if (fs.readdirSync(assetDir).filter((f) => !f.startsWith('.')).length === 0) continue;
    const raw = fs.readFileSync(path.join(postsDir, entry.name), 'utf8').replace(/\r\n/g, '\n');
    const fm = raw.match(/^---\n([\s\S]*?)\n---/);
    const dateLine = fm ? fm[1].match(/^date:\s*['"]?(\d{4})-(\d{1,2})-(\d{1,2})/m) : null;
    if (!dateLine) continue;
    const [, y, m, d] = dateLine;
    const destRel = path.join('public', y, String(m).padStart(2, '0'), String(d).padStart(2, '0'), slug);
    const dest = path.join(root, destRel);
    fs.rmSync(dest, { recursive: true, force: true });
    fs.mkdirSync(dest, { recursive: true });
    fs.cpSync(assetDir, dest, { recursive: true });
    console.log(`[prepare-assets] post assets ${slug} -> ${destRel}`);
  }
}
