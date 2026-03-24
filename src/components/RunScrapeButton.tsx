"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { triggerScrape } from "@/app/actions";

export function RunScrapeButton() {
  const [zip, setZip] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleScrape() {
    const trimmed = zip.trim();
    if (!/^\d{5}$/.test(trimmed)) {
      setMessage("Enter a valid 5-digit zip code");
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      const result = await triggerScrape(trimmed);
      setMessage(result.message);
    } catch {
      setMessage("Failed to start scrape job");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex items-end gap-2">
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-muted-foreground">
          Zip Code
        </label>
        <Input
          type="text"
          inputMode="numeric"
          maxLength={5}
          placeholder="e.g. 90210"
          value={zip}
          onChange={(e) => setZip(e.target.value.replace(/\D/g, ""))}
          className="w-28"
        />
      </div>
      <Button onClick={handleScrape} disabled={loading} size="sm">
        {loading ? "Scraping..." : "Run Scrape"}
      </Button>
      {message && (
        <span className="text-xs text-muted-foreground">{message}</span>
      )}
    </div>
  );
}
