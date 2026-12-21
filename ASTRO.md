# Astro 版博客说明（2026-12-21 迁移 + 性能优化）

本站已从 Hexo + Butterfly 迁移到 **Astro** 构建，**页面外观、DOM、CSS、JS 与迁移前保持一致**（未采用 Shirone 的视觉样式；按你的选择：外观 100% 不变，只换 Astro 引擎）。

## 目录结构

```
astro.config.mjs            Astro 配置
src/
  assets/
    css/index.css           Butterfly 编译后的主题样式（由 Vite 压缩并输出带哈希文件名）
    js/main.js, utils.js    原主题 JS（Vite 产物带哈希；保留原全局脚本执行方式）
    js/search/local-search.js  本地搜索（读取 /search.xml）
  lib/                      构建期数据与渲染逻辑
    config.ts               读取 _config.yml、themes/butterfly/_config.yml、语言包
    date.ts                 日期解析（Asia/Shanghai）与格式化
    markdown.ts             Markdown 渲染（marked 4 + 代码高亮 + 图片说明 + 文章资源图改写 + TOC）
    posts.ts                文章读取、标签、归档、分页、相关推荐
    seo.ts                  head 里的 meta / Open Graph / GLOBAL_CONFIG 输出
    head-snippets.ts        从原 Hexo 输出提取的 head 内联片段
    vendor/hexo-util/       从 hexo-util@2.7.0 提取的最小兼容层（MIT，仅保留用到的函数）
  components/               Astro 组件（Layout/Header/Aside/PostItem/...）
  pages/                    路由：首页、文章、归档、标签、分类、搜索、search.xml
scripts/
  prepare-assets.mjs        构建前复制资源（custom.css / admin / images / 文章资源文件夹）
  postbuild.mjs             构建后处理：站内外链 target/rel、图床压缩参数、本地图片 WebP 优化、CSS 哈希重命名
public/                     静态资源（不参与打包的第三方库 / 字体 / 图片）
  css/custom.css            构建时从 themes/butterfly/source/css/custom.css 复制（不提交）
  images/                   构建时从 source/images 复制（不提交，含 App 上传到 source/images/uploads 的图片）
  admin/                    构建时从 source/admin 复制（Sveltia CMS，不提交）
  pluginsSrc/               Fancybox / FontAwesome / Share.js / fjGallery（注意其中的 dist/ 目录已由 .gitignore 的 /dist/ 规则正常跟踪）
  img/                      404、friend_404 等静态图
source/
  _posts/*.md               文章源文件（沿用 Hexo 的 front matter：title/date/tags/cover/sticky）
  images/                   站点图片（头像、背景等）与 Flutter App 上传的图片
  admin/                    Sveltia CMS 源码（config.yml、index.html、sveltia-cms.js、sw.js、custom.js 等）
  tags/ categories/ search/ 页面 front matter（标签/分类/搜索页）
themes/butterfly/
  _config.yml               主题配置（菜单、社交、侧栏、注入 custom.css 的版本号等，仍在这里改）
  source/css/custom.css     全部自定义样式（含 View Transitions），改完照旧提升 _config.yml 中 inject.head 的 ?v=
  languages/zh-CN.yml       文案
```

> `.gitignore` 里的忽略规则是根目录 `/dist/`（不是 `dist/`），否则 `public/pluginsSrc/**/dist/` 里的 Fancybox / Share.js 会被误忽略、CI 构建后线上 404。

## 仍然照旧的工作流

- **写文章 / 改文章**：`source/_posts/*.md`，front matter 不变（`title`、`date: YYYY-MM-DD HH:mm:ss`、`tags`、`cover`、`sticky`）。
- **Sveltia CMS（`/admin/`）**：`source/admin/config.yml` 仍指向 `source/_posts` 与缤纷云图床，**无需改动**。
- **Flutter 博客后台 App**：仍读写 `source/_posts`、向 `source/images/uploads` 上传图片，**无需改动**；构建时自动发布到站点。
- **改样式**：编辑 `themes/butterfly/source/css/custom.css`，并在 `themes/butterfly/_config.yml` 的 `inject.head` 里把 `/css/custom.css?v=...` 的版本号加一（当前 `20261221g`）。
- **改站点/主题配置**：`_config.yml`、`themes/butterfly/_config.yml` 继续是配置源；`src/` 里的模板会读取它们。
- **改主题基础样式/JS**：基础 CSS 源在 `src/assets/css/index.css`，基础 JS 在 `src/assets/js/`；纯净版备份仍在 Hexo 备份分支里。
- **页脚**：`src/components/Footer.astro`，框架展示为 `Astro`（`https://astro.build`），主题保留 `Butterfly` 署名。
- **构建部署**：向 `source` 分支 push 后，GitHub Actions（`.github/workflows/deploy.yml`）用 Node 24 执行 `npm ci && npm run build`，并把 `dist/` 发布到 `main` 分支。

## 本地构建 / 预览

需要 Node.js ≥ 22.23.4（推荐 24 或 26）。

```powershell
npm install
npm run build     # prepare-assets -> astro build -> postbuild（外链/图床/WebP/CSS 哈希）
npm run dev       # 本地开发 http://localhost:4321
npm run preview   # 预览构建产物
```

> 注意：`src/lib` 在构建开始时一次性读取文章与配置；本地 `npm run dev` 新增/大改文章后建议重启 dev。

## 2026-12-21 性能优化尝试结果

