'use strict';

/**
 * 给图床（缤纷云 S4 / CoreIX）图片自动加上实时压缩参数，减少博客下行流量。
 *
 * S4 自带 CoreIX 媒体处理：在图片 URL 后加 ?w=宽&q=质量&fmt=格式 即可实时返回压缩后的图片，
 * 不会修改原图。实测原图平均 2MB+，加参数后通常只有 100~200KB。
 *
 * 只处理 charerchou-imgbed 这个图床域名的图片，其它外链不动。
 */

const IMG_HOST = 'charerchou-imgbed.s3.bitiful.net';

// 正文图片：宽度限制 1400px、质量 82%、输出 webp（手机拍的大图通常能从 MB 级降到百 KB 级）
const IMG_PARAMS = 'w=1280&q=80&fmt=webp';

const pattern = new RegExp(`(https://${IMG_HOST.replace(/\./g, '\\.')}/[^"'\\s)]+?)(?=["'\\s)])`, 'g');

const RASTER_RE = /\.(jpe?g|png|webp)$/i;

// 只处理常见位图：GIF/SVG/HEIC/AVIF 等加上 fmt=webp 可能会坏图或掉帧，保持原样
const isRasterImage = (url) => {
  const path = url.split('?')[0];

  return RASTER_RE.test(path);
};

const rewrite = (html) => html.replace(pattern, (match) => {
  if (!isRasterImage(match)) return match;
  // 已经有处理参数（?w= / &w= / Style 后缀 !）就不再重复加
  if (/[?&]w=/.test(match) || match.includes('!')) return match;

  return `${match}${match.includes('?') ? '&' : '?'}${IMG_PARAMS}`;
});

hexo.extend.filter.register('after_render:html', (str) => rewrite(str));
