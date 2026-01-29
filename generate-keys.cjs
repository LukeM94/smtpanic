/**
 * License Key Generator for Postmortem
 * 
 * Run this script to generate valid license keys to sell on Gumroad/Lemon Squeezy
 * 
 * Usage:
 *   node generate-keys.cjs [count]
 * 
 * Example:
 *   node generate-keys.cjs 10
 */

const LicenseManager = require('./electron/license.cjs');

const licenseManager = new LicenseManager();

const count = parseInt(process.argv[2]) || 1;

console.log(`\n🔑 Generating ${count} license key(s) for Postmortem:\n`);
console.log('─'.repeat(50));

const keys = [];
for (let i = 0; i < count; i++) {
  const key = licenseManager.generateKey();
  keys.push(key);
  console.log(`${i + 1}. ${key}`);
}

console.log('─'.repeat(50));
console.log(`\n✅ Generated ${count} valid license key(s)\n`);

// Save to file if requested
if (process.argv.includes('--save')) {
  const fs = require('fs');
  const filename = `license-keys-${Date.now()}.txt`;
  fs.writeFileSync(filename, keys.join('\n'), 'utf8');
  console.log(`💾 Saved to ${filename}\n`);
}
