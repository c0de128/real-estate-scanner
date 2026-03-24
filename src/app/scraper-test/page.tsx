"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";

// ── Types ────────────────────────────────────────────────────────────

interface ScrapeJob {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED";
  source: string;
  query: string | null;
  region: string | null;
  propertiesFound: number;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  duration: number | null;
}

interface ScrapedProperty {
  id: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  price: number;
  estimatedRent: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  sqft: number | null;
  url: string;
  imageUrls: string[];
  investmentScore: number | null;
  capRate: number | null;
  cashOnCash: number | null;
  grm: number | null;
  monthlyCashflow: number | null;
}

// ── Helpers ──────────────────────────────────────────────────────────

const STATUS_STYLES: Record<ScrapeJob["status"], string> = {
  QUEUED: "bg-blue-500/15 text-blue-500 ring-blue-500/30",
  RUNNING: "bg-amber-500/15 text-amber-500 ring-amber-500/30",
  COMPLETED: "bg-emerald-500/15 text-emerald-500 ring-emerald-500/30",
  FAILED: "bg-red-500/15 text-red-500 ring-red-500/30",
};

function StatusBadge({ status }: { status: ScrapeJob["status"] }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

function fmt(n: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

function fmtPct(n: number | null): string {
  if (n === null) return "—";
  return (n * 100).toFixed(2) + "%";
}

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString();
}

function scoreLabel(score: number | null): { text: string; color: string } {
  if (score === null) return { text: "—", color: "text-muted-foreground" };
  if (score >= 80) return { text: "Excellent", color: "text-emerald-400" };
  if (score >= 70) return { text: "Great", color: "text-emerald-500" };
  if (score >= 60) return { text: "Good", color: "text-green-500" };
  if (score >= 50) return { text: "Fair", color: "text-amber-500" };
  if (score >= 40) return { text: "Below Avg", color: "text-orange-500" };
  if (score >= 30) return { text: "Poor", color: "text-red-400" };
  return { text: "Very Poor", color: "text-red-500" };
}

function ScoreBadgeInline({ score }: { score: number | null }) {
  const { text, color } = scoreLabel(score);
  if (score === null) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex flex-col items-end">
      <span className={`text-lg font-bold ${color}`}>{score}</span>
      <span className={`text-[10px] font-semibold uppercase tracking-wide ${color}`}>
        {text}
      </span>
    </div>
  );
}

// ── Page Component ───────────────────────────────────────────────────

