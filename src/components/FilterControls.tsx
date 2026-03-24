"use client";

import { useCallback } from "react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface Filters {
  minScore: number;
  maxPrice: number;
  minBedrooms: number;
  city: string;
}

interface FilterControlsProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
  cities: string[];
}

export function FilterControls({
  filters,
  onChange,
  cities,
}: FilterControlsProps) {
  const update = useCallback(
    (patch: Partial<Filters>) => onChange({ ...filters, ...patch }),
    [filters, onChange]
  );

  return (
    <div className="flex flex-wrap items-end gap-3">
      {/* Min Score */}
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-muted-foreground">
          Min Score
        </label>
        <Input
          type="number"
          min={0}
          max={100}
          placeholder="0"
          value={filters.minScore || ""}
          onChange={(e) => update({ minScore: Number(e.target.value) || 0 })}
          className="w-24"
        />
      </div>

      {/* Max Price */}
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-muted-foreground">
          Max Price
        </label>
        <Input
          type="number"
          min={0}
          step={10000}
          placeholder="Any"
          value={filters.maxPrice || ""}
          onChange={(e) => update({ maxPrice: Number(e.target.value) || 0 })}
          className="w-32"
        />
      </div>

      {/* Min Bedrooms */}
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-muted-foreground">
          Bedrooms
        </label>
        <Select
          value={String(filters.minBedrooms)}
          onValueChange={(val) => update({ minBedrooms: Number(val) })}
        >
          <SelectTrigger className="w-28">
            <SelectValue placeholder="Any" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="0">Any</SelectItem>
            <SelectItem value="1">1+</SelectItem>
            <SelectItem value="2">2+</SelectItem>
            <SelectItem value="3">3+</SelectItem>
            <SelectItem value="4">4+</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* City */}
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-muted-foreground">
          City
        </label>
        <Select
          value={filters.city}
          onValueChange={(val) => update({ city: val ?? "all" })}
        >
          <SelectTrigger className="w-40">
            <SelectValue placeholder="All Cities" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Cities</SelectItem>
            {cities.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
