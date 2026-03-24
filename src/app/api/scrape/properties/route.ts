import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// GET /api/scrape/properties?zip=90210 — fetch properties scraped for a zip
export async function GET(req: NextRequest) {
  const zip = req.nextUrl.searchParams.get("zip");

  try {
    const where = zip ? { zip, source: "zillow" } : { source: "zillow" };
    const properties = await prisma.property.findMany({
      where,
      orderBy: { investmentScore: { sort: "desc", nulls: "last" } },
      take: 100,
    });

    return NextResponse.json({ properties });
  } catch (err) {
    console.error("[api/scrape/properties] GET error:", err);
    return NextResponse.json(
      { error: "Failed to fetch properties" },
      { status: 500 }
    );
  }
}