export default function ScraperTestPage() {
  const [zip, setZip] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<ScrapeJob[]>([]);
  const [properties, setProperties] = useState<ScrapedProperty[]>([]);
  const [activeZip, setActiveZip] = useState<string | null>(null);

  const resultsRef = useRef<HTMLDivElement>(null);

  // ── Fetch helpers ──────────────────────────────────────────────────
  async function fetchJobs() {
    try {
      const res = await fetch("/api/scrape");
      if (!res.ok) return;
      const data = await res.json();
      setJobs(data.jobs ?? []);
    } catch {
      // ignore
    }
  }

  async function fetchProperties(zipCode: string) {
    try {
      const res = await fetch(`/api/scrape/properties?zip=${zipCode}`);
      if (!res.ok) return;
      const data = await res.json();
      setProperties(data.properties ?? []);
    } catch {
      // ignore
    }
  }

  // ── Wait for job completion (one-shot, no interval) ────────────────
  async function waitForJob(jobId: string, zipCode: string) {
    const maxAttempts = 60; // up to ~2 minutes
    for (let i = 0; i < maxAttempts; i++) {
      await new Promise((r) => setTimeout(r, 2000));

      const res = await fetch("/api/scrape");
      if (!res.ok) continue;
      const data = await res.json();
      const allJobs: ScrapeJob[] = data.jobs ?? [];
      setJobs(allJobs);

      const job = allJobs.find((j: ScrapeJob) => j.id === jobId);
      if (!job) continue;

      if (job.status === "COMPLETED" || job.status === "FAILED") {
        // Job finished — fetch final properties once
        await fetchProperties(zipCode);
        return;
      }
    }
  }

  // ── Initial load ──────────────────────────────────────────────────
  useEffect(() => {
    fetchJobs();
  }, []);

  // Auto-scroll results panel
  useEffect(() => {
    resultsRef.current?.scrollTo({
      top: resultsRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [properties]);

  // ── Run scrape ────────────────────────────────────────────────────
  async function handleRunScrape() {
    const trimmed = zip.trim();
    if (!/^\d{5}$/.test(trimmed)) {
      setError("Enter a valid 5-digit zip code");
      return;
    }

    setError(null);
    setLoading(true);
    setProperties([]);
    setActiveZip(trimmed);

    try {
      const res = await fetch("/api/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ zipCode: trimmed, source: "zillow" }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? "Failed to start scrape");
        setLoading(false);
        return;
      }

      // Wait for the job to finish (single run, no polling interval)
      await waitForJob(data.jobId, trimmed);
      // Refresh jobs one final time
      await fetchJobs();
      setLoading(false);
    } catch {
      setError("Network error — is the server running?");
      setLoading(false);
    }
  }

  // ── Derived state ─────────────────────────────────────────────────
  const activeJobs = activeZip
    ? jobs.filter((j) => j.query === activeZip)
    : jobs;
  const latestJob = activeJobs[0] ?? null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Nav */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Scraper Test</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Debug panel for testing the property scraper pipeline
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/">
            <Button variant="outline" size="sm">
              &larr; Dashboard
            </Button>
          </Link>
          <a
            href="http://localhost:5555"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Button variant="outline" size="sm">
              Prisma Studio
            </Button>
          </a>
        </div>
      </div>

      <Separator className="mb-6" />

      {/* ── Controls ──────────────────────────────────────────────── */}
      <Card className="mb-6">
        <CardContent className="pt-4">
          <div className="flex items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Zip Code
              </label>
              <Input
                type="text"
                inputMode="numeric"
                maxLength={5}
                placeholder="e.g. 90210"
                value={zip}
                onChange={(e) => setZip(e.target.value.replace(/\D/g, ""))}
                onKeyDown={(e) => e.key === "Enter" && handleRunScrape()}
                className="w-32"
              />
            </div>
            <Button
              onClick={handleRunScrape}
              disabled={loading}
              size="sm"
            >
              {loading ? "Scraping..." : "Run Scraper"}
            </Button>
            {loading && (
              <span className="flex items-center gap-1.5 text-xs text-amber-500">
                <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-amber-500" />
                Waiting for results...
              </span>
            )}
          </div>
          {error && (
            <p className="mt-2 text-sm font-medium text-red-500">{error}</p>
          )}
        </CardContent>
      </Card>

      {/* ── Job Status Panel ──────────────────────────────────────── */}
      {latestJob && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-3">
              Job Status
              <StatusBadge status={latestJob.status} />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm sm:grid-cols-4">
              <div>
                <span className="text-muted-foreground">Job ID</span>
                <p className="font-mono text-xs">{latestJob.id}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Source</span>
                <p className="font-medium">{latestJob.source}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Zip Code</span>
                <p className="font-medium">{latestJob.query ?? "—"}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Properties Found</span>
                <p className="font-medium">{latestJob.propertiesFound}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Started</span>
                <p className="font-medium">{fmtTime(latestJob.startedAt)}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Completed</span>
                <p className="font-medium">{fmtTime(latestJob.completedAt)}</p>
              </div>
              <div>
                <span className="text-muted-foreground">Duration</span>
                <p className="font-medium">
                  {latestJob.duration
                    ? `${(latestJob.duration / 1000).toFixed(1)}s`
                    : "—"}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">Created</span>
                <p className="font-medium">{fmtTime(latestJob.createdAt)}</p>
              </div>
            </div>

            {/* Error message */}
            {latestJob.status === "FAILED" && latestJob.errorMessage && (
              <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3">
                <p className="text-sm font-bold text-red-500">Error</p>
                <p className="mt-1 font-mono text-xs text-red-400">
                  {latestJob.errorMessage}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── All Jobs History ──────────────────────────────────────── */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>
            Job History{" "}
            <span className="text-sm font-normal text-muted-foreground">
              ({jobs.length})
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {jobs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No scrape jobs yet. Run one above.
            </p>
          ) : (
            <div className="max-h-48 overflow-y-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="pb-2 pr-3">Status</th>
                    <th className="pb-2 pr-3">Source</th>
                    <th className="pb-2 pr-3">Zip</th>
                    <th className="pb-2 pr-3">Found</th>
                    <th className="pb-2 pr-3">Duration</th>
                    <th className="pb-2">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {jobs.map((j) => (
                    <tr key={j.id} className="border-b border-border/50">
                      <td className="py-1.5 pr-3">
                        <StatusBadge status={j.status} />
                      </td>
                      <td className="py-1.5 pr-3">{j.source}</td>
                      <td className="py-1.5 pr-3 font-mono">{j.query}</td>
                      <td className="py-1.5 pr-3">{j.propertiesFound}</td>
                      <td className="py-1.5 pr-3">
                        {j.duration ? `${(j.duration / 1000).toFixed(1)}s` : "—"}
                      </td>
                      <td className="py-1.5">{fmtTime(j.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Scraped Properties ────────────────────────────────────── */}
      <Card>
        <CardHeader>
          <CardTitle>
            Scraped Properties{" "}
            <span className="text-sm font-normal text-muted-foreground">
              ({properties.length})
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {properties.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {loading
                ? "Waiting for results..."
                : "No properties to display. Run a scrape to see results."}
            </p>
          ) : (
            <div
              ref={resultsRef}
              className="grid max-h-[600px] gap-3 overflow-y-auto sm:grid-cols-2"
            >
              {properties.map((p) => (
                <div
                  key={p.id}
                  className="rounded-lg border bg-muted/30 p-3 text-xs"
                >
                  {/* Header */}
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.address}</p>
                      <p className="text-muted-foreground">
                        {p.city}, {p.state} {p.zip}
                      </p>
                    </div>
                    <ScoreBadgeInline score={p.investmentScore} />
                  </div>

                  <Separator className="mb-2" />

                  {/* Fields grid */}
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    <Field label="Price" value={fmt(p.price)} />
                    <Field
                      label="Est. Rent"
                      value={p.estimatedRent ? fmt(p.estimatedRent) + "/mo" : "—"}
                    />
                    <Field label="Beds" value={p.bedrooms ?? "—"} />
                    <Field label="Baths" value={p.bathrooms ?? "—"} />
                    <Field
                      label="Sqft"
                      value={p.sqft ? p.sqft.toLocaleString() : "—"}
                    />
                    <Field label="Cap Rate" value={fmtPct(p.capRate)} />
                    <Field label="Cash/Cash" value={fmtPct(p.cashOnCash)} />
                    <Field
                      label="GRM"
                      value={p.grm !== null ? p.grm.toFixed(1) : "—"}
                    />
                    <Field
                      label="Cashflow"
                      value={
                        p.monthlyCashflow !== null
                          ? fmt(p.monthlyCashflow) + "/mo"
                          : "—"
                      }
                    />
                    <Field
                      label="Rating"
                      value={scoreLabel(p.investmentScore).text}
                    />
                  </div>

                  {/* Links */}
                  {p.url && (
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-block text-blue-400 hover:underline"
                    >
                      View listing &rarr;
                    </a>
                  )}

                  {/* Image */}
                  {p.imageUrls?.[0] && (
                    <div className="mt-2 overflow-hidden rounded">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.imageUrls[0]}
                        alt={p.address}
                        className="h-24 w-full object-cover"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ── Sub-components ──────────────────────────────────────────────────

function Field({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  );
}
