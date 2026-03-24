"use client";

import { useState, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { ScoreGauge } from "@/components/charts/ScoreGauge";
import { ProjectionChart } from "@/components/charts/ProjectionChart";
import { ExpenseDonut } from "@/components/charts/ExpenseDonut";
import { analyzeROI } from "@/lib/analysis/roi";
import { scoreProperty } from "@/lib/analysis/scoring";
import { generateProjections } from "@/lib/analysis/projections";
import type { Property } from "@/types/property";

// ── Helpers ─────────────────────────────────────────────────────────

function fmt(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

function fmtPct(value: number): string {
  return (value * 100).toFixed(2) + "%";
}

function sourceLabel(source: string): string {
  const map: Record<string, string> = {
    zillow: "Zillow",
    redfin: "Redfin",
    realtor: "Realtor.com",
  };
  return map[source.toLowerCase()] ?? source;
}

// ── Component ───────────────────────────────────────────────────────

interface Props {
  property: Property;
}

export function PropertyBreakdown({ property }: Props) {
  // ── Editable assumptions ────────────────────────────────────────
  const [downPct, setDownPct] = useState(20);
  const [rate, setRate] = useState(7.0);
  const [taxRate, setTaxRate] = useState(1.2);
  const [vacancyRate, setVacancyRate] = useState(8);

  const rent = property.estimatedRent ?? 0;

  // ── Derived analysis ────────────────────────────────────────────
  const expenses = useMemo(
    () => ({
      propertyTaxRate: taxRate / 100,
      insuranceRate: 0.005,
      maintenanceRate: 0.01,
      vacancyRate: vacancyRate / 100,
      managementRate: 0,
      hoaAnnual: (property.hoaFees ?? 0) * 12,
    }),
    [taxRate, vacancyRate, property.hoaFees]
  );

  const loan = useMemo(
    () => ({
      downPaymentPercent: downPct / 100,
      interestRate: rate / 100,
      termYears: 30,
    }),
    [downPct, rate]
  );

  const roi = useMemo(
    () => analyzeROI(property.price, rent, expenses, loan),
    [property.price, rent, expenses, loan]
  );

  const score = useMemo(
    () => scoreProperty(property.price, rent, expenses, loan),
    [property.price, rent, expenses, loan]
  );

  const projections = useMemo(
    () => generateProjections(property.price, rent, expenses, loan),
    [property.price, rent, expenses, loan]
  );

  const expenseData = useMemo(
    () => [
      { name: "Property Tax", value: Math.round(roi.annualPropertyTax) },
      { name: "Insurance", value: Math.round(roi.annualInsurance) },
      { name: "Maintenance", value: Math.round(roi.annualMaintenance) },
      { name: "Vacancy Loss", value: Math.round(roi.annualVacancyLoss) },
      ...(roi.annualHoa > 0 ? [{ name: "HOA", value: Math.round(roi.annualHoa) }] : []),
      { name: "Debt Service", value: Math.round(roi.annualDebtService) },
    ],
    [roi]
  );

  const heroImg = property.imageUrls?.[0];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Back link */}
      <Link
        href="/"
        className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        &larr; Back to listings
      </Link>

      {/* ── Hero ──────────────────────────────────────────────────── */}
      <div className="relative mb-8 overflow-hidden rounded-xl">
        <div className="relative aspect-[21/9] w-full bg-muted">
          {heroImg ? (
            <Image
              src={heroImg}
              alt={property.address}
              fill
              className="object-cover"
              priority
              sizes="(max-width: 1200px) 100vw, 1200px"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              No Image Available
            </div>
          )}
          {/* Gradient overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
          <div className="absolute bottom-0 left-0 p-6">
            <h1 className="text-2xl font-bold text-white sm:text-3xl">
              {property.address}
            </h1>
            <p className="mt-1 text-sm text-white/80">
              {property.city}, {property.state} {property.zip}
            </p>
            <p className="mt-2 text-3xl font-bold text-white">
              {fmt(property.price)}
            </p>
          </div>
        </div>
      </div>

      {/* ── Score + Metrics Row ───────────────────────────────────── */}
      <div className="mb-8 grid gap-6 lg:grid-cols-[240px_1fr]">
        {/* Score gauge */}
        <Card className="flex items-center justify-center">
          <CardContent className="flex flex-col items-center pt-4">
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Investment Score
            </p>
            <div className="relative">
              <ScoreGauge score={score.investmentScore} size={180} />
            </div>
          </CardContent>
        </Card>

        {/* Metrics grid */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <MetricCard label="Cap Rate" value={fmtPct(roi.capRate)} />
          <MetricCard label="Cash-on-Cash" value={fmtPct(roi.cashOnCash)} />
          <MetricCard
            label="GRM"
            value={roi.grm === Infinity ? "—" : roi.grm.toFixed(1)}
          />
          <MetricCard label="Monthly Cash Flow" value={fmt(roi.monthlyCashflow)} />
          <MetricCard label="Annual NOI" value={fmt(roi.netOperatingIncome)} />
          <MetricCard label="Est. Rent" value={rent > 0 ? `${fmt(rent)}/mo` : "N/A"} />
        </div>
      </div>

      <Separator className="mb-8" />

      {/* ── Assumptions Panel ─────────────────────────────────────── */}
      <Card className="mb-8">
        <CardHeader>
          <CardTitle>Assumptions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <AssumptionInput
              label="Down Payment %"
              value={downPct}
              onChange={setDownPct}
              min={0}
              max={100}
              step={1}
            />
            <AssumptionInput
              label="Interest Rate %"
              value={rate}
              onChange={setRate}
              min={0}
              max={20}
              step={0.125}
            />
            <AssumptionInput
              label="Property Tax %"
              value={taxRate}
              onChange={setTaxRate}
              min={0}
              max={10}
              step={0.1}
            />
            <AssumptionInput
              label="Vacancy Rate %"
              value={vacancyRate}
              onChange={setVacancyRate}
              min={0}
              max={50}
              step={1}
            />
          </div>
        </CardContent>
      </Card>

      {/* ── Charts Row ────────────────────────────────────────────── */}
      <div className="mb-8 grid gap-6 lg:grid-cols-[1fr_auto]">
        {/* Projection chart */}
        <Card>
          <CardHeader>
            <CardTitle>10-Year Income Projection</CardTitle>
          </CardHeader>
          <CardContent>
            <ProjectionChart data={projections.yearly} />
          </CardContent>
        </Card>

        {/* Expense donut */}
        <Card className="lg:w-[420px]">
          <CardHeader>
            <CardTitle>Annual Expense Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <ExpenseDonut data={expenseData} />
            <div className="mt-4 flex items-center justify-between border-t pt-3 text-sm">
              <span className="text-muted-foreground">Total Annual Cost</span>
              <span className="font-bold">
                {fmt(roi.totalAnnualExpenses + roi.annualDebtService)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Property Details ──────────────────────────────────────── */}
      <Card className="mb-8">
        <CardHeader>
          <CardTitle>Property Details</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm sm:grid-cols-4">
            <Detail label="Bedrooms" value={property.bedrooms ?? "—"} />
            <Detail label="Bathrooms" value={property.bathrooms ?? "—"} />
            <Detail
              label="Sqft"
              value={property.sqft ? property.sqft.toLocaleString() : "—"}
            />
            <Detail label="Year Built" value={property.yearBuilt ?? "—"} />
            <Detail label="Type" value={property.propertyType ?? "—"} />
            <Detail
              label="Lot Size"
              value={
                property.lotSizeSqft
                  ? property.lotSizeSqft.toLocaleString() + " sqft"
                  : "—"
              }
            />
            <Detail
              label="Price/sqft"
              value={property.pricePerSqft ? fmt(property.pricePerSqft) : "—"}
            />
            <Detail label="HOA" value={property.hoaFees ? fmt(property.hoaFees) + "/mo" : "None"} />
          </div>
        </CardContent>
      </Card>

      {/* ── External Link ─────────────────────────────────────────── */}
      {property.url && (
        <div className="flex justify-center">
          <a href={property.url} target="_blank" rel="noopener noreferrer">
            <Button variant="outline" size="sm">
              View on {sourceLabel(property.source)} &rarr;
            </Button>
          </a>
        </div>
      )}
    </div>
  );
}

// ── Sub-components ──────────────────────────────────────────────────

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-3">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-1 text-lg font-bold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
}

function AssumptionInput({
  label,
  value,
  onChange,
  min,
  max,
  step,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <Input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          if (!isNaN(v)) onChange(Math.min(max, Math.max(min, v)));
        }}
      />
    </div>
  );
}

function Detail({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div>
      <span className="text-muted-foreground">{label}: </span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
