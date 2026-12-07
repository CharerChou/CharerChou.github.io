/* 后台编辑器的"长文定位"工具（本站自加的增强，不属于 Sveltia CMS 本体）
 * - 右侧可拖动的滚动条（拖动即定位，显示百分比）
 * - 右下角：一键到顶 / 文章大纲 / 一键到底
 * - 大纲按标题层级折叠：默认只显示最外层标题，点箭头展开下一级，点标题跳转并高亮
 * 若 Sveltia 后续改版导致按钮位置不合适，改这里的样式即可，不影响文章数据。
 */
(() => {
  const BAR_W = 14;
  const state = { scroller: null };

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
    .jump-sheet-head { display: flex; align-items: center; gap: 10px;
      padding: 14px 16px 8px; border-bottom: 1px solid rgba(0,0,0,.08); }
    .jump-sheet-head b { font-size: 15px; font-weight: 600; flex: none; }
    .jump-sheet-head .jump-count { flex: auto; font-size: 12px; color: #999; font-weight: 400; }
    .jump-sheet-head button { border: 0; background: transparent; font-size: 20px;
      line-height: 1; padding: 4px 8px; cursor: pointer; color: #555; flex: none; }
    .jump-sheet-list { overflow: auto; padding: 4px 0 20px; -webkit-overflow-scrolling: touch; }
    .jump-row { display: flex; align-items: center; width: 100%; border: 0;
      background: transparent; padding: 0 12px 0 0; font: inherit; color: inherit;
      text-align: left; cursor: pointer; }
    .jump-row .jump-caret { flex: none; width: 34px; height: 44px; line-height: 44px;
      text-align: center; font-size: 11px; color: #888; transition: transform .15s ease; }
    .jump-row .jump-label { flex: auto; padding: 11px 0; min-width: 0;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .jump-row:active .jump-label { color: #2f6fed; }
    .jump-node > .jump-row .jump-label { font-weight: 600; }
    .jump-kids { padding-left: 18px; }
    .jump-kids .jump-node > .jump-row .jump-label { font-weight: 400; font-size: 14px; }
    .jump-kids .jump-kids .jump-node > .jump-row .jump-label { font-size: 13.5px; color: #444; }
    .jump-empty { padding: 14px 16px; color: #888; font-size: 13px; }
    .jump-flash { outline: 3px solid #2f6fed !important; outline-offset: 2px;
      border-radius: 6px; transition: outline-color .2s ease; }
    /* 正文末尾的空段落（例如刚插入图片后）在手机上太矮、点不到光标：
       放大它并加一句提示，用户一点就进入编辑 */
    [data-lexical-editor="true"] > p:last-child:has(> br:only-child),
    [data-lexical-editor="true"] > p:last-child:empty {
      min-height: 56px;
      position: relative;
    }
    [data-lexical-editor="true"] > p:last-child:has(> br:only-child)::after,
    [data-lexical-editor="true"] > p:last-child:empty::after {
      content: "点这里继续写…";
      color: rgba(120,120,130,.6);
      font-size: 13px;
      pointer-events: none;
    }
    /* ===== 图片等编辑器组件卡片：默认紧凑（缩略图 + 标题），点一下才展开字段 ===== */
    /* 卡片左右不再贴边：88% 宽，左侧留 6%，右侧自然留 6% */
    [data-lexical-editor="true"] .component.wrapper {
      width: 88% !important;
      max-width: 88% !important;
      margin-left: 6% !important;
      margin-right: 0 !important;
      box-sizing: border-box;
      vertical-align: top;
    }
    /* 紧凑状态：字段区移到屏幕外，不占高度，但仍会被 Sveltia 的懒加载渲染，方便读取缩略图和标题 */
    [data-lexical-editor="true"] .component.wrapper.jump-compact > .item-list {
      position: fixed !important;
      left: 0 !important;
      top: 0 !important;
      width: 640px !important;
      max-width: 100vw !important;
      height: auto !important;
      max-height: none !important;
      overflow: visible !important;
      visibility: hidden !important;
      pointer-events: none !important;
      z-index: -9999 !important;
    }
    [data-lexical-editor="true"] .component.wrapper.jump-compact > .item-list img {
      max-height: none !important;
    }
    /* 紧凑卡片自己的一行：缩略图 + 标题 */
    .jump-card {
      display: none;
      align-items: center;
      gap: 10px;
      padding: 10px 2px 12px;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }
    [data-lexical-editor="true"] .component.wrapper.jump-compact > .jump-card { display: flex; }
    .jump-card > img {
      flex: none;
      display: block;
      width: 64px;
      height: 48px;
      object-fit: cover;
      border-radius: 6px;
      background: rgba(127, 127, 127, .18);
    }
    .jump-card > img:not([src]) { visibility: hidden; }
    .jump-card-text {
      flex: auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 13px;
      line-height: 1.4;
      color: var(--sui-secondary-foreground-color, #666);
    }
    .jump-card-hint { flex: none; font-size: 12px; color: #999; }
    /* 紧凑时隐藏 Sveltia 自带的展开箭头，避免点了"没反应"的错觉（点卡片本身即可展开） */
    [data-lexical-editor="true"] .component.wrapper.jump-compact > .header button[aria-expanded] {
      display: none !important;
    }
    /* 展开后的字段区限高，内部滚动 */
    [data-lexical-editor="true"] .component.wrapper:not(.jump-compact).expanded > .item-list {
      max-height: 40vh;
      overflow-y: auto;
      overscroll-behavior: contain;
      -webkit-overflow-scrolling: touch;
    }
    [data-lexical-editor="true"] .component.wrapper:not(.jump-compact).expanded > .item-list img {
      max-height: 104px !important;
      width: auto !important;
    }
    @media (prefers-color-scheme: dark) {
      .jump-sheet-panel { background: #1e1f22; color: #eee; }
      .jump-sheet-head button { color: #bbb; }
      .jump-sheet-head { border-bottom-color: rgba(255,255,255,.1); }
      .jump-empty { color: #999; }
      .jump-kids .jump-kids .jump-node > .jump-row .jump-label { color: #bbb; }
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
      .filter((el) => !el.closest('.jump-tools, .jump-sheet, .jump-bar, .jump-pct'))
      .filter((el) => isScrollable(el) && isVisible(el));
    if (!all.length) return null;
    all.sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight));
    return all[0];
  };

  // ---------- 浮动按钮 + 进度条 ----------
  const tools = document.createElement('div');
  tools.className = 'jump-tools';
  tools.innerHTML = `
    <button type="button" data-jump="newline" title="在末尾新起一段" aria-label="在末尾新起一段">＋</button>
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
    // 只在编辑界面（有正文编辑器）显示这些控件；弹窗打开时也隐藏
    const inEditor = !!findBodyEditor();
    const modalOpen = [...document.querySelectorAll('dialog[open]')]
      .some((dialog) => !dialog.closest('.jump-sheet') && dialog.getBoundingClientRect().height > 0);
    if (!inEditor || modalOpen) {
      tools.style.display = 'none';
      bar.style.display = 'none';
      pct.style.display = 'none';
      return;
    }
    tools.style.display = 'flex';
    if (!el || !el.isConnected || maxScroll(el) < 40) {
      bar.style.display = 'none';
      pct.style.display = 'none';
      return;
    }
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
    const y = Math.min(Math.max(event.clientY - rect.top, 0), rect.height);
    el.scrollTop = (y / rect.height) * maxScroll(el);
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
  // 只认正文里的标题：排除图片等编辑器组件内部的小标题/字段标签
  const isContentHeading = (h) => {
    if (!h.isContentEditable) return false;
    if (h.closest('[contenteditable="false"]')) return false;
    // Lexical 的正文标题是编辑根元素的直接子节点；组件内部的标签会嵌在更深的 div 里
    const root = h.closest('[contenteditable="true"]');
    if (!root || h.parentElement !== root) return false;
    return true;
  };

  const collectOutline = () => {
    const items = [];
    const push = (el, text, level) => {
      const t = (text || '').replace(/\s+/g, ' ').trim();
      if (t) items.push({ el, text: t, level });
    };
    document.querySelectorAll('[contenteditable="true"]').forEach((ed) => {
      if (ed.closest('[contenteditable="false"]')) return;
      ed.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach((h) => {
        if (isContentHeading(h)) push(h, h.textContent, Number(h.tagName[1]));
      });
    });
    // 原始 Markdown 模式：CodeMirror 里以 # 开头的行
    if (!items.length) {
      document.querySelectorAll('.cm-line').forEach((line) => {
        const m = (line.textContent || '').match(/^(#{1,6})\s+(.*)$/);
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

  const escapeHtml = (s) =>
    s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);

  const openSheet = () => {
    const outline = collectOutline();
    const sheet = document.createElement('div');
    sheet.className = 'jump-sheet';

    // 按级别建树，默认只展开最外层
    const keyMap = new Map();
    let seq = 0;
    const roots = [];
    const stack = [];
    outline.forEach((it) => {
      const node = { el: it.el, text: it.text, level: it.level, children: [] };
      while (stack.length && stack[stack.length - 1].level >= node.level) stack.pop();
      (stack.length ? stack[stack.length - 1].children : roots).push(node);
      stack.push(node);
    });

    const renderNodes = (nodes) => nodes.map((node) => {
      const key = 'n' + (seq++);
      keyMap.set(key, node);
      const hasKids = node.children.length > 0;
      return `<div class="jump-node">
        <button type="button" class="jump-row" data-key="${key}" data-kids="${hasKids ? 1 : 0}">
          <span class="jump-caret">${hasKids ? '▸' : ''}</span>
          <span class="jump-label">${escapeHtml(node.text)}</span>
        </button>
        ${hasKids ? `<div class="jump-kids" data-parent="${key}" hidden>${renderNodes(node.children)}</div>` : ''}
      </div>`;
    }).join('');

    const total = outline.length;
    sheet.innerHTML = `
      <div class="jump-sheet-panel" role="dialog" aria-label="文章大纲">
        <div class="jump-sheet-head">
          <b>定位</b>
          <span class="jump-count">${total ? total + ' 个标题' : ''}</span>
          <button type="button" data-act="close" aria-label="关闭">✕</button>
        </div>
        <div class="jump-sheet-list">
          ${roots.length ? renderNodes(roots) : '<div class="jump-empty">正文里还没有 # 标题</div>'}
        </div>
      </div>`;
    document.body.appendChild(sheet);

    const close = () => sheet.remove();
    sheet.addEventListener('click', (event) => {
      if (event.target === sheet) return close();
      const row = event.target.closest('.jump-row');
      if (row) {
        const key = row.dataset.key;
        const node = keyMap.get(key);
        const kids = sheet.querySelector(`.jump-kids[data-parent="${key}"]`);
        const caret = row.querySelector('.jump-caret');
        // 点箭头：只展开/折叠；点标题文字：跳转并关闭
        if (event.target.closest('.jump-caret') && kids) {
          const willOpen = kids.hidden;
          kids.hidden = !willOpen;
          if (caret) caret.textContent = willOpen ? '▾' : '▸';
          return;
        }
        close();
        if (node) jumpTo(node.el);
        return;
      }
      const closeBtn = event.target.closest('[data-act="close"]');
      if (closeBtn) return close();
    });
  };

  // ---------- 在正文末尾新起一段（解决图片结尾点不到光标） ----------
  const findBodyEditor = () => {
    const editors = [...document.querySelectorAll('[contenteditable="true"]')]
      .filter((el) => !el.closest('.jump-tools, .jump-sheet, .jump-bar, .jump-pct'))
      .filter((el) => el.getBoundingClientRect().height > 80);
    if (!editors.length) return null;
    editors.sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height);
    return editors[0];
  };

  // 把光标放到正文最后，再向 Lexical 发一个 Enter（Lexical 会处理按键并在末尾新建段落）
  const appendParagraph = () => {
    const editor = findBodyEditor();
    if (!editor) return;
    const beforeCount = editor.children.length;
    editor.focus({ preventScroll: true });

    const placeCaretAtEnd = () => {
      const sel = window.getSelection();
      if (!sel) return false;
      const last = editor.lastElementChild;
      // 结尾是文字段落就放到段落末尾；结尾是图片等组件则放到编辑区末尾
      const lastIsTextBlock = !!last && last.isContentEditable
        && !last.querySelector('[contenteditable="false"], input, textarea');
      const range = document.createRange();
      if (lastIsTextBlock) {
        range.selectNodeContents(last);
      } else {
        range.selectNodeContents(editor);
      }
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
      return true;
    };

    const fireEnter = () => {
      const makeEvent = (type) => new KeyboardEvent(type, {
        key: 'Enter',
        code: 'Enter',
        keyCode: 13,
        which: 13,
        bubbles: true,
        cancelable: true,
      });
      editor.dispatchEvent(makeEvent('keydown'));
      editor.dispatchEvent(makeEvent('keyup'));
    };
    const createdNewBlock = () => {
      const el = editor.lastElementChild;
      return !!el && el.isContentEditable && el.tagName === 'P' && !el.textContent.trim()
        && editor.children.length > beforeCount;
    };
    // 等 focus 稳定后再放光标，再等 Lexical 把 DOM 选区同步进自己的状态，按键才不会被忽略
    setTimeout(() => {
      if (!placeCaretAtEnd()) return;
      setTimeout(() => {
        fireEnter();
        setTimeout(() => {
          if (!createdNewBlock()) {
            placeCaretAtEnd();
            setTimeout(fireEnter, 120);
          }
          setTimeout(() => {
            const scroller = state.scroller || findScroller();
            if (scroller) smoothScrollTo(scroller, maxScroll(scroller));
            refresh();
          }, 260);
        }, 380);
      }, 180);
    }, 90);
  };

  tools.addEventListener('click', (event) => {
    const btn = event.target.closest('button');
    if (!btn) return;
    refresh();
    if (btn.dataset.jump === 'top') scrollToEdge('top');
    else if (btn.dataset.jump === 'bottom') scrollToEdge('bottom');
    else if (btn.dataset.jump === 'newline') appendParagraph();
    else if (btn.dataset.jump === 'outline') openSheet();
  });

  // ---------- 图片等组件卡片：默认紧凑（缩略图 + 标题），点一下展开字段 ----------
  // Sveltia 让每个组件默认展开；这里改成打开文章时全部紧凑显示，
  // 只有刚插入的那张保持展开，方便马上填替代文本等。
  const compactCache = new Map(); // 组件路径 -> { src, alt, title, caption }
  const seenComponents = new Set();
  let sweepEditorEl = null;
  let firstSweep = true;

  // 每个组件用唯一的键做缓存（data-component-path 对所有图片组件都是 ["linked-image"]，
  // 必须用带节点前缀的 data-key-path-prefix，否则两张图会串数据）
  const compPath = (w) => w.getAttribute('data-key-path-prefix')
    || w.getAttribute('data-component-path') || '';

  const fieldEl = (w, name) => [...w.querySelectorAll('.item-list [data-key-path]')]
    .find((el) => (el.getAttribute('data-key-path') || '').endsWith(`:${name}`));

  const readImageProps = (w) => {
    const srcEl = fieldEl(w, 'src');
    const img = srcEl?.querySelector('img[src]');
    const src = img?.getAttribute('src')
      || (srcEl?.textContent || '').match(/https?:\/\/[^\s"']+/)?.[0]
      || '';
    const val = (name) => (fieldEl(w, name)?.querySelector('input, textarea, select')?.value || '').trim();
    return { src, alt: val('alt'), title: val('title'), caption: val('caption') };
  };

  const ensureCard = (w) => {
    const path = compPath(w);
    const fieldsReady = !!w.querySelector('.item-list [data-key-path]');
    if (fieldsReady) {
      const props = readImageProps(w);
      if (props.src || props.alt) compactCache.set(path, props);
    }
    const props = compactCache.get(path) || {};
    let card = [...w.children].find((c) => c.classList && c.classList.contains('jump-card'));
    if (!card) {
      card = document.createElement('div');
      card.className = 'jump-card';
      card.setAttribute('role', 'button');
      card.tabIndex = 0;
      card.innerHTML = '<img alt="" loading="lazy"><span class="jump-card-text"></span>'
        + '<span class="jump-card-hint">点按编辑</span>';
      card.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        openCard(w);
      });
      const list = [...w.children].find((c) => c.classList && c.classList.contains('item-list'));
      w.insertBefore(card, list || null);
    }
    const img = card.querySelector('img');
    if (props.src && img.getAttribute('src') !== props.src) img.src = props.src;
    const label = props.alt || props.title || props.caption
      || (props.src ? props.src.split('/').pop().split('?')[0] : '')
      || '图片';
    const text = card.querySelector('.jump-card-text');
    if (text.textContent !== label) text.textContent = label;
    return card;
  };

  const openCard = (w) => {
    if (!w.classList.contains('expanded')) {
      w.querySelector('button[aria-expanded="false"]')?.click();
    }
    w.classList.remove('jump-compact');
    ensureCard(w);
    setTimeout(componentSweep, 350);
  };

  const componentSweep = () => {
    const editor = findBodyEditor();
    if (!editor) {
      sweepEditorEl = null;
      return;
    }
    if (editor !== sweepEditorEl) {
      // 换文章或编辑器重新挂载：重新开始，首次整理时全部紧凑
      sweepEditorEl = editor;
      seenComponents.clear();
      firstSweep = true;
    }
    const wrappers = [...editor.querySelectorAll('.component.wrapper[data-component-path]')];
    if (!wrappers.length) return;
    wrappers.forEach((w) => ensureCard(w));
    const newOnes = wrappers.filter((w) => !seenComponents.has(compPath(w)));
    newOnes.forEach((w) => seenComponents.add(compPath(w)));
    if (firstSweep) {
      firstSweep = false;
      wrappers.forEach((w) => w.classList.add('jump-compact'));
      return;
    }
    if (newOnes.length) {
      // 新插入的组件保持展开，其它收回紧凑
      wrappers.forEach((w) => {
        if (newOnes.includes(w)) w.classList.remove('jump-compact');
        else w.classList.add('jump-compact');
      });
      return;
    }
    // 用户点了 Sveltia 自带箭头折叠时，回到紧凑
    wrappers.forEach((w) => {
      if (!w.classList.contains('expanded')) w.classList.add('jump-compact');
    });
  };

  // Sveltia 自带展开/折叠箭头：展开后要真正显示字段（去掉紧凑状态）
  document.addEventListener('click', (event) => {
    const wrap = event.target.closest?.('.component.wrapper');
    if (!wrap || !event.target.closest('button[aria-expanded]')) return;
    setTimeout(() => {
      if (wrap.classList.contains('expanded')) wrap.classList.remove('jump-compact');
      else {
        ensureCard(wrap);
        wrap.classList.add('jump-compact');
      }
    }, 160);
  });

  // ---------- 生命周期 ----------
  addEventListener('resize', refresh, { passive: true });
  addEventListener('scroll', refresh, { passive: true, capture: true });
  new MutationObserver(() => {
    clearTimeout(refresh._t);
    refresh._t = setTimeout(() => { refresh(); componentSweep(); }, 120);
  }).observe(document.body, { childList: true, subtree: true });
  setInterval(() => { refresh(); componentSweep(); }, 700);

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
    appendParagraph,
  };
})();

