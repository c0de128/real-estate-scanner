import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { addScrapeJob } from "@/lib/queue/scrapeQueue";

// POST /api/scrape — enqueue a new scrape job
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { zipCode, source = "zillow" } = body as {
      zipCode?: string;
      source?: string;
    };

    if (!zipCode || !/^\d{5}$/.test(zipCode.trim())) {
      return NextResponse.json(
        { error: "Invalid or missing zipCode — must be 5 digits" },
        { status: 400 }
      );
    }

    // Create a ScrapeJob row to track in the DB
    const scrapeJob = await prisma.scrapeJob.create({
      data: {
        source,
        query: zipCode.trim(),
        region: zipCode.trim(),
        status: "QUEUED",
      },
    });

    // Add to Bull queue for async processing
    const bullJob = await addScrapeJob(zipCode.trim(), source);

    return NextResponse.json(
      {
        message: `Scrape job queued for ${source} / ${zipCode}`,
        jobId: scrapeJob.id,
        bullJobId: bullJob.id,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[api/scrape] POST error:", err);
    return NextResponse.json(
      { error: "Failed to create scrape job" },
      { status: 500 }
    );
  }
}

// GET /api/scrape — list all scrape jobs, newest first
export async function GET() {
  try {
    const jobs = await prisma.scrapeJob.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return NextResponse.json({ jobs });
  } catch (err) {
    console.error("[api/scrape] GET error:", err);
    return NextResponse.json(
      { error: "Failed to fetch scrape jobs" },
      { status: 500 }
    );
  }
}
