import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { analyzeROI, scoreProperty } from "../src/lib/analysis";
import type { ExpenseAssumptions } from "../src/lib/analysis/roi";
import { DEFAULT_EXPENSES } from "../src/lib/analysis/roi";

// ── Rent estimation (mirrored from worker) ──────────────────────────

const BEDROOM_BASE_RENT: Record<number, number> = {
  0: 1000,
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
  const bdKey = Math.min(beds ?? 2, 5);
  let bedroomRent = BEDROOM_BASE_RENT[bdKey] ?? 1500;
  if (baths && baths > 1) {
    bedroomRent += (baths - 1) * 100;
  }

  const effectiveSqft = sqft ?? 1200;
  const sqftRent =
    effectiveSqft <= 1500
      ? effectiveSqft * 1.05
      : 1500 * 1.05 + (effectiveSqft - 1500) * 0.7;

  const priceRent = price * 0.008;

  let typeMultiplier = 1.0;
  if (propertyType) {
    const pt = propertyType.toLowerCase();
    if (pt.includes("condo") || pt.includes("townhouse")) {
      typeMultiplier = 1.08;
    } else if (pt.includes("multi")) {
      typeMultiplier = 1.12;
    } else if (pt.includes("vacant") || pt.includes("land")) {
      typeMultiplier = 0;
    }
  }

  const blended =
    (bedroomRent * 0.4 + sqftRent * 0.3 + priceRent * 0.3) * typeMultiplier;

  const floor = price * 0.004;
  const ceiling = price * 0.014;
  return Math.round(Math.max(floor, Math.min(ceiling, blended)));
}

function buildExpenses(
  hoaMonthly: number | null,
  propertyType: string | null
): ExpenseAssumptions {
  const expenses = { ...DEFAULT_EXPENSES };
  if (hoaMonthly && hoaMonthly > 0) {
    expenses.hoaAnnual = hoaMonthly * 12;
  }
  if (propertyType) {
    const pt = propertyType.toLowerCase();
    if (pt.includes("condo") || pt.includes("townhouse")) {
      expenses.maintenanceRate = 0.005;
    }
  }
  return expenses;
}

// ── Main ────────────────────────────────────────────────────────────

async function main() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
  const prisma = new PrismaClient({ adapter }) as PrismaClient;

  const properties = await prisma.property.findMany();
  console.log(`Re-scoring ${properties.length} properties...\n`);

  let updated = 0;
  for (const prop of properties) {
    const rent = estimateRent(
      prop.price,
      prop.bedrooms,
      prop.bathrooms,
      prop.sqft,
      prop.propertyType
    );

    const expenses = buildExpenses(prop.hoaFees, prop.propertyType);
    const roi = analyzeROI(prop.price, rent, expenses);
    const score = scoreProperty(prop.price, rent, expenses, undefined, prop.sqft);

    const changed =
      rent !== prop.estimatedRent ||
      score.investmentScore !== prop.investmentScore;

    if (changed) {
      await prisma.property.update({
        where: { id: prop.id },
        data: {
          estimatedRent: rent,
          pricePerSqft: prop.sqft ? prop.price / prop.sqft : null,
          hoaFees: prop.hoaFees,
          taxAnnual: roi.annualPropertyTax,
          insurance: roi.annualInsurance,
          investmentScore: score.investmentScore,
          capRate: roi.capRate,
          cashOnCash: roi.cashOnCash,
          grm: roi.grm === Infinity ? null : roi.grm,
          netYield: roi.netYield,
          monthlyCashflow: roi.monthlyCashflow,
        },
      });
      updated++;

      const oldRentPct = prop.estimatedRent
        ? ((prop.estimatedRent / prop.price) * 100).toFixed(2)
        : "n/a";
      const newRentPct = ((rent / prop.price) * 100).toFixed(2);
      console.log(
        `  ${prop.address.slice(0, 40).padEnd(40)} ` +
          `score ${prop.investmentScore} → ${score.investmentScore}  ` +
          `rent ${oldRentPct}% → ${newRentPct}%`
      );
    }
  }

  console.log(`\nDone — updated ${updated}/${properties.length} properties`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
