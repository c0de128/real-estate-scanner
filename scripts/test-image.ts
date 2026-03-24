import "dotenv/config";
import https from "https";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function fetchOgImage(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const req = https.get(url, { headers: { "User-Agent": UA } }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => {
        body += chunk;
        // Check if we've found the og:image or passed the </head>
        const ogMatch =
          body.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ??
          body.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
        if (ogMatch) {
          res.destroy();
          resolve(ogMatch[1]);
          return;
        }
        if (body.includes("</head>")) {
          res.destroy();
          resolve(null);
        }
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
  const p = new PrismaClient({ adapter }) as PrismaClient;

  const props = await p.property.findMany({
    select: { url: true, address: true },
    take: 5,
  });

  for (const prop of props) {
    console.log(`Testing: ${prop.address}`);
    console.log(`  URL: ${prop.url}`);
    const img = await fetchOgImage(prop.url);
    console.log(`  og:image: ${img ?? "NOT FOUND"}\n`);
  }

  await p.$disconnect();
}

main().catch(console.error);
