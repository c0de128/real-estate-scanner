import "dotenv/config";
import { scrapeQueue } from "./scrapeQueue";
import type { ScrapeJobData, ScrapeJobResult } from "./scrapeQueue";
import { scrapeZillow } from "@/lib/scrapers/zillow";
import type { RawZillowListing } from "@/lib/scrapers/zillow";
import { analyzeROI, scoreProperty } from "@/lib/analysis";
import type { ExpenseAssumptions } from "@/lib/analysis/roi";
import { DEFAULT_EXPENSES } from "@/lib/analysis/roi";
import { prisma } from "@/lib/db";

// ── Image Fetching ───────────────────────────────────────────────────
// Stream the listing page and extract the og:image meta tag from <head>,
// aborting the download as soon as we find it (avoids downloading the full page).

import https from "https";

const IMG_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function fetchListingImage(url: string): Promise<string | null> {
  if (!url || !url.startsWith("http")) return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = https.get(url, { headers: { "User-Agent": IMG_UA } }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => {
        body += chunk;
        const match =
          body.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ??
          body.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
        if (match) { res.destroy(); resolve(match[1]); return; }
        if (body.includes("</head>")) { res.destroy(); resolve(null); }
      });
      res.on("end", () => resolve(null));
      res.on("error", () => resolve(null));
    });
    req.on("error", () => resolve(null));
    req.setTimeout(8000, () => { req.destroy(); resolve(null); });
  });
}

// ── Helpers ──────────────────────────────────────────────────────────

function extractCity(address: string): { street: string; city: string; state: string; zip: string } {
  // Typical format: "123 Main St, Austin, TX 78701" or "123 Main St, Austin TX"
  const parts = address.split(",").map((s) => s.trim());

  if (parts.length >= 3) {
    const stateZip = parts[2].trim().split(/\s+/);
    return {
      street: parts[0],
      city: parts[1],
      state: stateZip[0] ?? "",
      zip: stateZip[1] ?? "",
    };
  }

  if (parts.length === 2) {
    const stateZip = parts[1].trim().split(/\s+/);
    return {
      street: parts[0],
      city: stateZip[0] ?? "",
      state: stateZip[1] ?? "",
      zip: stateZip[2] ?? "",
    };
  }

  return { street: address, city: "", state: "", zip: "" };
}

// ── Rent Estimation ──────────────────────────────────────────────────
// Uses multiple independent signals so that different properties at the
// same price point get different rent estimates (and therefore different
// investment scores).

const BEDROOM_BASE_RENT: Record<number, number> = {
  0: 1000,  // studio
  1: 1200,
  2: 1500,
  3: 1800,
  4: 2200,
  5: 2600,
};

function estimateRent(
  price: number,
  beds: number | null,
  baths: number | null,
  sqft: number | null,
  propertyType: string | null
): number {
  // Factor 1: Bedroom-based rent (40% weight)
  // Independent of price — based on national median rents by bedroom count
  const bdKey = Math.min(beds ?? 2, 5);
  let bedroomRent = BEDROOM_BASE_RENT[bdKey] ?? 1500;
  // Adjust for extra bathrooms (each full bath above 1 adds ~$100/mo)
  if (baths && baths > 1) {
    bedroomRent += (baths - 1) * 100;
  }

  // Factor 2: Sqft-based rent (30% weight)
  // ~$1.00/sqft national average, tapering for larger homes
  const effectiveSqft = sqft ?? 1200;
  const sqftRent = effectiveSqft <= 1500
    ? effectiveSqft * 1.05
    : 1500 * 1.05 + (effectiveSqft - 1500) * 0.70;

  // Factor 3: Price-anchored rent (30% weight)
  // The 0.8% rule as a market-reality anchor
  const priceRent = price * 0.008;

  // Property type adjustment
  let typeMultiplier = 1.0;
  if (propertyType) {
    const pt = propertyType.toLowerCase();
    if (pt.includes("condo") || pt.includes("townhouse")) {
      typeMultiplier = 1.08; // condos/townhomes tend to rent slightly higher per sqft
    } else if (pt.includes("multi")) {
      typeMultiplier = 1.12; // multi-family tends to have better rent ratios
    } else if (pt.includes("vacant") || pt.includes("land")) {
      typeMultiplier = 0; // no rent for land
    }
  }

  // Blend the three signals
  const blended = (bedroomRent * 0.4 + sqftRent * 0.3 + priceRent * 0.3) * typeMultiplier;

  // Clamp to a reasonable range: 0.4% – 1.4% of price
  const floor = price * 0.004;
  const ceiling = price * 0.014;
  return Math.round(Math.max(floor, Math.min(ceiling, blended)));
}

