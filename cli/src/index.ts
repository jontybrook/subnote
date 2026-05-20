#!/usr/bin/env node
import { Command } from 'commander';
import axios from 'axios';
import chalk from 'chalk';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { spawn } from 'child_process';
import { marked } from 'marked';
import TerminalRenderer from 'marked-terminal';

// Setup beautiful terminal markdown rendering
marked.setOptions({
  renderer: new TerminalRenderer({
    codespan: chalk.cyan,
    blockquote: chalk.gray.italic,
    heading1: chalk.bold.blue,
    heading2: chalk.bold.magenta,
    link: chalk.blue.underline,
    listitem: (text: string) => chalk.white(`  • ${text}`),
    table: (text: string) => chalk.gray(text)
  })
});

const CONFIG_DIR = path.join(os.homedir(), '.subnote');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

interface Config {
  serverUrl: string;
  token: string;
}

function loadConfig(): Config {
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      const raw = fs.readFileSync(CONFIG_FILE, 'utf-8');
      return JSON.parse(raw);
    } catch {
      // Ignore and use default
    }
  }
  return {
    serverUrl: 'http://localhost:4000/api',
    token: 'subnote-default-token'
  };
}

function saveConfig(config: Config): void {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
  }
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf-8');
}

const config = loadConfig();

