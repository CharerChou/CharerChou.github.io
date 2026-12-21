// 由 hexo-util@2.7.0 的 encode_url.js 转换而来（MIT License，见 LICENSE）
// 用 WHATWG URL 判断协议，避免 Node 对已弃用的 url.parse() 发出警告；输出行为与原来一致。
import { format } from 'node:url';
import { unescape } from 'node:querystring';

const hasProtocol = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

const encodeURL = (str) => {
  if (hasProtocol.test(str)) {
    const parsed = new URL(str);

    // Exit if input is a data url
    if (parsed.origin === 'null') return str;

    parsed.search = encodeURI(unescape(parsed.search));
    // preserve IDN
    return format(parsed, { unicode: true });
  }

  return encodeURI(unescape(str));
};

export default encodeURL;
