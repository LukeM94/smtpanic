const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const net = require('net');

// Mock BrowserWindow for testing
const mockWindow = {
  webContents: {
    send: (channel, data) => {
      mockWindow.lastMessage = { channel, data };
    }
  },
  lastMessage: null
};

// Import the ChaosEngine
const ChaosEngine = require('../electron/chaos-engine.cjs');

describe('ChaosEngine', () => {
  let engine;

  before(async () => {
    engine = new ChaosEngine(mockWindow);
    engine.port = 10025; // Use high port for testing
    await engine.start();
    // Wait for server to start
    await new Promise(resolve => setTimeout(resolve, 20));
  });

  after(() => {
    if (engine && engine.server) {
      engine.server.close();
    }
  });

  describe('Mode switching', () => {
    it('should start in HEALTHY mode', () => {
      assert.strictEqual(engine.mode, 'HEALTHY');
    });

    it('should switch to TIMEOUT mode', () => {
      engine.setChaosMode('TIMEOUT');
      assert.strictEqual(engine.mode, 'TIMEOUT');
    });

    it('should switch to DROP mode', () => {
      engine.setChaosMode('DROP');
      assert.strictEqual(engine.mode, 'DROP');
    });

    it('should switch to REJECT mode', () => {
      engine.setChaosMode('REJECT');
      assert.strictEqual(engine.mode, 'REJECT');
    });

    it('should switch to LATENCY mode', () => {
      engine.setChaosMode('LATENCY');
      assert.strictEqual(engine.mode, 'LATENCY');
    });

    it('should switch back to HEALTHY mode', () => {
      engine.setChaosMode('HEALTHY');
      assert.strictEqual(engine.mode, 'HEALTHY');
    });
  });

  describe('Failure-rate controls', () => {
    it('should bypass chaos when failure rate is 0%', (t, done) => {
      engine.setChaosSettings({ failureRatePct: 0 });
      engine.setChaosMode('REJECT');

      const client = net.createConnection({ port: engine.port });
      client.on('data', (data) => {
        const response = data.toString();
        assert.ok(response.includes('220'), 'Should behave like HEALTHY when chaos chance is 0%');
        client.end();
        engine.setChaosSettings({ failureRatePct: 100 });
        engine.setChaosMode('HEALTHY');
        done();
      });

      client.on('error', done);
    });
  });

  describe('HEALTHY mode - SMTP handshake', () => {
    it('should respond with 220 greeting', (t, done) => {
      engine.setChaosMode('HEALTHY');
      
      const client = net.createConnection({ port: engine.port }, () => {
        // Connection established
      });

      client.on('data', (data) => {
        const response = data.toString();
        assert.ok(response.includes('220'), 'Should receive 220 greeting');
        client.end();
        done();
      });

      client.on('error', done);
    });

    it('should respond to EHLO command', (t, done) => {
      engine.setChaosMode('HEALTHY');
      
      const client = net.createConnection({ port: engine.port }, () => {
        // Wait for greeting first
      });

      let step = 0;
      client.on('data', (data) => {
        const response = data.toString();
        if (step === 0) {
          // Got greeting, send EHLO
          client.write('EHLO localhost\r\n');
          step++;
        } else if (step === 1) {
          assert.ok(response.includes('250'), 'Should receive 250 OK');
          client.end();
          done();
        }
      });

      client.on('error', done);
    });

    it('should survive abrupt client disconnects', (t, done) => {
      engine.setChaosMode('HEALTHY');

      const firstClient = net.createConnection({ port: engine.port }, () => {
        firstClient.destroy();
      });

      firstClient.on('error', (err) => {
        if (err.code !== 'ECONNRESET') {
          done(err);
        }
      });

      firstClient.on('close', () => {
        const secondClient = net.createConnection({ port: engine.port });
        secondClient.on('data', (data) => {
          assert.ok(data.toString().includes('220'), 'Engine should still accept new connections');
          secondClient.end();
          done();
        });
        secondClient.on('error', done);
      });
    });
  });

  describe('REJECT mode', () => {
    it('should immediately reject with 554', (t, done) => {
      engine.setChaosMode('REJECT');
      
      const client = net.createConnection({ port: engine.port }, () => {
        // Connection established
      });

      client.on('data', (data) => {
        const response = data.toString();
        assert.ok(response.includes('554'), 'Should receive 554 rejection');
        client.end();
        done();
      });

      client.on('error', done);
    });

    it('should log failure to UI', (t, done) => {
      engine.setChaosMode('REJECT');
      mockWindow.lastMessage = null;
      
      const client = net.createConnection({ port: engine.port }, () => {
        // Connection established
      });

      // Must consume data for socket to close properly
      client.on('data', () => {
        client.end();
      });

      client.on('close', () => {
        // Check the message was sent to UI
        assert.ok(mockWindow.lastMessage, 'Should send message to window');
        assert.strictEqual(mockWindow.lastMessage.channel, 'email-update');
        assert.strictEqual(mockWindow.lastMessage.data.status, 'FAILED');
        done();
      });

      client.on('error', () => {
        // Expected - connection will be closed
      });
    });
  });

  describe('TIMEOUT mode', () => {
    it('should not respond (hang)', (t, done) => {
      engine.setChaosMode('TIMEOUT');
      
      const client = net.createConnection({ port: engine.port }, () => {
        // Connection established - start timer
        const timeout = setTimeout(() => {
          // If we get here without data, the timeout is working
          client.destroy();
          done();
        }, 50);

        client.on('data', () => {
          clearTimeout(timeout);
          client.destroy();
          done(new Error('Should not receive any data in TIMEOUT mode'));
        });
      });

      client.on('error', (err) => {
        if (err.code !== 'ECONNRESET') {
          done(err);
        }
      });
    });

    it('should stop active TIMEOUT experiments via kill-switch', (t, done) => {
      engine.setChaosMode('TIMEOUT');
      const client = net.createConnection({ port: engine.port });

      let response = '';
      client.on('data', (data) => {
        response += data.toString();
      });

      client.on('connect', () => {
        setTimeout(() => {
          const result = engine.stopActiveExperiments('Manual test stop');
          assert.ok(result.stoppedCount >= 1, 'Should stop at least one active chaos connection');
        }, 20);
      });

      client.on('close', () => {
        assert.ok(response === '' || response.includes('421'), 'Socket should close cleanly after kill-switch');
        engine.setChaosMode('HEALTHY');
        done();
      });

      client.on('error', (err) => {
        if (err.code !== 'ECONNRESET') {
          done(err);
        }
      });
    });

    it('should call kill-switch automatically when switching to HEALTHY', () => {
      engine.setChaosMode('TIMEOUT');
      const original = engine.stopActiveExperiments.bind(engine);
      let called = false;

      engine.stopActiveExperiments = (...args) => {
        called = true;
        return original(...args);
      };

      engine.setChaosMode('HEALTHY');
      assert.ok(called, 'Switching to HEALTHY should invoke stopActiveExperiments');

      engine.stopActiveExperiments = original;
    });
  });

  describe('LATENCY mode', () => {
    it('should delay greeting response', (t, done) => {
      engine.setChaosSettings({ failureRatePct: 100, latencyMs: 100, jitterMs: 0 });
      engine.setChaosMode('LATENCY');

      const startedAt = Date.now();
      const client = net.createConnection({ port: engine.port });
      client.once('data', (data) => {
        const elapsed = Date.now() - startedAt;
        const response = data.toString();
        assert.ok(response.includes('220'), 'Should still provide SMTP greeting');
        assert.ok(elapsed >= 80, `Expected delayed response in LATENCY mode, got ${elapsed}ms`);
        client.end();
        engine.setChaosMode('HEALTHY');
        done();
      });

      client.on('error', done);
    });
  });
});

// Run with: node --test tests/chaos-engine.test.cjs
