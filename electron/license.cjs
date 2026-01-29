const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * License Key Format: XXXX-XXXX-XXXX-XXXX
 * First 12 chars: Random alphanumeric
 * Last 4 chars: Checksum
 * 
 * This is a basic validation. Not cryptographically secure,
 * but prevents casual sharing and typos.
 */

class LicenseManager {
  constructor(app = null) {
    // Allow standalone usage without Electron app
    if (app) {
      this.licensePath = path.join(app.getPath('userData'), 'license.dat');
    } else {
      this.licensePath = null; // Keys can be generated without file storage
    }
  }

  /**
   * Generate a valid license key
   * Use this to generate keys to sell
   */
  generateKey() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // No confusing chars (0,O,1,I)
    let key = '';
    
    // Generate 12 random characters
    for (let i = 0; i < 12; i++) {
      key += chars[Math.floor(Math.random() * chars.length)];
    }
    
    // Add checksum
    const checksum = this._calculateChecksum(key);
    key += checksum;
    
    // Format as XXXX-XXXX-XXXX-XXXX
    return this._formatKey(key);
  }

  /**
   * Validate a license key
   */
  validateKey(key) {
    try {
      // Remove dashes and convert to uppercase
      const cleanKey = key.replace(/-/g, '').toUpperCase();
      
      // Check length
      if (cleanKey.length !== 16) {
        return false;
      }
      
      // Extract parts
      const body = cleanKey.substring(0, 12);
      const providedChecksum = cleanKey.substring(12, 16);
      
      // Calculate expected checksum
      const expectedChecksum = this._calculateChecksum(body);
      
      // Verify checksum
      return providedChecksum === expectedChecksum;
    } catch (error) {
      console.error('License validation error:', error);
      return false;
    }
  }

  /**
   * Save license key to disk
   */
  saveLicense(key) {
    try {
      const cleanKey = key.replace(/-/g, '').toUpperCase();
      const encrypted = Buffer.from(cleanKey).toString('base64');
      fs.writeFileSync(this.licensePath, encrypted, 'utf8');
      return true;
    } catch (error) {
      console.error('Error saving license:', error);
      return false;
    }
  }

  /**
   * Load and validate stored license
   */
  loadLicense() {
    try {
      if (!fs.existsSync(this.licensePath)) {
        return null;
      }
      
      const encrypted = fs.readFileSync(this.licensePath, 'utf8');
      const key = Buffer.from(encrypted, 'base64').toString('utf8');
      
      if (this.validateKey(key)) {
        return this._formatKey(key);
      }
      
      return null;
    } catch (error) {
      console.error('Error loading license:', error);
      return null;
    }
  }

  /**
   * Remove stored license
   */
  removeLicense() {
    try {
      if (fs.existsSync(this.licensePath)) {
        fs.unlinkSync(this.licensePath);
      }
      return true;
    } catch (error) {
      console.error('Error removing license:', error);
      return false;
    }
  }

  /**
   * Calculate checksum for validation
   */
  _calculateChecksum(str) {
    const hash = crypto.createHash('sha256').update(str + 'POSTMORTEM_SALT').digest('hex');
    // Take first 4 chars and convert to alphanumeric
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let checksum = '';
    for (let i = 0; i < 4; i++) {
      const index = parseInt(hash.substring(i * 2, i * 2 + 2), 16) % chars.length;
      checksum += chars[index];
    }
    return checksum;
  }

  /**
   * Format key with dashes
   */
  _formatKey(key) {
    const clean = key.replace(/-/g, '');
    return `${clean.substring(0, 4)}-${clean.substring(4, 8)}-${clean.substring(8, 12)}-${clean.substring(12, 16)}`;
  }
}

module.exports = LicenseManager;
