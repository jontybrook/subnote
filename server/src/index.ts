import express from 'express';
import cors from 'cors';
import * as path from 'path';
import * as fs from 'fs';
import { DatabaseManager } from './db';
import { WorkerRunner } from './workerRunner';
import { createRouter } from './routes';

const app = express();
const PORT = process.env.PORT || 4000;

// Initialize core components
const db = new DatabaseManager();
const runner = new WorkerRunner(db);

app.use(cors());
app.use(express.json());

// API Namespace
app.use('/api', createRouter(db, runner));
app.use('/api/v1', createRouter(db, runner));

// Serve Web Dashboard Static Assets if built
const webBuildPath = path.join(__dirname, '..', '..', 'web', 'dist');
if (fs.existsSync(webBuildPath)) {
  console.log(`Serving Web Dashboard assets from: ${webBuildPath}`);
  app.use(express.static(webBuildPath));
  
  // SPA Fallback
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      return next();
    }
    res.sendFile(path.join(webBuildPath, 'index.html'));
  });
} else {
  console.log('Web UI dist folder not found. Web Dashboard won\'t be hosted directly on this port until built.');
  app.get('/', (req, res) => {
    res.send(`
      <div style="font-family: sans-serif; text-align: center; margin-top: 100px; background: #0c0f16; color: #f0f3f6; height: 100vh; padding-top: 50px;">
        <h1 style="color: #00f0ff;">Subnote Server API Active 🚀</h1>
        <p>The backend server is running successfully!</p>
        <p>To view the visual web dashboard, compile the frontend with <code>npm run build</code> in the <b>web</b> folder.</p>
        <div style="margin-top: 20px; border: 1px dashed #30363d; display: inline-block; padding: 20px; text-align: left; background: #161b22; border-radius: 6px;">
          <strong>Available commands:</strong><br/>
          - <code>GET /api/v1/pages</code><br/>
          - <code>GET /api/v1/databases</code><br/>
          - <code>GET /api/v1/workers</code>
        </div>
      </div>
    `);
  });
}

app.listen(PORT, () => {
  console.log(`===============================================`);
  console.log(`🚀 Subnote Backend listening on http://localhost:${PORT}`);
  console.log(`🔌 API endpoint: http://localhost:${PORT}/api`);
  console.log(`===============================================`);
});
