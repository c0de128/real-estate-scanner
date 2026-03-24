import { getTopProperties } from "@/app/actions";
import { Dashboard } from "@/components/Dashboard";

export default async function HomePage() {
  let properties: Awaited<ReturnType<typeof getTopProperties>>["properties"] = [];
  let cities: string[] = [];

  try {
    const data = await getTopProperties(12);
    properties = data.properties;
    cities = data.cities;
  } catch {
    // DB not connected yet — render empty state
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <Dashboard properties={properties} cities={cities} />
    </main>
  );
}
