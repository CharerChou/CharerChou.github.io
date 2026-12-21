import type { APIRoute } from 'astro';
import { postsByDateDesc } from '../lib/posts';

const noControlChars = (str: string) => str.replace(/[\x00-\x1F\x7F]/g, '');

export const GET: APIRoute = () => {
  let xml = '<?xml version="1.0" encoding="utf-8"?>\n<search> \n';
  for (const post of postsByDateDesc) {
    const encodedUrl = encodeURI(`/${post.route}/`);
    xml += '    <entry>\n';
    xml += `      <title>${post.title}</title>\n`;
    xml += `      <link href="${encodedUrl}"/>\n`;
    xml += `      <url>${encodedUrl}</url>\n`;
    xml += `      <content type="html"><![CDATA[${noControlChars(post.content)}]]></content>\n`;
    if (post.tags.length > 0) {
      xml += '        <tags>\n';
      for (const tag of post.tags) {
        xml += `            <tag> ${tag} </tag>\n`;
      }
      xml += '        </tags>\n';
    }
    xml += '    </entry>\n';
  }
  xml += '</search>\n';
  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
