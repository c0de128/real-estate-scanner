import Link from "next/link";

export function NavHeader() {
  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex h-12 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="text-sm font-bold tracking-tight">
          Property Intel
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          <Link
            href="/"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            Dashboard
          </Link>
          <Link
            href="/scraper-test"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            Scraper Test
          </Link>
        </nav>
      </div>
    </header>
  );
}
