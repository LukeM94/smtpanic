# License System Documentation

## Overview

Postmortem now includes a simple license key validation system. Users must enter a valid license key to access the application.

## How It Works

### License Key Format
- Format: `XXXX-XXXX-XXXX-XXXX` (16 alphanumeric characters)
- First 12 characters: Random alphanumeric (excludes confusing characters like 0, O, 1, I)
- Last 4 characters: SHA-256 checksum for validation
- Keys are validated using a checksum algorithm

### Security Model
⚠️ **Important**: This is a basic local validation system. It:
- ✅ Prevents typos and casual sharing
- ✅ Provides professional activation experience
- ❌ Can be bypassed by determined users
- ❌ Does not prevent unlimited sharing of keys
- ❌ Does not require internet connection

For production use, consider upgrading to server-based validation with Lemon Squeezy or Gumroad APIs.

## Generating License Keys

Use the included key generator to create valid license keys:

```bash
# Generate 1 key
node generate-keys.cjs

# Generate 10 keys
node generate-keys.cjs 10

# Generate and save to file
node generate-keys.cjs 10 --save
```

Example keys generated:
```
KFKE-AFEA-VLRY-XGWF
KCMV-RU2Z-VXBT-U325
PT4H-C6UG-A7A4-ZP2J
```

## Testing

To test the license system:

1. **Start the app in development:**
   ```bash
   npm run electron:start
   ```

2. **Enter a generated license key** in the activation screen

3. **Remove license for testing:**
   - Delete the license file at: `%APPDATA%/postmortem/license.dat` (Windows)
   - Or use developer tools to call: `window.electronAPI.removeLicense()`

## Selling on Gumroad/Lemon Squeezy

### Setup Process

1. **Generate keys:**
   ```bash
   node generate-keys.cjs 100 --save
   ```

2. **Upload to your platform:**
   - **Gumroad**: Use the license key field to deliver keys
   - **Lemon Squeezy**: Enable license keys in product settings

3. **Delivery**: Keys are automatically sent to customers after purchase

### Recommended Approach

For each purchase:
1. Generate a unique license key
2. Store it in your records
3. Deliver it to the customer
4. Track which keys have been issued

## Files Modified/Created

### New Files
- `electron/license.cjs` - License validation and storage manager
- `src/components/LicenseScreen.tsx` - License activation UI
- `generate-keys.cjs` - Key generator utility
- `LICENSE-SYSTEM.md` - This documentation

### Modified Files
- `electron/main.cjs` - Added license IPC handlers
- `electron/preload.cjs` - Exposed license API to renderer
- `src/App.tsx` - Added license gate logic

## User Experience

1. **First Launch**: User sees license activation screen
2. **Enter Key**: User pastes or types their license key
3. **Validation**: App validates key format and checksum
4. **Success**: Key is saved locally, app unlocks
5. **Subsequent Launches**: App checks for saved license and skips activation

## Upgrading to Server Validation

To add server-based validation later:

1. Sign up for [Lemon Squeezy](https://lemonsqueezy.com)
2. Enable license key API
3. Modify `electron/license.cjs` to call Lemon Squeezy's validation endpoint
4. Add activation limits (e.g., 2 devices per key)
5. Implement periodic online checks

## Future Enhancements

Consider adding:
- [ ] License expiration dates
- [ ] Subscription management
- [ ] Device activation limits
- [ ] Online verification with fallback
- [ ] Trial mode (X days/launches)
- [ ] License key obfuscation
- [ ] Hardware binding
