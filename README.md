# ⚰️ Postmortem
[![GitHub release](https://img.shields.io/github/v/release/LukeM94/postmortem?display_name=tag)](https://github.com/LukeM94/postmortem/releases) [![Buy Me a Coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-donate-FFDD00?logo=buymeacoffee&logoColor=000)](https://buymeacoffee.com/lukemorton)
**The Chaos Engineering Tool for Email!**

Email fails in production — slowly, silently, and expensively.

Postmortem lets you **break email on purpose** during development, so you can prove your application retries, recovers, and alerts correctly *before* users do.

Open source and free to use. If it helps, consider buying a coffee: [buymeacoffee.com/lukemorton](https://buymeacoffee.com/lukemorton)

---

## ⚡️ The Pitch

Every developer has an SMTP trap (MailHog, Mailpit, etc.) to view emails locally.  
**Postmortem flips the model.**

It doesn’t just display email — it simulates the *failure* to send it.

Postmortem runs as a local SMTP proxy that can intentionally **time out**, **drop connections**, or **reject delivery**, allowing you to verify that your app’s retry logic and error handling actually work.

If your email pipeline breaks in production, Postmortem makes sure it already broke on your machine first.

---

## 🛠 Architecture

Postmortem is a desktop application with a split architecture:

### The Chaos Engine (Backend)
A raw Node.js TCP server running in the Electron **Main Process**.

- Listens on `127.0.0.1:1025`
- Implements a deliberately failure-oriented SMTP state machine
- Can accept, stall, drop, or reject connections on command

### The Morgue (Frontend)
A React + Tailwind dashboard running in the **Renderer Process**.

- Displays captured messages
- Shows SMTP diagnostics and the **Cause of Death**
- Communicates with the engine via IPC

### Execution Flow

```mermaid
graph LR
    A[User Application] -- SMTP (Port 1025) --> B[Chaos Engine]
    B{Chaos Mode?}
    B -- Timeout / Drop --> C[Kill Connection]
    B -- Healthy --> D[Parse & Store on Disk]
    D --> E[React Dashboard]
````

---

## 💀 Chaos Modes (The Specs)

Postmortem supports **deterministic** chaos modes.
You switch these via the UI dropdown.

### 🟢 1. HEALTHY (Standard)

**Behavior:** Acts as a compliant SMTP server.

* Handshake: `220 OK`
* Latency: `<10ms`
* Result: Accepts email, stores in memory, displays in UI

**Use case:**
Verifying email content, HTML rendering, links, and headers.

---

### 🟡 2. TIMEOUT (The Hang)

**Behavior:** Accepts the TCP connection, then goes silent.

* Handshake: None
* Result: Connection remains open until the client times out

**Test for:**
Does your app hang the entire user request when the SMTP server stalls?
*In production, this turns a transient outage into a full-site slowdown.*

---

### 🔴 3. DROP (The Network Failure)

**Behavior:** Begins the SMTP handshake, waits for the `DATA` command, then abruptly closes the socket.

* Handshake: `220 OK → 250 OK`
* Trigger: `DATA`
* Result: `ECONNRESET`

**Test for:**
Does your background worker retry the job automatically, or does the email vanish forever?

---

### ⛔ 4. REJECT (The Hard Fail)

**Behavior:** Immediately rejects the connection with a permanent error.

* Response: `554 5.7.1 Service unavailable`
* Result: Fatal SMTP error

**Test for:**
Does your app alert an admin, or does it fail silently and move on?

---

## 🔌 Integration Guide

Point your application to `localhost:1025`.
No authentication or TLS required.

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

### Node.js (Nodemailer)

```js
const transport = nodemailer.createTransport({
  host: 'localhost',
  port: 1025,
  secure: false,
  ignoreTLS: true
});
```

---

## 💻 Tech Stack & Implementation Details

### Core Technologies

* **Runtime:** Electron (v40+)
* **Backend:** Node.js `net` module (raw TCP) + `mailparser`
* **Frontend:** React (Vite) + Tailwind CSS
* **Security:** DOMPurify (HTML sanitisation)
* **Storage:** Local JSON database (persisted under Electron user data)

### Directory Structure

```bash
postmortem/
├── electron/
│   ├── main.cjs         # App lifecycle & window management
│   └── chaos-engine.cjs # The SMTP state machine (the product)
├── src/
│   ├── App.tsx          # Dashboard logic
│   └── main.tsx         # React entry point
├── package.json         # Scripts: "electron:start"
└── README.md            # You are here
```

---

## 🔐 Security Notes

Postmortem is a **local developer tool**.

* Binds to `127.0.0.1` by default
* Does **not** support `STARTTLS` (by design, for inspection and failure testing)
* HTML email is sanitised before rendering
* No telemetry, analytics, or outbound email

**Do not expose port 1025 to the public internet.**

---

## 🚀 Development Setup

### Prerequisites

* Node.js v18+
* npm v9+

### Run in Development

```bash
npm install
npm run electron:start
```

### Test SMTP

Open a second terminal and run your test script:

```bash
node test-email.js
```

---

## 📦 Building for Release

Produces platform installers in the `release/` folder.

```bash
npm run electron:build
```

---

## ⬇️ Download

Get the latest macOS, Windows, and Linux builds from GitHub Releases:

[Download Postmortem](https://github.com/LukeM94/postmortem/releases/latest)

Note: Builds are currently unsigned. macOS and Windows may show a security warning on first launch.

If macOS blocks the app, you can remove the quarantine flag after moving it to Applications:

```bash
xattr -dr com.apple.quarantine /Applications/Postmortem.app
```

If Windows shows a SmartScreen warning, click "More info" → "Run anyway".

On Linux, AppImage files may need to be marked executable:

```bash
chmod +x Postmortem-*.AppImage
```

---

## 🏷️ Release Process

GitHub Actions builds and publishes releases for macOS, Windows, and Linux when
you push a version tag.

```bash
git tag -a v1.0.0 -m "Release v1.0.0"
git push origin v1.0.0
```

Release notes are generated automatically based on PR labels.

Suggested labels:
- `feature` or `enhancement`
- `bug` or `fix`
- `chore` or `maintenance`
- `skip-changelog` (excludes from notes)

---

## 📄 License

MIT — see `LICENSE`.

Changelog: see `CHANGELOG.md` (release notes live in GitHub Releases).
