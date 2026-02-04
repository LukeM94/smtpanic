const { Low } = require('lowdb');
const { JSONFile } = require('lowdb/node');
const path = require('path');
const { app } = require('electron');

const dbPath = path.join(app.getPath('userData'), 'db.json');

class Database {
  constructor() {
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
    await this.db.write();
  }

  async getEmails() {
    await this.ready;
    await this.db.read();
    return this.db.data.emails;
  }
}

module.exports = Database;

