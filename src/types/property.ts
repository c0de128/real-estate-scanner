// ── Enums ────────────────────────────────────────────────────────────

export type PropertyStatus = "ACTIVE" | "PENDING" | "SOLD" | "DELISTED";

export type ScrapeJobStatus = "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";

// ── Investment Metrics ───────────────────────────────────────────────

export interface InvestmentMetrics {
  investmentScore: number | null; // 0-100 composite score
  capRate: number | null;         // capitalization rate %
  cashOnCash: number | null;      // cash-on-cash return %
  grm: number | null;             // gross rent multiplier
  netYield: number | null;        // NOI / price %
  monthlyCashflow: number | null;
}

// ── Property ─────────────────────────────────────────────────────────

export interface Property extends InvestmentMetrics {
  id: string;
  createdAt: Date;
  updatedAt: Date;

  // Listing
  source: string;
  sourceId: string;
  url: string;
  status: PropertyStatus;

  // Location
  address: string;
  city: string;
  state: string;
  zip: string;
  county: string | null;
  latitude: number | null;
  longitude: number | null;

  // Details
  propertyType: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  sqft: number | null;
  lotSizeSqft: number | null;
  yearBuilt: number | null;
  description: string | null;

  // Pricing
  price: number;
  pricePerSqft: number | null;
  estimatedRent: number | null;
  hoaFees: number | null;
  taxAnnual: number | null;
  insurance: number | null;

  // Media
  imageUrls: string[];

  // Relations
  snapshots?: ScrapeJob[];
  history?: PropertySnapshot[];
}

// ── Property Snapshot ────────────────────────────────────────────────

export interface PropertySnapshot {
  id: string;
  createdAt: Date;
  propertyId: string;
  price: number;
  status: PropertyStatus;
  estimatedRent: number | null;
  investmentScore: number | null;
  capRate: number | null;
  cashOnCash: number | null;
  grm: number | null;
}

// ── Scrape Job ───────────────────────────────────────────────────────

export interface ScrapeJob {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  status: ScrapeJobStatus;
  source: string;
  query: string | null;
  region: string | null;
  propertyId: string | null;
  propertiesFound: number;
  errorMessage: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
  duration: number | null;
}

// ── Create / Update DTOs ─────────────────────────────────────────────

export type PropertyCreate = Omit<Property, "id" | "createdAt" | "updatedAt" | "snapshots" | "history">;

export type PropertyUpdate = Partial<Omit<Property, "id" | "createdAt" | "updatedAt" | "source" | "sourceId" | "snapshots" | "history">>;

export type ScrapeJobCreate = Pick<ScrapeJob, "source"> &
  Partial<Pick<ScrapeJob, "query" | "region">>;
