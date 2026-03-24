"use server";

import { prisma } from "@/lib/db";
import type { Property } from "@/types/property";

export async function getTopProperties(limit = 12): Promise<{
  properties: Property[];
  cities: string[];
}> {
  const rows = await prisma.property.findMany({
    where: { status: "ACTIVE" },
    orderBy: { investmentScore: { sort: "desc", nulls: "last" } },
    take: limit,
  });

  // Cast Prisma rows to our Property type (shapes match)
  const properties = rows as unknown as Property[];

  // Distinct cities from the full active set for filter dropdown
  const cityRows = await prisma.property.findMany({
    where: { status: "ACTIVE" },
    select: { city: true },
    distinct: ["city"],
    orderBy: { city: "asc" },
  });
  const cities = cityRows.map((c: { city: string }) => c.city);

  return { properties, cities };
}

export async function getProperty(id: string): Promise<Property | null> {
  const row = await prisma.property.findUnique({ where: { id } });
  return row as unknown as Property | null;
}

export async function triggerScrape(
  zipCode: string
): Promise<{ success: boolean; message: string; jobId?: string }> {
  const zip = zipCode.trim();
  if (!/^\d{5}$/.test(zip)) {
    return { success: false, message: "Invalid zip code" };
  }

  try {
    const job = await prisma.scrapeJob.create({
      data: {
        source: "zillow",
        query: zip,
        region: zip,
        status: "QUEUED",
      },
    });

    return {
      success: true,
      message: `Scrape job queued for zip ${zip}`,
      jobId: job.id,
    };
  } catch (err) {
    console.error("Failed to create scrape job:", err);
    return { success: false, message: "Failed to queue scrape job" };
  }
}
