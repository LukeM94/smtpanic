const net = require('net');
const { simpleParser } = require('mailparser');

class ChaosEngine {
  constructor(mainWindow, db) {
    this.window = mainWindow;
    this.db = db;
    this.port = 1025; // Default
    this.mode = 'HEALTHY'; // HEALTHY, TIMEOUT, DROP, REJECT
    this.maxRetries = 5;
    this.retryCount = 0;
    this.timeoutMs = 30000;
  }

  async start() {
    this.server = net.createServer((socket) => this.handleConnection(socket));
    
    // Handle port conflicts gracefully with exponential backoff
    this.server.on('error', (e) => {
      if (e.code === 'EADDRINUSE') {
        this.retryCount++;
        if (this.retryCount > this.maxRetries) {
          console.error(`⚰️ Failed to bind after ${this.maxRetries} attempts. Trying alternate port.`);
          this.port = this.port + 1; // Try next port
          this.retryCount = 0;
        }
        const delay = Math.min(1000 * Math.pow(2, this.retryCount - 1), 5000);
        console.log(`Port ${this.port} busy, retry ${this.retryCount}/${this.maxRetries} in ${delay}ms...`);
        setTimeout(() => {
          this.server.close();
          this.server.listen(this.port, '127.0.0.1');
        }, delay);
      } else {
        console.error('Server error:', e);
      }
    });

    this.server.on('listening', () => {
      console.log(`⚰️ Postmortem listening on 127.0.0.1:${this.port}`);
      if (this.window && this.window.webContents) {
        this.window.webContents.send('server-ready', { host: '127.0.0.1', port: this.port });
      }
    });

    this.server.listen(this.port, '127.0.0.1');
  }

  handleConnection(socket) {
    const clientId = Date.now();
    const conversationLog = [];
    console.log(`[${clientId}] New Connection`);

    const writeAndLog = (message) => {
      conversationLog.push(`S: ${message.trimEnd()}`);
      socket.write(message);
    };

    const logClientLine = (line, prefix = 'C') => {
      conversationLog.push(`${prefix}: ${line}`);
    };

    // CHAOS MODE: TIMEOUT (Hang)
    if (this.mode === 'TIMEOUT') {
      console.log(`[${clientId}] Simulating HANG...`);
      conversationLog.push('S: (No response - simulating timeout)');
      this.logFailure(clientId, 'Connection Timeout', conversationLog.join('\n'));
      socket.setTimeout(this.timeoutMs, () => {
        socket.destroy();
      });
      return; // Do nothing.
    }

    // CHAOS MODE: REJECT (Hard Fail)
    if (this.mode === 'REJECT') {
      writeAndLog('554 5.7.1 Service unavailable\r\n');
      socket.end();
      this.logFailure(clientId, 'Hard Reject (554)', conversationLog.join('\n'));
      return;
    }

    // Normal Handshake
    writeAndLog('220 Postmortem Ready\r\n');

    let buffer = '';
    let inData = false;
    let dataLines = [];

    const flushEmail = () => {
      const emailContent = dataLines.join('\r\n');
      writeAndLog('250 OK: Queued\r\n');
      this.processEmail(emailContent, clientId, conversationLog.join('\n'));
      dataLines = [];
      inData = false;
    };

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\r\n');
      buffer = lines.pop();

      for (const line of lines) {
        if (inData) {
          if (line === '.') {
            logClientLine('.');
            flushEmail();
            continue;
          }

          const unstuffed = line.startsWith('..') ? line.slice(1) : line;
          logClientLine(unstuffed, 'D');
          dataLines.push(unstuffed);
          continue;
        }

        if (line === '') {
          continue;
        }

        logClientLine(line);
        const upper = line.toUpperCase();

        // CHAOS MODE: DROP (Kill connection mid-stream)
        if (this.mode === 'DROP' && upper.startsWith('DATA')) {
          console.log(`[${clientId}] Simulating DROP...`);
          conversationLog.push('S: (Connection dropped)');
          socket.destroy();
          this.logFailure(clientId, 'Connection Reset at DATA', conversationLog.join('\n'));
          return;
        }

        // Standard SMTP State Machine
        if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
          writeAndLog('250-Hello\r\n250 OK\r\n');
        } else if (upper.startsWith('MAIL FROM')) {
          writeAndLog('250 OK\r\n');
        } else if (upper.startsWith('RCPT TO')) {
          writeAndLog('250 OK\r\n');
        } else if (upper.startsWith('DATA')) {
          writeAndLog('354 End data with <CR><LF>.<CR><LF>\r\n');
          inData = true;
          dataLines = [];
        } else if (upper.startsWith('RSET')) {
          inData = false;
          dataLines = [];
          writeAndLog('250 OK\r\n');
        } else if (upper.startsWith('NOOP')) {
          writeAndLog('250 OK\r\n');
        } else if (upper.startsWith('QUIT')) {
          writeAndLog('221 Bye\r\n');
          socket.end();
        } else {
          writeAndLog('502 Command not implemented\r\n');
        }
      }
    });
  }

