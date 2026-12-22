const http = require('http');

/** A local stand-in for the Brevo API. `silent` accepts requests and never answers. */
module.exports = async function mailServer({ silent = false, port = 0 } = {}) {
  const messages = [];
  const requests = [];
  const ids = [];
  const state = { answers: [] }; // Answers to give first: [status, body, headers], or 'lost' to store it and hang up.
  const server = http.createServer((req, res) => {
    let text = '';
    req.on('data', (chunk) => { text += chunk; });
    req.on('end', () => {
      const mail = JSON.parse(text);
      requests.push({ key: req.headers['api-key'], mail });
      if (silent) return;
      const answer = state.answers.shift();
      if (Array.isArray(answer)) {
        res.writeHead(answer[0], { 'content-type': 'application/json', ...answer[2] }).end(JSON.stringify(answer[1]));
        return;
      }
      const id = `email-${ids.length + 1}-${Date.now()}@test`;
      ids.push(id);
      messages.push(`To: ${mail.to[0].email}\nFrom: ${mail.sender.email}\nSubject: ${mail.subject}\n\n${mail.htmlContent}`);
      if (answer === 'lost') return void req.socket.destroy();
      res.writeHead(201, { 'content-type': 'application/json' }).end(JSON.stringify({ messageId: `<${id}>` }));
    });
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  const before = process.env.BREVO_API_URL;
  process.env.BREVO_API_URL = `http://127.0.0.1:${server.address().port}`;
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
      process.env.BREVO_API_URL = before;
      server.closeAllConnections();
      return new Promise((r) => server.close(r));
    },
  };
};
