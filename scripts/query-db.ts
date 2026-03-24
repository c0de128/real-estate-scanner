import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

async function main() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
  const p = new PrismaClient({ adapter }) as PrismaClient;
  const props = await p.property.findMany({ take: 10, orderBy: { price: "asc" } });
  for (const x of props) {
    console.log([
      `$${x.price}`,
      `rent=$${x.estimatedRent}`,
      `score=${x.investmentScore}`,
      `cap=${(x.capRate! * 100).toFixed(1)}%`,
      `coc=${(x.cashOnCash! * 100).toFixed(1)}%`,
      `grm=${x.grm?.toFixed(1)}`,
      `ppsqft=$${x.pricePerSqft?.toFixed(0)}`,
      `${x.bedrooms}bd/${x.bathrooms}ba`,
      `${x.sqft}sqft`,
      `imgs=${x.imageUrls?.length}`,
    ].join(" | "));
  }
  console.log("\ntotal:", await p.property.count());
  await p.$disconnect();
}

main();
