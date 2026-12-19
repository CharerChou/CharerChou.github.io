/* 后台编辑器的"长文定位"工具（本站自加的增强，不属于 Sveltia CMS 本体）
 * - 右侧可拖动的滚动条（拖动即定位，显示百分比）
 * - 右下角：一键到顶 / 文章大纲 / 一键到底
 * - 大纲按标题层级折叠：默认只显示最外层标题，点箭头展开下一级，点标题跳转并高亮
 * 若 Sveltia 后续改版导致按钮位置不合适，改这里的样式即可，不影响文章数据。
 */
(() => {
  const BAR_W = 14;
  const state = { scroller: null, editor: null };

  // 滚动等高频事件节流到"每帧最多一次"，避免平板上反复强制布局导致卡顿
  const rafThrottle = (fn) => {
    let pending = false;
    return (...args) => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        fn(...args);
      });
    };
  };

  const style = document.createElement('style');
  style.textContent = `
    .jump-tools { position: fixed; right: 20px; bottom: 92px; z-index: 4000;
      display: flex; flex-direction: column; gap: 8px; font: 13px/1 system-ui, sans-serif;
      touch-action: manipulation; }
    .jump-tools button { width: 40px; height: 40px; border-radius: 50%; border: 0;
      background: rgba(32, 32, 35, .86); color: #fff; font-size: 17px; line-height: 40px;
      padding: 0; cursor: pointer; box-shadow: 0 2px 6px rgba(0,0,0,.24); }
    .jump-tools button:active { transform: scale(.94); }
    /* 手机端：替代原生眼睛按钮的“编辑 / 预览”分段按钮（外观贴近原生） */
    .jump-modebar { display: inline-flex; align-items: stretch; border-radius: 8px;
      overflow: hidden; border: 1px solid var(--sui-border-color, rgba(127,127,127,.35)); }
    .jump-modebar button { border: 0; background: transparent; color: inherit;
      font: inherit; font-size: 13px; line-height: 1; padding: 7px 12px; cursor: pointer; }
    .jump-modebar button + button { border-left: 1px solid var(--sui-border-color, rgba(127,127,127,.35)); }
    .jump-modebar button.active { background: var(--sui-selected-background-color, rgba(127,127,127,.24)); font-weight: 600; }

    /* 安装成 App（独立窗口）后：底部悬浮按钮和弹层避开系统手势条安全区 */
    @supports (padding: env(safe-area-inset-bottom)) {
      @media (display-mode: standalone) {
        .jump-tools { bottom: calc(92px + env(safe-area-inset-bottom)); }
        .jump-bar { bottom: calc(84px + env(safe-area-inset-bottom)); }
        .jump-sheet-panel { padding-bottom: env(safe-area-inset-bottom); }
      }
    }

    /* 手机端：富文本编辑器工具栏排成一行（放不下就横向滑动），不再折成两行 */
    @media (width < 768px) {
      [role="toolbar"] {
        flex-wrap: nowrap !important;
        overflow-x: auto !important;
        overflow-y: hidden !important;
        gap: 2px !important;
        padding: 0 2px !important;
        min-height: 38px !important;
        scrollbar-width: none;
        -webkit-overflow-scrolling: touch;
      }
      [role="toolbar"]::-webkit-scrollbar { display: none; }
      [role="toolbar"] > * { flex: none !important; }
      [role="toolbar"] .sui.button,
      [role="toolbar"] .sui.menu-button {
        min-width: 32px !important;
        height: 32px !important;
        padding: 0 3px !important;
        margin: 0 !important;
      }
      [role="toolbar"] .sui.button .icon,
      [role="toolbar"] .sui.menu-button .icon { font-size: 18px !important; }
      [role="toolbar"] .divider { display: none !important; }
    }
    /* 平板/电脑端不需要自加的右侧拖动滚动条（有系统滚动条），只在手机上显示 */
    @media (width >= 768px) {
      .jump-bar, .jump-pct { display: none !important; }
    }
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
    .jump-sheet-head .jump-order { font-size: 13px; color: #2f6fed; padding: 6px 8px; }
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
      /* 用 inline-block 而不是 block：保持它是正文里的行内节点，光标才能点在它前后 */
      display: inline-block !important;
      /* 宽度 + 左右 margin 正好占满一行 = 卡片必然独占一行、且水平居中，排列整齐 */
      width: 62% !important;
      max-width: 62% !important;
      margin: 8px 19% !important;
      box-sizing: border-box;
      vertical-align: middle;
    }
    /* 收起时：所有卡片统一宽度（62%） */
    [data-lexical-editor="true"] .component.wrapper.jump-compact {
      width: 62% !important;
      max-width: 62% !important;
      margin: 8px 19% !important;
    }
    /* 展开时：恢复到 88% 宽（左右各留 6%），里面的字段排版才正常 */
    [data-lexical-editor="true"] .component.wrapper:not(.jump-compact) {
      width: 88% !important;
      max-width: 88% !important;
      margin: 8px 6% !important;
    }
    [data-lexical-editor="true"] .component.wrapper > .item-list {
      width: 100% !important;
      max-width: 100% !important;
      box-sizing: border-box !important;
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
      contain: layout paint !important;
    }
    [data-lexical-editor="true"] .component.wrapper.jump-compact > .item-list img {
      max-height: none !important;
    }
    /* 卡片标题栏：收起/展开都保留"箭头 + 缩略图 + 文字"，整条标题栏可点按切换 */
    [data-lexical-editor="true"] .component.wrapper > .header {
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }
    /* 隐藏 Sveltia 自带的展开/折叠小箭头（我们用自己注入的箭头，避免重复和状态冲突） */
    [data-lexical-editor="true"] .component.wrapper > .header .start > button[aria-expanded] {
      display: none !important;
    }
    .jump-chev {
      flex: none;
      width: 18px;
      text-align: center;
      font-size: 11px;
      color: var(--sui-secondary-foreground-color, #888);
    }
    .jump-thumb {
      flex: none;
      display: none;
      width: 52px;
      height: 34px;
      object-fit: cover;
      border-radius: 4px;
      margin-right: 8px;
      background: rgba(127, 127, 127, .18);
    }
    [data-lexical-editor="true"] .component.wrapper.jump-compact > .header .jump-thumb { display: block; }
    [data-lexical-editor="true"] .component.wrapper.jump-compact > .header { height: 46px; }
    [data-lexical-editor="true"] .component.wrapper.jump-compact > .header .start { width: auto; flex: auto; }
    .jump-headtext {
      flex: auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 12px;
      line-height: 1.3;
      color: var(--sui-secondary-foreground-color, #666);
    }
    /* 标题栏防溢出：标题太长时允许收缩显示省略号，右侧的 × 永远留在卡片里 */
    /* 图片卡片标题栏：完全自定义布局，不依赖 Sveltia 内部结构，标题能用到 × 左边的全部宽度 */
    [data-lexical-editor="true"] .component.wrapper > .header {
      position: relative !important;
      display: block !important;
      height: 46px !important;
      min-height: 46px !important;
      box-sizing: border-box !important;
      padding: 6px 10px !important;
    }
    [data-lexical-editor="true"] .component.wrapper > .header .start {
      display: flex !important;
      align-items: center !important;
      gap: 6px !important;
      width: calc(100% - 44px) !important;
      max-width: none !important;
      height: 100% !important;
      overflow: hidden !important;
    }
    /* 隐藏 Sveltia 自带的标题/中间区/其它按钮，只保留我们注入的箭头、缩略图、标题 */
    [data-lexical-editor="true"] .component.wrapper > .header .start > *:not(.jump-chev):not(.jump-thumb):not(.jump-headtext) {
      display: none !important;
    }
    [data-lexical-editor="true"] .component.wrapper > .header .center {
      display: none !important;
    }
    [data-lexical-editor="true"] .component.wrapper > .header .end {
      position: absolute !important;
      right: 8px !important;
      top: 50% !important;
      transform: translateY(-50%) !important;
      display: flex !important;
      align-items: center !important;
      margin: 0 !important;
    }
    .jump-chev { flex: none !important; }
    .jump-thumb { flex: none !important; }
    .jump-headtext {
      flex: 1 1 auto !important;
      min-width: 0 !important;
      max-width: none !important;
      overflow: hidden !important;
      text-overflow: ellipsis !important;
      white-space: nowrap !important;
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

  // 找滚动容器：优先复用上一次找到的元素。完整扫描要遍历并测量页面上所有 div，非常昂贵，
  // 只有在强制刷新（结构变化/尺寸变化）时才重新扫描。
  const findScroller = (force = false) => {
    if (!force) {
      const cached = state.scroller;
      if (cached && cached.isConnected) return cached;
    }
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
    <button type="button" data-jump="top" title="回到顶部" aria-label="回到顶部">↑</button>
    <button type="button" data-jump="outline" title="文章大纲" aria-label="文章大纲">≡</button>
    <button type="button" data-jump="bottom" title="跳到末尾" aria-label="跳到末尾">↓</button>`;
  document.body.appendChild(tools);

  // ---------- 预览切换：统一成“编辑 / 预览”分段按钮 ----------
  // 电脑 / 平板：直接使用 Sveltia 原生的“编辑 / 预览”分段按钮（不做任何隐藏/替换）。
  // 手机端：隐藏原来的眼睛图标按钮，在原位置换成同样外观的“编辑 / 预览”分段按钮。
  const isVisibleEl = (el) => !!el && el.offsetParent !== null;

  // 原生眼睛按钮（不管当前是否被我们隐藏）
  const findNativeEye = () => [...document.querySelectorAll('button[aria-label]')]
    .find((btn) => !btn.closest('.jump-modebar')
      && /^(预览|preview)$/i.test(btn.getAttribute('aria-label') || ''));

  const findModeTabs = () => {
    const controls = [...document.querySelectorAll('button, [role="tab"], a')]
      .filter((el) => !el.closest('.jump-modebar'));
    const byText = (re) => controls.find((el) => re.test((el.textContent || '').trim()));
    const preview = byText(/^(预览|preview)$/i);
    const edit = byText(/^(编辑|edit)$/i);
    if (!preview || !edit || preview === edit) return null;
    const group = preview.parentElement === edit.parentElement ? preview.parentElement : null;
    return { preview, edit, group };
  };

  const isPreviewMode = () => !isVisibleEl(document.querySelector('[data-lexical-editor="true"]'));

  let modeBar = null;

  const syncModeBar = () => {
    if (!modeBar || !modeBar.isConnected) return;
    const preview = isPreviewMode();
    [...modeBar.querySelectorAll('button')].forEach((btn) => {
      btn.classList.toggle('active', (btn.dataset.mode === 'preview') === preview);
    });
  };

  const mountModeSwitcher = () => {
    const tabs = findModeTabs();
    // 电脑/平板：已有原生分段按钮，保持原样
    if (tabs) {
      if (modeBar) modeBar.remove();
      modeBar = null;

      return;
    }
    const eye = findNativeEye();
    if (!eye || !eye.parentElement) {
      if (modeBar) modeBar.remove();
      modeBar = null;

      return;
    }
    // 手机端：把眼睛按钮换成“编辑 / 预览”两个按钮
    if (!modeBar || !modeBar.isConnected || modeBar.parentElement !== eye.parentElement) {
      if (modeBar) modeBar.remove();
      modeBar = document.createElement('div');
      modeBar.className = 'jump-modebar';
      modeBar.innerHTML = '<button type="button" data-mode="edit">编辑</button>'
        + '<button type="button" data-mode="preview">预览</button>';
      modeBar.addEventListener('click', (event) => {
        const btn = event.target.closest('button');
        if (!btn) return;
        const wantPreview = btn.dataset.mode === 'preview';
        const eyeNow = findNativeEye();
        if (eyeNow && wantPreview !== isPreviewMode()) eyeNow.click();
        setTimeout(syncModeBar, 60);
      });
      eye.parentElement.insertBefore(modeBar, eye.nextSibling);
    }
    eye.style.display = 'none';
    syncModeBar();
  };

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

  // 控件显隐：属于"结构性"检查，只在刷新时做，不在每帧滚动里做
  const updateControlsVisibility = () => {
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
    const el = state.scroller;
    if (!el || !el.isConnected || maxScroll(el) < 40) {
      bar.style.display = 'none';
      pct.style.display = 'none';
      return;
    }
    bar.style.display = 'block';
  };

  // 进度条位置：只读当前滚动位置，滚动时每帧最多执行一次
  const barCache = { h: -1, top: -1, pct: -1 };
  const syncBar = () => {
    const el = state.scroller;
    if (!el || !el.isConnected || bar.style.display === 'none') return;
    const trackH = bar.clientHeight;
    if (!trackH) return;
    const max = maxScroll(el);
    const ratio = el.clientHeight / el.scrollHeight;
    const h = Math.max(44, Math.round(trackH * ratio));
    const top = Math.max(0, Math.min(trackH - h, Math.round((trackH - h) * (el.scrollTop / (max || 1)))));
    if (h !== barCache.h) {
      barCache.h = h;
      thumb.style.height = h + 'px';
    }
    if (top !== barCache.top) {
      barCache.top = top;
      thumb.style.top = top + 'px';
    }
    if (pct.style.display !== 'none') {
      const p = Math.round((el.scrollTop / (max || 1)) * 100);
      if (p !== barCache.pct) {
        barCache.pct = p;
        pct.textContent = p + '%';
        pct.style.top = top + h / 2 + 'px';
      }
    }
  };

  const scheduleBarSync = rafThrottle(syncBar);

  const bind = (el) => {
    if (state.scroller === el) return;
    if (state.scroller) state.scroller.removeEventListener('scroll', scheduleBarSync);
    state.scroller = el;
    if (el) el.addEventListener('scroll', scheduleBarSync, { passive: true });
  };

  const refresh = (force = false) => {
    if (force) {
      state.editor = null;
      observeEditor();
    }
    const el = findScroller(force);
    if (el !== state.scroller) bind(el);
    updateControlsVisibility();
    mountModeSwitcher();
    optimizeEditorImages();
    scheduleBarSync();
  };

  const scrollToEdge = (where) => {
    const el = state.scroller || findScroller();
    if (!el) return;
    smoothScrollTo(el, where === 'top' ? 0 : maxScroll(el));
    setTimeout(refresh, 620);
  };

  // 拖动滚动条
  let dragging = false;
  let dragRect = null;
  const beginDrag = (event) => {
    const el = state.scroller;
    if (!el) return;
    dragging = true;
    dragRect = bar.getBoundingClientRect();
    bar.setPointerCapture?.(event.pointerId);
    pct.style.display = 'block';
    moveDrag(event);
    event.preventDefault();
  };
  const moveDrag = (event) => {
    if (!dragging) return;
    const el = state.scroller;
    if (!el) return;
    const rect = dragRect || bar.getBoundingClientRect();
    const y = Math.min(Math.max(event.clientY - rect.top, 0), rect.height);
    el.scrollTop = (y / rect.height) * maxScroll(el);
    scheduleBarSync();
  };
  const endDrag = (event) => {
    if (!dragging) return;
    dragging = false;
    dragRect = null;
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

  // 标题自己的文字：剔除标题里混进的图片卡片、图标按钮、字段标签等，避免大纲里出现整张卡片的内容
  const headingOwnText = (h) => {
    const clone = h.cloneNode(true);
    clone.querySelectorAll(
      '.component, .component.wrapper, [data-component-path], [data-lexical-decorator], '
      + '.jump-chev, .jump-thumb, .jump-headtext, button, svg, i, .material-icons, [class*="icon"]'
    ).forEach((node) => node.remove());
    return (clone.textContent || '').replace(/\s+/g, ' ').trim();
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
        if (!isContentHeading(h)) return;
        // 混进了图片组件的“标题”不算标题（多半是图片被插进了标题行）
        if (h.querySelector('.component.wrapper, [data-component-path], [data-lexical-decorator]')) return;
        push(h, headingOwnText(h), Number(h.tagName[1]));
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
    const roots = [];
    const stack = [];
    outline.forEach((it) => {
      const node = { el: it.el, text: it.text, level: it.level, children: [] };
      while (stack.length && stack[stack.length - 1].level >= node.level) stack.pop();
      (stack.length ? stack[stack.length - 1].children : roots).push(node);
      stack.push(node);
    });

    // 排序：默认正序（按文章顺序），用户可切换正序/倒序，选择会记住
    let order = 'asc';
    try {
      if (localStorage.getItem('cms-outline-order') === 'desc') order = 'desc';
    } catch (e) { /* ignore */ }
    let keyMap = new Map();
    let seq = 0;

    const ordered = (nodes) => (order === 'desc' ? [...nodes].reverse() : nodes);

    const renderNodes = (nodes) => ordered(nodes).map((node) => {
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

    const renderList = () => (roots.length
      ? renderNodes(roots)
      : '<div class="jump-empty">正文里还没有 # 标题</div>');

    const total = outline.length;
    sheet.innerHTML = `
      <div class="jump-sheet-panel" role="dialog" aria-label="文章大纲">
        <div class="jump-sheet-head">
          <b>定位</b>
          <span class="jump-count">${total ? total + ' 个标题' : ''}</span>
          <button type="button" class="jump-order" data-act="order" aria-label="切换正序/倒序">${order === 'desc' ? '倒序 ↓' : '正序 ↑'}</button>
          <button type="button" data-act="close" aria-label="关闭">✕</button>
        </div>
        <div class="jump-sheet-list">
          ${renderList()}
        </div>
      </div>`;
    document.body.appendChild(sheet);

    const list = sheet.querySelector('.jump-sheet-list');
    const close = () => sheet.remove();
    sheet.addEventListener('click', (event) => {
      if (event.target === sheet) return close();

      const orderBtn = event.target.closest('[data-act="order"]');
      if (orderBtn) {
        order = order === 'desc' ? 'asc' : 'desc';
        try { localStorage.setItem('cms-outline-order', order); } catch (e) { /* ignore */ }
        keyMap = new Map();
        seq = 0;
        list.innerHTML = renderList();
        orderBtn.textContent = order === 'desc' ? '倒序 ↓' : '正序 ↑';
        return;
      }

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

  // ---------- 找正文编辑器（用于显示/隐藏工具、读取组件卡片内容） ----------
  // 正文编辑器元素：缓存起来，避免每次刷新都全量查询 + 逐个测量（平板上很贵）
  const findBodyEditor = (force = false) => {
    if (!force) {
      const cached = state.editor;
      if (cached && cached.isConnected) return cached;
    }
    const editors = [...document.querySelectorAll('[contenteditable="true"]')]
      .filter((el) => !el.closest('.jump-tools, .jump-sheet, .jump-bar, .jump-pct'))
      .filter((el) => el.getBoundingClientRect().height > 80);
    state.editor = editors.length
      ? editors.sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height)[0]
      : null;
    return state.editor;
  };

  tools.addEventListener('click', (event) => {
    const btn = event.target.closest('button');
    if (!btn) return;
    refresh();
    if (btn.dataset.jump === 'top') scrollToEdge('top');
    else if (btn.dataset.jump === 'bottom') scrollToEdge('bottom');
    else if (btn.dataset.jump === 'outline') openSheet();
  });

  // ---------- 图片等组件卡片：默认紧凑（标题栏：箭头 + 缩略图 + 文字），点标题栏展开/收起 ----------
  // 只切换我们自己的 jump-compact class，不动 Sveltia 的展开状态，避免重渲染造成的抖动。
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
    // 一次查询拿到所有字段，避免每个字段都全量扫描一遍（平板上差别很大）
    const fields = [...w.querySelectorAll('.item-list [data-key-path]')];
    const field = (name) => fields.find((el) => (el.getAttribute('data-key-path') || '').endsWith(`:${name}`));
    const srcEl = field('src');
    const img = srcEl?.querySelector('img[src]');
    const src = img?.getAttribute('src')
      || (srcEl?.textContent || '').match(/https?:\/\/[^\s"']+/)?.[0]
      || '';
    const val = (name) => (field(name)?.querySelector('input, textarea, select')?.value || '').trim();
    return { src, alt: val('alt'), title: val('title'), caption: val('caption') };
  };

  const getLabel = (props) => props.alt || props.title || props.caption
    || (props.src ? props.src.split('/').pop().split('?')[0] : '')
    || '图片';

  const toggleCompact = (w) => {
    w.classList.toggle('jump-compact');
    ensureHeader(w);
  };

  const ensureHeader = (w) => {
    const path = compPath(w);
    const compact = w.classList.contains('jump-compact');
    // 展开态每次都读；收起态只在没有缓存时读一次（保证缩略图/标题能加载出来，又不会反复扫描）
    if (!compact || !compactCache.has(path)) {
      const props = readImageProps(w);
      if (props.src || props.alt) compactCache.set(path, props);
    }
    const props = compactCache.get(path) || {};
    const header = [...w.children].find((c) => c.classList && c.classList.contains('header'));
    if (!header) return;
    const start = header.querySelector('.start') || header;
    let chev = start.querySelector('.jump-chev');
    let thumb = start.querySelector('.jump-thumb');
    let text = start.querySelector('.jump-headtext');
    if (!chev || !thumb || !text) {
      chev = document.createElement('span');
      chev.className = 'jump-chev';
      thumb = document.createElement('img');
      thumb.className = 'jump-thumb';
      thumb.alt = '';
      thumb.loading = 'lazy';
      text = document.createElement('span');
      text.className = 'jump-headtext';
      start.prepend(chev, thumb, text);
    }
    if (!header.dataset.jumpHooked) {
      header.dataset.jumpHooked = '1';
      header.addEventListener('click', (event) => {
        // 右侧的删除/更多按钮交给 Sveltia 自己处理
        if (event.target.closest('.end, button[aria-label]')) return;
        const wrap = header.closest('.component.wrapper');
        if (!wrap) return;
        event.preventDefault();
        event.stopPropagation();
        toggleCompact(wrap);
      });
    }
    chev.textContent = compact ? '▸' : '▾';
    if (props.src && thumb.getAttribute('src') !== props.src) thumb.src = props.src;
    // 缩略图加载不出来就隐藏它，至少把标题文字显示出来
    thumb.style.display = props.src ? '' : 'none';
    if (!thumb.dataset.jumpHooked) {
      thumb.dataset.jumpHooked = '1';
      thumb.addEventListener('error', () => { thumb.style.display = 'none'; });
      thumb.addEventListener('load', () => {
        if (thumb.getAttribute('src')) thumb.style.display = '';
      });
    }
    const label = getLabel(props);
    if (text.textContent !== label) text.textContent = label;
    if (text.title !== label) text.title = label;
    // 防止长标题留下过宽的固定尺寸，把右侧删除按钮挤出卡片（改短后也能自动恢复）
    if (start.style.width) start.style.removeProperty('width');
    if (start.style.maxWidth) start.style.removeProperty('max-width');
    if (header.style.width) header.style.removeProperty('width');
    if (header.style.maxWidth) header.style.removeProperty('max-width');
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
    wrappers.forEach((w) => ensureHeader(w));
    const newOnes = wrappers.filter((w) => !seenComponents.has(compPath(w)));
    newOnes.forEach((w) => seenComponents.add(compPath(w)));
    if (firstSweep) {
      firstSweep = false;
      wrappers.forEach((w) => {
        w.classList.add('jump-compact');
        ensureHeader(w);
      });
      return;
    }
    if (newOnes.length) {
      // 新插入的组件保持展开，其它收回紧凑
      wrappers.forEach((w) => {
        w.classList.toggle('jump-compact', !newOnes.includes(w));
        ensureHeader(w);
      });
    }
  };

  // ---------- 点击图片卡片之外的空白处：自动收起已展开的卡片 ----------
  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const editor = findBodyEditor();
    if (!editor || !editor.contains(target)) return;
    // 点在卡片内部（标题栏/字段区）不收起，交给卡片自己的逻辑
    if (target.closest('.component.wrapper')) return;
    const expanded = editor.querySelectorAll('.component.wrapper:not(.jump-compact)');
    if (!expanded.length) return;
    expanded.forEach((w) => {
      w.classList.add('jump-compact');
      ensureHeader(w);
    });
  });
  // ---------- 生命周期 ----------
  let resizeTimer = null;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => refresh(true), 300);
  }, { passive: true });
  // 滚动只更新进度条（每帧最多一次）；找容器、控件显隐这些昂贵操作不放在滚动里
  addEventListener('scroll', scheduleBarSync, { passive: true, capture: true });

  // 只有"结构性"的 DOM 变化才需要重新扫描，纯文字输入不再触发（否则平板打字会明显卡顿）
  const looksStructural = (node) => node.nodeType === 1 && (
    node.matches?.('.component.wrapper, .component, [data-lexical-editor], .item-list, main, #app')
    || !!node.querySelector?.('.component.wrapper, [data-lexical-editor], .item-list')
  );

  const hasStructuralChange = (records) => {
    for (const record of records) {
      if (record.type !== 'childList') continue;
      const added = record.addedNodes;
      for (let i = 0; i < added.length; i += 1) if (looksStructural(added[i])) return true;
      const removed = record.removedNodes;
      for (let i = 0; i < removed.length; i += 1) if (looksStructural(removed[i])) return true;
    }
    return false;
  };

  // 只监听正文编辑器子树（比监听整个 body 便宜很多）；编辑器重新挂载时重新绑定
  let observedTarget = null;
  let domObserver = null;
  const observeEditor = () => {
    if (!domObserver) return;
    const target = findBodyEditor() || document.body;
    if (target === observedTarget) return;
    domObserver.disconnect();
    domObserver.observe(target, { childList: true, subtree: true });
    observedTarget = target;
  };

  domObserver = new MutationObserver((records) => {
    if (!hasStructuralChange(records)) return;
    clearTimeout(refresh._t);
    refresh._t = setTimeout(() => {
      refresh(true);
      componentSweep();
      observeEditor();
    }, 400);
  });
  observeEditor();

  // 兜底刷新：降低频率，避免后台定时任务和输入抢主线程
  setInterval(() => { refresh(); }, 2200);
  setInterval(() => { componentSweep(); }, 2600);

  // Sveltia 重新渲染时保证按钮还在
  setInterval(() => {
    if (!tools.isConnected) document.body.appendChild(tools);
    if (!bar.isConnected) document.body.appendChild(bar);
    if (!pct.isConnected) document.body.appendChild(pct);
  }, 5000);

  // ---------- 图床流量优化 ----------
  // 后台页面里的图片请求由 sw.js 拦截并加上 CoreIX 压缩参数；
  // 不支持 Service Worker 的浏览器用下面的 DOM 兜底（每轮刷新补一次参数）。
  const IMG_HOST = 'charerchou-imgbed.s3.bitiful.net';
  const optimizeEditorImages = () => {
    document.querySelectorAll(`img[src*="${IMG_HOST}"]`).forEach((img) => {
      const src = img.getAttribute('src') || '';
      if (/[?&]w=/.test(src) || src.includes('!')) return;
      if (!img.dataset.jumpOriginalSrc) img.dataset.jumpOriginalSrc = src;
      if (!img.dataset.jumpFallbackHooked) {
        img.dataset.jumpFallbackHooked = '1';
        // 压缩后的地址加载失败时退回原图，避免缩略图显示不出来
        img.addEventListener('error', () => {
          const original = img.dataset.jumpOriginalSrc;
          if (original && img.getAttribute('src') !== original) img.setAttribute('src', original);
        });
      }
      img.setAttribute('src', `${src}${src.includes('?') ? '&' : '?'}w=480&q=55&fmt=webp`);
    });
  };

  try {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js?v=34').catch(() => {});
  } catch (e) { /* ignore */ }
  optimizeEditorImages();

  // ---------- 上传前压缩图片：从根源上减少图床流量，不再依赖图床的实时压缩 ----------
  // 只处理常见位图（JPEG/PNG/WebP/BMP）；GIF、SVG、HEIC 等浏览器不好解码的直接原样上传。
  // 压到最长边 1600px 的 WebP（质量 0.82），手机大图通常 3~6MB -> 150~350KB。
  const compressImageForUpload = async (file) => {
    try {
      if (!file || !file.type || !/^image\/(jpeg|jpg|png|webp|bmp)$/i.test(file.type)) return null;
      if (file.size < 120 * 1024) return null; // 本来就小，没必要处理
      const bitmap = await createImageBitmap(file);
      const MAX_EDGE = 1600;
      const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap, 0, 0, width, height);
      bitmap.close?.();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
      if (!blob || blob.size >= file.size * 0.9) return null; // 没压小就按原图上传
      const name = (file.name || 'image').replace(/\.(jpe?g|png|bmp|webp)$/i, '') + '.webp';

      return new File([blob], name, { type: 'image/webp', lastModified: Date.now() });
    } catch (e) {
      return null;
    }
  };
  globalThis.__sveltiaCompressImage = compressImageForUpload;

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

