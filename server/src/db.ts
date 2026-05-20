import * as path from 'path';
import * as crypto from 'crypto';
import Database from 'better-sqlite3';

export interface Page {
  id: string;
  title: string;
  content: string;
  properties: Record<string, any>;
  parentId: string | null;
  isDatabase: boolean;
  databaseId: string | null; // Reference to parent Database if this page is a row
  createdAt: string;
  updatedAt: string;
}

export interface Database {
  id: string;
  title: string;
  properties: Record<string, { type: 'text' | 'number' | 'select' | 'checkbox' }>;
  parentPageId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkerLog {
  timestamp: string;
  level: 'info' | 'error';
  message: string;
}

export interface Worker {
  name: string;
  code: string;
  logs: WorkerLog[];
  createdAt: string;
  updatedAt: string;
}

const DB_FILE_PATH = path.join(__dirname, '..', 'subnote.db');

export class DatabaseManager {
  private db: Database.Database;

  constructor() {
    this.db = new Database(DB_FILE_PATH);
    this.db.pragma('foreign_keys = ON');
    this.initializeTables();
    this.seedIfNeeded();
  }

  private initializeTables(): void {
    // 1. Pages Table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS pages (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        properties TEXT NOT NULL, -- JSON stringified properties
        parentId TEXT,
        isDatabase INTEGER NOT NULL DEFAULT 0,
        databaseId TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      )
    `);

    // 2. Databases Table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS databases (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        properties TEXT NOT NULL, -- JSON stringified column types
        parentPageId TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      )
    `);

