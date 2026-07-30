import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { DatabaseManager } from './db';
import { WorkerRunner } from './workerRunner';

interface Env {
  DB: D1Database;
  ASSETS: {
    fetch: typeof fetch;
  };
  LOADER?: {
    load(code: {
      compatibilityDate: string;
      mainModule: string;
      modules: Record<string, string>;
    }): {
      getEntrypoint(): {
        fetch(request: Request): Promise<Response>;
      };
    };
  };
}

const app = new Hono<{ Bindings: Env }>();

// 1. Enable CORS for all API paths
app.use('/api/*', cors());

// 2. Middleware to auto-seed database if empty
app.use('/api/*', async (c, next) => {
  const db = new DatabaseManager(c.env.DB);
  await db.seedIfNeeded();
  await next();
});

// 3. API Discovery
app.get('/api/v1', (c) => {
  return c.json({
    endpoints: [
      { path: 'v1/pages', method: 'GET', desc: 'List all pages in the workspace' },
      { path: 'v1/pages', method: 'POST', desc: 'Create a new page', body: { title: 'string', content: 'string', parentId: 'string?', properties: 'object?' } },
      { path: 'v1/pages/:id', method: 'GET', desc: 'Retrieve a single page content and metadata' },
      { path: 'v1/pages/:id', method: 'PATCH', desc: 'Update page title, content, or database properties', body: { title: 'string?', content: 'string?', properties: 'object?' } },
      { path: 'v1/pages/:id', method: 'DELETE', desc: 'Delete a page and its child subpages' },
      { path: 'v1/databases', method: 'GET', desc: 'List all databases' },
      { path: 'v1/databases', method: 'POST', desc: 'Create a new database schema', body: { title: 'string', properties: 'object', parentPageId: 'string?' } },
      { path: 'v1/databases/:id', method: 'GET', desc: 'Retrieve database schema and details' },
      { path: 'v1/databases/:id/query', method: 'POST', desc: 'Query database rows (pages containing databaseId)', body: { filter: 'object?' } },
      { path: 'v1/databases/:id', method: 'DELETE', desc: 'Delete a database and disassociate all rows' },
      { path: 'v1/workers', method: 'GET', desc: 'List all deployed agent automation workers' },
      { path: 'v1/workers', method: 'POST', desc: 'Deploy or update a script', body: { name: 'string', code: 'string' } },
      { path: 'v1/workers/:name', method: 'GET', desc: 'Get worker code and historical logs' },
      { path: 'v1/workers/:name/run', method: 'POST', desc: 'Execute a worker script asynchronously', body: 'object (passed as SUBNOTE_PAYLOAD)' },
      { path: 'v1/workers/:name', method: 'DELETE', desc: 'Delete a worker script' },
      { path: 'v1/users', method: 'GET', desc: 'List workspace mock users' }
    ]
  });
});

