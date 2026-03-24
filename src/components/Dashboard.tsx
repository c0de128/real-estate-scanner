"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { PropertyCard } from "@/components/PropertyCard";
import { FilterControls, type Filters } from "@/components/FilterControls";
import { RunScrapeButton } from "@/components/RunScrapeButton";
import { Separator } from "@/components/ui/separator";
import type { Property } from "@/types/property";

interface DashboardProps {
  properties: Property[];
  cities: string[];
}

const DEFAULT_FILTERS: Filters = {
  minScore: 0,
  maxPrice: 0,
  minBedrooms: 0,
  city: "all",
};

export function Dashboard({ properties, cities }: DashboardProps) {
  const router = useRouter();
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);

  const filtered = useMemo(() => {
    return properties.filter((p) => {
      if (filters.minScore && (p.investmentScore ?? 0) < filters.minScore)
        return false;
      if (filters.maxPrice && p.price > filters.maxPrice) return false;
      if (filters.minBedrooms && (p.bedrooms ?? 0) < filters.minBedrooms)
        return false;
      if (filters.city && filters.city !== "all" && p.city !== filters.city)
        return false;
      return true;
    });
  }, [properties, filters]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Top Picks</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Highest-scored investment properties
          </p>
        </div>
        <RunScrapeButton />
      </div>

      <Separator className="mb-6" />

      {/* Filters */}
      <div className="mb-6">
        <FilterControls
          filters={filters}
          onChange={setFilters}
          cities={cities}
        />
      </div>

      {/* Results count */}
      <p className="mb-4 text-sm text-muted-foreground">
        {filtered.length} {filtered.length === 1 ? "property" : "properties"}
      </p>

      {/* Property grid */}
      {filtered.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((property) => (
            <PropertyCard
              key={property.id}
              property={property}
              onViewBreakdown={(id) => {
                router.push(`/property/${id}`);
              }}
            />
          ))}
        </div>
      ) : (
        <div className="flex h-64 items-center justify-center rounded-xl border border-dashed">
          <div className="text-center">
            <p className="text-sm font-medium text-muted-foreground">
              No properties found
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Try adjusting your filters or run a new scrape
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
