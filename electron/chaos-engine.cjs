const net = require('net');
const { simpleParser } = require('mailparser');

function formatAddressObject(value) {
  if (!value || !Array.isArray(value.value)) {
    return null;
  }

  const addresses = value.value.map((entry) => {
    if (!entry || typeof entry !== 'object') {
      return null;
    }
    if (entry.name && entry.address) {
      return `${entry.name} <${entry.address}>`;
    }
    return entry.address || entry.name || null;
  }).filter(Boolean);

  if (addresses.length === 0) {
    return null;
  }

  return addresses.join(', ');
}

function normalizeHeaderValue(value) {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Buffer.isBuffer(value)) {
    return value.toString('utf8');
  }
  if (Array.isArray(value)) {
    return value.map((item) => normalizeHeaderValue(item)).join(', ');
  }
  if (typeof value === 'object') {
    const address = formatAddressObject(value);
    if (address) {
      return address;
    }
    if (typeof value.text === 'string') {
      return value.text;
    }
    if (typeof value.value === 'string') {
      return value.value;
    }
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }

  return String(value);
}

async function parseEmailWithTimeout(emailContent, timeoutMs) {
  let timeoutId = null;

  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(`Parser timeout after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([simpleParser(emailContent), timeoutPromise]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

class ChaosEngine {
  constructor(mainWindow, db) {
    this.window = mainWindow;
    this.db = db;
    this.host = '127.0.0.1';
    this.port = 1025;
    this.isListening = false;
    this.lastServerError = null;
    this.mode = 'HEALTHY';
    this.maxRetries = 5;
    this.retryCount = 0;
    this.timeoutMs = 30000;
    this.parseTimeoutMs = 5000;
    this.maxPort = 65535;
    this.failureRatePct = 100;
    this.latencyMs = 600;
    this.jitterMs = 200;
    this.connectionSeq = 0;
    this.activeSockets = new Map();
    this.validModes = new Set(['HEALTHY', 'TIMEOUT', 'DROP', 'REJECT', 'LATENCY']);
    this.metrics = {
      totalConnections: 0,
      totalFailures: 0,
      chaosAppliedConnections: 0,
    };
  }

  clampNumber(value, min, max, fallback) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
      return fallback;
    }
    return Math.max(min, Math.min(max, numeric));
  }

  shouldApplyChaos() {
    if (this.mode === 'HEALTHY') {
      return false;
    }
    if (this.failureRatePct <= 0) {
      return false;
    }
    if (this.failureRatePct >= 100) {
      return true;
    }
    return Math.random() * 100 < this.failureRatePct;
  }

  getLatencyDelayMs() {
    const jitterOffset = this.jitterMs > 0
      ? (Math.random() * 2 - 1) * this.jitterMs
      : 0;
    return Math.max(0, Math.round(this.latencyMs + jitterOffset));
  }

  async start() {
    this.server = net.createServer((socket) => this.handleConnection(socket));

    this.server.on('close', () => {
      this.isListening = false;
    });

    this.server.on('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        this.isListening = false;
        this.retryCount++;
        if (this.retryCount > this.maxRetries) {
          const nextPort = this.port + 1;
          if (nextPort > this.maxPort) {
            this.lastServerError = {
              code: 'EADDRRANGE',
              message: `No available SMTP ports left (attempted up to ${this.maxPort})`,
              host: this.host,
              port: this.port,
              timestamp: new Date().toISOString(),
            };
            if (this.window && this.window.webContents) {
              this.window.webContents.send('server-error', this.lastServerError);
            }
            console.error(this.lastServerError.message);
            return;
          }
          console.error(`Failed to bind after ${this.maxRetries} attempts. Trying alternate port ${nextPort}.`);
          this.port = nextPort;
          this.retryCount = 0;
        }
        const delay = Math.min(1000 * Math.pow(2, this.retryCount - 1), 5000);
        console.log(`Port ${this.port} busy, retry ${this.retryCount}/${this.maxRetries} in ${delay}ms...`);
        setTimeout(() => {
          this.server.close();
          this.server.listen(this.port, this.host);
        }, delay);
      } else {
        this.isListening = false;
        this.lastServerError = {
          code: error.code || 'UNKNOWN',
          message: error.message || String(error),
          host: this.host,
          port: this.port,
          timestamp: new Date().toISOString(),
        };
        if (this.window && this.window.webContents) {
          this.window.webContents.send('server-error', this.lastServerError);
        }
        console.error('Server error:', error);
      }
    });

    this.server.on('listening', () => {
      this.isListening = true;
      this.lastServerError = null;
      console.log(`⚰️ SMTPanic listening on ${this.host}:${this.port}`);
      if (this.window && this.window.webContents) {
        this.window.webContents.send('server-ready', this.getServerInfo());
      }
    });

    this.server.listen(this.port, this.host);
  }

  getServerInfo() {
    return {
      host: this.host,
      port: this.isListening ? this.port : null,
      error: this.lastServerError,
    };
  }

  logFailureForSocket(socket, reason) {
    const meta = this.activeSockets.get(socket);
    if (!meta || meta.failureLogged) {
      return;
    }
    meta.failureLogged = true;
    this.logFailure(meta.id, reason, meta.conversationLog.join('\n'));
  }

  stopActiveExperiments(reason = 'Manual stop') {
    let stoppedCount = 0;

    for (const [socket, meta] of this.activeSockets.entries()) {
      if (meta.modeAtConnect === 'HEALTHY' || socket.destroyed) {
        continue;
      }

      meta.conversationLog.push(`S: (Chaos manually stopped: ${reason})`);
      try {
        socket.write('421 4.7.0 Chaos experiment stopped by operator\r\n');
      } catch {
        // Ignore write errors while closing sockets.
      }
      socket.destroy();
      stoppedCount++;
    }

    if (stoppedCount > 0) {
      console.log(`Stopped ${stoppedCount} in-flight chaos connection(s).`);
    }

    return {
      stoppedCount,
      activeConnections: this.activeSockets.size,
    };
  }

  handleConnection(socket) {
    const clientId = `${Date.now()}-${++this.connectionSeq}`;
    this.metrics.totalConnections += 1;
    const applyChaos = this.shouldApplyChaos();
    const effectiveMode = applyChaos ? this.mode : 'HEALTHY';
    const isLatencyMode = effectiveMode === 'LATENCY';
    if (applyChaos) {
      this.metrics.chaosAppliedConnections += 1;
    }

    const conversationLog = [];
    const socketMeta = {
      id: clientId,
      modeAtConnect: effectiveMode,
      conversationLog,
      failureLogged: false,
    };
    this.activeSockets.set(socket, socketMeta);

    socket.on('error', (error) => {
      conversationLog.push(`S: (Socket error: ${error.code || error.message})`);
      console.warn(`[${clientId}] Socket error:`, error.code || error.message);
    });

    socket.on('close', () => {
      this.activeSockets.delete(socket);
    });

    console.log(`[${clientId}] New Connection`);

    const writeAndLog = (message) => {
      if (socket.destroyed) {
        return;
      }
      conversationLog.push(`S: ${message.trimEnd()}`);
      if (!isLatencyMode) {
        socket.write(message);
        return;
      }

      const delayMs = this.getLatencyDelayMs();
      conversationLog.push(`S: (Response delayed ${delayMs}ms)`);
      setTimeout(() => {
        if (!socket.destroyed) {
          socket.write(message);
        }
      }, delayMs);
    };

    const logClientLine = (line, prefix = 'C') => {
      conversationLog.push(`${prefix}: ${line}`);
    };

    if (!applyChaos && this.mode !== 'HEALTHY') {
      conversationLog.push(`S: (Bypassed ${this.mode} due to failure rate ${this.failureRatePct}%)`);
    }

    if (effectiveMode === 'TIMEOUT') {
      console.log(`[${clientId}] Simulating HANG...`);
      conversationLog.push('S: (No response - simulating timeout)');
      this.logFailureForSocket(socket, 'Connection Timeout');
      socket.setTimeout(this.timeoutMs, () => {
        conversationLog.push(`S: (Socket timeout after ${this.timeoutMs}ms)`);
        socket.destroy();
      });
      return;
    }

    if (effectiveMode === 'REJECT') {
      writeAndLog('554 5.7.1 Service unavailable\r\n');
      socket.end();
      this.logFailureForSocket(socket, 'Hard Reject (554)');
      return;
    }

    writeAndLog('220 SMTPanic Ready\r\n');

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

        if (effectiveMode === 'DROP' && upper.startsWith('DATA')) {
          console.log(`[${clientId}] Simulating DROP...`);
          conversationLog.push('S: (Connection dropped)');
          this.logFailureForSocket(socket, 'Connection Reset at DATA');
          socket.destroy();
          return;
        }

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
      const parsed = await parseEmailWithTimeout(emailContent, this.parseTimeoutMs);

      const headers = {};
      if (parsed.headers && parsed.headers instanceof Map) {
        parsed.headers.forEach((value, key) => {
          headers[key] = normalizeHeaderValue(value);
        });
      } else if (parsed.headers && typeof parsed.headers === 'object') {
        Object.entries(parsed.headers).forEach(([key, value]) => {
          headers[key] = normalizeHeaderValue(value);
        });
      }

      const emailObj = {
        id,
        subject: parsed.subject || '(No Subject)',
        from: parsed.from?.text || 'Unknown',
        html: parsed.html || parsed.textAsHtml || '<p>No content</p>',
        status: 'DELIVERED',
        timestamp: new Date(),
        headers,
        conversationLog,
      };

      if (this.db) {
        await this.db.addEmail(emailObj);
      }
      if (this.window && this.window.webContents) {
        this.window.webContents.send('email-update', emailObj);
      }
    } catch (error) {
      console.error('Parse Error', error);
      this.logFailure(id, 'Email Parse Failure', conversationLog);
    }
  }

  logFailure(id, reason, conversationLog) {
    this.metrics.totalFailures += 1;
    const failObj = {
      id,
      subject: '(Connection Failed)',
      from: 'System',
      html: `<h2 style="color:red">Failed: ${reason}</h2>`,
      status: 'FAILED',
      reason,
      timestamp: new Date(),
      conversationLog,
    };
    if (this.db) {
      this.db.addEmail(failObj).catch((error) => {
        console.error('Failed to persist failure event', error);
      });
    }
    if (this.window && this.window.webContents) {
      this.window.webContents.send('email-update', failObj);
    }
  }

  setChaosMode(mode) {
    if (!this.validModes.has(mode)) {
      return this.getDiagnostics();
    }
    const previousMode = this.mode;
    this.mode = mode;
    if (mode === 'HEALTHY' && previousMode !== 'HEALTHY') {
      this.stopActiveExperiments('Mode switched to HEALTHY');
    }
    console.log(`Switched to mode: ${mode}`);
    return this.getDiagnostics();
  }

  setChaosSettings(settings = {}) {
    if (Object.prototype.hasOwnProperty.call(settings, 'failureRatePct')) {
      this.failureRatePct = Math.round(
        this.clampNumber(settings.failureRatePct, 0, 100, this.failureRatePct)
      );
    }
    if (Object.prototype.hasOwnProperty.call(settings, 'latencyMs')) {
      this.latencyMs = Math.round(
        this.clampNumber(settings.latencyMs, 0, 3000, this.latencyMs)
      );
    }
    if (Object.prototype.hasOwnProperty.call(settings, 'jitterMs')) {
      this.jitterMs = Math.round(
        this.clampNumber(settings.jitterMs, 0, 1500, this.jitterMs)
      );
    }
    return this.getDiagnostics();
  }

  getDiagnostics() {
    return {
      server: this.getServerInfo(),
      mode: this.mode,
      port: this.port,
      timeoutMs: this.timeoutMs,
      failureRatePct: this.failureRatePct,
      effectiveFailureRatePct: this.mode === 'HEALTHY' ? 0 : this.failureRatePct,
      latencyMs: this.latencyMs,
      jitterMs: this.jitterMs,
      activeConnections: this.activeSockets.size,
      totalConnections: this.metrics.totalConnections,
      totalFailures: this.metrics.totalFailures,
      chaosAppliedConnections: this.metrics.chaosAppliedConnections,
    };
  }
}

module.exports = ChaosEngine;
