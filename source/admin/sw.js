/* 后台编辑器的 Service Worker：
 * 拦截发往图床（缤纷云 S4）的图片请求，实时加上 CoreIX 压缩参数，
 * 避免编辑器/媒体库/预览一次性下载几百 MB 的原图（这正是图床流量费的主要来源）。
 *
 * 只改写常见位图（jpg/jpeg/png/webp）的 GET 图片请求，其它请求一律放行；
 * 用 CORS 方式取图以便判断状态，压缩失败/超时/404 时自动退回原图，避免缩略图加载不出来。
 */

const IMG_HOST = 'charerchou-imgbed.s3.bitiful.net';
const THUMB_PARAMS = 'w=480&q=55&fmt=webp';
const RASTER_RE = /\.(jpe?g|png|webp)$/i;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(Promise.resolve());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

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

  const optimized = new URL(url.toString());
  optimized.search += `${optimized.search ? '&' : '?'}${THUMB_PARAMS}`;

  event.respondWith((async () => {
    try {
      const response = await fetch(optimized.toString(), {
        mode: 'cors',
        credentials: 'omit',
        referrer: request.referrer,
        referrerPolicy: request.referrerPolicy,
        cache: 'force-cache',
      });
      if (response.ok) return response;
    } catch (e) { /* 压缩失败则退回原图 */ }

    return fetch(request);
  })());
});
