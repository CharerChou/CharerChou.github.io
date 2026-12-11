/* 后台编辑器的 Service Worker：
 * 拦截发往图床（缤纷云 S4）的图片请求，实时加上 CoreIX 压缩参数，
 * 避免编辑器/媒体库/预览一次性下载几百 MB 的原图（这正是图床流量费的主要来源）。
 * 只改写图片请求，不影响上传、接口等其它请求。
 */

const IMG_HOST = 'charerchou-imgbed.s3.bitiful.net';
const THUMB_PARAMS = 'w=480&q=55&fmt=webp';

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
  // 已经有处理参数（?w= / &w= / 或 Style 后缀 !）就直接放行
  if (/[?&]w=/.test(url.search) || url.pathname.includes('!')) return;

  url.search += `${url.search ? '&' : '?'}${THUMB_PARAMS}`;
  event.respondWith(fetch(new Request(url.toString(), request), { credentials: 'omit' }));
});
