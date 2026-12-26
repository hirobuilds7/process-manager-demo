// Cloudflare Workers の入口。OpenNext が作る .open-next/worker.js の前で、壊れた URL だけを直して開き直させる
import next from './.open-next/worker.js';
import { readableUrl } from './src/lib/readable-url';

const worker = {
  fetch(request, env, ctx) {
    const url = readableUrl(request.url);
    return url ? Response.redirect(url, 302) : next.fetch(request, env, ctx);
  },
};
export default worker;
