import net from 'net';

const client = new net.Socket();
const parsedPort = Number.parseInt(process.env.SMTPANIC_SMTP_PORT || '', 10);
const port = Number.isFinite(parsedPort) ? parsedPort : 1026;
const host = process.env.SMTPANIC_SMTP_HOST || '127.0.0.1';

console.log(`Connecting to SMTPanic at ${host}:${port}...`);

client.connect(port, host, () => {
    console.log('Connected! Sending email...');
    
    // Determine the sequence of commands
    // We use a small delay between writes to ensure the server processes them
    const commands = [
        'EHLO test-client\r\n',
        'MAIL FROM: <founder@startup.com>\r\n',
        'RCPT TO: <user@example.com>\r\n',
        'DATA\r\n',
        'Date: ' + new Date().toISOString() + '\r\n' +
        'Subject: It Works!\r\n' +
        'From: Founder <founder@startup.com>\r\n' +
        'To: User <user@example.com>\r\n' +
        'Message-ID: <test-' + Date.now() + '@startup.com>\r\n' +
        'Content-Type: text/html; charset=utf-8\r\n' +
        'X-Mailer: SMTPanic Test Client\r\n' +
        'X-Custom-Header: Testing Headers Display\r\n' +
        '\r\n' +
        '<h1>Hello from the Chaos Engine!</h1>\r\n' +
        'This is a test email with proper headers.\r\n' +
        '.\r\n',
        'QUIT\r\n'
    ];

    let i = 0;
    
    function sendNext() {
        if (i < commands.length) {
            client.write(commands[i]);
            i++;
            setTimeout(sendNext, 100); // 100ms delay between commands
        }
    }

    sendNext();
});

client.on('data', (data) => {
    console.log('Server says: ' + data.toString().trim());
});

client.on('close', () => {
    console.log('Connection closed');
});

client.on('error', (err) => {
    console.error('Connection failed! Is the Electron app running?');
    console.error(err.message);
});
