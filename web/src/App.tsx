import { useState, useEffect, useRef } from 'react';
import NovelEditor from './components/NovelEditor';

import {
  FileText,
  Database as DbIcon,
  Cpu,
  Plus,
  Trash2,
  Save,
  Play,
  Terminal,
  CheckSquare,
  Square,
  FileCode,
  RefreshCw,
  Check
} from 'lucide-react';

const API_BASE = '/api';




export default function App() {
  const [pages, setPages] = useState<any[]>([]);
  const [databases, setDatabases] = useState<any[]>([]);
  const [workers, setWorkers] = useState<any[]>([]);
  
  const [activeView, setActiveView] = useState<'welcome' | 'page' | 'db' | 'workers'>('welcome');
  const [activeId, setActiveId] = useState<string>('');
  
  // Page Workspace States
  const [pageTitle, setPageTitle] = useState('');
  const [pageContent, setPageContent] = useState('');
  const [pageProps, setPageProps] = useState<Record<string, any>>({});
  
  // Database Workspace States
  const [dbTitle, setDbTitle] = useState('');
  const [dbProps, setDbProps] = useState<Record<string, any>>({});
  const [dbRows, setDbRows] = useState<any[]>([]);
  const [newRowProps, setNewRowProps] = useState<Record<string, any>>({});
  
  // Worker Workspace States
  const [activeWorker, setActiveWorker] = useState<any>(null);
  const [workerCode, setWorkerCode] = useState('');
  const [workerPayload, setWorkerPayload] = useState('{\n  "text": "Hello Subnote Agent!"\n}');
  
  // Embedded Console States
  const [consoleInput, setConsoleInput] = useState('');
  const [consoleLogs, setConsoleLogs] = useState<string[]>([
    'Subnote Agent Terminal Session Initialized.',
    'Type "subnote api ls" to discover API paths, or "subnote page ls" to view pages.',
    'System ready.'
  ]);
  const consoleBottomRef = useRef<HTMLDivElement>(null);

  // UI States
  const [creating, setCreating] = useState<'page' | 'db' | 'worker' | null>(null);
  const [createName, setCreateName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [payloadError, setPayloadError] = useState(false);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const armDelete = (key: string, action: () => void) => {
    if (confirmDelete === key) {
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
      setConfirmDelete(null);
      action();
    } else {
      setConfirmDelete(key);
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
      confirmTimer.current = setTimeout(() => setConfirmDelete(null), 3000);
    }
  };

  // --- CONSOLE HANDLER ---
  const addConsoleLog = (text: string) => {
    setConsoleLogs(prev => [...prev, text]);
    setTimeout(() => {
      if (consoleBottomRef.current) {
        consoleBottomRef.current.scrollIntoView({ behavior: 'smooth' });
      }
    }, 100);
  };

  const fetchData = async () => {
    try {
      const pr = await fetch(`${API_BASE}/v1/pages`);
      const pd = await pr.json();
      setPages(pd.results || []);

      const dr = await fetch(`${API_BASE}/v1/databases`);
      const dd = await dr.json();
      setDatabases(dd.results || []);

      const wr = await fetch(`${API_BASE}/v1/workers`);
      const wd = await wr.json();
      setWorkers(wd.results || []);
    } catch (err) {
      console.error('Failed to load Subnote workspace data:', err);
    }
  };

  // Initial Fetch
  useEffect(() => {
    fetchData();
  }, []);

  // Select page or DB
  const selectPage = async (id: string) => {
    try {
      const r = await fetch(`${API_BASE}/v1/pages/${id}`);
      const data = await r.json();
      setActiveId(id);
      setPageTitle(data.title);
      setPageContent(data.content);
      setPageProps(data.properties || {});
      setActiveView('page');
    } catch (err) {
      console.error('Error fetching page details:', err);
    }
  };

  const selectDb = async (id: string) => {
    try {
      const r = await fetch(`${API_BASE}/v1/databases/${id}`);
      const data = await r.json();
      setActiveId(id);
      setDbTitle(data.title);
      setDbProps(data.properties || {});
      
      // Fetch DB rows
      const rowRes = await fetch(`${API_BASE}/v1/databases/${id}/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filter: {} })
      });
      const rowData = await rowRes.json();
      setDbRows(rowData.results || []);
      
      // Initialize new row properties inputs
      const initial: Record<string, any> = {};
      Object.keys(data.properties).forEach(col => {
        if (data.properties[col].type === 'checkbox') initial[col] = false;
        else if (data.properties[col].type === 'number') initial[col] = 0;
        else initial[col] = '';
      });
      setNewRowProps(initial);
      setActiveView('db');
    } catch (err) {
      console.error('Error fetching database details:', err);
    }
  };

  const selectWorker = async (name: string) => {
    try {
      const r = await fetch(`${API_BASE}/v1/workers/${name}`);
      const data = await r.json();
      setActiveWorker(data);
      setWorkerCode(data.code);
      setActiveView('workers');
    } catch (err) {
      console.error('Error fetching worker details:', err);
    }
  };

  // --- MUTATIONS ---
  const handleSavePage = async () => {
    if (saveState === 'saving') return;
    setSaveState('saving');
    try {
      const res = await fetch(`${API_BASE}/v1/pages/${activeId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: pageTitle,
          content: pageContent,
          properties: pageProps
        })
      });
      if (res.ok) {
        await fetchData();
        addConsoleLog(`[success] Page "${pageTitle}" updated successfully!`);
        setSaveState('saved');
        setTimeout(() => setSaveState('idle'), 2000);
      } else {
        setSaveState('idle');
      }
    } catch (err) {
      console.error('Save page failed:', err);
      setSaveState('idle');
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        if (activeView === 'page' && activeId) handleSavePage();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleCreatePage = async (isDb = false, titleOverride?: string) => {
    const title = titleOverride;
    if (!title) return;

    try {
      if (isDb) {
        const res = await fetch(`${API_BASE}/v1/databases`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            properties: {
              'Name': { type: 'text' },
              'Status': { type: 'select' },
              'Completed': { type: 'checkbox' }
            }
          })
        });
        if (res.ok) {
          const d = await res.json();
          await fetchData();
          selectDb(d.id);
          addConsoleLog(`[success] Database "${title}" created.`);
        }
      } else {
        const res = await fetch(`${API_BASE}/v1/pages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, content: '# ' + title })
        });
        if (res.ok) {
          const p = await res.json();
          await fetchData();
          selectPage(p.id);
          addConsoleLog(`[success] Page "${title}" created.`);
        }
      }
    } catch (err) {
      console.error('Creation failed:', err);
    }
  };

  const submitCreate = async () => {
    const name = createName.trim();
    if (!name || !creating) {
      setCreating(null);
      setCreateName('');
      return;
    }
    const kind = creating;
    setCreating(null);
    setCreateName('');
    if (kind === 'worker') {
      await createWorkerWithName(name);
    } else {
      await handleCreatePage(kind === 'db', name);
    }
  };

  const handleDeletePage = async (id: string, isDb = false) => {
    try {
      const res = await fetch(`${API_BASE}/v1/${isDb ? 'databases' : 'pages'}/${id}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        await fetchData();
        setActiveView('welcome');
        addConsoleLog(`[info] Deleted ${isDb ? 'database' : 'page'} ${id}.`);
      }
    } catch (err) {
      console.error('Deletion failed:', err);
    }
  };

  const handleAddRow = async () => {
    try {
      const title = String(newRowProps['Name'] || newRowProps['Task Name'] || 'Untitled Row');
      const res = await fetch(`${API_BASE}/v1/pages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          databaseId: activeId,
          properties: newRowProps,
          parentId: activeId
        })
      });
      if (res.ok) {
        await selectDb(activeId);
        await fetchData();
        addConsoleLog(`[success] Record "${title}" added to database.`);
      }
    } catch (err) {
      console.error('Add database row failed:', err);
    }
  };

  const handleUpdateRowProperty = async (rowId: string, colName: string, value: any) => {
    const updatedRows = dbRows.map(row => {
      if (row.id === rowId) {
        const nextProps = { ...row.properties, [colName]: value };
        return { ...row, properties: nextProps };
      }
      return row;
    });
    setDbRows(updatedRows);

    try {
      await fetch(`${API_BASE}/v1/pages/${rowId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          properties: { ...dbRows.find(r => r.id === rowId).properties, [colName]: value }
        })
      });
    } catch (err) {
      console.error('Update database cell failed:', err);
    }
  };

  const handleDeployWorker = async () => {
    if (!activeWorker) return;
    try {
      const res = await fetch(`${API_BASE}/v1/workers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: activeWorker.name,
          code: workerCode
        })
      });
      if (res.ok) {
        addConsoleLog(`[success] Worker "${activeWorker.name}" deployed successfully!`);
        selectWorker(activeWorker.name);
      }
    } catch (err) {
      console.error('Deploy worker failed:', err);
    }
  };

  const handleRunWorker = async () => {
    if (!activeWorker) return;
    try {
      let payloadObj = {};
      try {
        payloadObj = JSON.parse(workerPayload);
        setPayloadError(false);
      } catch {
        setPayloadError(true);
        addConsoleLog('[error] Invalid JSON in worker payload input.');
        return;
      }

      addConsoleLog(`[info] Running worker "${activeWorker.name}" on server...`);
      const res = await fetch(`${API_BASE}/v1/workers/${activeWorker.name}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadObj)
      });
      const data = await res.json();
      
      selectWorker(activeWorker.name);

      addConsoleLog(`[info] Worker output stdout:\n${data.stdout}`);
      if (data.stderr) {
        addConsoleLog(`[error] Worker error stderr:\n${data.stderr}`);
      }
      addConsoleLog(`[info] Execution finished in ${data.executionTimeMs}ms. Status: ${data.success ? 'SUCCESS' : 'FAILED'}`);
    } catch (err) {
      console.error('Execute worker failed:', err);
    }
  };

  const createWorkerWithName = async (name: string) => {
    try {
      const res = await fetch(`${API_BASE}/v1/workers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          code: `// Subnote Agent Worker: ${name}\nconsole.log("Worker initialized!");`
        })
      });
      if (res.ok) {
        await fetchData();
        selectWorker(name);
        addConsoleLog(`[success] Worker "${name}" created.`);
      }
    } catch (err) {
      console.error('Create worker failed:', err);
    }
  };

  const handleDeleteWorker = async (name: string) => {
    try {
      const res = await fetch(`${API_BASE}/v1/workers/${name}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        await fetchData();
        setActiveView('welcome');
        addConsoleLog(`[info] Deleted worker "${name}".`);
      }
    } catch (err) {
      console.error('Delete worker failed:', err);
    }
  };

  const handleConsoleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consoleInput.trim()) return;

    const input = consoleInput.trim();
    addConsoleLog(`$ ${input}`);
    setConsoleInput('');

    // Handle Mock CLI Execution
    const parts = input.split(/\s+/);
    if (parts[0] !== 'subnote') {
      addConsoleLog(`bash: command not found: ${parts[0]}`);
      return;
    }

    const cmd = parts[1];
    if (!cmd) {
      addConsoleLog('Subnote CLI v1.0.0. Usage: subnote <command> [args]');
      return;
    }

    if (cmd === 'login') {
      addConsoleLog('✓ Authenticated successfully with server endpoint: ' + API_BASE);
      return;
    }

    if (cmd === 'api') {
      const path = parts[2];
      if (!path) {
        addConsoleLog('Error: Path required. e.g. "subnote api v1/pages"');
        return;
      }
      if (path === 'ls') {
        addConsoleLog(`
Available endpoints:
  GET     v1/pages             - List pages
  POST    v1/pages             - Create page
  GET     v1/pages/:id         - Get page details
  PATCH   v1/pages/:id         - Update page
  DELETE  v1/pages/:id         - Delete page
  GET     v1/databases         - List databases
  POST    v1/databases/:id/query - Query databases
  GET     v1/workers           - List workers
  POST    v1/workers/:name/run - Run worker
        `);
        return;
      }

      try {
        const res = await fetch(`${API_BASE}/${path}`);
        const data = await res.json();
        addConsoleLog(JSON.stringify(data, null, 2));
      } catch (err: any) {
        addConsoleLog(`[error] API failed: ${err.message}`);
      }
      return;
    }

    if (cmd === 'page') {
      const sub = parts[2];
      if (sub === 'ls') {
        const listStr = pages.map(p => `${p.id.padEnd(20)} ${p.isDatabase ? '[db]' : '[page]'} ${p.title}`).join('\n');
        addConsoleLog(`Subnote Pages:\n${listStr}`);
        return;
      }
      if (sub === 'view') {
        const id = parts[3];
        if (!id) {
          addConsoleLog('Error: Page ID required. "subnote page view <id>"');
          return;
        }
        const page = pages.find(p => p.id === id);
        if (!page) {
          addConsoleLog(`Error: Page ${id} not found.`);
          return;
        }
        addConsoleLog(`--- Title: ${page.title} ---\n${page.content}`);
        return;
      }
      addConsoleLog('Usage: subnote page <ls|view|create> [args]');
      return;
    }

    if (cmd === 'db') {
      const sub = parts[2];
      if (sub === 'ls') {
        const listStr = databases.map(d => `${d.id.padEnd(20)} [db] ${d.title}`).join('\n');
        addConsoleLog(`Subnote Databases:\n${listStr}`);
        return;
      }
      if (sub === 'view') {
        const id = parts[3];
        if (!id) {
          addConsoleLog('Error: Database ID required.');
          return;
        }
        try {
          const r = await fetch(`${API_BASE}/v1/databases/${id}/query`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filter: {} })
          });
          const rowData = await r.json();
          const dbRowsList = rowData.results || [];
          if (dbRowsList.length === 0) {
            addConsoleLog('Database is empty.');
            return;
          }
          const headers = Object.keys(dbRowsList[0].properties);
          const tableStr = dbRowsList.map((row: any) => {
            return headers.map(h => `${h}: ${row.properties[h]}`).join(' | ');
          }).join('\n');
          addConsoleLog(`--- DB ${id} ---\n${tableStr}`);
        } catch {
          addConsoleLog('Error querying database.');
        }
        return;
      }
      addConsoleLog('Usage: subnote db <ls|view>');
      return;
    }

    if (cmd === 'workers') {
      const sub = parts[2];
      if (sub === 'list' || sub === 'ls') {
        const listStr = workers.map(w => `[worker] ${w.name}`).join('\n');
        addConsoleLog(`Registered Workers:\n${listStr}`);
        return;
      }
      if (sub === 'run') {
        const name = parts[3];
        if (!name) {
          addConsoleLog('Error: Worker name required.');
          return;
        }
        try {
          const r = await fetch(`${API_BASE}/v1/workers/${name}/run`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
          });
          const data = await r.json();
          addConsoleLog(`Stdout:\n${data.stdout}\nExecution finished. success=${data.success}`);
          await fetchData();
        } catch {
          addConsoleLog('Error running worker.');
        }
        return;
      }
      addConsoleLog('Usage: subnote workers <list|run> [name]');
      return;
    }

    addConsoleLog(`Unknown command. Available: subnote login, subnote api, subnote page, subnote db, subnote workers`);
  };

  return (
    <div className="app-container">
      {/* 1. SIDEBAR */}
      <div className="sidebar">
        <div className="sidebar-header">
          <div className="logo-icon">S</div>
          <span className="logo-text">Subnote</span>
          <span className="agentic-badge">Agentic</span>
        </div>

        <div className="sidebar-nav">
          {/* Pages section */}
          <div className="nav-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span className="section-title">Pages</span>
              <Plus className="add-btn" size={14} onClick={() => { setCreating('page'); setCreateName(''); }} />
            </div>
            {creating === 'page' && (
              <div className="inline-create">
                <input
                  autoFocus
                  className="inline-create-input"
                  placeholder="Page title..."
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitCreate();
                    if (e.key === 'Escape') { setCreating(null); setCreateName(''); }
                  }}
                  onBlur={submitCreate}
                />
              </div>
            )}
            {pages.filter(p => !p.databaseId).length === 0 && creating !== 'page' && (
              <div className="nav-empty">No pages yet</div>
            )}
            {pages.filter(p => !p.databaseId).map(p => (
              <div
                key={p.id}
                className={`nav-item ${activeView === 'page' && activeId === p.id ? 'active' : ''}`}
                onClick={() => selectPage(p.id)}
              >
                <div className="nav-item-content">
                  <FileText size={14} />
                  <span>{p.title}</span>
                </div>
                {confirmDelete === `page:${p.id}` ? (
                  <Check
                    size={12}
                    className="add-btn confirm-delete"
                    onClick={(e) => { e.stopPropagation(); armDelete(`page:${p.id}`, () => handleDeletePage(p.id, false)); }}
                  />
                ) : (
                  <Trash2
                    size={12}
                    className="add-btn"
                    onClick={(e) => { e.stopPropagation(); armDelete(`page:${p.id}`, () => handleDeletePage(p.id, false)); }}
                  />
                )}
              </div>
            ))}
          </div>

          {/* Databases section */}
          <div className="nav-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span className="section-title">Databases</span>
              <Plus className="add-btn" size={14} onClick={() => { setCreating('db'); setCreateName(''); }} />
            </div>
            {creating === 'db' && (
              <div className="inline-create">
                <input
                  autoFocus
                  className="inline-create-input"
                  placeholder="Database title..."
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitCreate();
                    if (e.key === 'Escape') { setCreating(null); setCreateName(''); }
                  }}
                  onBlur={submitCreate}
                />
              </div>
            )}
            {databases.length === 0 && creating !== 'db' && (
              <div className="nav-empty">No databases yet</div>
            )}
            {databases.map(db => (
              <div
                key={db.id}
                className={`nav-item ${activeView === 'db' && activeId === db.id ? 'active' : ''}`}
                onClick={() => selectDb(db.id)}
              >
                <div className="nav-item-content">
                  <DbIcon size={14} />
                  <span>{db.title}</span>
                </div>
                {confirmDelete === `db:${db.id}` ? (
                  <Check
                    size={12}
                    className="add-btn confirm-delete"
                    onClick={(e) => { e.stopPropagation(); armDelete(`db:${db.id}`, () => handleDeletePage(db.id, true)); }}
                  />
                ) : (
                  <Trash2
                    size={12}
                    className="add-btn"
                    onClick={(e) => { e.stopPropagation(); armDelete(`db:${db.id}`, () => handleDeletePage(db.id, true)); }}
                  />
                )}
              </div>
            ))}
          </div>

          {/* Workers Section */}
          <div className="nav-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span className="section-title">Workers</span>
              <Plus className="add-btn" size={14} onClick={() => { setCreating('worker'); setCreateName(''); }} />
            </div>
            {creating === 'worker' && (
              <div className="inline-create">
                <input
                  autoFocus
                  className="inline-create-input"
                  placeholder="Worker name..."
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitCreate();
                    if (e.key === 'Escape') { setCreating(null); setCreateName(''); }
                  }}
                  onBlur={submitCreate}
                />
              </div>
            )}
            {workers.length === 0 && creating !== 'worker' && (
              <div className="nav-empty">No workers yet</div>
            )}
            {workers.map(w => (
              <div
                key={w.name}
                className={`nav-item ${activeView === 'workers' && activeWorker?.name === w.name ? 'active' : ''}`}
                onClick={() => selectWorker(w.name)}
              >
                <div className="nav-item-content">
                  <Cpu size={14} />
                  <span>{w.name}</span>
                </div>
                {confirmDelete === `worker:${w.name}` ? (
                  <Check
                    size={12}
                    className="add-btn confirm-delete"
                    onClick={(e) => { e.stopPropagation(); armDelete(`worker:${w.name}`, () => handleDeleteWorker(w.name)); }}
                  />
                ) : (
                  <Trash2
                    size={12}
                    className="add-btn"
                    onClick={(e) => { e.stopPropagation(); armDelete(`worker:${w.name}`, () => handleDeleteWorker(w.name)); }}
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="sidebar-footer">
          <div className="user-avatar">SA</div>
          <div className="user-info">
            <span className="user-name">Agent Session #1</span>
            <span className="user-role">Host Local Core</span>
          </div>
        </div>
      </div>

      {/* 2. WORKSPACE CANVAS */}
      <div className="workspace">
        <div className="workspace-header">
          <div className="header-title-area">
            {activeView === 'page' && <FileText size={18} style={{ color: 'var(--text-secondary)' }} />}
            {activeView === 'db' && <DbIcon size={18} style={{ color: 'var(--text-secondary)' }} />}
            {activeView === 'workers' && <Cpu size={18} style={{ color: 'var(--text-secondary)' }} />}
            {activeView === 'welcome' && <Terminal size={18} style={{ color: 'var(--text-secondary)' }} />}
            <span className="header-title">
              {activeView === 'page' && (pageTitle || 'Untitled Page')}
              {activeView === 'db' && (dbTitle || 'Untitled Database')}
              {activeView === 'workers' && `Worker: ${activeWorker?.name}`}
              {activeView === 'welcome' && 'Welcome to Subnote'}
            </span>
          </div>

          <div className="header-actions">
            {activeView === 'page' && (
              <button className="cyber-btn" onClick={handleSavePage} disabled={saveState === 'saving'} title="Save (⌘S)">
                {saveState === 'saved' ? <Check size={14} /> : <Save size={14} />}
                {saveState === 'saving' ? 'Saving...' : saveState === 'saved' ? 'Saved' : 'Save Page'}
              </button>
            )}
            {activeView === 'workers' && (
              <>
                <button className="cyber-btn-secondary" onClick={handleDeployWorker}>
                  <Save size={14} /> Deploy Code
                </button>
                <button className="cyber-btn" onClick={handleRunWorker}>
                  <Play size={14} /> Run Worker
                </button>
              </>
            )}
            <button className="cyber-btn-secondary" onClick={fetchData} title="Refresh workspace data">
              <RefreshCw size={13} /> Refresh
            </button>
          </div>
        </div>

        {/* WORKSPACE CANVAS BODY */}
        <div className="canvas-body">
          {/* A. WELCOME VIEW */}
          {activeView === 'welcome' && (
            <div className="glass-panel" style={{ padding: '48px', maxWidth: '760px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '28px' }}>
              <div>
                <div className="logo-icon" style={{ width: '40px', height: '40px', fontSize: '18px', marginBottom: '20px' }}>S</div>
                <h1 style={{ fontSize: '26px', fontWeight: 600, letterSpacing: '-0.02em' }}>Subnote Developer Workspace</h1>
                <p style={{ color: 'var(--text-secondary)', marginTop: '8px', fontSize: '14px', lineHeight: '1.6', maxWidth: '520px' }}>
                  A knowledge base, structured database, and code execution layer designed for AI agents and the humans who direct them.
                </p>
              </div>

              <hr style={{ border: '0', borderTop: '1px solid var(--border-color)' }} />

              <div>
                <h3 style={{ fontSize: '13px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: '12px' }}>Fast-Start Guide</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '14px', lineHeight: '1.7' }}>
                  Subnote mirrors standard Notion concepts (Pages, Databases, and Automation) but exposes them cleanly over local APIs designed for agent parsing. You can modify pages visually using this dashboard or query them completely from the terminal CLI.
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div style={{ padding: '20px', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                  <Terminal size={16} style={{ color: 'var(--text-secondary)', marginBottom: '10px' }} />
                  <h4 style={{ color: 'var(--text-primary)', fontSize: '14px', fontWeight: 600, marginBottom: '6px' }}>Real Terminal Integration</h4>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '13px', lineHeight: '1.6' }}>
                    Install the Subnote command line tool to search pages, edit layouts, and deploy custom scripts directly from your shell.
                  </p>
                </div>
                <div style={{ padding: '20px', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                  <Cpu size={16} style={{ color: 'var(--text-secondary)', marginBottom: '10px' }} />
                  <h4 style={{ color: 'var(--text-primary)', fontSize: '14px', fontWeight: 600, marginBottom: '6px' }}>Custom Agent Workers</h4>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '13px', lineHeight: '1.6' }}>
                    Deploy lightweight JS scripts that read inputs and execute tasks like database syncs, content generation, or external API calls.
                  </p>
                </div>
              </div>

              <div style={{ padding: '14px 16px', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', borderRadius: '8px', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
                <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.08em', marginRight: '8px' }}>Tip</span>
                Select the preloaded <b style={{ color: 'var(--text-primary)' }}>"Welcome to Subnote"</b> page in the sidebar to read about full syntax and endpoint mappings.
              </div>
            </div>
          )}

          {/* B. PAGE WORKSPACE */}
          {activeView === 'page' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>
              <div className="glass-panel" style={{ padding: '16px' }}>
                <input 
                  type="text" 
                  className="prop-input" 
                  style={{ fontSize: '24px', fontWeight: 'bold' }} 
                  value={pageTitle} 
                  onChange={(e) => setPageTitle(e.target.value)} 
                  placeholder="Untitled Page"
                />
              </div>

              <div className="glass-panel" style={{ padding: '24px 32px', flex: 1, display: 'flex', flexDirection: 'column', overflowY: 'auto' }}>
                <NovelEditor
                  initialMarkdown={pageContent}
                  onChange={(markdown) => setPageContent(markdown)}
                />
              </div>

            </div>
          )}

          {/* C. DATABASE WORKSPACE */}
          {activeView === 'db' && (
            <div className="db-grid-container">
              <div className="glass-panel" style={{ padding: '16px' }}>
                <input 
                  type="text" 
                  className="prop-input" 
                  style={{ fontSize: '24px', fontWeight: 'bold' }} 
                  value={dbTitle} 
                  onChange={(e) => setDbTitle(e.target.value)} 
                  placeholder="Untitled Database"
                />
              </div>

              {/* Data Table */}
              <div className="glass-panel" style={{ overflowX: 'auto' }}>
                <table className="db-table">
                  <thead>
                    <tr>
                      {Object.keys(dbProps).map(col => (
                        <th key={col}>{col} <span style={{ fontSize: '9px', color: 'var(--text-muted)' }}>({dbProps[col].type})</span></th>
                      ))}
                      <th style={{ width: '50px' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dbRows.map(row => (
                      <tr key={row.id}>
                        {Object.keys(dbProps).map(col => {
                          const type = dbProps[col].type;
                          const val = row.properties[col];
                          
                          return (
                            <td key={col}>
                              {type === 'checkbox' ? (
                                <button
                                  style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: val ? 'var(--text-primary)' : 'var(--text-muted)' }}
                                  onClick={() => handleUpdateRowProperty(row.id, col, !val)}
                                >
                                  {val ? <CheckSquare size={18} /> : <Square size={18} />}
                                </button>
                              ) : type === 'select' ? (
                                <select
                                  className="prop-select"
                                  value={val || ''}
                                  onChange={(e) => handleUpdateRowProperty(row.id, col, e.target.value)}
                                >
                                  <option value="">—</option>
                                  <option value="Not Started">Not Started</option>
                                  <option value="In Progress">In Progress</option>
                                  <option value="Completed">Completed</option>
                                  <option value="Blocked">Blocked</option>
                                </select>
                              ) : type === 'number' ? (
                                <input
                                  type="number"
                                  className="prop-input"
                                  value={val || 0}
                                  onChange={(e) => handleUpdateRowProperty(row.id, col, Number(e.target.value))}
                                />
                              ) : (
                                <input
                                  type="text"
                                  className="prop-input"
                                  value={val || ''}
                                  onChange={(e) => handleUpdateRowProperty(row.id, col, e.target.value)}
                                />
                              )}
                            </td>
                          );
                        })}
                        <td>
                          {confirmDelete === `row:${row.id}` ? (
                            <button
                              className="add-btn confirm-delete"
                              onClick={() => armDelete(`row:${row.id}`, () => handleDeletePage(row.id, false))}
                            >
                              <Check size={14} />
                            </button>
                          ) : (
                            <button
                              className="add-btn"
                              onClick={() => armDelete(`row:${row.id}`, () => handleDeletePage(row.id, false))}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    
                    {/* Add row controller */}
                    <tr className="add-row">
                      {Object.keys(dbProps).map(col => {
                        const type = dbProps[col].type;
                        return (
                          <td key={col}>
                            {type === 'checkbox' ? (
                              <button
                                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: newRowProps[col] ? 'var(--text-primary)' : 'var(--text-muted)' }}
                                onClick={() => setNewRowProps(prev => ({ ...prev, [col]: !prev[col] }))}
                              >
                                {newRowProps[col] ? <CheckSquare size={18} /> : <Square size={18} />}
                              </button>
                            ) : type === 'select' ? (
                              <select
                                className="prop-select"
                                value={newRowProps[col] || ''}
                                onChange={(e) => setNewRowProps(prev => ({ ...prev, [col]: e.target.value }))}
                              >
                                <option value="">—</option>
                                <option value="Not Started">Not Started</option>
                                <option value="In Progress">In Progress</option>
                                <option value="Completed">Completed</option>
                                <option value="Blocked">Blocked</option>
                              </select>
                            ) : type === 'number' ? (
                              <input 
                                type="number"
                                className="prop-input"
                                style={{ borderBottom: '1px dashed var(--border-color)' }}
                                value={newRowProps[col] || 0}
                                onChange={(e) => setNewRowProps(prev => ({ ...prev, [col]: Number(e.target.value) }))}
                              />
                            ) : (
                              <input 
                                type="text"
                                className="prop-input"
                                style={{ borderBottom: '1px dashed var(--border-color)' }}
                                placeholder={`Enter ${col}`}
                                value={newRowProps[col] || ''}
                                onChange={(e) => setNewRowProps(prev => ({ ...prev, [col]: e.target.value }))}
                              />
                            )}
                          </td>
                        );
                      })}
                      <td>
                        <button className="cyber-btn" style={{ padding: '4px 10px', fontSize: '11px' }} onClick={handleAddRow}>
                          Add Record
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* D. WORKERS WORKSPACE */}
          {activeView === 'workers' && activeWorker && (
            <div className="workers-grid">
              {/* Workers sidebar info */}
              <div className="workers-sidebar">
                <div className="glass-panel" style={{ padding: '16px' }}>
                  <h3 style={{ fontSize: '15px', color: '#fff', marginBottom: '12px' }}>Input Arguments Payload</h3>
                  <textarea
                    className={`worker-code-textarea ${payloadError ? 'input-error' : ''}`}
                    style={{ height: '120px', fontSize: '12px' }}
                    value={workerPayload}
                    onChange={(e) => { setWorkerPayload(e.target.value); setPayloadError(false); }}
                  />
                  {payloadError && (
                    <div style={{ fontSize: '11px', color: 'var(--danger)', marginTop: '6px' }}>
                      Invalid JSON — fix the payload before running.
                    </div>
                  )}
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '8px' }}>
                    Supplied payload is parsed as JSON and injected in <code>process.env.SUBNOTE_PAYLOAD</code> inside the worker code.
                  </div>
                </div>

                <div className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <h4 style={{ fontSize: '13px', color: '#fff' }}>Deploy Details</h4>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    <b>Worker ID:</b> {activeWorker.name}<br/>
                    <b>Registered:</b> {new Date(activeWorker.createdAt).toLocaleString()}
                  </div>
                  <button className="cyber-btn-danger" style={{ padding: '8px 12px', justifyContent: 'center' }} onClick={() => armDelete(`worker:${activeWorker.name}`, () => handleDeleteWorker(activeWorker.name))}>
                    {confirmDelete === `worker:${activeWorker.name}` ? <><Check size={13} /> Click again to confirm</> : <><Trash2 size={13} /> Delete Worker</>}
                  </button>
                </div>
              </div>

              {/* Workers main canvas: code + logs */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="glass-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <div className="pane-header">
                    <FileCode size={14} /> JavaScript Script Runtime Source
                  </div>
                  <textarea 
                    className="worker-code-textarea"
                    value={workerCode}
                    onChange={(e) => setWorkerCode(e.target.value)}
                  />
                </div>

                <div className="glass-panel worker-logs-pane" style={{ height: '220px' }}>
                  <div className="pane-header">
                    <Terminal size={14} /> Historical Execution Log Output
                  </div>
                  <div style={{ flex: 1, overflowY: 'auto', background: 'rgba(0,0,0,0.3)', padding: '10px 0' }}>
                    {activeWorker.logs && activeWorker.logs.map((log: any, index: number) => (
                      <div key={index} className="log-entry">
                        <span className="log-time">{new Date(log.timestamp).toLocaleTimeString()}</span>
                        <span className={`log-level ${log.level}`}>{log.level.toUpperCase()}</span>
                        <span className="log-message">{log.message}</span>
                      </div>
                    ))}
                    {(!activeWorker.logs || activeWorker.logs.length === 0) && (
                      <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '20px', fontSize: '12px' }}>
                        No execution logs yet. Click 'Run Worker' to trigger execution.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 3. INTERACTIVE TERMINAL EMULATOR */}
        <div className="glass-panel console-panel">
          <div className="pane-header">
            <Terminal size={14} /> Interactive Subnote Sandbox Console
          </div>

          <div className="console-output">
            {consoleLogs.map((log, index) => (
              <div
                key={index}
                style={{
                  marginBottom: '4px',
                  whiteSpace: 'pre-wrap',
                  color: log.startsWith('$') ? 'var(--text-primary)' : log.startsWith('[success]') ? 'var(--success)' : log.startsWith('[error]') ? 'var(--danger)' : 'var(--text-secondary)'
                }}
              >
                {log}
              </div>
            ))}
            <div ref={consoleBottomRef} />
          </div>

          <form onSubmit={handleConsoleSubmit} className="console-prompt-line">
            <span className="console-prompt-symbol">subnote ~</span>
            <input 
              type="text"
              className="console-input"
              value={consoleInput}
              onChange={(e) => setConsoleInput(e.target.value)}
              placeholder="Type command... e.g. 'subnote page view task-1'"
            />
          </form>
        </div>
      </div>
    </div>
  );
}
