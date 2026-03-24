import { notFound } from "next/navigation";
import { getProperty } from "@/app/actions";
import { PropertyBreakdown } from "./PropertyBreakdown";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function PropertyPage({ params }: PageProps) {
  const { id } = await params;

  let property;
  try {
    property = await getProperty(id);
  } catch {
    // DB unavailable — treat as not found
  }

  if (!property) return notFound();

  return (
    <main className="min-h-screen bg-background text-foreground">
      <PropertyBreakdown property={property} />
    </main>
  );
}
