# Astro 版博客说明（2026-12-21 迁移）

本站已从 Hexo + Butterfly 迁移到 **Astro** 构建，**页面外观、DOM、CSS、JS 与迁移前保持一致**（未采用 Shirone 的视觉样式；按你的选择：外观 100% 不变，只换 Astro 引擎）。

## 目录结构

```
astro.config.mjs            Astro 配置
src/
  lib/                      构建期数据与渲染逻辑
    config.ts               读取 _config.yml、themes/butterfly/_config.yml、语言包
    date.ts                 日期解析（Asia/Shanghai）与格式化
    markdown.ts             Markdown 渲染（marked 4 + Hexo 代码高亮 + 图片说明 + 文章资源图改写 + TOC）
    posts.ts                文章读取、标签、归档、分页、相关推荐
    seo.ts                  head 里的 meta / Open Graph / GLOBAL_CONFIG 输出
    head-snippets.ts        从原 Hexo 输出提取的 head 内联片段
  components/               Astro 组件（Layout/Header/Aside/PostItem/...）
  pages/                    路由：首页、文章、归档、标签、分类、搜索、search.xml
scripts/
  prepare-assets.mjs        构建前复制资源（custom.css / admin / images / 文章资源文件夹）
  postbuild.mjs             构建后处理 HTML（站内外链 target/rel、图床 URL 压缩参数）
public/                     静态资源（编译好的 CSS/JS/字体/图标、自定义 JS 脚本）
  css/index.css, var.css    Butterfly 编译后的样式（原样保留）
  js/                       原主题 JS（main.js、utils.js、local-search.js 等）
  pluginsSrc/               Fancybox / FontAwesome / Share.js / fjGallery
  img/                      404、头像等静态图
  css/custom.css            构建时从 themes/butterfly/source/css/custom.css 复制（不提交）
  images/                   构建时从 source/images 复制（不提交，含 App 上传到 source/images/uploads 的图片）
  admin/                    构建时从 source/admin 复制（Sveltia CMS，不提交）
  YYYY/MM/DD/<slug>/        构建时从 source/_posts/<slug>/ 复制文章资源文件夹（不提交）
source/
  _posts/*.md               文章源文件（沿用 Hexo 的 front matter：title/date/tags/cover/sticky）
  images/                   站点图片（头像、背景等）与 Flutter App 上传的图片
  admin/                    Sveltia CMS 源码（config.yml、index.html、svelte-cms.js、sw.js、custom.js 等）
  tags/ categories/ search/ 页面 front matter（标签/分类/搜索页）
themes/butterfly/
  _config.yml               主题配置（菜单、社交、侧栏、注入 custom.css 的版本号等，仍在这里改）
  source/css/custom.css     全部自定义样式，改完照旧提升 _config.yml 中 inject.head 的 ?v=
  languages/zh-CN.yml       文案
```

## 仍然照旧的工作流

- **写文章 / 改文章**：`source/_posts/*.md`，front matter 不变（`title`、`date: YYYY-MM-DD HH:mm:ss`、`tags`、`cover`、`sticky`）。
- **Sveltia CMS（`/admin/`）**：`source/admin/config.yml` 仍指向 `source/_posts` 与缤纷云图床，**无需改动**。
- **Flutter 博客后台 App**：仍读写 `source/_posts`、向 `source/images/uploads` 上传图片，**无需改动**；构建时自动发布到站点。
- **改样式**：编辑 `themes/butterfly/source/css/custom.css`，并在 `themes/butterfly/_config.yml` 的 `inject.head` 里把 `/css/custom.css?v=...` 的版本号加一，让浏览器/Pages 缓存刷新（与之前完全一样）。
- **改站点/主题配置**：`_config.yml`、`themes/butterfly/_config.yml` 继续是配置源；`src/` 里的模板会读取它们。
- **页脚**：`src/components/Footer.astro`，框架展示为 `Astro`（`https://astro.build`），主题保留 `Butterfly` 署名。
- **构建部署**：向 `source` 分支 push 后，GitHub Actions（`.github/workflows/deploy.yml`）用 Node 24 执行 `npm ci && npm run build`，并把 `dist/` 发布到 `main` 分支。

## 本地构建 / 预览

需要 Node.js ≥ 22.23.4（推荐 24 或 26）。

```powershell
npm install
npm run build     # prepare-assets -> astro build -> postbuild，输出到 dist/
npm run dev       # 本地开发 http://localhost:4321
npm run preview   # 预览构建产物
```

> 注意：`src/lib` 在构建开始时一次性读取文章与配置；本地 `npm run dev` 新增/大改文章后建议重启 dev。

## 与 Hexo 的对应关系

- Markdown 渲染：`marked@4.3.0` + `hexo-util` 的 `highlight` / `slugize` / `tocObj` / `escapeHTML` 等，保持标题锚点、代码高亮（`<figure class="highlight ...">`、行号、复制按钮）、TOC、图片说明（`img-caption-wrap`）、相对图片路径改写（`hexo-asset-image`）、外链 `target="_blank" rel="noopener"`、站内图床图片 `?w=1280&q=80&fmt=webp` 参数等输出一致。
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
