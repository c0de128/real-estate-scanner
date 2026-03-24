import Bull from "bull";

// ── Types ────────────────────────────────────────────────────────────

export interface ScrapeJobData {
  zipCode: string;
  source: string; // e.g. "zillow"
}

export interface ScrapeJobResult {
  propertiesFound: number;
  propertiesUpserted: number;
  error?: string;
}

// ── Queue ────────────────────────────────────────────────────────────

const REDIS_URL = process.env.REDIS_URL ?? "redis://127.0.0.1:6379";

export const scrapeQueue = new Bull<ScrapeJobData>("scrape", REDIS_URL, {
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 5000 },
    removeOnComplete: 100, // keep last 100 completed jobs
    removeOnFail: 200,
  },
});

// ── Public API ───────────────────────────────────────────────────────

export async function addScrapeJob(
  zipCode: string,
  source: string = "zillow"
): Promise<Bull.Job<ScrapeJobData>> {
  const job = await scrapeQueue.add(
    { zipCode, source },
    {
      jobId: `${source}-${zipCode}-${Date.now()}`,
    }
  );
  console.log(`[queue] Added scrape job ${job.id} — ${source} / ${zipCode}`);
  return job;
}
