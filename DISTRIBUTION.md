# 📦 Postmortem Distribution Guide

## 🔑 NEW: License Key System Implemented!

Postmortem now requires a valid license key to run. See [LICENSE-QUICK-START.md](LICENSE-QUICK-START.md) for details.

**Before distributing:**
1. Generate license keys: `node generate-keys.cjs 100 --save`
2. Update purchase URL in [src/components/LicenseScreen.tsx](src/components/LicenseScreen.tsx)
3. Set up your Gumroad or Lemon Squeezy store
4. Upload keys or configure automatic delivery

---

## Quick Distribution (No Installer)

The app has already been built! Your distribution is ready at:

```
release/win-unpacked/Postmortem.exe
```

### To Distribute:

**Option 1: Zip & Share**
```powershell
Compress-Archive -Path release\win-unpacked -DestinationPath Postmortem-1.0.0-Windows.zip
```

Users extract and run `Postmortem.exe` — no installation needed.

**Option 2: Direct Copy**  
Copy the entire `release/win-unpacked/` folder to:
- Network share
- USB drive
- Cloud storage (Dropbox, Google Drive, etc.)

---

## Distribution Methods

### 1. **GitHub Releases** (Recommended for Open Source)
```bash
# Create a release on GitHub
git tag -a v1.0.0 -m "Production release 1.0.0"
git push origin v1.0.0
```

Then upload `Postmortem-1.0.0-Windows.zip` to the GitHub Release.

### 2. **Direct Download (Self-Hosted)**
- Upload zip to your website/S3/CDN
- Provide direct download link
- Users download → Extract → Run `Postmortem.exe`

### 3. **Company Internal Distribution**
- Share via internal file server
- Deploy via software deployment tools (SCCM, Intune, etc.)
- Add to company software catalog

### 4. **Package Managers**
- **Chocolatey** (Windows package manager)
- **Scoop** (Windows installer)
- **winget** (Windows Package Manager)

---

## Creating a Signed Installer (Optional)

For wider distribution with a proper installer:

### Prerequisites
- Code signing certificate ($100-$400/year from DigiCert, Sectigo, etc.)
- Administrator privileges on Windows

### Steps:

1. **Get a Code Signing Certificate**
   - Purchase from DigiCert, Sectigo, or similar CA
   - Export as `.pfx` file with password

2. **Configure Signing**

Update `package.json`:
```json
"build": {
  "win": {
    "target": ["nsis", "portable"],
    "certificateFile": "path/to/cert.pfx",
    "certificatePassword": "YOUR_PASSWORD"
  }
}
```

3. **Build with Signing**
```powershell
npm run electron:build:win
```

This creates:
- `Postmortem Setup 1.0.0.exe` (NSIS installer)
- `Postmortem 1.0.0.exe` (Portable)

---

## Current Build Status

| Item | Status |
|------|--------|
| **Built App** | ✅ `release/win-unpacked/Postmortem.exe` |
| **Code Signed** | ❌ No certificate (optional for dev tools) |
| **Installer** | ❌ Use portable/zip distribution |
| **Size** | ~150 MB (includes Electron runtime) |

---

## Testing the Distribution

1. Copy `release/win-unpacked/` to a clean test machine
2. Run `Postmortem.exe`
3. Verify it starts and loads correctly
4. Send test email to `localhost:1025` to verify SMTP works

---

## Platform-Specific Builds

### macOS
```bash
npm run electron:build:mac
# Creates: Postmortem-1.0.0.dmg
```

### Linux
```bash
npm run electron:build:linux
# Creates: Postmortem-1.0.0.AppImage
```

---

## Distribution Checklist

- [ ] Test the built app on a clean Windows machine
- [ ] Create release notes documenting features
- [ ] Zip the `win-unpacked` folder
- [ ] Upload to your chosen distribution channel
- [ ] Update README with download instructions
- [ ] (Optional) Get code signing certificate for future releases
- [ ] (Optional) Set up automatic updates via electron-updater

---

## File Size Optimization (Optional)

To reduce the ~150MB size:

1. **Remove dev dependencies from build:**
   ```json
   "files": [
     "dist/**/*",
     "electron/**/*.cjs",
     "!electron/**/*.map"
   ]
   ```

2. **Use electron-builder compression:**
   ```json
   "build": {
     "compression": "maximum"
   }
   ```

3. **ASAR archive** (already enabled by default)

---

## Support & Updates

Users should point their SMTP client to:
```
Host: 127.0.0.1
Port: 1025
```

No authentication required — this is a local development tool.
