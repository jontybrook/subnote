import { DatabaseManager } from './db';

export interface ExecutionResult {
  success: boolean;
  stdout: string;
  stderr: string;
  executionTimeMs: number;
}

interface WorkerLoader {
  load(code: {
    compatibilityDate: string;
    mainModule: string;
    modules: Record<string, string>;
  }): {
    getEntrypoint(): {
      fetch(request: Request): Promise<Response>;
    };
  };
}

// Wraps user worker code in a module that mocks console/process,
// captures output, and reports the result as JSON.
function buildSandboxModule(userCode: string): string {
  return `
export default {
  async fetch(request) {
    const payload = await request.json().catch(() => ({}));
    const stdoutArr = [];
    const stderrArr = [];
    const fmt = (args) => args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ');
    const console = {
      log: (...args) => stdoutArr.push(fmt(args)),
      error: (...args) => stderrArr.push(fmt(args)),
      warn: (...args) => stdoutArr.push(fmt(args)),
      info: (...args) => stdoutArr.push(fmt(args)),
    };
    const process = {
      env: { SUBNOTE_PAYLOAD: JSON.stringify(payload) },
      exit: (code = 0) => {
        const err = new Error('Worker called process.exit(' + code + ')');
        err.__subnoteExitCode = code;
        throw err;
      }
    };
    try {
${userCode.split('\n').map(l => '      ' + l).join('\n')}
      return Response.json({ success: true, stdout: stdoutArr.join('\\n'), stderr: stderrArr.join('\\n') });
    } catch (err) {
      if (typeof err?.__subnoteExitCode === 'number') {
        return Response.json({
          success: err.__subnoteExitCode === 0,
          stdout: stdoutArr.join('\\n'),
          stderr: stderrArr.concat(err.__subnoteExitCode === 0 ? [] : [err.message]).join('\\n')
        });
      }
      return Response.json({
        success: false,
        stdout: stdoutArr.join('\\n'),
        stderr: stderrArr.concat([err?.message || String(err)]).join('\\n')
      });
    }
  }
};
`;
}

export class WorkerRunner {
  private db: DatabaseManager;
  private loader?: WorkerLoader;

  constructor(db: DatabaseManager, loader?: WorkerLoader) {
    this.db = db;
    this.loader = loader;
  }

  public async run(workerName: string, payload: Record<string, any> = {}): Promise<ExecutionResult> {
    const worker = await this.db.getWorker(workerName);
    if (!worker) {
      throw new Error(`Worker with name "${workerName}" not found.`);
    }

    const startTime = Date.now();
    await this.db.logWorkerExecution(workerName, 'info', `Executing worker on edge with payload: ${JSON.stringify(payload)}`);

    if (!this.loader) {
      const msg = 'Worker execution unavailable: LOADER binding (Dynamic Workers) is not configured on this deployment.';
      await this.db.logWorkerExecution(workerName, 'error', `[stderr] ${msg}`);
      return { success: false, stdout: '', stderr: msg, executionTimeMs: Date.now() - startTime };
    }

    let success = true;
    let stdout = '';
    let stderr = '';

    try {
      const child = this.loader.load({
        compatibilityDate: '2026-05-20',
        mainModule: 'main.js',
        modules: { 'main.js': buildSandboxModule(worker.code) },
      });

      const resp = await child.getEntrypoint().fetch(new Request('https://sandbox.subnote.internal/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }));

      const result: any = await resp.json();
      success = !!result.success;
      stdout = result.stdout || '';
      stderr = result.stderr || '';
    } catch (err: any) {
      success = false;
      stderr = err.message || String(err);
    }

    if (stdout) {
      for (const line of stdout.split('\n')) {
        await this.db.logWorkerExecution(workerName, 'info', `[stdout] ${line}`);
      }
    }
    if (stderr) {
      for (const line of stderr.split('\n')) {
        await this.db.logWorkerExecution(workerName, 'error', `[stderr] ${line}`);
      }
    }

    const executionTimeMs = Date.now() - startTime;
    await this.db.logWorkerExecution(
      workerName,
      success ? 'info' : 'error',
      `Edge execution finished in ${executionTimeMs}ms. Status: ${success ? 'SUCCESS' : 'FAILED'}`
    );

    return { success, stdout, stderr, executionTimeMs };
  }
}
