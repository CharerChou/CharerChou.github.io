import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { renderMarkdown, renderToc } from './markdown';
import { parseDateValue, yearOf, monthOf, dayOf } from './date';
import { siteConfig, themeConfig, site, t, urlFor } from './config';
import { stripHTML, escapeHTML, slugize } from './vendor/hexo-util/index.js';

const require = createRequire(import.meta.url);
const yaml = require('js-yaml');

// 与 hexo-front-matter@3 的 split() 对旧式 front matter 的行为一致（--- 开头）
const rFrontMatter = /^(-{3,}|;{3,})\n([\s\S]+?)\n\1\n?([\s\S]*)/;
function split(str: string): { data?: string; content: string } {
  const match = str.match(rFrontMatter);
  if (match) return { data: match[2], content: match[3] || '' };
  return { content: str };
}

const root = process.cwd();
const POSTS_DIR = path.join(root, 'source/_posts');

export interface Post {
  slug: string;
  title: string;
  date: Date;
  updated: Date;
  tags: string[];
  cover: string | false;
  randomcover: string;
  sticky: number;
  /** 编码后的链接路径，如 /2026/11/05/%E8%B4%B5%E7%A0%94record/ */
  path: string;
  /** 未编码的目录路径（用于生成静态路由），如 2026/11/05/贵研record */
  route: string;
  sourcePath: string;
  content: string;
  toc: string;
}

export interface SourcePage {
  path: string;
  title?: string;
  type?: string;
  layout?: string;
  date: Date;
  updated: Date;
  cover: string | false;
  content: string;
}

