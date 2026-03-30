/**
 * Blender Warm Pool — Persistent Blender instances for sub-500ms job dispatch.
 *
 * Instead of spawning a new Blender process per job (2-5s startup),
 * maintains a pool of warm Blender daemons communicating via stdin/stdout.
 *
 * Architecture:
 *   BullMQ job arrives → pool.getWorker() → send JSON command via stdin
 *   → Blender executes Python → returns JSON result via stdout → release worker
 *
 * Requires: Blender 4.2+ installed (see docker/blender-worker/Dockerfile)
 */

import { spawn, type ChildProcess } from 'child_process';
import { EventEmitter } from 'events';

export interface BlenderWorker {
  id: number;
  process: ChildProcess;
  busy: boolean;
  startedAt: number;
  jobCount: number;
}

export interface BlenderJobResult {
  success: boolean;
  output?: string;
  error?: string;
  durationMs: number;
}

export class BlenderPool extends EventEmitter {
  private pool: BlenderWorker[] = [];
  private blenderPath: string;
  private scriptPath: string;
  private poolSize: number;
  private nextId = 0;

  constructor(options: {
    blenderPath?: string;
    scriptPath: string;
    poolSize?: number;
  }) {
    super();
    this.blenderPath = options.blenderPath ?? 'blender';
    this.scriptPath = options.scriptPath;
    this.poolSize = options.poolSize ?? 3;
  }

  /** Initialize the pool — spawn warm Blender instances. */
  async initialize(): Promise<void> {
    console.log(`[BlenderPool] Starting ${this.poolSize} warm instances...`);

    for (let i = 0; i < this.poolSize; i++) {
      await this.spawnWorker();
    }

    console.log(`[BlenderPool] Pool ready: ${this.pool.length} warm instances`);
  }

  private async spawnWorker(): Promise<BlenderWorker> {
    const id = this.nextId++;

    // Start Blender in background mode with Python console
    // -b: headless, --python-console: interactive Python stdin
    const proc = spawn(this.blenderPath, ['-b', '--python-console'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, BLENDER_USER_SCRIPTS: '' },
    });

    const worker: BlenderWorker = {
      id,
      process: proc,
      busy: false,
      startedAt: Date.now(),
      jobCount: 0,
    };

    proc.on('exit', (code) => {
      console.warn(`[BlenderPool] Worker ${id} exited (code=${code}), respawning...`);
      this.pool = this.pool.filter((w) => w.id !== id);
      // Auto-respawn
      this.spawnWorker().catch((err) =>
        console.error(`[BlenderPool] Respawn failed:`, err),
      );
    });

    proc.stderr?.on('data', (data: Buffer) => {
      const msg = data.toString().trim();
      if (msg && !msg.includes('Warning')) {
        console.error(`[BlenderPool] Worker ${id} stderr: ${msg.slice(0, 200)}`);
      }
    });

    this.pool.push(worker);
    return worker;
  }

  /**
   * Execute a job on an available worker.
   * Sends a Python command via stdin, collects stdout result.
   */
  async executeJob(pythonCommand: string, timeoutMs = 120_000): Promise<BlenderJobResult> {
    const worker = await this.getAvailableWorker();
    if (!worker) {
      return { success: false, error: 'No available Blender workers', durationMs: 0 };
    }

    worker.busy = true;
    worker.jobCount++;
    const startTime = Date.now();

    return new Promise((resolve) => {
      let output = '';
      let resolved = false;

      const timer = setTimeout(() => {
        if (!resolved) {
          resolved = true;
          worker.busy = false;
          resolve({
            success: false,
            error: `Job timed out after ${timeoutMs}ms`,
            durationMs: Date.now() - startTime,
          });
          // Kill and respawn the stuck worker
          worker.process.kill('SIGKILL');
        }
      }, timeoutMs);

      const onData = (data: Buffer) => {
        output += data.toString();
        // Look for our custom end marker
        if (output.includes('[MORPHAZE_JOB_DONE]')) {
          if (!resolved) {
            resolved = true;
            clearTimeout(timer);
            worker.process.stdout?.off('data', onData);
            worker.busy = false;

            resolve({
              success: !output.includes('[MORPHAZE_JOB_ERROR]'),
              output: output.replace('[MORPHAZE_JOB_DONE]', '').trim(),
              durationMs: Date.now() - startTime,
            });
          }
        }
      };

      worker.process.stdout?.on('data', onData);

      // Send the Python command + our end marker
      const wrappedCommand = `
try:
    ${pythonCommand.split('\n').join('\n    ')}
    print("[MORPHAZE_JOB_DONE]")
except Exception as e:
    print(f"[MORPHAZE_JOB_ERROR] {e}")
    print("[MORPHAZE_JOB_DONE]")
`;
      worker.process.stdin?.write(wrappedCommand + '\n');
    });
  }

  /** Get an available (non-busy) worker, or wait for one. */
  private async getAvailableWorker(): Promise<BlenderWorker | null> {
    // Try to find a free worker
    const available = this.pool.find((w) => !w.busy);
    if (available) return available;

    // Wait up to 30s for a worker to become free
    return new Promise((resolve) => {
      const check = setInterval(() => {
        const free = this.pool.find((w) => !w.busy);
        if (free) {
          clearInterval(check);
          resolve(free);
        }
      }, 100);

      setTimeout(() => {
        clearInterval(check);
        resolve(null);
      }, 30_000);
    });
  }

  /** Get pool status for health checks. */
  getStatus(): {
    total: number;
    busy: number;
    idle: number;
    totalJobs: number;
  } {
    const busy = this.pool.filter((w) => w.busy).length;
    return {
      total: this.pool.length,
      busy,
      idle: this.pool.length - busy,
      totalJobs: this.pool.reduce((sum, w) => sum + w.jobCount, 0),
    };
  }

  /** Gracefully shutdown all workers. */
  async shutdown(): Promise<void> {
    console.log(`[BlenderPool] Shutting down ${this.pool.length} workers...`);
    for (const worker of this.pool) {
      worker.process.stdin?.write('quit()\n');
      worker.process.kill('SIGTERM');
    }
    this.pool = [];
  }
}