// 4. Pages Routes
app.get('/api/v1/pages', async (c) => {
  try {
    const db = new DatabaseManager(c.env.DB);
    const results = await db.getPages();
    return c.json({ results });
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

app.get('/api/v1/pages/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const db = new DatabaseManager(c.env.DB);
    const page = await db.getPage(id);
    if (!page) {
      return c.json({ error: `Page with ID ${id} not found` }, 404);
    }
    return c.json(page);
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

app.post('/api/v1/pages', async (c) => {
  try {
    const body = await c.req.json();
    const { title, content, properties, parentId, isDatabase, databaseId } = body;
    if (!title) {
      return c.json({ error: 'Title is required to create a page' }, 400);
    }
    const db = new DatabaseManager(c.env.DB);
    const page = await db.createPage({ title, content, properties, parentId, isDatabase, databaseId });
    return c.json(page, 201);
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

app.patch('/api/v1/pages/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const body = await c.req.json();
    const db = new DatabaseManager(c.env.DB);
    const updated = await db.updatePage(id, body);
    if (!updated) {
      return c.json({ error: `Page with ID ${id} not found` }, 404);
    }
    return c.json(updated);
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

app.delete('/api/v1/pages/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const db = new DatabaseManager(c.env.DB);
    const deleted = await db.deletePage(id);
    if (!deleted) {
      return c.json({ error: `Page with ID ${id} not found` }, 404);
    }
    return c.json({ success: true, message: `Page ${id} deleted` });
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

// 5. Databases Routes
app.get('/api/v1/databases', async (c) => {
  try {
    const db = new DatabaseManager(c.env.DB);
    const results = await db.getDatabases();
    return c.json({ results });
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

app.get('/api/v1/databases/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const db = new DatabaseManager(c.env.DB);
    const database = await db.getDatabase(id);
    if (!database) {
      return c.json({ error: `Database with ID ${id} not found` }, 404);
    }
    return c.json(database);
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

app.post('/api/v1/databases', async (c) => {
  try {
    const body = await c.req.json();
    const { title, properties, parentPageId } = body;
    if (!title) {
      return c.json({ error: 'Title is required to create a database' }, 400);
    }
    const db = new DatabaseManager(c.env.DB);
    const database = await db.createDatabase({ title, properties, parentPageId });
    return c.json(database, 201);
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

app.post('/api/v1/databases/:id/query', async (c) => {
  try {
    const id = c.req.param('id');
    const body = await c.req.json().catch(() => ({}));
    const { filter } = body;
    const db = new DatabaseManager(c.env.DB);
    const results = await db.queryDatabase(id, filter);
    return c.json({ results });
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

app.get('/api/v1/databases/:id/query', async (c) => {
  try {
    const id = c.req.param('id');
    const db = new DatabaseManager(c.env.DB);
    const results = await db.queryDatabase(id, {});
    return c.json({ results });
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

app.delete('/api/v1/databases/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const db = new DatabaseManager(c.env.DB);
    const deleted = await db.deleteDatabase(id);
    if (!deleted) {
      return c.json({ error: `Database with ID ${id} not found` }, 404);
    }
    return c.json({ success: true, message: `Database ${id} deleted` });
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

// 6. Workers Routes
app.get('/api/v1/workers', async (c) => {
  try {
    const db = new DatabaseManager(c.env.DB);
    const results = await db.getWorkers();
    return c.json({ results });
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

app.post('/api/v1/workers', async (c) => {
  try {
    const body = await c.req.json();
    const { name, code } = body;
    if (!name || !code) {
      return c.json({ error: 'Name and code are required to deploy a worker' }, 400);
    }
    const db = new DatabaseManager(c.env.DB);
    const worker = await db.deployWorker(name, code);
    return c.json(worker);
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

app.get('/api/v1/workers/:name', async (c) => {
  try {
    const name = c.req.param('name');
    const db = new DatabaseManager(c.env.DB);
    const worker = await db.getWorker(name);
    if (!worker) {
      return c.json({ error: `Worker with name ${name} not found` }, 404);
    }
    return c.json(worker);
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

app.post('/api/v1/workers/:name/run', async (c) => {
  try {
    const name = c.req.param('name');
    const body = await c.req.json().catch(() => ({}));
    const db = new DatabaseManager(c.env.DB);
    const runner = new WorkerRunner(db, c.env.LOADER);
    const result = await runner.run(name, body);
    return c.json(result);
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

app.delete('/api/v1/workers/:name', async (c) => {
  try {
    const name = c.req.param('name');
    const db = new DatabaseManager(c.env.DB);
    const deleted = await db.deleteWorker(name);
    if (!deleted) {
      return c.json({ error: `Worker with name ${name} not found` }, 404);
    }
    return c.json({ success: true, message: `Worker ${name} deleted` });
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

// 7. Users Route (Mock)
app.get('/api/v1/users', (c) => {
  return c.json({
    results: [
      { id: 'user-1', name: 'Subnote Agent 007', avatar_url: '', type: 'bot' },
      { id: 'user-2', name: 'Developer Human', avatar_url: '', type: 'person' }
    ]
  });
});

// 8. Fallback for Static Assets and React SPA Router routing
app.all('*', async (c) => {
  if (c.req.path.startsWith('/api/')) {
    return c.json({ error: 'API route not found' }, 404);
  }
  
  try {
    // Attempt to fetch from bound Assets
    let response = await c.env.ASSETS.fetch(c.req.raw);
    
    // If not found, fallback to index.html for SPA router
    if (response.status === 404) {
      const url = new URL(c.req.url);
      url.pathname = '/index.html';
      const indexRequest = new Request(url.toString(), c.req.raw);
      response = await c.env.ASSETS.fetch(indexRequest);
    }
    
    return response;
  } catch (e) {
    return c.text('Asset Not Found', 404);
  }
});

export default app;
