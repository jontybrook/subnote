export interface Page {
  id: string;
  title: string;
  content: string;
  properties: Record<string, any>;
  parentId: string | null;
  isDatabase: boolean;
  databaseId: string | null;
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

export class DatabaseManager {
  private db: D1Database;

  constructor(db: D1Database) {
    this.db = db;
  }

  public async seedIfNeeded(): Promise<void> {
    try {
      const row = await this.db.prepare('SELECT COUNT(*) as count FROM pages').first() as { count: number } | null;
      if (!row || row.count === 0) {
        console.log('Seeding initial Subnote database in Cloudflare D1...');
        await this.seed();
      }
    } catch (err) {
      console.error('Error during D1 database seeding check:', err);
    }
  }

  private async seed(): Promise<void> {
    const rootPageId = 'welcome-page';
    const taskDbId = 'task-database';
    const now = new Date().toISOString();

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

    const dbPropertiesJson = JSON.stringify({
      'Task Name': { type: 'text' },
      'Status': { type: 'select' },
      'Priority': { type: 'number' },
      'Completed': { type: 'checkbox' }
    });

    const task1Props = JSON.stringify({
      'Task Name': 'Implement API Routes',
      'Status': 'In Progress',
      'Priority': 1,
      'Completed': false
    });

    const task2Props = JSON.stringify({
      'Task Name': 'Design Minimalist Dashboard UI',
      'Status': 'Completed',
      'Priority': 2,
      'Completed': true
    });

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

    // Batch all insertions together to execute atomically
    const statements = [
      this.db.prepare(`
        INSERT INTO pages (id, title, content, properties, parentId, isDatabase, databaseId, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(rootPageId, 'Welcome to Subnote 🚀', welcomePageContent, '{}', null, 0, null, now, now),

      this.db.prepare(`
        INSERT INTO databases (id, title, properties, parentPageId, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?)
      `).bind(taskDbId, 'Agent Tasks DB', dbPropertiesJson, rootPageId, now, now),

      this.db.prepare(`
        INSERT INTO pages (id, title, content, properties, parentId, isDatabase, databaseId, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind('task-1', 'Implement API Routes', 'Make sure all Notion-like endpoints are fully functional.', task1Props, rootPageId, 0, taskDbId, now, now),

      this.db.prepare(`
        INSERT INTO pages (id, title, content, properties, parentId, isDatabase, databaseId, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind('task-2', 'Design Minimalist Dashboard UI', 'Build a clean, flat dark-mode web dashboard.', task2Props, rootPageId, 0, taskDbId, now, now),

      this.db.prepare(`
        INSERT INTO workers (name, code, createdAt, updatedAt)
        VALUES (?, ?, ?, ?)
      `).bind('summarizer', sampleWorkerCode, now, now),

      this.db.prepare(`
        INSERT INTO worker_logs (workerName, timestamp, level, message)
        VALUES (?, ?, ?, ?)
      `).bind('summarizer', now, 'info', 'Worker registered successfully.')
    ];

    await this.db.batch(statements);
  }

  private mapRowToPage(row: any): Page {
    return {
      id: row.id,
      title: row.title,
      content: row.content,
      properties: typeof row.properties === 'string' ? JSON.parse(row.properties) : row.properties,
      parentId: row.parentId,
      isDatabase: row.isDatabase === 1,
      databaseId: row.databaseId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  private mapRowToDatabase(row: any): Database {
    return {
      id: row.id,
      title: row.title,
      properties: typeof row.properties === 'string' ? JSON.parse(row.properties) : row.properties,
      parentPageId: row.parentPageId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  // --- Page CRUD ---
  public async getPages(): Promise<Page[]> {
    const { results } = await this.db.prepare('SELECT * FROM pages ORDER BY createdAt ASC').all();
    return (results || []).map(r => this.mapRowToPage(r));
  }

  public async getPage(id: string): Promise<Page | undefined> {
    const row = await this.db.prepare('SELECT * FROM pages WHERE id = ?').bind(id).first();
    return row ? this.mapRowToPage(row) : undefined;
  }

  public async createPage(data: Partial<Page> & { title: string }): Promise<Page> {
    const randomHex = Array.from(crypto.getRandomValues(new Uint8Array(4)))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    const id = data.id || `page-${randomHex}`;
    const now = new Date().toISOString();
    const isDbVal = data.isDatabase ? 1 : 0;
    const propsJson = JSON.stringify(data.properties || {});

    await this.db.prepare(`
      INSERT INTO pages (id, title, content, properties, parentId, isDatabase, databaseId, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      id,
      data.title,
      data.content || '',
      propsJson,
      data.parentId || null,
      isDbVal,
      data.databaseId || null,
      now,
      now
    ).run();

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

    let finalTitle = title;
    if (current.databaseId && propsObj['Task Name'] !== undefined) {
      finalTitle = String(propsObj['Task Name']);
    }

    const propsJson = JSON.stringify(propsObj);

    await this.db.prepare(`
      UPDATE pages
      SET title = ?, content = ?, properties = ?, parentId = ?, databaseId = ?, updatedAt = ?
      WHERE id = ?
    `).bind(
      finalTitle,
      content,
      propsJson,
      parentId,
      databaseId,
      now,
      id
    ).run();

    return this.getPage(id);
  }

  public async deletePage(id: string): Promise<boolean> {
    const current = await this.getPage(id);
    if (!current) return false;

    const toDeleteIds: string[] = [id];
    let checkIdx = 0;

    while (checkIdx < toDeleteIds.length) {
      const currentId = toDeleteIds[checkIdx];
      const { results } = await this.db.prepare('SELECT id FROM pages WHERE parentId = ?').bind(currentId).all();
      if (results) {
        for (const c of results as any[]) {
          if (!toDeleteIds.includes(c.id)) {
            toDeleteIds.push(c.id);
          }
        }
      }
      checkIdx++;
    }

    const statements = toDeleteIds.map(deleteId => 
      this.db.prepare('DELETE FROM pages WHERE id = ?').bind(deleteId)
    );

    await this.db.batch(statements);
    return true;
  }

  // --- Database CRUD ---
  public async getDatabases(): Promise<Database[]> {
    const { results } = await this.db.prepare('SELECT * FROM databases ORDER BY createdAt ASC').all();
    return (results || []).map(r => this.mapRowToDatabase(r));
  }

  public async getDatabase(id: string): Promise<Database | undefined> {
    const row = await this.db.prepare('SELECT * FROM databases WHERE id = ?').bind(id).first();
    return row ? this.mapRowToDatabase(row) : undefined;
  }

  public async createDatabase(data: Partial<Database> & { title: string }): Promise<Database> {
    const randomHex = Array.from(crypto.getRandomValues(new Uint8Array(4)))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    const id = data.id || `db-${randomHex}`;
    const now = new Date().toISOString();
    const propsJson = JSON.stringify(data.properties || { 'Name': { type: 'text' } });

    await this.db.prepare(`
      INSERT INTO databases (id, title, properties, parentPageId, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(
      id,
      data.title,
      propsJson,
      data.parentPageId || null,
      now,
      now
    ).run();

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

    await this.db.prepare(`
      UPDATE databases
      SET title = ?, properties = ?, parentPageId = ?, updatedAt = ?
      WHERE id = ?
    `).bind(
      title,
      propsJson,
      parentPageId,
      now,
      id
    ).run();

    return this.getDatabase(id);
  }

  public async deleteDatabase(id: string): Promise<boolean> {
    const current = await this.getDatabase(id);
    if (!current) return false;

    await this.db.batch([
      this.db.prepare('DELETE FROM databases WHERE id = ?').bind(id),
      this.db.prepare('DELETE FROM pages WHERE databaseId = ?').bind(id)
    ]);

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

  // --- Worker CRUD ---
  public async getWorkers(): Promise<Worker[]> {
    const { results: workerRows } = await this.db.prepare('SELECT * FROM workers ORDER BY name ASC').all();
    const workers: Worker[] = [];

    for (const r of (workerRows || [])) {
      const { results: logRows } = await this.db.prepare('SELECT timestamp, level, message FROM worker_logs WHERE workerName = ? ORDER BY id ASC').bind(r.name).all();
      workers.push({
        name: r.name as string,
        code: r.code as string,
        logs: (logRows || []) as unknown as WorkerLog[],
        createdAt: r.createdAt as string,
        updatedAt: r.updatedAt as string
      });
    }

    return workers;
  }

  public async getWorker(name: string): Promise<Worker | undefined> {
    const row = await this.db.prepare('SELECT * FROM workers WHERE name = ?').bind(name).first() as any;
    if (!row) return undefined;

    const { results: logRows } = await this.db.prepare('SELECT timestamp, level, message FROM worker_logs WHERE workerName = ? ORDER BY id ASC').bind(name).all();

    return {
      name: row.name,
      code: row.code,
      logs: (logRows || []) as unknown as WorkerLog[],
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  public async deployWorker(name: string, code: string): Promise<Worker> {
    const now = new Date().toISOString();
    const current = await this.getWorker(name);

    if (current) {
      await this.db.batch([
        this.db.prepare(`
          UPDATE workers
          SET code = ?, updatedAt = ?
          WHERE name = ?
        `).bind(code, now, name),
        this.db.prepare(`
          INSERT INTO worker_logs (workerName, timestamp, level, message)
          VALUES (?, ?, ?, ?)
        `).bind(name, now, 'info', 'Worker updated/re-deployed.')
      ]);
    } else {
      await this.db.batch([
        this.db.prepare(`
          INSERT INTO workers (name, code, createdAt, updatedAt)
          VALUES (?, ?, ?, ?)
        `).bind(name, code, now, now),
        this.db.prepare(`
          INSERT INTO worker_logs (workerName, timestamp, level, message)
          VALUES (?, ?, ?, ?)
        `).bind(name, now, 'info', 'Worker registered successfully.')
      ]);
    }

    const worker = await this.getWorker(name);
    if (!worker) throw new Error('Failed to deploy worker');
    return worker;
  }

  public async logWorkerExecution(name: string, level: 'info' | 'error', message: string): Promise<void> {
    const now = new Date().toISOString();

    await this.db.prepare(`
      INSERT INTO worker_logs (workerName, timestamp, level, message)
      VALUES (?, ?, ?, ?)
    `).bind(name, now, level, message).run();

    const logsCountRow = await this.db.prepare('SELECT COUNT(*) as count FROM worker_logs WHERE workerName = ?').bind(name).first() as { count: number } | null;
    if (logsCountRow && logsCountRow.count > 100) {
      const excess = logsCountRow.count - 100;
      await this.db.prepare(`
        DELETE FROM worker_logs
        WHERE id IN (
          SELECT id FROM worker_logs
          WHERE workerName = ?
          ORDER BY id ASC
          LIMIT ?
        )
      `).bind(name, excess).run();
    }
  }

  public async deleteWorker(name: string): Promise<boolean> {
    const current = await this.getWorker(name);
    if (!current) return false;

    await this.db.prepare('DELETE FROM workers WHERE name = ?').bind(name).run();
    return true;
  }
}