| 项目 | 做法 | 结果 |
|---|---|---|
| CSS / JS 纳入构建源 | `public/css/index.css`、`public/js/{main,utils,local-search}.js` 移入 `src/assets/`，由 Vite 处理；CSS 压缩 + 内容哈希，JS 原样 + 内容哈希；`custom.css` 仍单独复制并用 `?v=` 控制缓存 | `index.css` 138.1KB → 113.4KB（gzip 18.1 → 17.0KB）；HTML 引用变为 `/_astro/index.<hash>.css` 等，可长期缓存；修复了原 CSS 中 `var(-highlight-bg)` 拼写错误（`--highlight-bg`，阅读模式视觉不变） |
| 本地图片优化 | `sharp` 在 postbuild 把 HTML/CSS 引用的 `/images/*.jpg|png`（≥8KB）生成 WebP（质量 82），引用改指 `.webp`，原图保留供 Open Graph / 回退 | 背景图 151KB → 114.7KB，头像 75.7KB → 41.7KB（共约 −68KB raw / −65KB gzip）；缤纷云图床远程图仍走 CoreIX 参数，不重复处理 |
| View Transitions | `custom.css` 增加跨文档 `@view-transition { navigation: auto; }` 与 0.18s 淡入淡出，`prefers-reduced-motion` 下关闭 | Chrome 等支持的浏览器切页有轻微过渡；旧浏览器自动忽略；不改任何 JS / 页面结构 |
| Pagefind 搜索 | 试过 `pagefind@1.6.0` + `data-pagefind-body` + 自定义同款搜索弹窗，实测后**放弃** | 原因：中文按单字切分/匹配，出现误报（“不存在”命中 3 篇）与漏报（“win11”少 1 篇，中文紧邻英文分词问题）；首搜还需加载 wasm/worker/多分片，对 24 篇小站不如现有 `search.xml` 精确、轻量。因此保留现有 `/search.xml` + `local-search.js`（已纳入 Vite 哈希），搜索弹窗外观/行为不变 |
| 替换 hexo-util 兼容层 | 把用到的 `escapeHTML/unescapeHTML/stripHTML/slugize/encodeURL/tocObj/highlight/Color/isExternalLink` 从 `hexo-util@2.7.0` 提取为 `src/lib/vendor/hexo-util/`（ESM，MIT，保留 LICENSE）；用 `split` 自实现替换 `hexo-front-matter`；`url.parse` 换成 WHATWG URL 消除弃用警告 | 移除依赖 `hexo-util`、`hexo-front-matter`（及一批旧子依赖），新增直接依赖 `htmlparser2@7.2.0`；输出与替换前逐字节对比一致（65 个页面 + `search.xml` MD5 相同） |
| 清理无用资源 | 删除 `public` 中未引用的 `var.css`、`Lete.js`、`tw_cn.js`、`algolia.js`、旧 img 占位图 | 减少仓库与部署体积；第一屏无影响 |
| 依赖 | 运行时：`astro`、`marked@4.3.0`、`highlight.js@11.12.0`、`js-yaml`、`htmlparser2@7.2.0`；开发：`sharp` | `marked` / `highlight.js` 仍锁定版本以保证 Markdown/代码高亮输出与旧站一致 |

**关于“性能”**：资源哈希与 WebP 让首屏少约 65KB（gzip）并能长期缓存；CSS 压缩省约 25KB raw；站点 HTML/CSS/JS 整体结构没变，所以渲染速度基本不变。构建/CI 速度与迁移后一致（本地约 3–5 秒，CI build job 约 20–25 秒）。

## 与 Hexo 的对应关系

- Markdown 渲染：`marked@4.3.0` + 提取的 hexo-util 函数，保持标题锚点、代码高亮（`<figure class="highlight ...">`、行号、复制按钮）、TOC、图片说明（`img-caption-wrap`）、相对图片路径改写（`hexo-asset-image`）、外链 `target="_blank" rel="noopener"`、站内图床图片 `?w=1280&q=80&fmt=webp` 参数等输出一致。
- 路由：文章永久链接 `/:year/:month/:day/:title/`、`/page/N/`、`/archives/` 及年/月/分页、`/tags/`、`/tags/<slug>/`、`/categories/`、`/search/`、`/search.xml` 全部保留。
- 原 `scripts/` 里的 `image-caption-filter.js`、`cdn-image-optimize.js` 逻辑已分别移植到 `src/lib/markdown.ts` 与 `scripts/postbuild.mjs`。

## 备份与回滚（Hexo 旧版）

迁移前的完整 Hexo 版本已保存在远端：

- Tag：`hexo-backup-20261221`（指向 `c199a9c`）
- 分支：`backup/hexo-source-20261221`（完整 Hexo 源码、主题、CMS、旧 Actions 工作流）
- 分支：`backup/hexo-pages-20261221`（迁移前 `main` 上已部署的静态页面）

需要回滚时（在仓库根目录）：

```powershell
# 1) 把 Hexo 源码恢复为 source 分支（同时恢复旧 Hexo 构建工作流）
git push origin backup/hexo-source-20261221:source --force

# 2) 可选：立刻恢复当时已部署的静态页（不等 CI 重建）
git push origin backup/hexo-pages-20261221:main --force

# 3) 之后可以在 GitHub Actions 里手动重跑一次旧工作流；之后 CMS / App 照旧工作
```

只想临时看旧页面：`git push origin backup/hexo-pages-20261221:main --force` 即可；恢复 Astro 版时重新推送 `source` 触发 CI 即可。
