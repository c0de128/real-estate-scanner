import "dotenv/config";
import https from "https";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function fetchOgImage(url: string): Promise<string | null> {
  if (!url || !url.startsWith("http")) return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = https.get(url, { headers: { "User-Agent": UA } }, (res) => {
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

async function main() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
  const prisma = new PrismaClient({ adapter }) as PrismaClient;

  const properties = await prisma.property.findMany({
    where: { imageUrls: { isEmpty: true } },
    select: { id: true, url: true, address: true },
  });

  console.log(`Backfilling images for ${properties.length} properties...\n`);

  let fetched = 0;
  let failed = 0;

  for (let i = 0; i < properties.length; i++) {
    const prop = properties[i];
    const img = await fetchOgImage(prop.url);

    if (img) {
      await prisma.property.update({
        where: { id: prop.id },
        data: { imageUrls: [img] },
      });
      fetched++;
      console.log(`  ✓ [${i + 1}/${properties.length}] ${prop.address.slice(0, 50)}`);
    } else {
      failed++;
      console.log(`  ✗ [${i + 1}/${properties.length}] ${prop.address.slice(0, 50)} — no image`);
    }

    // Small delay to avoid rate limiting
    if (i % 5 === 4) {
      await new Promise((r) => setTimeout(r, 500));
    }
  }

  console.log(`\nDone — ${fetched} images fetched, ${failed} failed`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
