const { Low } = require('lowdb');
const { JSONFile } = require('lowdb/node');
const path = require('path');
const { app } = require('electron');

const dbPath = path.join(app.getPath('userData'), 'db.json');
const DEFAULT_MAX_EMAILS = 1000;

class Database {
  constructor() {
    this.maxEmails = Number.parseInt(process.env.SMTPANIC_MAX_EMAILS || '', 10);
    if (!Number.isFinite(this.maxEmails) || this.maxEmails < 100) {
      this.maxEmails = DEFAULT_MAX_EMAILS;
    }
    this.ready = this._init();
  }

  async _init() {
    const adapter = new JSONFile(dbPath);
    this.db = new Low(adapter, { emails: [] });
    await this.db.read();
    this.db.data ||= { emails: [] };
    await this.db.write();
    console.log('Database initialized at:', dbPath);
  }

  async addEmail(email) {
    await this.ready;
    this.db.data.emails.unshift(email);
    if (this.db.data.emails.length > this.maxEmails) {
      this.db.data.emails = this.db.data.emails.slice(0, this.maxEmails);
    }
    await this.db.write();
  }

  async getEmails() {
    await this.ready;
    await this.db.read();
    return this.db.data.emails;
  }

  async clearEmails() {
    await this.ready;
    this.db.data.emails = [];
    await this.db.write();
    return { cleared: true };
  }

  async getStats() {
    await this.ready;
    await this.db.read();
    return {
      emailCount: this.db.data.emails.length,
      maxEmails: this.maxEmails,
      dbPath,
    };
  }
}

module.exports = Database;