const client = axios.create({
  baseURL: config.serverUrl,
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${config.token}`
  }
});

// Update client baseURL if it changes dynamically
function updateClientBaseURL(url: string) {
  client.defaults.baseURL = url;
}

const program = new Command();
program
  .name('subnote')
  .description('Subnote CLI - Notion for Agents')
  .version('1.0.0');

// --- LOGIN ---
program
  .command('login')
  .description('Authenticate and set Subnote server configurations')
  .option('-u, --url <serverUrl>', 'Subnote Server Base URL', 'http://localhost:4000/api')
  .option('-t, --token <token>', 'Access token', 'subnote-token-xyz')
  .action((options) => {
    config.serverUrl = options.url;
    config.token = options.token;
    saveConfig(config);
    console.log(chalk.green('✓ Subnote CLI configuration saved!'));
    console.log(`${chalk.cyan('Server URL:')} ${config.serverUrl}`);
    console.log(`${chalk.cyan('Token:')} ${config.token.substring(0, 5)}...`);
  });

// --- API GENERIC REQUEST (ntn replica) ---
program
  .command('api [path] [args...]')
  .description('Perform raw REST queries to Subnote Server with ntn syntax')
  .option('-X, --method <method>', 'HTTP Method (GET, POST, PATCH, DELETE)')
  .option('-d, --data <jsonData>', 'JSON body data string')
  .action(async (apiPath, args, options) => {
    if (!apiPath) {
      console.log(chalk.red('Error: API endpoint path required. Use "subnote api ls" for discovery.'));
      process.exit(1);
    }

    if (apiPath === 'ls') {
      try {
        const response = await client.get('/');
        const endpoints = response.data.endpoints || [];
        console.log(chalk.bold.cyan('\nAvailable Subnote API Endpoints:'));
        console.log(chalk.gray('━'.repeat(80)));
        endpoints.forEach((ep: any) => {
          const methodStr = chalk.bold[ep.method === 'GET' ? 'green' : ep.method === 'POST' ? 'yellow' : ep.method === 'PATCH' ? 'blue' : 'red'](ep.method.padEnd(7));
          console.log(`${methodStr} ${chalk.bold.white('/api/' + ep.path.padEnd(25))} - ${chalk.gray(ep.desc)}`);
        });
        console.log(chalk.gray('━'.repeat(80)));
        console.log(chalk.dim('Example: subnote api v1/pages'));
        console.log(chalk.dim('Example: subnote api v1/pages title="New Page" parentId=welcome-page'));
      } catch (err: any) {
        console.error(chalk.red('Failed to fetch API directory:'), err.message);
      }
      return;
    }

    // Determine path
    const formattedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;

    // Parse syntax:
    // key==value -> Query param
    // key=value  -> Body param (String)
    // key:=value -> Body param (Typed / JSON)
    const queryParams: Record<string, string> = {};
    const bodyParams: Record<string, any> = {};

    args.forEach((arg: string) => {
      if (arg.includes('==')) {
        const [k, v] = arg.split('==');
        queryParams[k] = v;
      } else if (arg.includes(':=')) {
        const [k, v] = arg.split(':=');
        try {
          bodyParams[k] = JSON.parse(v);
        } catch {
          bodyParams[k] = v;
        }
      } else if (arg.includes('=')) {
        const [k, v] = arg.split('=');
        bodyParams[k] = v;
      }
    });

    // Merge options.data into bodyParams if present
    let finalBody: any = bodyParams;
    if (options.data) {
      try {
        finalBody = { ...bodyParams, ...JSON.parse(options.data) };
      } catch {
        console.error(chalk.red('Error: Invalid JSON data passed in -d/--data option.'));
        process.exit(1);
      }
    }

    // Guess method
    let method = options.method || 'GET';
    if (!options.method) {
      if (Object.keys(bodyParams).length > 0 || options.data) {
        method = 'POST';
      }
    }

    try {
      const configReq: any = {
        method,
        url: formattedPath,
        params: queryParams,
      };

      if (['POST', 'PATCH', 'PUT'].includes(method.toUpperCase())) {
        configReq.data = finalBody;
      }

      const res = await client(configReq);
      console.log(JSON.stringify(res.data, null, 2));
    } catch (err: any) {
      if (err.response) {
        console.error(chalk.red(`API Error (${err.response.status}):`), JSON.stringify(err.response.data, null, 2));
      } else {
        console.error(chalk.red('Request Error:'), err.message);
      }
    }
  });

// --- PAGE COMMANDS ---
const pageCmd = program.command('page').description('Manage Subnote Workspace Pages');

pageCmd
  .command('ls')
  .description('List all pages in the workspace')
  .action(async () => {
    try {
      const res = await client.get('/v1/pages');
      const pages = res.data.results || [];
      console.log(chalk.bold.magenta('\n📖 Subnote Pages:'));
      console.log(chalk.gray('━'.repeat(60)));
      pages.forEach((p: any) => {
        const typeIcon = p.isDatabase ? '🗂️ [DB]' : '📄 [Page]';
        console.log(`${chalk.yellow(p.id.padEnd(20))} ${chalk.bold.white(typeIcon)} ${chalk.green(p.title)}`);
      });
      console.log(chalk.gray('━'.repeat(60)));
    } catch (err: any) {
      console.error(chalk.red('Failed to fetch pages:'), err.message);
    }
  });

pageCmd
  .command('view <id>')
  .description('Renders beautiful Markdown page content in the terminal')
  .action(async (id) => {
    try {
      const res = await client.get(`/v1/pages/${id}`);
      const page = res.data;
      console.log(chalk.bold.cyan('\n' + '='.repeat(40)));
      console.log(chalk.bold.yellow(`📄 Title: ${page.title}`));
      console.log(chalk.dim(`ID: ${page.id} | Created: ${page.createdAt}`));
      console.log(chalk.bold.cyan('='.repeat(40) + '\n'));
      
      const mdContent = page.content || '_Empty Page Content_';
      console.log(marked.parse(mdContent));
      console.log(chalk.bold.cyan('\n' + '='.repeat(40) + '\n'));
    } catch (err: any) {
      console.error(chalk.red(`Failed to fetch page ${id}:`), err.message);
    }
  });

pageCmd
  .command('create')
  .description('Create a new Page')
  .requiredOption('-t, --title <title>', 'Page Title')
  .option('-p, --parent <parentId>', 'Parent Page ID')
  .option('-c, --content <content>', 'Initial Page Content in Markdown', '')
  .action(async (options) => {
    try {
      const res = await client.post('/v1/pages', {
        title: options.title,
        parentId: options.parent || null,
        content: options.content
      });
      console.log(chalk.green('✓ Page created successfully!'));
      console.log(JSON.stringify(res.data, null, 2));
    } catch (err: any) {
      console.error(chalk.red('Failed to create page:'), err.message);
    }
  });

pageCmd
  .command('edit <id>')
  .description('Opens the page in your default terminal editor ($EDITOR or nano/vim) and updates it on save')
  .action(async (id) => {
    try {
      const res = await client.get(`/v1/pages/${id}`);
      const page = res.data;
      
      const tempFile = path.join(os.tmpdir(), `subnote_${id}_${Date.now()}.md`);
      fs.writeFileSync(tempFile, page.content || '', 'utf-8');

      const editor = process.env.EDITOR || 'nano';
      console.log(chalk.cyan(`Opening page "${page.title}" in ${editor}...`));

      const child = spawn(editor, [tempFile], { stdio: 'inherit' });

      child.on('exit', async (code) => {
        if (code === 0) {
          const updatedContent = fs.readFileSync(tempFile, 'utf-8');
          try {
            if (updatedContent === page.content) {
              console.log(chalk.yellow('No changes detected. Page left unmodified.'));
            } else {
              await client.patch(`/v1/pages/${id}`, { content: updatedContent });
              console.log(chalk.green('✓ Page updated successfully!'));
            }
          } catch (err: any) {
            console.error(chalk.red('Failed to update page:'), err.message);
          }
        } else {
          console.error(chalk.red(`Editor exited with code ${code}. Update cancelled.`));
        }

        try {
          fs.unlinkSync(tempFile);
        } catch {
          // ignore
        }
      });
    } catch (err: any) {
      console.error(chalk.red('Error editing page:'), err.message);
    }
  });

// --- DATABASE COMMANDS ---
const dbCmd = program.command('db').description('Manage and query Subnote Databases');

dbCmd
  .command('ls')
  .description('List all databases in the workspace')
  .action(async () => {
    try {
      const res = await client.get('/v1/databases');
      const databases = res.data.results || [];
      console.log(chalk.bold.blue('\n🗂️ Subnote Databases:'));
      console.log(chalk.gray('━'.repeat(60)));
      databases.forEach((db: any) => {
        const schemaCols = Object.keys(db.properties).join(', ');
        console.log(`${chalk.yellow(db.id.padEnd(20))} ${chalk.bold.white(db.title)} ${chalk.dim(`(${schemaCols})`)}`);
      });
      console.log(chalk.gray('━'.repeat(60)));
    } catch (err: any) {
      console.error(chalk.red('Failed to fetch databases:'), err.message);
    }
  });

dbCmd
  .command('view <id>')
  .description('Render a database grid layout in the terminal')
  .action(async (id) => {
    try {
      const dbRes = await client.get(`/v1/databases/${id}`);
      const db = dbRes.data;
      
      const rowsRes = await client.post(`/v1/databases/${id}/query`);
      const rows = rowsRes.data.results || [];

      console.log(chalk.bold.cyan(`\n📊 Database: ${db.title} (${id})`));
      
      if (rows.length === 0) {
        console.log(chalk.yellow('No records found in this database.'));
        return;
      }

      // Collect columns
      const columns = Object.keys(db.properties);
      
      // Calculate max width for each column
      const colWidths: Record<string, number> = {};
      columns.forEach(col => {
        colWidths[col] = Math.max(col.length, 5); // default min width
      });
      
      rows.forEach((row: any) => {
        columns.forEach(col => {
          const val = String(row.properties[col] !== undefined ? row.properties[col] : '');
          colWidths[col] = Math.max(colWidths[col], val.length);
        });
      });

      // Render Table Header
      const headerBorder = '+' + columns.map(col => '-'.repeat(colWidths[col] + 2)).join('+') + '+';
      console.log(chalk.gray(headerBorder));
      
      const headerText = '|' + columns.map(col => {
        const padLen = colWidths[col] - col.length;
        return ' ' + chalk.bold.white(col) + ' '.repeat(padLen + 1);
      }).join('|') + '|';
      console.log(headerText);
      console.log(chalk.gray(headerBorder));

      // Render Rows
      rows.forEach((row: any) => {
        const rowText = '|' + columns.map(col => {
          const rawVal = row.properties[col];
          let formattedVal = '';
          
          if (rawVal === true) formattedVal = '☑';
          else if (rawVal === false) formattedVal = '☐';
          else formattedVal = String(rawVal !== undefined ? rawVal : '');

          const padLen = colWidths[col] - formattedVal.length;
          return ' ' + chalk.green(formattedVal) + ' '.repeat(padLen + 1);
        }).join('|') + '|';
        console.log(rowText);
      });
      
      console.log(chalk.gray(headerBorder));
      console.log(chalk.dim(`Showing ${rows.length} records. ID list: `) + rows.map((r: any) => chalk.yellow(r.id)).join(', ') + '\n');
    } catch (err: any) {
      console.error(chalk.red('Failed to render database:'), err.message);
    }
  });

// --- WORKER COMMANDS ---
const workerCmd = program.command('workers').description('Manage and deploy agent workers');

workerCmd
  .command('list')
  .description('List all registered agent workers')
  .action(async () => {
    try {
      const res = await client.get('/v1/workers');
      const workers = res.data.results || [];
      console.log(chalk.bold.magenta('\n🤖 Registered Subnote Workers:'));
      console.log(chalk.gray('━'.repeat(60)));
      workers.forEach((w: any) => {
        console.log(`${chalk.yellow(w.name.padEnd(20))} ${chalk.dim('Deployed: ' + w.createdAt)}`);
      });
      console.log(chalk.gray('━'.repeat(60)));
    } catch (err: any) {
      console.error(chalk.red('Failed to fetch workers:'), err.message);
    }
  });

workerCmd
  .command('new <name>')
  .description('Scaffold a template worker script locally')
  .action((name) => {
    const filename = `${name}.js`;
    const templateCode = `// Subnote Agent Worker: ${name}
// Deploys directly to Subnote runtime!

console.log("Subnote Worker starting execution...");

// Read input payload injected in env variables
const payload = process.env.SUBNOTE_PAYLOAD ? JSON.parse(process.env.SUBNOTE_PAYLOAD) : {};
console.log("Injected payload properties:", Object.keys(payload));

// Write custom worker code here:
// e.g. Syncing APIs, making calculations, or structuring database rows
console.log("Running custom logic...");

// Final worker outputs
console.log("Worker completed successfully!");
`;
    
    fs.writeFileSync(filename, templateCode, 'utf-8');
    console.log(chalk.green(`✓ Scaffolding complete! File created: ${filename}`));
    console.log(chalk.dim(`Deploy it using: subnote workers deploy ${name} ${filename}`));
  });

workerCmd
  .command('deploy <name> <filePath>')
  .description('Deploy a local worker script to the server')
  .action(async (name, filePath) => {
    const absolutePath = path.resolve(filePath);
    if (!fs.existsSync(absolutePath)) {
      console.error(chalk.red(`Error: Script file not found at path: ${filePath}`));
      process.exit(1);
    }

    try {
      const code = fs.readFileSync(absolutePath, 'utf-8');
      const res = await client.post('/v1/workers', { name, code });
      console.log(chalk.green(`✓ Worker "${name}" deployed successfully to Subnote Server!`));
      console.log(chalk.dim(`Run it with: subnote workers run ${name}`));
    } catch (err: any) {
      console.error(chalk.red('Failed to deploy worker:'), err.message);
    }
  });

workerCmd
  .command('run <name>')
  .description('Execute a deployed worker script on the server')
  .option('-p, --payload <jsonString>', 'JSON payload to supply to the script', '{}')
  .action(async (name, options) => {
    let payload = {};
    try {
      payload = JSON.parse(options.payload);
    } catch {
      console.error(chalk.red('Error: Payload option must be a valid JSON string.'));
      process.exit(1);
    }

    try {
      console.log(chalk.yellow(`Executing worker "${name}" on Subnote...`));
      const res = await client.post(`/v1/workers/${name}/run`, payload);
      
      const { success, stdout, stderr, executionTimeMs } = res.data;
      
      console.log(chalk.gray('━'.repeat(60)));
      if (stdout) {
        console.log(chalk.bold.green('stdout:'));
        console.log(stdout);
      }
      if (stderr) {
        console.log(chalk.bold.red('stderr:'));
        console.log(stderr);
      }
      console.log(chalk.gray('━'.repeat(60)));
      
      const timeStr = chalk.dim(`(Execution took ${executionTimeMs}ms)`);
      if (success) {
        console.log(chalk.green(`✓ Worker completed successfully! ${timeStr}`));
      } else {
        console.log(chalk.red(`✗ Worker execution failed. ${timeStr}`));
      }
    } catch (err: any) {
      console.error(chalk.red('Failed to execute worker:'), err.message);
    }
  });

program.parse(process.argv);
