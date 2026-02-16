# ⚰️ SMTPanic

[![GitHub tag](https://img.shields.io/github/v/tag/LukeM94/smtpanic)](https://github.com/LukeM94/smtpanic/releases) [![Buy Me a Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-donate-FFDD00?logo=buymeacoffee&logoColor=000)](https://buymeacoffee.com/lukemorton)

**The chaos engineering tool for email.**

Every dev has an SMTP trap (MailHog, Mailpit, etc.) to *view* emails locally.
**SMTPanic flips the model.**

It doesn't just display email — it simulates the *failure* to send it. Point your app at SMTPanic, choose a chaos mode, and verify that your retry logic, alerting, and fallback handling actually work — before your users find out they don't.

Open source and free. If it helps, please consider [buying a coffee](https://buymeacoffee.com/lukemorton).

---

## ⬇️ Download

Get the latest macOS, Windows, and Linux builds from GitHub Releases:

**[Download SMTPanic →](https://github.com/LukeM94/smtpanic/releases/latest)**

> Builds are unsigned. macOS and Windows will show a security warning on first launch.
>
> **macOS** — move to Applications, then run:
> ```bash
> xattr -dr com.apple.quarantine /Applications/SMTPanic.app
> ```
> **Windows** — click "More info" → "Run anyway" on the SmartScreen prompt.
> **Linux** — mark the AppImage executable: `chmod +x SMTPanic-*.AppImage`

---

## 💀 Chaos Modes

Switch modes from the dropdown. All modes support a **Chaos Chance** slider (0–100%) under **Chaos Tuning** to apply failures probabilistically.

### 🟢 HEALTHY — Normal Operation

Acts as a compliant SMTP server. Accepts email, stores it locally, displays it in the dashboard.

**Use for:** verifying email content, HTML rendering, headers, and links.

---

### 🟡 TIMEOUT — The Hang

Accepts the TCP connection, then goes completely silent. The connection stays open until the client gives up.

**Test for:** does your app hang the entire user request when the mail server stalls? In production, this turns a transient outage into a full-site slowdown.

---

### 🔴 DROP — Network Failure

Completes the SMTP handshake, then drops the connection the moment `DATA` arrives — simulating a mid-flight network reset (`ECONNRESET`).

**Test for:** does your background worker retry automatically, or does the email vanish forever?

---

### ⛔ REJECT — Hard Fail

Immediately rejects with `554 5.7.1 Service unavailable`.

**Test for:** does your app alert an admin, or does it fail silently and move on?

---

### 🔵 LATENCY — Slow and Unstable

Delays every SMTP response by a configurable base latency with random jitter, simulating a degraded mail provider without hard failures.

**Test for:** does your app surface slow-email warnings and stay responsive before a full outage hits?

---

## 🛟 Safety Controls

- **Stop active chaos** — immediately closes all in-flight chaos sockets.
- **Auto rollback** — switching any mode back to `HEALTHY` unwinds in-flight sessions automatically.
- **Chaos Tuning** — set Chaos Chance to `0%` to pass all traffic through cleanly without switching modes.
- **Clear inbox** — wipes locally stored messages for a clean run.

---

## 🔌 Integration Guide

Point your app at `localhost:1025`. No authentication or TLS required.

### Node.js (Nodemailer)

```js
const transport = nodemailer.createTransport({
  host: 'localhost',
  port: 1025,
  secure: false,
  ignoreTLS: true,
});
```

### Django (`settings.py`)

```python
EMAIL_BACKEND = 'django.core.mail.backends.smtp.EmailBackend'
EMAIL_HOST = 'localhost'
EMAIL_PORT = 1025
EMAIL_USE_TLS = False
```

### Laravel (`.env`)

```ini
MAIL_MAILER=smtp
MAIL_HOST=localhost
MAIL_PORT=1025
MAIL_ENCRYPTION=null
```

---

## 🔐 Security Notes

SMTPanic is a **local developer tool**.

- Binds to `127.0.0.1` only — never exposed on your network
- No `STARTTLS` support by design, for inspection and failure testing
- HTML email is sanitised with DOMPurify before rendering
- No telemetry, analytics, or outbound connections

**Do not expose port 1025 to the public internet.**

---

## 📊 Diagnostics & Retention

- **Copy diagnostics** — exports runtime state (mode, connections, totals, DB stats) as JSON for bug reports.
- **SMTP Config panel** — shows the active `host:port`, or `Unavailable` with an error reason if the listener fails to bind.
- **Email cap** — stored emails are capped at 1000 by default to prevent unbounded local growth. Override with `SMTPANIC_MAX_EMAILS` (minimum 100):

```bash
SMTPANIC_MAX_EMAILS=2000 npm run electron:start
```

---

## 🧯 Troubleshooting

### Port `1025` already in use

SMTPanic retries automatically and will move to the next available port. Check the **SMTP Config** panel for the active host:port and update your client config accordingly.

### SMTP Config shows `Unavailable`

An error reason is shown directly in the panel. Resolve the bind issue (usually a port conflict or a local permissions problem), and SMTPanic will pick up once the listener is healthy.

### Connection reset unexpectedly

Expected in `DROP` mode. Open the **Log** tab on the affected message to see the exact failure path.

### No emails showing up

1. Check the SMTP host:port in SMTPanic's **SMTP Config** panel matches what your app is pointing at.
2. Switch to `HEALTHY` and send a smoke-test email.
3. Use **Copy diagnostics** and include the output when filing a GitHub issue.

---

## 🛠 Architecture

SMTPanic has a split Electron architecture:

### The Chaos Engine
A raw Node.js TCP server in the Electron **Main Process**. Implements a deliberately failure-oriented SMTP state machine — no third-party SMTP library, just `net.createServer()` and a state machine that knows how to misbehave.

### The Dashboard
A React + Material UI dashboard in the **Renderer Process**. Communicates with the engine via contextBridge IPC.

```mermaid
graph LR
    A[Your App] -- SMTP --> B[Chaos Engine]
    B -- Timeout / Drop / Reject --> C[Failure logged to UI]
    B -- Healthy --> D[Parse & store email]
    D --> E[Dashboard]
```

### Stack

| Layer | Technology |
|---|---|
| Runtime | Electron v40 |
| SMTP engine | Node.js `net` (raw TCP) + `mailparser` |
| Frontend | React + Vite + Material UI |
| Storage | `lowdb` (local JSON, persisted to Electron user data) |
| Security | DOMPurify (HTML sanitisation), contextBridge IPC isolation |

### Directory Structure

```
smtpanic/
├── electron/
│   ├── main.cjs          # App lifecycle, IPC handlers
│   ├── chaos-engine.cjs  # The SMTP state machine
│   ├── database.cjs      # Local email storage
│   └── preload.cjs       # contextBridge API surface
├── src/
│   ├── App.tsx           # Dashboard
│   └── types.ts          # Shared types
└── tests/
    └── chaos-engine.test.cjs
```

---

## 🚀 Development Setup

### Prerequisites

- Node.js v18+
- npm v9+

### Run

```bash
npm install
npm run electron:start
```

### Run Tests

```bash
npm test
```

### Test SMTP Manually

```bash
node test-email.js
```

> Set `SMTPANIC_SMTP_PORT` to match the active port shown in the SMTP Config panel if SMTPanic moved off 1025.

---

## 📦 Building for Release

```bash
npm run electron:build
```

Produces `.dmg`, `.exe`, and `.AppImage` installers in `release/`.

Releases are published automatically via GitHub Actions when a version tag is pushed:

```bash
git tag -a v1.0.5 -m "Release v1.0.5"
git push origin v1.0.5
```

The workflow lints, tests, and builds on all three platforms before publishing.

---

## 🤝 Contributing

PRs and issues welcome. Bug reports with a **Copy diagnostics** payload are especially helpful.

---

## 📄 License

MIT — see `LICENSE`.
