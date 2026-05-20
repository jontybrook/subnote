import { DatabaseManager } from './db';

export interface ExecutionResult {
  success: boolean;
  stdout: string;
  stderr: string;
  executionTimeMs: number;
}

export class WorkerRunner {
  private db: DatabaseManager;

  constructor(db: DatabaseManager) {
    this.db = db;
  }

  public async run(workerName: string, payload: Record<string, any> = {}): Promise<ExecutionResult> {
    const worker = await this.db.getWorker(workerName);
    if (!worker) {
      throw new Error(`Worker with name "${workerName}" not found.`);
    }

    const startTime = Date.now();
    await this.db.logWorkerExecution(workerName, 'info', `Executing worker on edge with payload: ${JSON.stringify(payload)}`);

    const logs: { level: 'info' | 'error'; message: string }[] = [];
    const stdoutArr: string[] = [];
    const stderrArr: string[] = [];

    const mockConsole = {
      log: (...args: any[]) => {
        const msg = args.map(arg => typeof arg === 'object' ? JSON.stringify(arg) : String(arg)).join(' ');
        stdoutArr.push(msg);
        logs.push({ level: 'info', message: `[stdout] ${msg}` });
      },
      error: (...args: any[]) => {
        const msg = args.map(arg => typeof arg === 'object' ? JSON.stringify(arg) : String(arg)).join(' ');
        stderrArr.push(msg);
        logs.push({ level: 'error', message: `[stderr] ${msg}` });
      }
    };

    let success = true;
    try {
      // Create executable function in sandboxed context
      // Note: Cloudflare Workers run in V8 isolates where 'new Function' is permitted.
      const fn = new Function('console', 'process', worker.code);
      
      const mockProcess = {
        env: {
          SUBNOTE_PAYLOAD: JSON.stringify(payload)
        }
      };

      // Run user worker code
      fn(mockConsole, mockProcess);

    } catch (err: any) {
      success = false;
      const errMsg = err.message || String(err);
      stderrArr.push(errMsg);
      logs.push({ level: 'error', message: `[stderr] ${errMsg}` });
    }

    const executionTimeMs = Date.now() - startTime;

    // Log everything sequentially
    for (const log of logs) {
      await this.db.logWorkerExecution(workerName, log.level, log.message);
    }

    await this.db.logWorkerExecution(
      workerName,
      success ? 'info' : 'error',
      `Edge execution finished in ${executionTimeMs}ms. Status: ${success ? 'SUCCESS' : 'FAILED'}`
    );

    return {
      success,
      stdout: stdoutArr.join('\n'),
      stderr: stderrArr.join('\n'),
      executionTimeMs
    };
  }
}
