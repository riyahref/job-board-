const net = require('net');

/** A real SMTP conversation on a local port. `silent` accepts connections and never answers. */
module.exports = async function mailServer({ silent = false, port = 0 } = {}) {
  const messages = [];
  const sockets = new Set();
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => {});
    if (silent) return;
    let data = null;
    socket.write('220 test ESMTP\r\n');
    let buffer = '';
    socket.on('data', (chunk) => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (data !== null) {
          if (line === '.') {
            messages.push(data.replace(/=\r\n/g, '').replace(/=3D/g, '='));
            data = null;
            socket.write('250 stored\r\n');
          } else data += `${line}\r\n`;
        } else if (/^DATA/i.test(line)) {
          data = '';
          socket.write('354 go\r\n');
        } else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n');
        else socket.write('250 ok\r\n');
      }
    });
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  const before = process.env.EMAIL_PORT;
  process.env.EMAIL_PORT = String(server.address().port);
  return {
    messages,
    async next(match) {
      for (let i = 0; i < 60; i += 1) {
        const found = messages.find((m) => match.test(m));
        if (found) return found;
        await new Promise((r) => setTimeout(r, 50));
      }
      throw new Error(`No email matching ${match}`);
    },
    close() {
      process.env.EMAIL_PORT = before;
      sockets.forEach((s) => s.destroy());
      return new Promise((r) => server.close(r));
    },
  };
};
