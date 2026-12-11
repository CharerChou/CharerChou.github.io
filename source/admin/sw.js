/* 后台编辑器的 Service Worker：
 * 拦截发往图床（缤纷云 S4）的图片请求，实时加上 CoreIX 压缩参数，
 * 避免编辑器/媒体库/预览一次性下载几百 MB 的原图（这正是图床流量费的主要来源）。
 *
 * 只改写常见位图（jpg/jpeg/png/webp）的 GET 图片请求，其它请求一律放行。
 * 压缩失败（CoreIX 404/转换失败等）时依次尝试"只限宽"、"原图"，保证缩略图能显示。
 */

const IMG_HOST = 'charerchou-imgbed.s3.bitiful.net';
const THUMB_PARAMS = 'w=480&q=55&fmt=webp';
const WIDTH_ONLY = 'w=480';
const RASTER_RE = /\.(jpe?g|png|webp)$/i;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(Promise.resolve());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

const withParams = (url, params) => {
  const next = new URL(url.toString());
  next.search += `${next.search ? '&' : '?'}${params}`;

  return next.toString();
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return;
  }
  if (url.hostname !== IMG_HOST) return;
  if (!RASTER_RE.test(url.pathname)) return;
  if (/[?&]w=/.test(url.search) || url.pathname.includes('!')) return;

  event.respondWith((async () => {
    const attempts = [withParams(url, THUMB_PARAMS), withParams(url, WIDTH_ONLY)];
    for (const target of attempts) {
      try {
        const response = await fetch(target, {
          mode: 'cors',
          credentials: 'omit',
          referrer: request.referrer,
          referrerPolicy: request.referrerPolicy,
          // 不用 force-cache：避免把 CDN 偶尔返回的 404 缓存下来导致缩略图长期加载失败
          cache: 'no-cache',
        });
        if (response.ok) return response;
      } catch (e) { /* 继续尝试下一个地址 */ }
    }

    // 最后退回原图（此时会走正常的防盗链 Referer）
    return fetch(request);
  })());
});
