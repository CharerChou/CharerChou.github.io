import { createRequire } from 'node:module';
import { site, siteConfig, themeConfig, t, urlFor } from './config';
import { dateXml, formatDate, fullDate } from './date';
import { ogDescription } from './posts';

const require = createRequire(import.meta.url);
const { escapeHTML, encodeURL } = require('hexo-util');

function metaTag(name: string, content: string, escape = true): string {
  if (escape && typeof content === 'string') content = escapeHTML(content);
  if (content) return `<meta name="${name}" content="${content}">\n`;
  return `<meta name="${name}">\n`;
}

function ogTag(name: string, content: string, escape = true): string {
  if (escape && typeof content === 'string') content = escapeHTML(content);
  if (content) return `<meta property="${name}" content="${content}">\n`;
  return `<meta property="${name}">\n`;
}

export interface SeoOptions {
  isPost: boolean;
  isHome: boolean;
  /** page.title（页面自身标题，取决于页面类型） */
  pageTitle?: string;
  /** 覆盖 og:title（标签页 og:title 取 config.title 而非 "标签: xxx"） */
  ogTitle?: string;
  /** 编码后的页面路径（以 / 开头、结尾，如 /archives/2024/01/） */
  path: string;
  content?: string;
  cover?: string | false;
  date?: Date;
  updated?: Date;
  tags?: string[];
}

export interface SeoResult {
  fullTitle: string;
  metaKeywords: string;
  metaDescription: string;
  /** 从 <meta name="description"> 到 twitter:image 的完整 OG/描述标签 */
  ogHtml: string;
  canonical: string;
  ogUrl: string;
  ogImage: string;
}

export function buildSeo(opts: SeoOptions): SeoResult {
  const configTitle = site.title;
  const subtitlePart = site.subtitle ? ` - ${site.subtitle}` : '';
  const pageTitle = opts.pageTitle || '';
  const tabTitle = opts.isHome || !pageTitle ? configTitle + subtitlePart : `${pageTitle} | ${configTitle}`;

  // keywords
  let pageKeywords: string;
  if (opts.tags && opts.tags.length) {
    pageKeywords = opts.tags.join(',');
  } else {
    const kw: any = siteConfig.keywords;
    pageKeywords = Array.isArray(kw) ? kw.join(',') : kw ? String(kw) : '';
  }

  const descriptionSrc =
    (opts.content && opts.content.length ? opts.content : '') || site.description || '';
  const description = descriptionSrc ? ogDescription(descriptionSrc) : '';
  const ogTitle = opts.ogTitle ?? (pageTitle || configTitle);
  const type = opts.isPost ? 'article' : 'website';

  const canonicalPath = opts.path;
  const canonical = `${site.url}${canonicalPath}`;
  const ogUrl = `${site.url}${canonicalPath === '/' ? '/index.html' : `${canonicalPath}index.html`}`;

  const imagePath =
    (opts.cover ? String(opts.cover) : '') || String(themeConfig?.avatar?.img || '/images/universe-astronaut.jpg');
  let ogImage: string;
  try {
    ogImage = new URL(imagePath, ogUrl).toString();
  } catch {
    ogImage = imagePath;
  }

  let out = '';
  if (description) out += metaTag('description', description);
  out += ogTag('og:type', type);
  out += ogTag('og:title', ogTitle);
  out += ogTag('og:url', encodeURL(ogUrl), false);
  out += ogTag('og:site_name', configTitle);
  if (description) out += ogTag('og:description', description, false);
  out += ogTag('og:locale', 'zh_CN', false);
  out += ogTag('og:image', ogImage, false);
  if (opts.date) out += ogTag('article:published_time', dateXml(opts.date), false);
  if (opts.updated) out += ogTag('article:modified_time', dateXml(opts.updated), false);
  out += ogTag('article:author', site.author);
  if (opts.tags && opts.tags.length) {
    for (const tag of opts.tags) out += ogTag('article:tag', tag);
  }
  out += metaTag('twitter:card', 'summary');
  out += metaTag('twitter:image', ogImage, false);

  return {
    fullTitle: tabTitle,
    metaKeywords: pageKeywords,
    metaDescription: description,
    ogHtml: out,
    canonical,
    ogUrl,
    ogImage,
  };
}

/** 主题语言包中需要暴露给客户端的日期后缀等（对应 GLOBAL_CONFIG） */
export const globalConfigScript = `const GLOBAL_CONFIG = { 
  root: '${site.root}',
  algolia: undefined,
  localSearch: ${JSON.stringify({
    path: `/${siteConfig.search?.path || 'search.xml'}`,
    preload: Boolean(themeConfig.local_search?.preload),
    languages: {
      hits_empty: t('search.local_search.hits_empty'),
    },
  })},
  translate: undefined,
  noticeOutdate: undefined,
  highlight: ${JSON.stringify({
    plugin: 'highlighjs',
    highlightCopy: Boolean(themeConfig.highlight_copy),
    highlightLang: Boolean(themeConfig.highlight_lang),
    highlightHeightLimit: themeConfig.highlight_height_limit,
  })},
  copy: {
    success: '${t('copy.success')}',
    error: '${t('copy.error')}',
    noSupport: '${t('copy.noSupport')}'
  },
  relativeDate: {
    homepage: ${themeConfig.post_meta?.page?.date_format === 'relative'},
    post: ${themeConfig.post_meta?.post?.date_format === 'relative'}
  },
  runtime: '${themeConfig.runtimeshow?.enable ? t('aside.card_webinfo.runtime.unit') : ''}',
  date_suffix: {
    just: '${t('date_suffix.just')}',
    min: '${t('date_suffix.min')}',
    hour: '${t('date_suffix.hour')}',
    day: '${t('date_suffix.day')}',
    month: '${t('date_suffix.month')}'
  },
  copyright: undefined,
  lightbox: '${themeConfig.medium_zoom ? 'mediumZoom' : themeConfig.fancybox ? 'fancybox' : 'null'}',
  Snackbar: undefined,
  source: {
    justifiedGallery: {
      js: '/pluginsSrc/flickr-justified-gallery/dist/fjGallery.min.js',
      css: '/pluginsSrc/flickr-justified-gallery/dist/fjGallery.css'
    }
  },
  isPhotoFigcaption: ${Boolean(themeConfig.photofigcaption)},
  islazyload: ${Boolean(themeConfig.lazyload?.enable)},
  isAnchor: ${Boolean(themeConfig.anchor)}
}`;

/** 对应 includes/head/config_site.pug 的 GLOBAL_CONFIG_SITE */
export function globalConfigSite(
  label: string,
  opts: { isPost: boolean; isHome: boolean; isToc: boolean; updated: Date },
): string {
  const titleVal = label.replace(/'/g, "\\'");
  const isHighlightShrink = themeConfig.highlight_shrink === 'none' ? 'undefined' : JSON.stringify(Boolean(themeConfig.highlight_shrink));
  return `var GLOBAL_CONFIG_SITE = {
  title: '${titleVal}',
  isPost: ${opts.isPost},
  isHome: ${opts.isHome},
  isHighlightShrink: ${isHighlightShrink},
  isToc: ${opts.isToc},
  postUpdate: '${fullDate(opts.updated)}'
}`;
}

// 供模板使用的日期格式化 re-export
export function fmtDate(d: Date | null | undefined, format?: string): string {
  return formatDate(d, format || site.dateFormat);
}

export function fmtFullDate(d: Date | null | undefined): string {
  return fullDate(d);
}

export { dateXml, urlFor };