async processEmail(emailContent, id, conversationLog) {
    try {
      console.log('=== DEBUG: Email Content ===');
      console.log('Email content to parse:', emailContent);
      
      const parsed = await simpleParser(emailContent);
      
      console.log('=== DEBUG: Headers Processing ===');
      console.log('parsed.headers exists?', !!parsed.headers);
      console.log('parsed.headers type:', typeof parsed.headers);
      console.log('parsed.headers is Map?', parsed.headers instanceof Map);
      console.log('parsed.headers size:', parsed.headers?.size);
      
      // Convert headers Map to plain object
      const headers = {};
      if (parsed.headers && parsed.headers instanceof Map) {
        console.log('Processing as Map, size:', parsed.headers.size);
        parsed.headers.forEach((value, key) => {
          console.log(`  Header: ${key} = ${value}`);
          headers[key] = Array.isArray(value) ? value.join(', ') : String(value);
        });
      } else if (parsed.headers && typeof parsed.headers === 'object') {
        console.log('Processing as object, keys:', Object.keys(parsed.headers));
        Object.entries(parsed.headers).forEach(([key, value]) => {
          console.log(`  Header: ${key} = ${value}`);
          headers[key] = Array.isArray(value) ? value.join(', ') : String(value);
        });
      }
      
      console.log('Final headers object keys:', Object.keys(headers));
      console.log('Final headers:', headers);
      
      const emailObj = {
        id: id,
        subject: parsed.subject || '(No Subject)',
        from: parsed.from?.text || 'Unknown',
        html: parsed.html || parsed.textAsHtml || '<p>No content</p>',
        status: 'DELIVERED', // Success
        timestamp: new Date(),
        headers: headers,
        conversationLog: conversationLog,
      };
      
      if (this.db) {
        await this.db.addEmail(emailObj);
      }
      if (this.window && this.window.webContents) {
        this.window.webContents.send('email-update', emailObj); // Send to UI
      }
      
    } catch (err) {
      console.error('Parse Error', err);
    }
  }

  logFailure(id, reason, conversationLog) {
    // Send a "Failed" event to the UI so the user sees *why* it died
    const failObj = {
      id: id,
      subject: '(Connection Failed)',
      from: 'System',
      html: `<h2 style="color:red">Failed: ${reason}</h2>`,
      status: 'FAILED',
      reason: reason,
      timestamp: new Date(),
      conversationLog: conversationLog,
    };
    if (this.db) {
      this.db.addEmail(failObj).catch((err) => {
        console.error('Failed to persist failure event', err);
      });
    }
    if (this.window && this.window.webContents) {
      this.window.webContents.send('email-update', failObj);
    }
  }

  setChaosMode(mode) {
    this.mode = mode;
    console.log(`Switched to mode: ${mode}`);
  }
}

module.exports = ChaosEngine;
