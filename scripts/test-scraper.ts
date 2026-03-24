import "dotenv/config";
import { scrapeZillow } from "../src/lib/scrapers/zillow";
import { exec } from "child_process";
import os from "os";
import path from "path";

async function main() {
  const zip = process.argv[2] || "75013";
  console.log(`\n=== Scraper Debug Test — zip: ${zip} ===\n`);

  const result = await scrapeZillow(zip, { debug: true });

  console.log("\n=== Summary ===");
  console.log(`  Success: ${result.success}`);
  console.log(`  Attempts: ${result.attempts}`);
  console.log(`  Listings found: ${result.listings.length}`);
  if (result.error) console.log(`  Error: ${result.error}`);

  if (result.debug) {
    console.log(`\n=== Debug Info ===`);
    console.log(`  API URL: ${result.debug.pageUrl}`);
    console.log(`  Response: ${result.debug.pageTitle}`);
    console.log(`  Listing elements: ${result.debug.listingElementCount}`);
    console.log(`  Debug JSON: ${result.debug.screenshotPath}`);
  }

  if (result.listings.length > 0) {
    console.log(`\n=== First 5 Listings ===`);
    result.listings.slice(0, 5).forEach((l, i) => {
      console.log(`  [${i + 1}] ${l.address}`);
      console.log(`      Price: $${l.price?.toLocaleString() ?? "N/A"} | ${l.bedrooms ?? "?"}bd / ${l.bathrooms ?? "?"}ba | ${l.sqft?.toLocaleString() ?? "?"}sqft`);
      console.log(`      ${l.url}`);
      if (l.imageUrl) console.log(`      img: ${l.imageUrl.slice(0, 80)}...`);
    });

    console.log(`\n=== All ${result.listings.length} Listings (address + price) ===`);
    result.listings.forEach((l, i) => {
      console.log(`  ${String(i + 1).padStart(3)}. ${l.address.padEnd(50)} $${l.price?.toLocaleString() ?? "N/A"}`);
    });
  }

  // Open debug JSON in default editor
  const debugFile = path.join(os.tmpdir(), "zillow-api-debug.json");
  if (process.platform === "win32") {
    exec(`start "" "${debugFile}"`);
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
