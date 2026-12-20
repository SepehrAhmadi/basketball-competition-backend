import { createModuleLogger } from "../logger/logger.ts";

const jobsLogger = createModuleLogger("jobs");

export interface ScheduledJobDefinition {
  name: string;
  intervalMs: number;
  initialDelayMs?: number;
  run: () => Promise<unknown>;
}

interface ManagedJob {
  definition: ScheduledJobDefinition;
  timer: NodeJS.Timeout | null;
  inFlight: Promise<void> | null;
}

export class JobScheduler {
  private readonly jobs: ManagedJob[];
  private running = false;

  constructor(definitions: ScheduledJobDefinition[]) {
    this.jobs = definitions.map((definition) => ({
      definition,
      timer: null,
      inFlight: null,
    }));
  }

  start(): void {
    if (this.running) return;
    this.running = true;

    for (const job of this.jobs) {
      const delay = Math.max(0, job.definition.initialDelayMs ?? 0);
      this.scheduleNext(job, delay);
    }

    jobsLogger.info(
      { jobs: this.jobs.map((j) => j.definition.name) },
      "Background jobs started",
    );
  }

  async stop(): Promise<void> {
    if (!this.running) return;
    this.running = false;

    const pendingRuns: Promise<void>[] = [];

    for (const job of this.jobs) {
      if (job.timer) {
        clearTimeout(job.timer);
        job.timer = null;
      }
      if (job.inFlight) {
        pendingRuns.push(job.inFlight);
      }
    }

    if (pendingRuns.length > 0) {
      jobsLogger.info(
        { inFlightCount: pendingRuns.length },
        "Waiting for in-flight background jobs to finish",
      );
      await Promise.allSettled(pendingRuns);
    }

    jobsLogger.info("Background jobs stopped");
  }

  private scheduleNext(job: ManagedJob, delayMs: number): void {
    if (!this.running) return;

    const timer = setTimeout(() => {
      job.timer = null;
      this.executeJob(job);
    }, delayMs);

    timer.unref?.();
    job.timer = timer;
  }

  private executeJob(job: ManagedJob): void {
    if (!this.running || job.inFlight) return;

    const runPromise = (async () => {
      try {
        await job.definition.run();
      } catch (err) {
        jobsLogger.error(
          { err, job: job.definition.name },
          `Background job "${job.definition.name}" failed`,
        );
      } finally {
        job.inFlight = null;
        if (this.running) {
          this.scheduleNext(job, job.definition.intervalMs);
        }
      }
    })();

    job.inFlight = runPromise;
  }
}
