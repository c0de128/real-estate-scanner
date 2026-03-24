import axios from "axios";
import path from "path";
import os from "os";
import fs from "fs";

// ── Types ────────────────────────────────────────────────────────────

export interface RawZillowListing {
  address: string;
  price: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  sqft: number | null;
  url: string;
  imageUrl: string | null;
  propertyType: string | null;
  hoaMonthly: number | null;
  yearBuilt: number | null;
  lotSizeSqft: number | null;
  latitude: number | null;
  longitude: number | null;
  daysOnMarket: number | null;
  pricePerSqft: number | null;
}

export interface DebugInfo {
  pageUrl: string;
  pageTitle: string;
  screenshotPath: string;
  listingElementCount: number;
  firstListingHtml: string | null;
}

export interface ScrapeResult {
  success: boolean;
  listings: RawZillowListing[];
  error?: string;
  attempts: number;
  debug?: DebugInfo;
}

export interface ScrapeOptions {
  debug?: boolean;
}

// ── Config ───────────────────────────────────────────────────────────

const MAX_RETRIES = 3;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

// ── Geocoding: zip code → lat/lng ────────────────────────────────────
// Uses the free Nominatim (OpenStreetMap) geocoder to convert a zip code
// to a bounding-box that Redfin's CSV endpoint requires.

async function zipToCoords(zipCode: string): Promise<{ lat: number; lng: number }> {
  const url = `https://nominatim.openstreetmap.org/search?postalcode=${zipCode}&country=US&format=json&limit=1`;
  const res = await axios.get(url, {
    headers: { "User-Agent": "PropertyIntel/1.0 (dev project)" },
    timeout: 10000,
  });

  const results = res.data as Array<{ lat: string; lon: string }>;
  if (!results.length) {
    throw new Error(`Geocoding failed: no results for zip ${zipCode}`);
  }

  return {
    lat: parseFloat(results[0].lat),
    lng: parseFloat(results[0].lon),
  };
}

function buildPolygon(lat: number, lng: number, radiusDeg = 0.06): string {
  // Create a bounding-box polygon (~4 mile radius) around the center point
  const minLng = (lng - radiusDeg).toFixed(4);
  const maxLng = (lng + radiusDeg).toFixed(4);
  const minLat = (lat - radiusDeg).toFixed(4);
  const maxLat = (lat + radiusDeg).toFixed(4);
  // Polygon format: lng lat pairs, comma-separated, closed ring
  return `${minLng} ${minLat},${maxLng} ${minLat},${maxLng} ${maxLat},${minLng} ${maxLat},${minLng} ${minLat}`;
}

// ── Redfin CSV endpoint ──────────────────────────────────────────────
// The gis-csv download endpoint doesn't require cookies or anti-bot tokens.

async function fetchRedfinCsv(zipCode: string, debug: boolean): Promise<{
  listings: RawZillowListing[];
  totalResults: number;
}> {
  // Step 1: Geocode the zip code
  const { lat, lng } = await zipToCoords(zipCode);
  if (debug) console.log(`[redfin] Geocoded ${zipCode} → ${lat}, ${lng}`);

  // Step 2: Build the polygon and fetch CSV
  const poly = buildPolygon(lat, lng);
  const params = new URLSearchParams({
    al: "1",
    num_homes: "100",
    ord: "redfin-recommended-asc",
    page_number: "1",
    poly,
    sf: "1,2,3,5,6,7",
    status: "9", // for sale
    uipt: "1,2,3,4,5,6,7,8", // all property types
    v: "8",
  });

  const csvUrl = `https://www.redfin.com/stingray/api/gis-csv?${params}`;
  if (debug) console.log(`[redfin-debug] CSV URL: ${csvUrl}`);

  const res = await axios.get(csvUrl, {
    headers: { "User-Agent": UA },
    timeout: 30000,
    responseType: "text",
  });

  const csvText = res.data as string;

  if (debug) {
    const debugPath = path.join(os.tmpdir(), "redfin-debug.csv");
    fs.writeFileSync(debugPath, csvText);
    console.log(`[redfin-debug] CSV saved: ${debugPath} (${csvText.length} bytes)`);
  }

  // Step 3: Parse CSV into listings
  const lines = csvText.split("\n").filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    if (debug) console.log("[redfin-debug] CSV has header only — no results");
    return { listings: [], totalResults: 0 };
  }

  const header = parseCsvLine(lines[0]);
  const colIndex = buildColumnIndex(header);

  if (debug) {
    console.log(`[redfin-debug] CSV columns: ${header.join(" | ")}`);
    console.log(`[redfin-debug] Data rows: ${lines.length - 1}`);
  }

  // Skip header + possible disclaimer row
  const dataLines = lines.slice(1).filter((line) => {
    // Skip Redfin disclaimer rows
    return !line.startsWith('"In accordance') && !line.startsWith("In accordance");
  });

  const listings: RawZillowListing[] = [];
  for (const line of dataLines) {
    const cols = parseCsvLine(line);
    const listing = mapCsvRow(cols, colIndex, zipCode);
    if (listing) listings.push(listing);
  }

  if (debug && listings.length > 0) {
    console.log(`[redfin-debug] First listing: ${JSON.stringify(listings[0], null, 2)}`);
  }

  return { listings, totalResults: listings.length };
}

