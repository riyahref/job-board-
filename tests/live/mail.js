const http = require('http');

/** A local stand-in for the Resend API. `silent` accepts requests and never answers. */
module.exports = async function mailServer({ silent = false, port = 0 } = {}) {
  const messages = [];
  const requests = [];
  const ids = new Map();
  const state = { answers: [] }; // Answers to give first: [status, body, headers], or 'lost' to store it and hang up.
  const server = http.createServer((req, res) => {
    let text = '';
    req.on('data', (chunk) => { text += chunk; });
    req.on('end', () => {
      const key = req.headers['idempotency-key'];
      const mail = JSON.parse(text);
      requests.push({ key, authorization: req.headers.authorization, mail });
      if (silent) return;
      const answer = state.answers.shift();
      if (Array.isArray(answer)) {
        res.writeHead(answer[0], { 'content-type': 'application/json', ...answer[2] }).end(JSON.stringify(answer[1]));
        return;
      }
      if (!ids.has(key)) {
        ids.set(key, `email-${ids.size + 1}-${Date.now()}`);
        messages.push(`To: ${mail.to}\nFrom: ${mail.from}\nSubject: ${mail.subject}\n\n${mail.html}`);
      }
      if (answer === 'lost') return void req.socket.destroy();
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ id: ids.get(key) }));
    });
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  const before = process.env.RESEND_API_URL;
  process.env.RESEND_API_URL = `http://127.0.0.1:${server.address().port}`;
  return {
    messages,
    requests,
    ids,
    state,
    async next(match) {
      for (let i = 0; i < 60; i += 1) {
        const found = messages.find((m) => match.test(m));
        if (found) return found;
        await new Promise((r) => setTimeout(r, 50));
      }
      throw new Error(`No email matching ${match}`);
    },
    close() {
      process.env.RESEND_API_URL = before;
      server.closeAllConnections();
      return new Promise((r) => server.close(r));
    },
  };
};
