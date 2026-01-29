import net from 'net';

const client = new net.Socket();
const port = 1025;
const host = 'localhost';

console.log('Connecting to Postmortem...');

client.connect(port, host, () => {
    console.log('Connected! Sending email...');
    
    // Determine the sequence of commands
    // We use a small delay between writes to ensure the server processes them
    const commands = [
        'EHLO test-client\r\n',
        'MAIL FROM: <founder@startup.com>\r\n',
        'RCPT TO: <user@example.com>\r\n',
        'DATA\r\n',
        'Subject: It Works!\r\nFrom: Founder <founder@startup.com>\r\nTo: User <user@example.com>\r\n\r\n<h1>Hello from the Chaos Engine!</h1>\r\nThis is a test email.\r\n.\r\n',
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