// ── Build per-property expenses ──────────────────────────────────────

function buildExpenses(listing: RawZillowListing): ExpenseAssumptions {
  const expenses = { ...DEFAULT_EXPENSES };

  // Include actual HOA fees when available
  if (listing.hoaMonthly && listing.hoaMonthly > 0) {
    expenses.hoaAnnual = listing.hoaMonthly * 12;
  }

  // Property type adjustments
  if (listing.propertyType) {
    const pt = listing.propertyType.toLowerCase();
    if (pt.includes("condo") || pt.includes("townhouse")) {
      // Condos typically have lower owner-maintenance (shared structure)
      expenses.maintenanceRate = 0.005;
    }
  }

  return expenses;
}

// ── Upsert ───────────────────────────────────────────────────────────

async function upsertListing(listing: RawZillowListing, zipCode: string): Promise<boolean> {
  if (!listing.price || !listing.address || !listing.url) {
    console.log(`  [worker] Skipping listing — missing price/address/url`);
    return false;
  }

  const parsed = extractCity(listing.address);
  const rent = estimateRent(
    listing.price,
    listing.bedrooms,
    listing.bathrooms,
    listing.sqft,
    listing.propertyType
  );

  // Build per-property expense assumptions
  const expenses = buildExpenses(listing);

  // Compute investment metrics with per-property data
  const roi = analyzeROI(listing.price, rent, expenses);
  const score = scoreProperty(listing.price, rent, expenses, undefined, listing.sqft);

  // Fetch listing image from the Redfin page
  const ogImage = await fetchListingImage(listing.url);
  const imageUrls = ogImage ? [ogImage] : listing.imageUrl ? [listing.imageUrl] : [];

  // Generate a stable sourceId from the URL
  const zpidMatch = listing.url.match(/(\d+)_zpid/);
  const sourceId = zpidMatch?.[1] ?? listing.url;

  await prisma.property.upsert({
    where: {
      source_sourceId: { source: "zillow", sourceId },
    },
    create: {
      source: "zillow",
      sourceId,
      url: listing.url,
      status: "ACTIVE",

      address: listing.address,
      city: parsed.city,
      state: parsed.state,
      zip: parsed.zip || zipCode,
      latitude: listing.latitude,
      longitude: listing.longitude,

      propertyType: listing.propertyType,
      bedrooms: listing.bedrooms,
      bathrooms: listing.bathrooms,
      sqft: listing.sqft,
      lotSizeSqft: listing.lotSizeSqft,
      yearBuilt: listing.yearBuilt,
      description: null,

      price: listing.price,
      pricePerSqft: listing.sqft ? listing.price / listing.sqft : null,
      estimatedRent: rent,
      hoaFees: listing.hoaMonthly,
      taxAnnual: roi.annualPropertyTax,
      insurance: roi.annualInsurance,

      investmentScore: score.investmentScore,
      capRate: roi.capRate,
      cashOnCash: roi.cashOnCash,
      grm: roi.grm === Infinity ? null : roi.grm,
      netYield: roi.netYield,
      monthlyCashflow: roi.monthlyCashflow,

      imageUrls,
    },
    update: {
      status: "ACTIVE",
      price: listing.price,
      pricePerSqft: listing.sqft ? listing.price / listing.sqft : null,
      estimatedRent: rent,
      hoaFees: listing.hoaMonthly,
      taxAnnual: roi.annualPropertyTax,
      insurance: roi.annualInsurance,
      bedrooms: listing.bedrooms,
      bathrooms: listing.bathrooms,
      sqft: listing.sqft,
      lotSizeSqft: listing.lotSizeSqft,
      yearBuilt: listing.yearBuilt,
      propertyType: listing.propertyType,
      latitude: listing.latitude,
      longitude: listing.longitude,

      investmentScore: score.investmentScore,
      capRate: roi.capRate,
      cashOnCash: roi.cashOnCash,
      grm: roi.grm === Infinity ? null : roi.grm,
      netYield: roi.netYield,
      monthlyCashflow: roi.monthlyCashflow,

      imageUrls,
    },
  });

  return true;
}

