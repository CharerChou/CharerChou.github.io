import { createRequire } from 'node:module';
import { siteConfig } from './config';
import { slugize, stripHTML, escapeHTML, encodeURL, tocObj, highlight } from './vendor/hexo-util/index.js';

const require = createRequire(import.meta.url);
const { marked, Renderer: MarkedRenderer, Tokenizer: MarkedTokenizer } = require('marked');

// ---------------------------------------------------------------------------
// 1. 代码块高亮（对应 Hexo 的 before_post_render: backtick_code_block）
// ---------------------------------------------------------------------------

const rBacktick =
  /^((?:[^\S\r\n]*>){0,3}[^\S\r\n]*)(`{3,}|~{3,})[^\S\r\n]*((?:.*?[^`\s])?)[^\S\r\n]*\n((?:[\s\S]*?\n)?)(?:(?:[^\S\r\n]*>){0,3}[^\S\r\n]*)\2[^\S\r\n]?(\n+|$)/gm;
const rAllOptions = /([^\s]+)\s+(.+?)\s+(https?:\/\/\S+|\/\S+)\s*(.+)?/;
const rLangCaption = /([^\s]+)\s*(.+)?/;

const escapeSwigTag = (str: string) => str.replace(/{/g, '&#123;').replace(/}/g, '&#125;');

function backtickCodeBlock(content: string): string {
  const hljsCfg = siteConfig.highlight || {};
  const prismCfg = siteConfig.prismjs || {};
  if ((!content.includes('```') && !content.includes('~~~')) || (!hljsCfg.enable && !prismCfg.enable)) {
    return content;
  }
  return content.replace(
    rBacktick,
    ($0: string, start: string, $2: string, _args: string, _content: string, end: string) => {
      let content = _content.replace(/\n$/, '');
      const args = _args.split('=').shift();
      let lang: string | undefined;
      let caption: string | undefined;
      if (args) {
        const match = rAllOptions.exec(args) || rLangCaption.exec(args);
        if (match) {
          lang = match[1];
          if (match[2]) {
            caption = `<span>${match[2]}</span>`;
            if (match[3]) caption += `<a href="${match[3]}">${match[4] ? match[4] : 'link'}</a>`;
          }
        }
      }
      if (start.includes('>')) {
        const depth = start.split('>').length - 1;
        const regexp = new RegExp(`^([^\\S\\r\\n]*>){0,${depth}}([^\\S\\r\\n]|$)`, 'mg');
        content = content.replace(regexp, '');
      }
      const options: any = {
        hljs: hljsCfg.hljs,
        autoDetect: hljsCfg.auto_detect,
        gutter: hljsCfg.line_number,
        tab: hljsCfg.tab_replace,
        wrap: hljsCfg.wrap,
        lang,
        languageAttr: hljsCfg.language_attr,
        caption,
      };
      if (Array.isArray(hljsCfg.exclude_languages) && hljsCfg.exclude_languages.includes(options.lang)) {
        options.wrap = false;
        options.gutter = false;
        options.autoDetect = false;
      }
      content = highlight(content, options);
      return `${start}<hexoPostRenderCodeBlock>${escapeSwigTag(content)}</hexoPostRenderCodeBlock>${end}`;
    },
  );
}

// ---------------------------------------------------------------------------
// 2. Markdown 渲染器（对应 hexo-renderer-marked 5.0.0，marked 4.3.0）
// ---------------------------------------------------------------------------

const rDlSyntax = /(?:^|\s)(\S.+)<br>:\s+(\S.+)/;
const rATag = /<a(?:\s+?|\s+?[^<>]+\s+?)?href=["'](?:#)([^<>"']+)["'][^<>]*>/i;

function anchorId(str: string, transformOption: number): string {
  return slugize(str.trim(), { transform: transformOption });
}