// ── CSV parsing helpers ──────────────────────────────────────────────

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++; // skip escaped quote
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function buildColumnIndex(header: string[]): Record<string, number> {
  const idx: Record<string, number> = {};
  header.forEach((col, i) => {
    // Normalize column names for easier lookup
    const key = col.toLowerCase().replace(/[^a-z0-9]/g, "_");
    idx[key] = i;
  });
  return idx;
}

function col(cols: string[], idx: Record<string, number>, key: string): string {
  const i = idx[key];
  return i !== undefined ? (cols[i] ?? "") : "";
}

function colNum(cols: string[], idx: Record<string, number>, key: string): number | null {
  const raw = col(cols, idx, key);
  if (!raw) return null;
  const n = parseFloat(raw.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function mapCsvRow(
  cols: string[],
  idx: Record<string, number>,
  zipCode: string
): RawZillowListing | null {
  const address = col(cols, idx, "address");
  if (!address) return null;

  const city = col(cols, idx, "city");
  const state = col(cols, idx, "state_or_province");
  const zip = col(cols, idx, "zip_or_postal_code") || zipCode;
  const fullAddress = `${address}, ${city}, ${state} ${zip}`;

  const price = colNum(cols, idx, "price");
  const beds = colNum(cols, idx, "beds");
  const baths = colNum(cols, idx, "baths");
  const sqft = colNum(cols, idx, "square_feet");

  // Additional fields from Redfin CSV
  const propertyType = col(cols, idx, "property_type") || null;
  const hoaMonthly = colNum(cols, idx, "hoa_month");
  const yearBuilt = colNum(cols, idx, "year_built");
  const lotSize = colNum(cols, idx, "lot_size");
  const latitude = colNum(cols, idx, "latitude");
  const longitude = colNum(cols, idx, "longitude");
  const daysOnMarket = colNum(cols, idx, "days_on_market");
  const ppsqft = colNum(cols, idx, "__square_feet"); // $/SQUARE FEET column
  const pricePerSqft = ppsqft ?? (price && sqft ? Math.round(price / sqft) : null);

  // URL column has a long header name — find it by partial match
  let url = "";
  for (const [key, i] of Object.entries(idx)) {
    if (key.includes("url") && cols[i]?.startsWith("http")) {
      url = cols[i];
      break;
    }
  }

  return {
    address: fullAddress,
    price,
    bedrooms: beds,
    bathrooms: baths,
    sqft,
    url,
    imageUrl: null,
    propertyType,
    hoaMonthly,
    yearBuilt,
    lotSizeSqft: lotSize ? Math.round(lotSize) : null,
    latitude,
    longitude,
    daysOnMarket,
    pricePerSqft,
  };
}

// ── Public API ───────────────────────────────────────────────────────
// Kept as `scrapeZillow` for backward compatibility with worker/API routes.

export async function scrapeZillow(zipCode: string, opts: ScrapeOptions = {}): Promise<ScrapeResult> {
  const zip = zipCode.trim();
  if (!/^\d{5}$/.test(zip)) {
    return { success: false, listings: [], error: "Invalid zip code — must be 5 digits", attempts: 0 };
  }

  const debug = opts.debug ?? false;
  let lastError = "";

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      console.log(`[scraper] Attempt ${attempt}/${MAX_RETRIES} for zip ${zip} (Redfin CSV)`);

      const result = await fetchRedfinCsv(zip, debug);
      console.log(`[scraper] Found ${result.listings.length} listings for zip ${zip}`);

      let debugInfo: DebugInfo | undefined;
      if (debug) {
        debugInfo = {
          pageUrl: `https://www.redfin.com/zipcode/${zip}`,
          pageTitle: `Redfin CSV — ${result.totalResults} listings`,
          screenshotPath: path.join(os.tmpdir(), "redfin-debug.csv"),
          listingElementCount: result.listings.length,
          firstListingHtml: result.listings.length > 0
            ? JSON.stringify(result.listings[0], null, 2)
            : null,
        };
      }

      return { success: true, listings: result.listings, attempts: attempt, debug: debugInfo };
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      lastError = errMsg;
      console.error(`[scraper] Attempt ${attempt} failed: ${errMsg}`);

      if (attempt < MAX_RETRIES) {
        const backoff = attempt * 3000;
        console.log(`[scraper] Retrying in ${backoff}ms...`);
        await new Promise((resolve) => setTimeout(resolve, backoff));
      }
    }
  }

  return {
    success: false,
    listings: [],
    error: `All ${MAX_RETRIES} attempts failed. Last error: ${lastError}`,
    attempts: MAX_RETRIES,
  };
}
