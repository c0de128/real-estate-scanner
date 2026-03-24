import Image from "next/image";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ScoreBadge } from "@/components/ScoreBadge";
import type { Property } from "@/types/property";

interface PropertyCardProps {
  property: Property;
  onViewBreakdown?: (id: string) => void;
}

function formatPrice(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatRent(value: number | null): string {
  if (value === null) return "N/A";
  return (
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    }).format(value) + "/mo"
  );
}

function formatPercent(value: number | null): string {
  if (value === null) return "—";
  return (value * 100).toFixed(1) + "%";
}

export function PropertyCard({ property, onViewBreakdown }: PropertyCardProps) {
  const imgSrc = property.imageUrls?.[0];

  return (
    <Card className="flex flex-col overflow-hidden transition-shadow hover:shadow-lg dark:hover:shadow-2xl">
      {/* Photo */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-muted">
        {imgSrc ? (
          <Image
            src={imgSrc}
            alt={property.address}
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            No Image
          </div>
        )}

        {/* Score badge overlay */}
        <div className="absolute right-2 top-2">
          <ScoreBadge score={property.investmentScore} />
        </div>
      </div>

      {/* Details */}
      <CardHeader className="pb-0">
        <CardTitle className="line-clamp-1 text-sm" title={property.address}>
          {property.address}
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          {property.city}, {property.state} {property.zip}
        </p>
      </CardHeader>

      <CardContent className="flex-1">
        {/* Price + Rent */}
        <div className="mb-3 flex items-baseline justify-between">
          <span className="text-lg font-bold tracking-tight">
            {formatPrice(property.price)}
          </span>
          <span className="text-sm text-muted-foreground">
            {formatRent(property.estimatedRent)}
          </span>
        </div>

        {/* Property details row */}
        <div className="mb-3 flex gap-3 text-xs text-muted-foreground">
          {property.bedrooms !== null && (
            <span>{property.bedrooms} bd</span>
          )}
          {property.bathrooms !== null && (
            <span>{property.bathrooms} ba</span>
          )}
          {property.sqft !== null && (
            <span>{property.sqft.toLocaleString()} sqft</span>
          )}
        </div>

        {/* Metrics */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Cap Rate</span>
            <span className="font-medium">{formatPercent(property.capRate)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Cash/Cash</span>
            <span className="font-medium">
              {formatPercent(property.cashOnCash)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">GRM</span>
            <span className="font-medium">
              {property.grm !== null ? property.grm.toFixed(1) : "—"}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Net Yield</span>
            <span className="font-medium">
              {formatPercent(property.netYield)}
            </span>
          </div>
        </div>
      </CardContent>

      {/* Footer */}
      <CardFooter>
        <Button
          variant="default"
          size="sm"
          className="w-full"
          onClick={() => onViewBreakdown?.(property.id)}
        >
          View Breakdown
        </Button>
      </CardFooter>
    </Card>
  );
}