const smartypants = (str: string, quotes?: any) => {
  const [openDbl, closeDbl, openSgl, closeSgl] =
    typeof quotes === 'string' && quotes.length === 4
      ? quotes
      : ['\u201c', '\u201d', '\u2018', '\u2019'];
  return str
    .replace(/---/g, '\u2014')
    .replace(/--/g, '\u2013')
    .replace(/(^|[-\u2014/([{"\s])'/g, '$1' + openSgl)
    .replace(/'/g, closeSgl)
    .replace(/(^|[-\u2014/([{\u2018\s])"/g, '$1' + openDbl)
    .replace(/"/g, closeDbl)
    .replace(/\.{3}/g, '\u2026');
};

class HexoMarkedRenderer extends MarkedRenderer {
  private _headingId: Record<string, number> = {};

  heading(text: string, level: number) {
    const { anchorAlias, headerIds, modifyAnchors } = this.options as any;
    const { _headingId } = this;
    if (!headerIds) return `<h${level}>${text}</h${level}>`;
    const transformOption = modifyAnchors;
    let id = anchorId(stripHTML(text), transformOption);
    const anchorAliasOpt = anchorAlias && text.startsWith('<a href="#');
    if (anchorAliasOpt) {
      const customAnchor = text.match(rATag)[1];
      id = anchorId(stripHTML(customAnchor), transformOption);
    }
    if (_headingId[id]) {
      id += `-${_headingId[id]++}`;
    } else {
      _headingId[id] = 1;
    }
    if (anchorAliasOpt) {
      text = text.replace(rATag, (str: string, alias: string) => str.replace(alias, id));
    }
    return `<h${level} id="${id}"><a href="#${id}" class="headerlink" title="${stripHTML(text)}"></a>${text}</h${level}>`;
  }

  link(href: string, title: string | null, text: string) {
    const { sanitizeUrl } = this.options as any;
    const urlCfg = siteConfig.url;
    if (sanitizeUrl) {
      if (href.startsWith('javascript:') || href.startsWith('vbscript:') || href.startsWith('data:')) {
        href = '';
      }
    }
    let out = '<a href="';
    try {
      out += encodeURL(href);
    } catch {
      out += href;
    }
    out += '"';
    if (title) out += ` title="${title}"`;
    out += `>${text}</a>`;
    return out;
  }

  paragraph(text: string) {
    const { descriptionLists = true } = this.options as any;
    if (descriptionLists) {
      if (rDlSyntax.test(text)) {
        return text.replace(rDlSyntax, '<dl><dt>$1</dt><dd>$2</dd></dl>');
      }
    }
    return `<p>${text}</p>\n`;
  }

  image(href: string, title: string | null, text: string) {
    const { relative_link } = siteConfig;
    const { lazyload, prependRoot } = this.options as any;
    if (!/^(#|\/\/|http(s)?:)/.test(href) && !relative_link && prependRoot) {
      // 站点 root 为 '/'：url_for 等价于补前导斜杠
      if (!href.startsWith('/') && !href.startsWith('\\')) href = `/${href}`;
    }
    let out = `<img src="${encodeURL(href)}"`;
    if (text) out += ` alt="${text}"`;
    if (title) out += ` title="${title}"`;
    if (lazyload) out += ' loading="lazy"';
    out += '>';
    return out;
  }
}

class HexoTokenizer extends MarkedTokenizer {
  url(src: string, mangle: boolean) {
    const { autolink } = this.options as any;
    if (!autolink) return undefined;
    return super.url(src, mangle);
  }

  inlineText(src: string) {
    const { options, rules } = this as any;
    const { quotes, smartypants: isSmarty } = options;
    const cap = rules.inline.text.exec(src);
    if (cap) {
      let text: string;
      if (this.lexer.state.inRawBlock || this.rules.inline.url.exec(src)) {
        text = cap[0];
      } else {
        text = escapeHTML(isSmarty ? smartypants(cap[0], quotes) : cap[0]);
      }
      return { type: 'text', raw: cap[0], text };
    }
    return undefined;
  }
}

const markedOptions: any = {
  gfm: true,
  pedantic: false,
  breaks: true,
  smartLists: true,
  smartypants: true,
  modifyAnchors: 0,
  autolink: true,
  mangle: true,
  sanitizeUrl: false,
  dompurify: false,
  headerIds: true,
  anchorAlias: false,
  lazyload: false,
  prependRoot: true,
  postAsset: false,
  external_link: { enable: false, exclude: [], nofollow: false },
  descriptionLists: true,
};

marked.setOptions({ langPrefix: '' });

// ---------------------------------------------------------------------------
// 3. after_post_render 过滤器：图片说明 + 误入标题的图片还原
// ---------------------------------------------------------------------------

export function applyImageCaptionFilters(html: string): string {
  if (!html || !html.includes('<img')) return html;

  const figureRanges: Array<[number, number]> = [];
  const figureRe = /<figure\b[^>]*>[\s\S]*?<\/figure>/gi;
  let figureMatch: RegExpExecArray | null;
  while ((figureMatch = figureRe.exec(html)) !== null) {
    figureRanges.push([figureMatch.index, figureMatch.index + figureMatch[0].length]);
  }
  const insideFigure = (index: number) => figureRanges.some(([start, end]) => index > start && index < end);

  let out = html.replace(/<img\b[^>]*>/gi, (tag: string, offset: number) => {
    if (insideFigure(offset)) return tag;
    if (/data-no-caption/i.test(tag)) return tag;
    if (/\bavatar\b|\bemoji\b|\bicon\b/i.test(tag)) return tag;
    const srcMatch = tag.match(/\bsrc\s*=\s*"([^"]*)"/i) || tag.match(/\bsrc\s*=\s*'([^']*)'/i);
    if (!srcMatch) return tag;
    const altMatch = tag.match(/\balt\s*=\s*"([^"]*)"/i) || tag.match(/\balt\s*=\s*'([^']*)'/i);
    let label = altMatch ? altMatch[1].trim() : '';
    if (!label) {
      let name = (srcMatch[1].split('?')[0].split('/').pop() || '').trim();
      try {
        name = decodeURIComponent(name);
      } catch {
        // ignore
      }
      label = name.replace(/\.[a-z0-9]{1,6}$/i, '');
    }
    if (!label) return tag;
    return `<span class="img-caption-wrap">${tag}<span class="img-caption">${label}</span></span>`;
  });

  // 图片被误写进标题时还原成普通段落
  out = out.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g, (match, _level, inner) => {
    if (!/<img\b/i.test(inner)) return match;
    const textOnly = inner
      .replace(/<span class="img-caption">[\s\S]*?<\/span>/g, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .trim();
    return textOnly ? match : `<p>${inner}</p>`;
  });

  return out;
}

// ---------------------------------------------------------------------------
// 4. 渲染入口
// ---------------------------------------------------------------------------

/** 对应 hexo-asset-image 插件：把正文里非外链图片改写到文章资源目录（postDir 为已编码的 yyyy/mm/dd/slug） */
function rewritePostAssets(html: string, postDir: string): string {
  if (!postDir || !html.includes('<img')) return html;
  return html.replace(/<img\b[^>]*>/gi, (tag: string) => {
    const m = tag.match(/\bsrc\s*=\s*"([^"]*)"/i) || tag.match(/\bsrc\s*=\s*'([^']*)'/i);
    if (!m) return tag;
    const src = m[1].replace(/\\/g, '/');
    if (/^(https?:|\/\/)/.test(src) || /^\s+\//.test(src) || /^\s*\/uploads/.test(src) || /images\//.test(src)) return tag;
    const arr = src.split('/').filter((e) => e !== '' && e !== '.');
    if (arr.length > 1) arr.shift();
    if (!arr.length) return tag;
    const newSrc = `/${postDir}/${arr.join('/')}`;
    return tag.replace(m[0], `src="${newSrc}"`);
  });
}

/** Markdown 正文 -> Hexo 等价的 HTML（代码高亮 + 文章资源图改写 + 图片说明包装） */
export function renderMarkdown(raw: string, postDir = ''): string {
  const highlighted = backtickCodeBlock(raw);
  const stored: string[] = [];
  const withPlaceholders = highlighted.replace(
    /<hexoPostRenderCodeBlock>([\s\S]+?)<\/hexoPostRenderCodeBlock>/g,
    (_m, content) => `<!--code\uFFFC${stored.push(content) - 1}-->`,
  );

  const renderer = new HexoMarkedRenderer();
  const tokenizer = new HexoTokenizer();
  const html = marked(withPlaceholders, { renderer, tokenizer, ...markedOptions });
  const restored = html.replace(/<!--code\uFFFC(\d+)-->/g, (_m: string, i: string) => stored[Number(i)] ?? '');
  return applyImageCaptionFilters(rewritePostAssets(restored, postDir));
}

// ---------------------------------------------------------------------------
// 5. TOC（对应 Hexo 核心 toc helper + hexo-util tocObj）
// ---------------------------------------------------------------------------

export function renderToc(content: string, listNumber = true): string {
  const options = {
    min_depth: 1,
    max_depth: 6,
    class: 'toc',
    list_number: listNumber,
  };
  const data = tocObj(content, { min_depth: options.min_depth, max_depth: options.max_depth });
  if (!data.length) return '';

  const className = escapeHTML(options.class);
  const itemClassName = escapeHTML(`${options.class}-item`);
  const linkClassName = escapeHTML(`${options.class}-link`);
  const textClassName = escapeHTML(`${options.class}-text`);
  const childClassName = escapeHTML(`${options.class}-child`);
  const numberClassName = escapeHTML(`${options.class}-number`);
  const levelClassName = escapeHTML(`${options.class}-level`);

  let result = `<ol class="${className}">`;
  const lastNumber = [0, 0, 0, 0, 0, 0];
  let firstLevel = 0;
  let lastLevel = 0;
  for (let i = 0; i < data.length; i++) {
    const el = data[i];
    const { level, id, text } = el;
    const href = id ? `#${encodeURL(id)}` : null;
    if (!el.unnumbered) lastNumber[level - 1]++;
    for (let j = level; j <= 5; j++) lastNumber[j] = 0;
    if (firstLevel) {
      for (let j = level; j < lastLevel; j++) result += '</li></ol>';
      if (level > lastLevel) result += `<ol class="${childClassName}">`;
      else result += '</li>';
    } else {
      firstLevel = level;
    }
    result += `<li class="${itemClassName} ${levelClassName}-${level}">`;
    result += href ? `<a class="${linkClassName}" href="${href}">` : `<a class="${linkClassName}">`;
    if (listNumber && !el.unnumbered) {
      result += `<span class="${numberClassName}">`;
      for (let j = firstLevel - 1; j < level; j++) result += `${lastNumber[j]}.`;
      result += '</span> ';
    }
    result += `<span class="${textClassName}">${text}</span></a>`;
    lastLevel = level;
  }
  for (let i = firstLevel - 1; i < lastLevel; i++) result += '</li></ol>';
  return result;
}
