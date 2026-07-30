import { exec } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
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

    const tempDir = path.join(__dirname, '..', 'temp_workers');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    const tempFileName = `worker_${workerName}_${crypto.randomBytes(4).toString('hex')}.mjs`;
    const tempFilePath = path.join(tempDir, tempFileName);

    // Save worker code to temporary file
    fs.writeFileSync(tempFilePath, worker.code, 'utf-8');

    const startTime = Date.now();
    await this.db.logWorkerExecution(workerName, 'info', `Executing worker with payload: ${JSON.stringify(payload)}`);

    return new Promise<ExecutionResult>((resolve) => {
      // Run as separate Node process with custom environment variables
      const env = {
        ...process.env,
        SUBNOTE_PAYLOAD: JSON.stringify(payload),
      };

      exec(`node "${tempFilePath}"`, { env, timeout: 10000 }, async (error, stdout, stderr) => {
        const executionTimeMs = Date.now() - startTime;

        // Clean up temporary file
        try {
          if (fs.existsSync(tempFilePath)) {
            fs.unlinkSync(tempFilePath);
          }
        } catch (e) {
          console.error('Failed to clean up temp worker file:', e);
        }

        const success = !error;
        const stdoutStr = stdout.trim();
        const stderrStr = stderr.trim();

        if (stdoutStr) {
          await this.db.logWorkerExecution(workerName, 'info', `[stdout] ${stdoutStr}`);
        }
        if (stderrStr || error) {
          const errMsg = stderrStr || error?.message || 'Unknown execution error';
          await this.db.logWorkerExecution(workerName, 'error', `[stderr] ${errMsg}`);
        }

        await this.db.logWorkerExecution(
          workerName,
          success ? 'info' : 'error',
          `Execution finished in ${executionTimeMs}ms. Status: ${success ? 'SUCCESS' : 'FAILED'}`
        );

        resolve({
          success,
          stdout: stdoutStr,
          stderr: stderrStr,
          executionTimeMs,
        });
      });
    });
  }
}
