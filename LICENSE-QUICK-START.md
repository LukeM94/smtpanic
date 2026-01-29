# Postmortem License Management

## Quick Reference

### Generate License Keys

```bash
# Generate 1 key
node generate-keys.cjs

# Generate multiple keys
node generate-keys.cjs 50

# Generate and save to file
node generate-keys.cjs 100 --save
```

### Test License Keys

Valid test keys (use these for testing):
```
KFKE-AFEA-VLRY-XGWF
KCMV-RU2Z-VXBT-U325
PT4H-C6UG-A7A4-ZP2J
6J94-6N57-F4BN-MZPW
GVPS-YWAB-8WLW-C3B6
```

### Clear License (for testing)

**Windows:** Delete `%APPDATA%\postmortem\license.dat`

**macOS:** Delete `~/Library/Application Support/postmortem/license.dat`

**Linux:** Delete `~/.config/postmortem/license.dat`

Or run in the app console:
```javascript
window.electronAPI.removeLicense()
```

### Update Purchase Link

Edit the purchase link in [src/components/LicenseScreen.tsx](src/components/LicenseScreen.tsx):

```tsx
onClick={(e) => {
  e.preventDefault();
  window.electronAPI.openExternal('https://YOUR-STORE-URL.com');
}}
```

## Distribution Workflow

### 1. Generate Keys for Sale
```bash
node generate-keys.cjs 100 --save
```

### 2. Upload to Gumroad/Lemon Squeezy
- Create product
- Enable license key delivery
- Upload generated keys OR set up automatic generation

### 3. Update Purchase URL
Replace placeholder URL in LicenseScreen.tsx with your actual store link

### 4. Build and Distribute
```bash
npm run electron:build:win
# or
npm run electron:build:mac
# or
npm run electron:build:linux
```

### 5. Customer Receives
- Email with license key after purchase
- Customer enters key on first launch
- Key is validated and stored locally

## Notes

- Each key is validated using a checksum algorithm
- Keys are stored locally in the user's app data folder
- No internet connection required for validation
- Keys can be used on multiple machines (no activation limit in current implementation)

## Upgrading to Server Validation

See [LICENSE-SYSTEM.md](LICENSE-SYSTEM.md) for details on implementing server-based validation with Lemon Squeezy API for better security and activation limits.