export interface ListPage<T = Post> {
  base: string;
  current: number;
  total: number;
  posts: T[];
  prev: number;
  next: number;
  /** 编码后的页面链接（不含 index.html） */
  link: string;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export function randomCover(): string {
  const list = themeConfig?.cover?.default_cover;
  if (Array.isArray(list) && list.length) return String(list[0]);
  if (typeof list === 'string') return list;
  return String(themeConfig?.default_top_img || '/images/zjhimgbedbackground.jpg');
}

function readSource(file: string): { data: any; content: string } {
  const raw = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const splitted = split(raw);
  let data: any = {};
  if (splitted.data) {
    data = (yaml.load(splitted.data) as any) || {};
  }
  return { data, content: splitted.content || '' };
}

function normalizeTags(value: any): string[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((v) => String(v)).filter(Boolean);
  return [String(value)];
}

function coverOf(data: any): { cover: string | false; randomcover: string } {
  const randomcover = randomCover();
  if (data.cover === false) return { cover: false, randomcover };
  const cover = data.cover ? String(data.cover) : randomcover;
  return { cover, randomcover };
}

export function loadPosts(): Post[] {
  const files = fs
    .readdirSync(POSTS_DIR)
    .filter((f) => f.endsWith('.md'))
    .map((f) => path.join(POSTS_DIR, f));
  const posts: Post[] = files.map((file) => {
    const stat = fs.statSync(file);
    const { data, content: rawContent } = readSource(file);
    const slug = path.basename(file, '.md');
    const date = parseDateValue(data.date) || stat.mtime;
    const updated = data.updated ? parseDateValue(data.updated) || stat.mtime : stat.mtime;
    const { cover, randomcover } = coverOf(data);
    const tags = normalizeTags(data.tags);
    const { y, m, d } = { y: yearOf(date), m: monthOf(date), d: dayOf(date) };
    const route = `${y}/${pad2(m)}/${pad2(d)}/${slug}`;
    const encodedPath = `/${y}/${pad2(m)}/${pad2(d)}/${encodeURIComponent(slug)}/`;
    const content = renderMarkdown(rawContent, `${y}/${pad2(m)}/${pad2(d)}/${encodeURIComponent(slug)}`);
    return {
      slug,
      title: data.title ? String(data.title) : '',
      date,
      updated,
      tags,
      cover,
      randomcover,
      sticky: Number(data.sticky) || 0,
      path: encodedPath,
      route,
      sourcePath: `source/_posts/${path.basename(file)}`,
      content,
      toc: renderToc(content, true),
    };
  });
  return posts;
}

function loadSourcePage(rel: string, fallbackPath: string, extra?: Partial<SourcePage>): SourcePage {
  const file = path.join(root, 'source', rel);
  const stat = fs.statSync(file);
  const { data, content: rawContent } = readSource(file);
  const { cover } = coverOf(data);
  const date = parseDateValue(data.date) || stat.mtime;
  const updated = stat.mtime;
  return {
    path: fallbackPath,
    title: data.title ? String(data.title) : undefined,
    type: data.type ? String(data.type) : undefined,
    layout: data.layout ? String(data.layout) : undefined,
    date,
    updated,
    cover,
    content: rawContent ? renderMarkdown(rawContent) : '',
    ...extra,
  };
}

// ---------------------------------------------------------------------------
// 数据（构建期一次性加载）
// ---------------------------------------------------------------------------

export const posts: Post[] = loadPosts();

/** 按日期降序（Hexo sort('-date')） */
export const postsByDateDesc: Post[] = [...posts].sort((a, b) => b.date.getTime() - a.date.getTime());

/** 首页顺序：先按 sticky 降序，再按日期降序（hexo-generator-index） */
export const homePosts: Post[] = [...postsByDateDesc].sort((a, b) => (b.sticky || 0) - (a.sticky || 0));

export const tags: string[] = Array.from(new Set(posts.flatMap((p) => p.tags))).sort((a, b) =>
  a < b ? -1 : a > b ? 1 : 0,
);

/** 标签首次出现顺序（依赖文章文件读取顺序；Hexo 标签库插入顺序的近似，用于标签云排序） */
export const tagFirstSeenOrder: string[] = (() => {
  const seen: string[] = [];
  const files = fs
    .readdirSync(POSTS_DIR)
    .filter((f) => f.endsWith('.md'))
    .sort();
  for (const f of files) {
    const { data } = readSource(path.join(POSTS_DIR, f));
    for (const tag of normalizeTags(data.tags)) {
      if (!seen.includes(tag)) seen.push(tag);
    }
  }
  return seen;
})();

/** Hexo 标签路径：name -> slugize（空格转 -，中文保留），URL 上再做编码 */
export function tagSlug(name: string): string {
  return slugize(name);
}

export function tagPath(name: string): string {
  return `/${site.tagDir}/${encodeURIComponent(tagSlug(name))}/`;
}

export const tagPosts: Record<string, Post[]> = Object.fromEntries(
  tags.map((name) => [name, postsByDateDesc.filter((p) => p.tags.includes(name))]),
);

export const tagPostCount: Record<string, number> = Object.fromEntries(tags.map((t) => [t, tagPosts[t].length]));

// 源页面（与 Hexo source 下 md 页面一致）
export const pageMeta = {
  tagsIndex: loadSourcePage('tags/index.md', '/tags/', { title: '标签', type: 'tags' }),
  categoriesIndex: loadSourcePage('categories/index.md', '/categories/', { title: '分类', type: 'categories' }),
  search: loadSourcePage('search/index.md', '/search/', { title: undefined, layout: 'search' }),
};

// ---------------------------------------------------------------------------
// 分页
// ---------------------------------------------------------------------------

export function paginate<T>(base: string, list: T[], perPage = site.perPage): ListPage<T>[] {
  const total = perPage ? Math.ceil(list.length / perPage) : 1;
  const pages: ListPage<T>[] = [];
  for (let i = 1; i <= total; i++) {
    const link = i === 1 ? base : `${base}${site.paginationDir}/${i}/`;
    pages.push({
      base,
      current: i,
      total,
      posts: list.slice(perPage * (i - 1), perPage * i),
      prev: i > 1 ? i - 1 : 0,
      next: i < total ? i + 1 : 0,
      link,
    });
  }
  return pages;
}

export const homePages = paginate('', homePosts);
export const archiveIndexPages = paginate(`/${site.archiveDir}/`, postsByDateDesc);

export interface ArchivePage extends ListPage {
  archiveKind: 'index' | 'year' | 'month';
  year?: number;
  month?: number;
  /** 用于静态路由的未编码分段 */
  routeParam: string[];
  title: string;
}

export const archivePages: ArchivePage[] = [];

function addArchivePages(
  base: string,
  list: Post[],
  routePrefix: string,
  kind: ArchivePage['archiveKind'],
  year?: number,
  month?: number,
) {
  const pgs = paginate(base, list);
  for (const pg of pgs) {
    // base 已带末尾斜杠；分页页把 page/N 拼进去
    const rawBase = base.replace(/^\//, '').replace(/\/$/, '');
    const routeParam =
      pg.current === 1
        ? rawBase
          ? rawBase.split('/')
          : []
        : [...(rawBase ? rawBase.split('/') : []), site.paginationDir, String(pg.current)];
    let pageTitle: string;
    if (kind === 'month') {
      pageTitle = `${['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'][(month || 1) - 1]} ${year}`;
    } else if (kind === 'year') {
      pageTitle = String(year);
    } else {
      pageTitle = '时间轴';
    }
    archivePages.push({ ...pg, archiveKind: kind, year, month, routeParam, title: pageTitle });
  }
}

addArchivePages(`/${site.archiveDir}/`, postsByDateDesc, '', 'index');
{
  const byYear = new Map<number, Post[]>();
  for (const p of postsByDateDesc) {
    const y = yearOf(p.date);
    if (!byYear.has(y)) byYear.set(y, []);
    byYear.get(y)!.push(p);
  }
  const years = Array.from(byYear.keys());
  for (const y of years) {
    const list = byYear.get(y)!;
    addArchivePages(`/${site.archiveDir}/${y}/`, list, '', 'year', y);
    for (let m = 1; m <= 12; m++) {
      const monthList = list.filter((p) => monthOf(p.date) === m);
      if (!monthList.length) continue;
      addArchivePages(`/${site.archiveDir}/${y}/${pad2(m)}/`, monthList, '', 'month', y, m);
    }
  }
}

export const tagPages: Record<string, ListPage[]> = Object.fromEntries(
  tags.map((name) => [name, paginate(tagPath(name), tagPosts[name])]),
);

export function archiveCountFor(page: { archiveKind: string; year?: number; month?: number }): number {
  if (page.archiveKind === 'index' || !page.year) return posts.length;
  const yearPosts = posts.filter((p) => yearOf(p.date) === page.year);
  if (page.archiveKind === 'month' && page.month) {
    return yearPosts.filter((p) => monthOf(p.date) === page.month).length;
  }
  return yearPosts.length;
}

// ---------------------------------------------------------------------------
// 相关文章（相关推荐，对应 themes/butterfly/scripts/helpers/related_post.js）
// ---------------------------------------------------------------------------

export function relatedPosts(current: Post): Array<{ title: string; path: string; cover: string; date: Date; updated: Date }> {
  const cfg = themeConfig.related_post || {};
  if (cfg.enable === false) return [];
  const limit = cfg.limit || 6;
  const dateType = cfg.date_type || 'created';
  if (!current.tags.length) return [];
  const found = new Map<string, { title: string; path: string; cover: string; randomcover: string; weight: number; updated: Date; created: Date }>();
  for (const tag of current.tags) {
    for (const post of postsByDateDesc) {
      if (!post.tags.includes(tag)) continue;
      const existing = found.get(post.path);
      if (existing) {
        existing.weight += 1;
      } else if (post.path !== current.path) {
        found.set(post.path, {
          title: post.title,
          path: post.path,
          cover: post.cover === false ? post.randomcover : post.cover,
          randomcover: post.randomcover,
          weight: 1,
          updated: post.updated,
          created: post.date,
        });
      }
    }
  }
  const list = Array.from(found.values()).sort((a, b) => b.weight - a.weight).slice(0, limit);
  return list.map((p) => ({
    title: p.title,
    path: p.path,
    cover: p.cover,
    date: dateType === 'created' ? p.created : p.updated,
    updated: p.updated,
  }));
}

// ---------------------------------------------------------------------------
// 工具
// ---------------------------------------------------------------------------

/** open_graph 用的描述（对应 hexo open_graph helper）：去掉 HTML 后截前 200 字符并转义 */
export function ogDescription(content: string | undefined): string {
  if (!content) return '';
  return escapeHTML(stripHTML(content).substring(0, 200).trim()).replace(/\n/g, ' ');
}

export function pagePathOfPost(post: Post): string {
  return post.path;
}

export { urlFor, t, site, siteConfig, themeConfig };
