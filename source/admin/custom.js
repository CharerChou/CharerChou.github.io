/* 后台编辑器的"长文定位"工具（本站自加的增强，不属于 Sveltia CMS 本体）
 * - 右侧可拖动的滚动条（显示当前阅读位置百分比）
 * - 右下角：一键到顶 / 一键到底 / 文章大纲（按标题跳转，含"跳到正文"）
 * 若 Sveltia 后续改版导致按钮位置不合适，改这里的样式即可，不影响文章数据。
 */
(() => {
  const BAR_W = 14;
  const state = { scroller: null, syncing: false };

  const style = document.createElement('style');
  style.textContent = `
    .jump-tools { position: fixed; right: 20px; bottom: 92px; z-index: 4000;
      display: flex; flex-direction: column; gap: 8px; font: 13px/1 system-ui, sans-serif;
      touch-action: manipulation; }
    .jump-tools button { width: 40px; height: 40px; border-radius: 50%; border: 0;
      background: rgba(32, 32, 35, .82); color: #fff; font-size: 17px; line-height: 40px;
      padding: 0; cursor: pointer; box-shadow: 0 2px 8px rgba(0,0,0,.28);
      -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
    .jump-tools button:active { transform: scale(.94); }
    .jump-tools button[disabled] { opacity: .35; }
    .jump-bar { position: fixed; right: 0; top: 68px; bottom: 84px; width: ${BAR_W}px;
      z-index: 4000; touch-action: none; display: none; }
    .jump-bar-track { position: absolute; right: 3px; top: 0; bottom: 0; width: 5px;
      border-radius: 3px; background: rgba(128,128,128,.28); }
    .jump-bar-thumb { position: absolute; right: 1px; width: 9px; min-height: 44px;
      border-radius: 5px; background: rgba(90,90,95,.85); box-shadow: 0 1px 4px rgba(0,0,0,.3); }
    .jump-bar-thumb:active { background: rgba(60,60,65,.95); }
    .jump-pct { position: absolute; right: 14px; transform: translateY(-50%);
      padding: 3px 7px; border-radius: 6px; background: rgba(32,32,35,.86); color: #fff;
      font: 11px/1.2 system-ui, sans-serif; white-space: nowrap; pointer-events: none; }
    .jump-sheet { position: fixed; inset: 0; z-index: 4100; display: flex;
      align-items: flex-end; justify-content: center; background: rgba(0,0,0,.42); }
    .jump-sheet-panel { width: 100%; max-width: 560px; max-height: 72vh; background: #fff;
      color: #222; border-radius: 16px 16px 0 0; display: flex; flex-direction: column;
      box-shadow: 0 -4px 24px rgba(0,0,0,.25); font: 15px/1.4 system-ui, sans-serif; }
    .jump-sheet-head { display: flex; align-items: center; justify-content: space-between;
      padding: 14px 16px 8px; border-bottom: 1px solid rgba(0,0,0,.08); }
    .jump-sheet-head b { font-size: 15px; font-weight: 600; }
    .jump-sheet-head button { border: 0; background: transparent; font-size: 20px;
      line-height: 1; padding: 4px 8px; cursor: pointer; color: #555; }
    .jump-sheet-list { overflow: auto; padding: 6px 0 18px; -webkit-overflow-scrolling: touch; }
    .jump-sheet-list button { display: block; width: 100%; text-align: left; border: 0;
      background: transparent; padding: 11px 16px; font: inherit; color: #222; cursor: pointer; }
    .jump-sheet-list button:active { background: rgba(0,0,0,.06); }
    .jump-sheet-list .lv2 { padding-left: 32px; font-size: 14px; color: #333; }
    .jump-sheet-list .lv3 { padding-left: 48px; font-size: 13.5px; color: #444; }
    .jump-sheet-list .lv4 { padding-left: 64px; font-size: 13px; color: #555; }
    .jump-sheet-list .sep { margin: 6px 16px; border-top: 1px solid rgba(0,0,0,.08); }
    .jump-flash { outline: 3px solid #2f6fed !important; outline-offset: 2px;
      border-radius: 6px; transition: outline-color .2s ease; }
    @media (prefers-color-scheme: dark) {
      .jump-sheet-panel { background: #1e1f22; color: #eee; }
      .jump-sheet-list button { color: #eee; }
      .jump-sheet-list .lv2, .jump-sheet-list .lv3, .jump-sheet-list .lv4 { color: #ccc; }
      .jump-sheet-head { border-bottom-color: rgba(255,255,255,.1); }
    }
  `;
  document.head.appendChild(style);

  // ---------- 找滚动容器 ----------
  const isScrollable = (el) => {
    if (!el || el.nodeType !== 1) return false;
    const cs = getComputedStyle(el);
    if (!/(auto|scroll|overlay)/.test(cs.overflowY)) return false;
    return el.scrollHeight - el.clientHeight > 40;
  };

  const isVisible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 120 && r.height > 140 && r.bottom > 0 && r.top < innerHeight
      && r.right > 0 && r.left < innerWidth && el.offsetParent !== null;
  };

  const scrollableAncestor = (el) => {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (isScrollable(n) && isVisible(n)) return n;
    }
    return null;
  };

  const findScroller = () => {
    const active = document.activeElement;
    const fromFocus = active && active !== document.body ? scrollableAncestor(active) : null;
    if (fromFocus) return fromFocus;
    if (isScrollable(document.scrollingElement) && isVisible(document.body)) {
      return document.scrollingElement;
    }
    const all = [...document.querySelectorAll('div,main,section,article,form')]
      .filter((el) => !el.closest('.jump-tools, .jump-sheet, .jump-bar'))
      .filter((el) => isScrollable(el) && isVisible(el));
    if (!all.length) return null;
    all.sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight));
    return all[0];
  };

  // ---------- UI ----------
  const tools = document.createElement('div');
  tools.className = 'jump-tools';
  tools.innerHTML = `
    <button type="button" data-jump="top" title="回到顶部" aria-label="回到顶部">↑</button>
    <button type="button" data-jump="outline" title="文章大纲" aria-label="文章大纲">≡</button>
    <button type="button" data-jump="bottom" title="跳到末尾" aria-label="跳到末尾">↓</button>`;
  document.body.appendChild(tools);

  const bar = document.createElement('div');
  bar.className = 'jump-bar';
  bar.innerHTML = '<div class="jump-bar-track"></div><div class="jump-bar-thumb"></div>';
  document.body.appendChild(bar);
  const thumb = bar.querySelector('.jump-bar-thumb');
  const pct = document.createElement('div');
  pct.className = 'jump-pct';
  pct.style.display = 'none';
  document.body.appendChild(pct);

  const maxScroll = (el) => Math.max(0, el.scrollHeight - el.clientHeight);

  // 平滑滚动在部分内置浏览器 / 后台标签页里会被内核忽略，这里加"到点即直接落位"的兜底
  const smoothScrollTo = (el, top) => {
    const target = Math.max(0, Math.min(top, maxScroll(el)));
    try {
      el.scrollTo({ top: target, behavior: 'smooth' });
    } catch {
      el.scrollTop = target;
    }
    setTimeout(() => {
      if (Math.abs(el.scrollTop - target) > 8) el.scrollTop = target;
    }, 480);
  };

  const smoothScrollIntoView = (el) => {
    try {
      el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } catch {
      el.scrollIntoView();
    }
    setTimeout(() => {
      const r = el.getBoundingClientRect();
      if (r.top < -8 || r.top > innerHeight * 0.45) el.scrollIntoView({ block: 'start' });
    }, 480);
  };

  const syncBar = () => {
    const el = state.scroller;
    if (!el || !el.isConnected || maxScroll(el) < 40) {
      bar.style.display = 'none';
      pct.style.display = 'none';
      tools.style.visibility = 'hidden';
      return;
    }
    tools.style.visibility = 'visible';
    bar.style.display = 'block';
    const trackH = bar.clientHeight;
    const ratio = el.clientHeight / el.scrollHeight;
    const h = Math.max(44, Math.round(trackH * ratio));
    const top = Math.round((trackH - h) * (el.scrollTop / maxScroll(el)));
    thumb.style.height = h + 'px';
    thumb.style.top = top + 'px';
    if (pct.style.display !== 'none') {
      const p = Math.round((el.scrollTop / maxScroll(el)) * 100);
      pct.textContent = p + '%';
      pct.style.top = top + h / 2 + 'px';
    }
  };

  const bind = (el) => {
    if (state.scroller === el) return;
    if (state.scroller) state.scroller.removeEventListener('scroll', syncBar);
    state.scroller = el;
    if (el) el.addEventListener('scroll', syncBar, { passive: true });
  };

  const refresh = () => {
    const el = findScroller();
    if (el !== state.scroller) bind(el);
    syncBar();
  };

  const scrollToEdge = (where) => {
    const el = state.scroller || findScroller();
    if (!el) return;
    smoothScrollTo(el, where === 'top' ? 0 : maxScroll(el));
    setTimeout(refresh, 620);
  };

  // 拖动滚动条
  let dragging = false;
  const beginDrag = (event) => {
    const el = state.scroller;
    if (!el) return;
    dragging = true;
    bar.setPointerCapture?.(event.pointerId);
    pct.style.display = 'block';
    moveDrag(event);
    event.preventDefault();
  };
  const moveDrag = (event) => {
    if (!dragging) return;
    const el = state.scroller;
    if (!el) return;
    const rect = bar.getBoundingClientRect();
    const trackH = rect.height;
    const y = Math.min(Math.max(event.clientY - rect.top, 0), trackH);
    el.scrollTop = (y / trackH) * maxScroll(el);
    syncBar();
  };
  const endDrag = (event) => {
    if (!dragging) return;
    dragging = false;
    pct.style.display = 'none';
    try { bar.releasePointerCapture?.(event.pointerId); } catch { /* ignore */ }
  };
  bar.addEventListener('pointerdown', beginDrag);
  bar.addEventListener('pointermove', moveDrag);
  bar.addEventListener('pointerup', endDrag);
  bar.addEventListener('pointercancel', endDrag);
  bar.addEventListener('pointerleave', (e) => { if (dragging && e.pointerType === 'mouse') endDrag(e); });

  // ---------- 大纲 ----------
  const collectOutline = () => {
    const items = [];
    const push = (el, text, level) => {
      const t = (text || '').replace(/\s+/g, ' ').trim();
      if (t) items.push({ el, text: t, level });
    };
    // 富文本模式：Lexical 渲染的标题元素
    document.querySelectorAll('[contenteditable="true"]').forEach((ed) => {
      ed.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach((h) => {
        push(h, h.textContent, Number(h.tagName[1]));
      });
    });
    // 原始 Markdown 模式：CodeMirror 里以 # 开头的行
    if (!items.length) {
      document.querySelectorAll('.cm-line').forEach((line) => {
        const m = (line.textContent || '').match(/^(#{1,4})\s+(.*)$/);
        if (m) push(line, m[2], m[1].length);
      });
    }
    return items;
  };

  const jumpTo = (el) => {
    if (!el || !el.isConnected) return;
    smoothScrollIntoView(el);
    const target = el.closest('h1,h2,h3,h4,h5,h6') || el;
    target.classList.add('jump-flash');
    setTimeout(() => target.classList.remove('jump-flash'), 1200);
    setTimeout(refresh, 620);
  };

  const openSheet = () => {
    const outline = collectOutline();
    const bodyEditor = document.querySelector('[contenteditable="true"]');
    const sheet = document.createElement('div');
    sheet.className = 'jump-sheet';
    const rows = [
      '<button type="button" data-act="top">回到页面顶部</button>',
      bodyEditor ? '<button type="button" data-act="body">跳到正文开头</button>' : '',
      '<button type="button" data-act="bottom">跳到页面末尾</button>',
      '<div class="sep"></div>',
      outline.length
        ? outline.map((it, i) => `<button type="button" class="lv${Math.min(it.level, 4)}" data-i="${i}">${it.text.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c])}</button>`).join('')
        : '<div style="padding:10px 16px;color:#888;font-size:13px">正文里还没有可用作跳转的标题（# 标题）</div>',
    ].join('');
    sheet.innerHTML = `
      <div class="jump-sheet-panel" role="dialog" aria-label="文章大纲">
        <div class="jump-sheet-head"><b>定位</b><button type="button" data-act="close" aria-label="关闭">✕</button></div>
        <div class="jump-sheet-list">${rows}</div>
      </div>`;
    document.body.appendChild(sheet);
    const close = () => sheet.remove();
    sheet.addEventListener('click', (event) => {
      if (event.target === sheet) return close();
      const btn = event.target.closest('button');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'close') return close();
      if (act === 'top') { scrollToEdge('top'); return close(); }
      if (act === 'bottom') { scrollToEdge('bottom'); return close(); }
      if (act === 'body') { jumpTo(bodyEditor); return close(); }
      if (btn.dataset.i !== undefined) {
        const item = outline[Number(btn.dataset.i)];
        close();
        if (item) jumpTo(item.el);
        return;
      }
      return close();
    });
  };

  tools.addEventListener('click', (event) => {
    const btn = event.target.closest('button');
    if (!btn) return;
    refresh();
    if (btn.dataset.jump === 'top') scrollToEdge('top');
    else if (btn.dataset.jump === 'bottom') scrollToEdge('bottom');
    else if (btn.dataset.jump === 'outline') openSheet();
  });

  // ---------- 生命周期 ----------
  addEventListener('resize', refresh, { passive: true });
  addEventListener('scroll', refresh, { passive: true, capture: true });
  new MutationObserver(() => { clearTimeout(refresh._t); refresh._t = setTimeout(refresh, 120); })
    .observe(document.body, { childList: true, subtree: true });
  setInterval(refresh, 700);

  // Sveltia 重新渲染时保证按钮还在
  setInterval(() => {
    if (!tools.isConnected) document.body.appendChild(tools);
    if (!bar.isConnected) document.body.appendChild(bar);
    if (!pct.isConnected) document.body.appendChild(pct);
  }, 2000);

  refresh();

  // 便于自检/排障（不影响正常使用）
  window.__jumpTools = {
    getScroller: () => state.scroller,
    find: findScroller,
    max: maxScroll,
    edge: scrollToEdge,
    jump: jumpTo,
    outline: collectOutline,
  };
})();
