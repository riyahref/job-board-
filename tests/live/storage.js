/** A local stand-in for the Cloudinary HTTP API, used by the real SDK. It stores, serves and deletes files. */
const http = require('http');

module.exports = async ({ port = 0 } = {}) => {
  const files = new Map();
  const state = { fail: false };
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const url = new URL(req.url, 'http://x');
      const json = (status, value) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));
      if (state.failOnce) {
        state.failOnce = false;
        return void req.socket.destroy();
      }
      if (state.fail) return json(500, { error: { message: 'storage is down' } });
      if (url.pathname.endsWith('/upload')) {
        const text = body.toString('latin1');
        const id = /name="public_id"\r\n\r\n([^\r]+)/.exec(text)[1];
        const start = text.indexOf('%PDF');
        files.set(id, Buffer.from(text.slice(start, text.lastIndexOf('%%EOF') + 5), 'latin1'));
        return json(200, { public_id: id, secure_url: `https://permanent.example/${id}`, bytes: body.length });
      }
      if (url.pathname.endsWith('/download')) {
        const file = files.get(url.searchParams.get('public_id'));
        const expired = Number(url.searchParams.get('expires_at')) * 1000 < Date.now();
        return file && !expired ? res.writeHead(200, { 'content-type': 'application/pdf' }).end(file) : json(404, {});
      }
      if (url.pathname.endsWith('/destroy')) {
        const asked = decodeURIComponent(body.toString());
        state.lastDestroy = asked;
        for (const id of files.keys()) if (asked.includes(id)) files.delete(id);
        return json(200, { result: 'ok' });
      }
      return json(404, {});
    });
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return { files, state, url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) };
};
