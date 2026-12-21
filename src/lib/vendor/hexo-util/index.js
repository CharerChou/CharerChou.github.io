// 从 hexo-util@2.7.0 提取并转换为 ESM 的最小兼容层（MIT License，见 LICENSE）
// 仅保留博客渲染/SEO 实际用到的函数，避免整包依赖 Hexo 工具链。
export { default as escapeHTML } from './escape_html.js';
export { default as unescapeHTML } from './unescape_html.js';
export { default as stripHTML } from './strip_html.js';
export { default as slugize } from './slugize.js';
export { default as encodeURL } from './encode_url.js';
export { default as tocObj } from './toc_obj.js';
export { default as highlight } from './highlight.js';
export { default as Color } from './color.js';
export { default as isExternalLink } from './is_external_link.js';
