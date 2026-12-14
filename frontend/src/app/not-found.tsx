import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center gap-6 py-20">
      <Card className="max-w-md text-center">
        <CardContent className="flex flex-col items-center gap-4 py-8">
          <h1 className="text-4xl font-bold text-[var(--text-primary)]">404</h1>
          <p className="text-sm text-muted-foreground">
            Page not found
          </p>
          <Link
            href="/"
            className="text-sm font-medium text-[var(--accent)] hover:underline"
          >
            Back to Overview
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
