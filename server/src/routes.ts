import { Router, Request, Response } from 'express';
import { DatabaseManager } from './db';
import { WorkerRunner } from './workerRunner';

export function createRouter(db: DatabaseManager, runner: WorkerRunner): Router {
  const router = Router();

  // --- API Endpoint Discovery (ls) ---
  router.get('/', (req: Request, res: Response) => {
    res.json({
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

  // --- Pages Routes ---
  router.get('/pages', async (req: Request, res: Response) => {
    try {
      res.json({ results: await db.getPages() });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/pages/:id', async (req: Request, res: Response) => {
    try {
      const page = await db.getPage(req.params.id);
      if (!page) {
        return res.status(404).json({ error: `Page with ID ${req.params.id} not found` });
      }
      res.json(page);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/pages', async (req: Request, res: Response) => {
    try {
      const { title, content, properties, parentId, isDatabase, databaseId } = req.body;
      if (!title) {
        return res.status(400).json({ error: 'Title is required to create a page' });
      }
      const page = await db.createPage({ title, content, properties, parentId, isDatabase, databaseId });
      res.status(210).json(page);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.patch('/pages/:id', async (req: Request, res: Response) => {
    try {
      const updated = await db.updatePage(req.params.id, req.body);
      if (!updated) {
        return res.status(404).json({ error: `Page with ID ${req.params.id} not found` });
      }
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.delete('/pages/:id', async (req: Request, res: Response) => {
    try {
      const deleted = await db.deletePage(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: `Page with ID ${req.params.id} not found` });
      }
      res.json({ success: true, message: `Page ${req.params.id} deleted` });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- Databases Routes ---
  router.get('/databases', async (req: Request, res: Response) => {
    try {
      res.json({ results: await db.getDatabases() });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/databases/:id', async (req: Request, res: Response) => {
    try {
      const database = await db.getDatabase(req.params.id);
      if (!database) {
        return res.status(404).json({ error: `Database with ID ${req.params.id} not found` });
      }
      res.json(database);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/databases', async (req: Request, res: Response) => {
    try {
      const { title, properties, parentPageId } = req.body;
      if (!title) {
        return res.status(400).json({ error: 'Title is required to create a database' });
      }
      const database = await db.createDatabase({ title, properties, parentPageId });
      res.status(210).json(database);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/databases/:id/query', async (req: Request, res: Response) => {
    try {
      const { filter } = req.body;
      const results = await db.queryDatabase(req.params.id, filter);
      res.json({ results });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Support GET /databases/:id/query for simple listings
  router.get('/databases/:id/query', async (req: Request, res: Response) => {
    try {
      const results = await db.queryDatabase(req.params.id, {});
      res.json({ results });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.delete('/databases/:id', async (req: Request, res: Response) => {
    try {
      const deleted = await db.deleteDatabase(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: `Database with ID ${req.params.id} not found` });
      }
      res.json({ success: true, message: `Database ${req.params.id} deleted` });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- Workers Routes ---
  router.get('/workers', async (req: Request, res: Response) => {
    try {
      res.json({ results: await db.getWorkers() });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/workers', async (req: Request, res: Response) => {
    try {
      const { name, code } = req.body;
      if (!name || !code) {
        return res.status(400).json({ error: 'Name and code are required to deploy a worker' });
      }
      const worker = await db.deployWorker(name, code);
      res.json(worker);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/workers/:name', async (req: Request, res: Response) => {
    try {
      const worker = await db.getWorker(req.params.name);
      if (!worker) {
        return res.status(404).json({ error: `Worker with name ${req.params.name} not found` });
      }
      res.json(worker);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/workers/:name/run', async (req: Request, res: Response) => {
    try {
      const result = await runner.run(req.params.name, req.body || {});
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.delete('/workers/:name', async (req: Request, res: Response) => {
    try {
      const deleted = await db.deleteWorker(req.params.name);
      if (!deleted) {
        return res.status(404).json({ error: `Worker with name ${req.params.name} not found` });
      }
      res.json({ success: true, message: `Worker ${req.params.name} deleted` });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- Users Route (Mock) ---
  router.get('/users', (req: Request, res: Response) => {
    res.json({
      results: [
        { id: 'user-1', name: 'Subnote Agent 007', avatar_url: '', type: 'bot' },
        { id: 'user-2', name: 'Developer Human', avatar_url: '', type: 'person' }
      ]
    });
  });

  return router;
}
