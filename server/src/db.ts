import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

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

interface DBState {
  pages: Page[];
  databases: Database[];
  workers: Worker[];
}

const DB_FILE_PATH = path.join(__dirname, '..', 'subnote_db.json');

export class DatabaseManager {
  private state: DBState = { pages: [], databases: [], workers: [] };

  constructor() {
    this.load();
  }

  private load(): void {
    if (fs.existsSync(DB_FILE_PATH)) {
      try {
        const raw = fs.readFileSync(DB_FILE_PATH, 'utf-8');
        this.state = JSON.parse(raw);
        // Ensure all arrays exist
        this.state.pages = this.state.pages || [];
        this.state.databases = this.state.databases || [];
        this.state.workers = this.state.workers || [];
      } catch (err) {
        console.error('Error loading database, resetting...', err);
        this.seed();
      }
    } else {
      this.seed();
    }
  }

  private save(): void {
    try {
      fs.writeFileSync(DB_FILE_PATH, JSON.stringify(this.state, null, 2), 'utf-8');
    } catch (err) {
      console.error('Error saving database:', err);
    }
  }

  private seed(): void {
    console.log('Seeding initial Subnote data...');

    const rootPageId = 'welcome-page';
    const taskDbId = 'task-database';

    const welcomePage: Page = {
      id: rootPageId,
      title: 'Welcome to Subnote 🚀',
      content: `# Welcome to Subnote!

Subnote is **Notion for Agents**—a specialized knowledge base, document canvas, and tool execution environment designed specifically for AI agents and human developers.

### Features
1. **Pages**: Write standard Markdown notes, nest them, and link them.
2. **Databases**: Create tabular structures with custom schemas, filters, and records.
3. **Workers**: Run custom automation tools (TypeScript/JavaScript scripts) directly inside the Subnote sandboxed execution engine.
4. **CLI**: Match Notion's official \`ntn\` syntax to read, edit, and query your workspace via the terminal.

### Agentic Capabilities
Agents can view pages as clean Markdown, modify structured data, and register their own scripts as "Workers" that can be run on-demand.

---
*Created automatically on workspace initialization.*`,
      properties: {},
      parentId: null,
      isDatabase: false,
      databaseId: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const taskDb: Database = {
      id: taskDbId,
      title: 'Agent Tasks DB',
      properties: {
        'Task Name': { type: 'text' },
        'Status': { type: 'select' },
        'Priority': { type: 'number' },
        'Completed': { type: 'checkbox' }
      },
      parentPageId: rootPageId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const taskPage1: Page = {
      id: 'task-1',
      title: 'Implement API Routes',
      content: 'Make sure all Notion-like endpoints are fully functional.',
      properties: {
        'Task Name': 'Implement API Routes',
        'Status': 'In Progress',
        'Priority': 1,
        'Completed': false
      },
      parentId: welcomePage.id,
      isDatabase: false,
      databaseId: taskDbId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const taskPage2: Page = {
      id: 'task-2',
      title: 'Design Cyberpunk Dashboard UI',
      content: 'Build a premium glassmorphic dark-mode web dashboard.',
      properties: {
        'Task Name': 'Design Cyberpunk Dashboard UI',
        'Status': 'Completed',
        'Priority': 2,
        'Completed': true
      },
      parentId: welcomePage.id,
      isDatabase: false,
      databaseId: taskDbId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const sampleWorker: Worker = {
      name: 'summarizer',
      code: `// Subnote Sample Worker script
// Takes input payload and outputs metadata or summary
console.log("Starting Subnote summarizer worker...");
const payload = process.env.SUBNOTE_PAYLOAD ? JSON.parse(process.env.SUBNOTE_PAYLOAD) : {};
const text = payload.text || "No text provided.";
console.log("Analyzing text length: " + text.length + " characters.");
console.log("---");
console.log("Summary: " + text.substring(0, 100) + (text.length > 100 ? "..." : ""));
console.log("Word Count: " + text.split(/\\s+/).filter(Boolean).length);
`,
      logs: [
        {
          timestamp: new Date().toISOString(),
          level: 'info',
          message: 'Worker registered successfully.'
        }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    this.state = {
      pages: [welcomePage, taskPage1, taskPage2],
      databases: [taskDb],
      workers: [sampleWorker]
    };

    this.save();
  }

  // --- Page CRUD ---
  public getPages(): Page[] {
    return this.state.pages;
  }

  public getPage(id: string): Page | undefined {
    return this.state.pages.find(p => p.id === id);
  }

  public createPage(data: Partial<Page> & { title: string }): Page {
    const page: Page = {
      id: data.id || `page-${crypto.randomBytes(4).toString('hex')}`,
      title: data.title,
      content: data.content || '',
      properties: data.properties || {},
      parentId: data.parentId || null,
      isDatabase: data.isDatabase || false,
      databaseId: data.databaseId || null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    this.state.pages.push(page);
    this.save();
    return page;
  }

  public updatePage(id: string, data: Partial<Page>): Page | undefined {
    const page = this.getPage(id);
    if (!page) return undefined;

    Object.assign(page, {
      ...data,
      updatedAt: new Date().toISOString()
    });

    // Also update core title if Task Name property changes in DB row
    if (page.databaseId && data.properties && data.properties['Task Name'] !== undefined) {
      page.title = String(data.properties['Task Name']);
    }

    this.save();
    return page;
  }

  public deletePage(id: string): boolean {
    const idx = this.state.pages.findIndex(p => p.id === id);
    if (idx === -1) return false;

    // Delete children pages recursively or orphaned
    const toDeleteIds = [id];
    let checkIdx = 0;
    while (checkIdx < toDeleteIds.length) {
      const currentId = toDeleteIds[checkIdx];
      const children = this.state.pages.filter(p => p.parentId === currentId);
      children.forEach(c => {
        if (!toDeleteIds.includes(c.id)) toDeleteIds.push(c.id);
      });
      checkIdx++;
    }

    this.state.pages = this.state.pages.filter(p => !toDeleteIds.includes(p.id));
    this.save();
    return true;
  }

  // --- Database CRUD ---
  public getDatabases(): Database[] {
    return this.state.databases;
  }

  public getDatabase(id: string): Database | undefined {
    return this.state.databases.find(d => d.id === id);
  }

  public createDatabase(data: Partial<Database> & { title: string }): Database {
    const db: Database = {
      id: data.id || `db-${crypto.randomBytes(4).toString('hex')}`,
      title: data.title,
      properties: data.properties || { 'Name': { type: 'text' } },
      parentPageId: data.parentPageId || null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    this.state.databases.push(db);
    this.save();
    return db;
  }

  public updateDatabase(id: string, data: Partial<Database>): Database | undefined {
    const db = this.getDatabase(id);
    if (!db) return undefined;

    Object.assign(db, {
      ...data,
      updatedAt: new Date().toISOString()
    });
    this.save();
    return db;
  }

  public deleteDatabase(id: string): boolean {
    const idx = this.state.databases.findIndex(d => d.id === id);
    if (idx === -1) return false;

    this.state.databases.splice(idx, 1);
    // Remove database association from pages
    this.state.pages = this.state.pages.filter(p => p.databaseId !== id);
    this.save();
    return true;
  }

  public queryDatabase(id: string, filter: Record<string, any> = {}): Page[] {
    const dbPages = this.state.pages.filter(p => p.databaseId === id);
    if (Object.keys(filter).length === 0) return dbPages;

    return dbPages.filter(p => {
      for (const [key, value] of Object.entries(filter)) {
        const propVal = p.properties[key];
        if (typeof value === 'object' && value !== null) {
          // support basic query operations like equals, contains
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
  public getWorkers(): Worker[] {
    return this.state.workers;
  }

  public getWorker(name: string): Worker | undefined {
    return this.state.workers.find(w => w.name === name);
  }

  public deployWorker(name: string, code: string): Worker {
    let worker = this.getWorker(name);
    if (worker) {
      worker.code = code;
      worker.updatedAt = new Date().toISOString();
      worker.logs.push({
        timestamp: new Date().toISOString(),
        level: 'info',
        message: 'Worker updated/re-deployed.'
      });
    } else {
      worker = {
        name,
        code,
        logs: [{
          timestamp: new Date().toISOString(),
          level: 'info',
          message: 'Worker registered successfully.'
        }],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      this.state.workers.push(worker);
    }
    this.save();
    return worker;
  }

  public logWorkerExecution(name: string, level: 'info' | 'error', message: string): void {
    const worker = this.getWorker(name);
    if (worker) {
      worker.logs.push({
        timestamp: new Date().toISOString(),
        level,
        message
      });
      // Cap logs at 100 entries
      if (worker.logs.length > 100) {
        worker.logs.shift();
      }
      this.save();
    }
  }

  public deleteWorker(name: string): boolean {
    const idx = this.state.workers.findIndex(w => w.name === name);
    if (idx === -1) return false;
    this.state.workers.splice(idx, 1);
    this.save();
    return true;
  }
}
