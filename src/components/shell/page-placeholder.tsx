import { Construction } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

// Standalone pages for these areas arrive in later phases; the equivalent
// functionality is available today as dashboard widgets where noted.
export function PagePlaceholder({
  title,
  description,
  widgetHint,
}: {
  title: string;
  description: string;
  widgetHint?: string;
}) {
  return (
    <div className="container max-w-3xl py-8">
      <h1 className="text-2xl font-bold">{title}</h1>
      <Card className="mt-6">
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <Construction className="h-8 w-8 text-muted-foreground" aria-hidden />
          <p className="font-medium">This page ships in a later phase</p>
          <p className="max-w-md text-sm text-muted-foreground">{description}</p>
          {widgetHint ? (
            <p className="max-w-md text-sm text-primary">{widgetHint}</p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
