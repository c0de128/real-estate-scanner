import "dotenv/config";
import { scrapeZillow } from "../src/lib/scrapers/zillow";

console.log("scrapeZillow loaded:", typeof scrapeZillow);

scrapeZillow("75013").then((r) => {
  console.log("Success:", r.success, "| Listings:", r.listings.length);
  if (r.listings.length > 0) {
    console.log("First:", r.listings[0].address, "$" + r.listings[0].price);
  }
  process.exit(0);
}).catch((e) => {
  console.error("Error:", e);
  process.exit(1);
});
