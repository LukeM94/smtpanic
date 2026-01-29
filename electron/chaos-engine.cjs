const net = require('net');
const { simpleParser } = require('mailparser');

class ChaosEngine {
  constructor(mainWindow) {
    this.window = mainWindow;
    this.port = 1025; // Default
    this.mode = 'HEALTHY'; // HEALTHY, TIMEOUT, DROP, REJECT
    this.emails = []; // In-memory storage only
    this.maxRetries = 5;
    this.retryCount = 0;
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

    this.server.listen(this.port, '127.0.0.1', () => {
      console.log(`⚰️ Postmortem listening on 127.0.0.1:${this.port}`);
      // Notify renderer of the port being used
      if (this.window && this.window.webContents) {
        this.window.webContents.send('server-ready', { port: this.port });
      }
    });
  }

  handleConnection(socket) {
    const clientId = Date.now();
    console.log(`[${clientId}] New Connection`);

    // CHAOS MODE: TIMEOUT (Hang)
    if (this.mode === 'TIMEOUT') {
      console.log(`[${clientId}] Simulating HANG...`);
      return; // Do nothing.
    }

    // CHAOS MODE: REJECT (Hard Fail)
    if (this.mode === 'REJECT') {
      socket.write('554 5.7.1 Service unavailable\r\n');
      socket.end();
      this.logFailure(clientId, 'Hard Reject (554)');
      return;
    }

    // Normal Handshake
    socket.write('220 Postmortem Ready\r\n');

    let dataBuffer = '';

    socket.on('data', (chunk) => {
      const command = chunk.toString();
      dataBuffer += command;

      // CHAOS MODE: DROP (Kill connection mid-stream)
      if (this.mode === 'DROP' && command.includes('DATA')) {
        console.log(`[${clientId}] Simulating DROP...`);
        socket.destroy();
        this.logFailure(clientId, 'Connection Reset at DATA');
        return;
      }

      // Standard SMTP State Machine
      if (command.startsWith('EHLO') || command.startsWith('HELO')) {
        socket.write('250-Hello\r\n250 OK\r\n');
      } 
      else if (command.startsWith('MAIL FROM')) {
        socket.write('250 OK\r\n');
      } 
      else if (command.startsWith('RCPT TO')) {
        socket.write('250 OK\r\n');
      } 
      else if (command.startsWith('DATA')) {
        socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
      } 
      else if (command.includes('\r\n.\r\n')) {
        socket.write('250 OK: Queued\r\n');
        this.processEmail(dataBuffer, clientId);
        dataBuffer = '';
      } 
      else if (command.startsWith('QUIT')) {
        socket.write('221 Bye\r\n');
        socket.end();
      }
    });
  }

  async processEmail(rawString, id) {
    try {
      const emailContent = rawString.substring(rawString.indexOf('DATA') + 4);
      const parsed = await simpleParser(emailContent);
      
      const emailObj = {
        id: id,
        subject: parsed.subject || '(No Subject)',
        from: parsed.from?.text || 'Unknown',
        html: parsed.html || parsed.textAsHtml || '<p>No content</p>',
        status: 'DELIVERED', // Success
        timestamp: new Date()
      };
      
      this.emails.unshift(emailObj); // Add to memory
      this.window.webContents.send('email-update', emailObj); // Send to UI
      
    } catch (err) {
      console.error('Parse Error', err);
    }
  }

  logFailure(id, reason) {
    // Send a "Failed" event to the UI so the user sees *why* it died
    const failObj = {
      id: id,
      subject: '(Connection Failed)',
      from: 'System',
      html: `<h2 style="color:red">Failed: ${reason}</h2>`,
      status: 'FAILED',
      reason: reason,
      timestamp: new Date()
    };
    this.window.webContents.send('email-update', failObj);
  }

  setChaosMode(mode) {
    this.mode = mode;
    console.log(`Switched to mode: ${mode}`);
  }
}

module.exports = ChaosEngine;