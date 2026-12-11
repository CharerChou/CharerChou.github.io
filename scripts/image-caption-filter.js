'use strict';

/**
 * 给正文里的每张图片下方加一行“图片名”。
 *
 * 规则：
 * - 优先用 Markdown 的 alt 文本（大多数文章的 alt 就是截图名/描述）；
 * - alt 为空时，退回到 URL 里的文件名（去掉扩展名、做 URL 解码）；
 * - 已经有 <figure><figcaption> 的图片不重复加；
 * - 标记了 data-no-caption 或带 avatar/emoji/icon 类的图片跳过。
 *
 * 之所以包一层 <span>（而不是 <figure>），是因为 Markdown 渲染出的图片常常在 <p> 里，
 * 往里塞块级 <figure> 会破坏页面结构；<span> 在 <p> 里是合法的。
 */
hexo.extend.filter.register('after_post_render', (data) => {
  if (!data || typeof data.content !== 'string' || !data.content.includes('<img')) {
    return data;
  }

  const html = data.content;

  // 先标出已有的 <figure>…</figure> 区间，跳过里面的图片
  const figureRanges = [];
  const figureRe = /<figure\b[^>]*>[\s\S]*?<\/figure>/gi;
  let figureMatch;

  while ((figureMatch = figureRe.exec(html)) !== null) {
    figureRanges.push([figureMatch.index, figureMatch.index + figureMatch[0].length]);
  }

  const insideFigure = (index) =>
    figureRanges.some(([start, end]) => index > start && index < end);

  data.content = html.replace(/<img\b[^>]*>/gi, (tag, offset) => {
    if (insideFigure(offset)) return tag;
    if (/data-no-caption/i.test(tag)) return tag;
    if (/\bavatar\b|\bemoji\b|\bicon\b/i.test(tag)) return tag;

    const srcMatch =
      tag.match(/\bsrc\s*=\s*"([^"]*)"/i) || tag.match(/\bsrc\s*=\s*'([^']*)'/i);

    if (!srcMatch) return tag;

    const altMatch =
      tag.match(/\balt\s*=\s*"([^"]*)"/i) || tag.match(/\balt\s*=\s*'([^']*)'/i);

    let label = altMatch ? altMatch[1].trim() : '';

    if (!label) {
      let name = (srcMatch[1].split('?')[0].split('/').pop() || '').trim();

      try {
        name = decodeURIComponent(name);
      } catch {
        // 保持原样
      }

      label = name.replace(/\.[a-z0-9]{1,6}$/i, '');
    }

    if (!label) return tag;

    return `<span class="img-caption-wrap">${tag}<span class="img-caption">${label}</span></span>`;
  });

  return data;
});

// 图片被误写进标题（例如 Markdown 以 "# ![...]" 开头）时，标题文字会变成图片说明并出现在文章目录里。
// 这里在渲染后把"只包含图片、没有其它文字"的标题还原为普通段落，避免污染目录。
hexo.extend.filter.register('after_post_render', (data) => {
  data.content = data.content.replace(
    /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g,
    (match, level, inner) => {
      if (!/<img\b/i.test(inner)) return match;

      const textOnly = inner
        .replace(/<span class="img-caption">[\s\S]*?<\/span>/g, '')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .trim();

      return textOnly ? match : `<p>${inner}</p>`;
    }
  );

  return data;
});
