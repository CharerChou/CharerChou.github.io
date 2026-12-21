import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const yaml = require('js-yaml');

const root = process.cwd();

export const siteConfig: any = yaml.load(fs.readFileSync(path.join(root, '_config.yml'), 'utf8')) as any;
export const themeConfig: any = yaml.load(
  fs.readFileSync(path.join(root, 'themes/butterfly/_config.yml'), 'utf8'),
) as any;
export const langData: any = yaml.load(
  fs.readFileSync(path.join(root, 'themes/butterfly/languages/zh-CN.yml'), 'utf8'),
) as any;

export const site = {
  url: String(siteConfig.url || 'https://charerchou.github.io'),
  root: String(siteConfig.root || '/'),
  title: String(siteConfig.title || ''),
  subtitle: String(siteConfig.subtitle || ''),
  description: String(siteConfig.description || ''),
  author: String(siteConfig.author || ''),
  email: siteConfig.email ? String(siteConfig.email) : '',
  language: String(siteConfig.language || 'zh-CN'),
  dateFormat: String(siteConfig.date_format || 'YYYY-MM-DD'),
  timeFormat: String(siteConfig.time_format || 'HH:mm:ss'),
  perPage: Number(siteConfig.per_page) || 10,
  paginationDir: String(siteConfig.pagination_dir || 'page'),
  archiveDir: String(siteConfig.archive_dir || 'archives').replace(/\/+$/, ''),
  tagDir: String(siteConfig.tag_dir || 'tags').replace(/\/+$/, ''),
  categoryDir: String(siteConfig.category_dir || 'categories').replace(/\/+$/, ''),
};

/** 从语言包按点分路径取文案 */
export function t(key: string): string {
  let cur: any = langData;
  for (const part of key.split('.')) {
    if (cur == null) return key;
    cur = cur[part];
  }
  return typeof cur === 'string' ? cur : key;
}

export function urlFor(p: string): string {
  if (!p) return '/';
  if (/^(https?:|mailto:|javascript:|#)/.test(p)) return p;
  const root = site.root.endsWith('/') ? site.root : `${site.root}/`;
  let out = p.startsWith('/') ? p : `/${p}`;
  if (root !== '/') out = root.replace(/\/$/, '') + out;
  // 与 hexo-util url_for 一致：合并重复斜杠（保留协议部分）
  return out.replace(/([^:])\/{2,}/g, '$1/');
}

/** 解析主题菜单（menu: 名称: /path || 图标） */
export function menuItems(): Array<{ label: string; path: string; icon: string }> {
  const menu = themeConfig.menu || {};
  return Object.entries(menu).map(([label, raw]) => {
    const [rawPath, rawIcon = ''] = String(raw).split('||');
    return {
      label: String(label),
      path: urlFor(rawPath.trim()),
      icon: rawIcon.trim(),
    };
  });
}

/** 解析主题社交链接（social: 图标: url || 标题） */
export function socialItems(): Array<{ icon: string; url: string; title: string }> {
  const social = themeConfig.social || {};
  return Object.entries(social).map(([icon, raw]) => {
    const str = String(raw);
    const idx = str.indexOf('||');
    const url = idx >= 0 ? str.slice(0, idx).trim() : str.trim();
    const title = idx >= 0 ? str.slice(idx + 2).trim() : '';
    return { icon, url: urlFor(url), title };
  });
}

/** 中文月份（moment zh-cn 的 MMMM） */
export const ZH_MONTHS = [
  '一月',
  '二月',
  '三月',
  '四月',
  '五月',
  '六月',
  '七月',
  '八月',
  '九月',
  '十月',
  '十一月',
  '十二月',
];