// ── Process jobs ─────────────────────────────────────────────────────

scrapeQueue.process(async (job) => {
  const { zipCode, source } = job.data as ScrapeJobData;
  console.log(`[worker] Processing job ${job.id} — ${source} / ${zipCode}`);

  // Mark the ScrapeJob row as RUNNING (if one exists)
  await prisma.scrapeJob.updateMany({
    where: { source, query: zipCode, status: "QUEUED" },
    data: { status: "RUNNING", startedAt: new Date() },
  });

  const startTime = Date.now();
  let propertiesFound = 0;
  let propertiesUpserted = 0;

  try {
    // ── Scrape ──────────────────────────────────────────────────
    let result;
    if (source === "zillow") {
      result = await scrapeZillow(zipCode);
    } else {
      throw new Error(`Unsupported source: ${source}`);
    }

    if (!result.success) {
      throw new Error(result.error ?? "Scrape failed");
    }

    propertiesFound = result.listings.length;
    console.log(`[worker] Scraped ${propertiesFound} listings from ${source}`);

    await job.progress(30);

    // ── Upsert each listing ─────────────────────────────────────
    for (let i = 0; i < result.listings.length; i++) {
      const listing = result.listings[i];
      try {
        const ok = await upsertListing(listing, zipCode);
        if (ok) propertiesUpserted++;
      } catch (err) {
        console.error(`  [worker] Failed to upsert listing "${listing.address}":`, err);
      }

      // Report progress
      const pct = 30 + Math.round(((i + 1) / result.listings.length) * 70);
      await job.progress(pct);
    }

    const duration = Date.now() - startTime;
    console.log(
      `[worker] Job ${job.id} complete — ${propertiesUpserted}/${propertiesFound} upserted in ${duration}ms`
    );

    // ── Update ScrapeJob row ────────────────────────────────────
    await prisma.scrapeJob.updateMany({
      where: { source, query: zipCode, status: "RUNNING" },
      data: {
        status: "COMPLETED",
        propertiesFound,
        completedAt: new Date(),
        duration,
      },
    });

    return {
      propertiesFound,
      propertiesUpserted,
    } satisfies ScrapeJobResult;
  } catch (err) {
    const duration = Date.now() - startTime;
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[worker] Job ${job.id} failed: ${message}`);

    await prisma.scrapeJob.updateMany({
      where: { source, query: zipCode, status: "RUNNING" },
      data: {
        status: "FAILED",
        errorMessage: message,
        completedAt: new Date(),
        duration,
      },
    });

    throw err; // let Bull handle retry
  }
});

// ── Queue events ─────────────────────────────────────────────────────

scrapeQueue.on("completed", (job, result: ScrapeJobResult) => {
  console.log(
    `[queue] Job ${job.id} completed — ${result.propertiesUpserted} properties upserted`
  );
});

scrapeQueue.on("failed", (job, err) => {
  console.error(`[queue] Job ${job.id} failed (attempt ${job.attemptsMade}): ${err.message}`);
});

scrapeQueue.on("stalled", (job) => {
  console.warn(`[queue] Job ${job.id} stalled`);
});

console.log("[worker] Scrape worker started, waiting for jobs...");