    // 3. Workers Table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS workers (
        name TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      )
    `);

    // 4. Worker Logs Table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS worker_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        workerName TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        level TEXT NOT NULL,
        message TEXT NOT NULL,
        FOREIGN KEY(workerName) REFERENCES workers(name) ON DELETE CASCADE
      )
    `);
  }

  private seedIfNeeded(): void {
    const row = this.db.prepare('SELECT COUNT(*) as count FROM pages').get() as { count: number };
    if (row.count === 0) {
      console.log('Seeding initial Subnote database in SQLite...');
      this.seed();
    }
  }

  private seed(): void {
    const rootPageId = 'welcome-page';
    const taskDbId = 'task-database';
    const now = new Date().toISOString();

    // Welcome Page content
    const welcomePageContent = `# Welcome to Subnote!

Subnote is **Notion for Agents**—a specialized knowledge base, document canvas, and tool execution environment designed specifically for AI agents and human developers.

### Features
1. **Pages**: Write standard Markdown notes, nest them, and link them.
2. **Databases**: Create tabular structures with custom schemas, filters, and records.
3. **Workers**: Run custom automation tools (TypeScript/JavaScript scripts) directly inside the Subnote sandboxed execution engine.
4. **CLI**: Match Notion's official \`ntn\` syntax to read, edit, and query your workspace via the terminal.

### Agentic Capabilities
Agents can view pages as clean Markdown, modify structured data, and register their own scripts as "Workers" that can be run on-demand.

---
*Created automatically on workspace initialization.*`;

    // 1. Insert Welcome Page
    this.db.prepare(`
      INSERT INTO pages (id, title, content, properties, parentId, isDatabase, databaseId, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(rootPageId, 'Welcome to Subnote 🚀', welcomePageContent, '{}', null, 0, null, now, now);

    // 2. Insert Tasks Database
    const dbPropertiesJson = JSON.stringify({
      'Task Name': { type: 'text' },
      'Status': { type: 'select' },
      'Priority': { type: 'number' },
      'Completed': { type: 'checkbox' }
    });
    this.db.prepare(`
      INSERT INTO databases (id, title, properties, parentPageId, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(taskDbId, 'Agent Tasks DB', dbPropertiesJson, rootPageId, now, now);

    // 3. Insert Task 1 Row (as a child Page of the DB)
    const task1Props = JSON.stringify({
      'Task Name': 'Implement API Routes',
      'Status': 'In Progress',
      'Priority': 1,
      'Completed': false
    });
    this.db.prepare(`
      INSERT INTO pages (id, title, content, properties, parentId, isDatabase, databaseId, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('task-1', 'Implement API Routes', 'Make sure all Notion-like endpoints are fully functional.', task1Props, rootPageId, 0, taskDbId, now, now);

    // 4. Insert Task 2 Row
    const task2Props = JSON.stringify({
      'Task Name': 'Design Cyberpunk Dashboard UI',
      'Status': 'Completed',
      'Priority': 2,
      'Completed': true
    });
    this.db.prepare(`
      INSERT INTO pages (id, title, content, properties, parentId, isDatabase, databaseId, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('task-2', 'Design Cyberpunk Dashboard UI', 'Build a premium glassmorphic dark-mode web dashboard.', task2Props, rootPageId, 0, taskDbId, now, now);

    // 5. Insert Sample Worker
    const sampleWorkerCode = `// Subnote Sample Worker script
// Takes input payload and outputs metadata or summary
console.log("Starting Subnote summarizer worker...");
const payload = process.env.SUBNOTE_PAYLOAD ? JSON.parse(process.env.SUBNOTE_PAYLOAD) : {};
const text = payload.text || "No text provided.";
console.log("Analyzing text length: " + text.length + " characters.");
console.log("---");
console.log("Summary: " + text.substring(0, 100) + (text.length > 100 ? "..." : ""));
console.log("Word Count: " + text.split(/\\s+/).filter(Boolean).length);
`;
    this.db.prepare(`
      INSERT INTO workers (name, code, createdAt, updatedAt)
      VALUES (?, ?, ?, ?)
    `).run('summarizer', sampleWorkerCode, now, now);

    // 6. Insert Log for Worker
    this.db.prepare(`
      INSERT INTO worker_logs (workerName, timestamp, level, message)
      VALUES (?, ?, ?, ?)
    `).run('summarizer', now, 'info', 'Worker registered successfully.');
  }

  // Helper mapper to convert database row objects into cleanly typed Page interfaces
  private mapRowToPage(row: any): Page {
    return {
      id: row.id,
      title: row.title,
      content: row.content,
      properties: JSON.parse(row.properties),
      parentId: row.parentId,
      isDatabase: row.isDatabase === 1,
      databaseId: row.databaseId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  // Helper mapper for databases
  private mapRowToDatabase(row: any): Database {
    return {
      id: row.id,
      title: row.title,
      properties: JSON.parse(row.properties),
      parentPageId: row.parentPageId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  // --- Page CRUD (Asynchronous) ---
  public async getPages(): Promise<Page[]> {
    const rows = this.db.prepare('SELECT * FROM pages ORDER BY createdAt ASC').all();
    return rows.map(r => this.mapRowToPage(r));
  }

  public async getPage(id: string): Promise<Page | undefined> {
    const row = this.db.prepare('SELECT * FROM pages WHERE id = ?').get(id);
    return row ? this.mapRowToPage(row) : undefined;
  }

  public async createPage(data: Partial<Page> & { title: string }): Promise<Page> {
    const id = data.id || `page-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    const isDbVal = data.isDatabase ? 1 : 0;
    const propsJson = JSON.stringify(data.properties || {});

    this.db.prepare(`
      INSERT INTO pages (id, title, content, properties, parentId, isDatabase, databaseId, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      data.title,
      data.content || '',
      propsJson,
      data.parentId || null,
      isDbVal,
      data.databaseId || null,
      now,
      now
    );

    const created = await this.getPage(id);
    if (!created) throw new Error('Failed to create page');
    return created;
  }

  public async updatePage(id: string, data: Partial<Page>): Promise<Page | undefined> {
    const current = await this.getPage(id);
    if (!current) return undefined;

    const title = data.title !== undefined ? data.title : current.title;
    const content = data.content !== undefined ? data.content : current.content;
    const parentId = data.parentId !== undefined ? data.parentId : current.parentId;
    const databaseId = data.databaseId !== undefined ? data.databaseId : current.databaseId;
    const now = new Date().toISOString();

    let propsObj = current.properties;
    if (data.properties !== undefined) {
      propsObj = { ...current.properties, ...data.properties };
    }

    // Also update core title if Task Name property changes in DB row
    let finalTitle = title;
    if (current.databaseId && propsObj['Task Name'] !== undefined) {
      finalTitle = String(propsObj['Task Name']);
    }

    const propsJson = JSON.stringify(propsObj);

    this.db.prepare(`
      UPDATE pages
      SET title = ?, content = ?, properties = ?, parentId = ?, databaseId = ?, updatedAt = ?
      WHERE id = ?
    `).run(
      finalTitle,
      content,
      propsJson,
      parentId,
      databaseId,
      now,
      id
    );

    return this.getPage(id);
  }

  public async deletePage(id: string): Promise<boolean> {
    const current = await this.getPage(id);
    if (!current) return false;

    // Traverse recursively to find all sub-pages under parent
    const toDeleteIds: string[] = [id];
    let checkIdx = 0;
    
    while (checkIdx < toDeleteIds.length) {
      const currentId = toDeleteIds[checkIdx];
      const children = this.db.prepare('SELECT id FROM pages WHERE parentId = ?').all(currentId) as { id: string }[];
      children.forEach(c => {
        if (!toDeleteIds.includes(c.id)) {
          toDeleteIds.push(c.id);
        }
      });
      checkIdx++;
    }

    // Delete in a transaction for safety
    const deleteTx = this.db.transaction((ids: string[]) => {
      const stmt = this.db.prepare('DELETE FROM pages WHERE id = ?');
      for (const deleteId of ids) {
        stmt.run(deleteId);
      }
    });

    deleteTx(toDeleteIds);
    return true;
  }

  // --- Database CRUD (Asynchronous) ---
  public async getDatabases(): Promise<Database[]> {
    const rows = this.db.prepare('SELECT * FROM databases ORDER BY createdAt ASC').all();
    return rows.map(r => this.mapRowToDatabase(r));
  }

  public async getDatabase(id: string): Promise<Database | undefined> {
    const row = this.db.prepare('SELECT * FROM databases WHERE id = ?').get(id);
    return row ? this.mapRowToDatabase(row) : undefined;
  }

  public async createDatabase(data: Partial<Database> & { title: string }): Promise<Database> {
    const id = data.id || `db-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    const propsJson = JSON.stringify(data.properties || { 'Name': { type: 'text' } });

    this.db.prepare(`
      INSERT INTO databases (id, title, properties, parentPageId, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      id,
      data.title,
      propsJson,
      data.parentPageId || null,
      now,
      now
    );

    const created = await this.getDatabase(id);
    if (!created) throw new Error('Failed to create database');
    return created;
  }

  public async updateDatabase(id: string, data: Partial<Database>): Promise<Database | undefined> {
    const current = await this.getDatabase(id);
    if (!current) return undefined;

    const title = data.title !== undefined ? data.title : current.title;
    const parentPageId = data.parentPageId !== undefined ? data.parentPageId : current.parentPageId;
    const propsJson = data.properties !== undefined ? JSON.stringify(data.properties) : JSON.stringify(current.properties);
    const now = new Date().toISOString();

    this.db.prepare(`
      UPDATE databases
      SET title = ?, properties = ?, parentPageId = ?, updatedAt = ?
      WHERE id = ?
    `).run(
      title,
      propsJson,
      parentPageId,
      now,
      id
    );

    return this.getDatabase(id);
  }

  public async deleteDatabase(id: string): Promise<boolean> {
    const current = await this.getDatabase(id);
    if (!current) return false;

    // Delete database schema record
    this.db.prepare('DELETE FROM databases WHERE id = ?').run(id);

    // Disassociate rows (delete pages that are records in this database)
    this.db.prepare('DELETE FROM pages WHERE databaseId = ?').run(id);

    return true;
  }

  public async queryDatabase(id: string, filter: Record<string, any> = {}): Promise<Page[]> {
    const dbPages = await this.getPages();
    const rows = dbPages.filter(p => p.databaseId === id);
    if (Object.keys(filter).length === 0) return rows;

    return rows.filter(p => {
      for (const [key, value] of Object.entries(filter)) {
        const propVal = p.properties[key];
        if (typeof value === 'object' && value !== null) {
          if (value.equals !== undefined && propVal !== value.equals) return false;
          if (value.contains !== undefined && (!propVal || !String(propVal).toLowerCase().includes(String(value.contains).toLowerCase()))) return false;
        } else {
          if (propVal !== value) return false;
        }
      }
      return true;
    });
  }

  // --- Worker CRUD (Asynchronous) ---
  public async getWorkers(): Promise<Worker[]> {
    const rows = this.db.prepare('SELECT * FROM workers ORDER BY name ASC').all() as any[];
    const workers: Worker[] = [];
    
    for (const r of rows) {
      const logs = this.db.prepare('SELECT timestamp, level, message FROM worker_logs WHERE workerName = ? ORDER BY id ASC').all(r.name) as WorkerLog[];
      workers.push({
        name: r.name,
        code: r.code,
        logs,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt
      });
    }
    
    return workers;
  }

  public async getWorker(name: string): Promise<Worker | undefined> {
    const row = this.db.prepare('SELECT * FROM workers WHERE name = ?').get(name) as any;
    if (!row) return undefined;

    const logs = this.db.prepare('SELECT timestamp, level, message FROM worker_logs WHERE workerName = ? ORDER BY id ASC').all(name) as WorkerLog[];
    
    return {
      name: row.name,
      code: row.code,
      logs,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  public async deployWorker(name: string, code: string): Promise<Worker> {
    const now = new Date().toISOString();
    const current = await this.getWorker(name);

    if (current) {
      this.db.prepare(`
        UPDATE workers
        SET code = ?, updatedAt = ?
        WHERE name = ?
      `).run(code, now, name);

      this.db.prepare(`
        INSERT INTO worker_logs (workerName, timestamp, level, message)
        VALUES (?, ?, ?, ?)
      `).run(name, now, 'info', 'Worker updated/re-deployed.');
    } else {
      this.db.prepare(`
        INSERT INTO workers (name, code, createdAt, updatedAt)
        VALUES (?, ?, ?, ?)
      `).run(name, code, now, now);

      this.db.prepare(`
        INSERT INTO worker_logs (workerName, timestamp, level, message)
        VALUES (?, ?, ?, ?)
      `).run(name, now, 'info', 'Worker registered successfully.');
    }

    const worker = await this.getWorker(name);
    if (!worker) throw new Error('Failed to deploy worker');
    return worker;
  }

  public async logWorkerExecution(name: string, level: 'info' | 'error', message: string): Promise<void> {
    const now = new Date().toISOString();
    
    // Insert execution log
    this.db.prepare(`
      INSERT INTO worker_logs (workerName, timestamp, level, message)
      VALUES (?, ?, ?, ?)
    `).run(name, now, level, message);

    // Keep logs size capped at 100 entries to prevent database bloat
    const logsCountRow = this.db.prepare('SELECT COUNT(*) as count FROM worker_logs WHERE workerName = ?').get(name) as { count: number };
    if (logsCountRow.count > 100) {
      // Find the minimum ID for logs of this worker and delete it
      const excess = logsCountRow.count - 100;
      this.db.prepare(`
        DELETE FROM worker_logs
        WHERE id IN (
          SELECT id FROM worker_logs
          WHERE workerName = ?
          ORDER BY id ASC
          LIMIT ?
        )
      `).run(name, excess);
    }
  }

  public async deleteWorker(name: string): Promise<boolean> {
    const current = await this.getWorker(name);
    if (!current) return false;

    // Delete worker record (cascade deletes the logs automatically due to foreign key setup)
    this.db.prepare('DELETE FROM workers WHERE name = ?').run(name);
    return true;
  }
}
