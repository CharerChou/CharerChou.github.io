// 等价于 strip-indent@3 + min-indent 的实现
function minIndent(str) {
  const match = str.match(/^[ \t]*(?=\S)/gm);
  if (!match) return 0;
  return Math.min(...match.map((x) => x.length));
}

export default function stripIndent(str) {
  const indent = minIndent(str);
  if (indent === 0) return str;
  return str.replace(new RegExp(`^[ \\t]{${indent}}`, 'gm'), '');
}
