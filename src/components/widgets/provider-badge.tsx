import { providerById } from "@/lib/providers-meta";
import { cn } from "@/lib/utils";

// Demo accounts carry the platform they simulate in metadata.platform, so a
// demo Instagram account shows the Instagram badge with a small "demo" hint.
export function resolvePlatform(providerId?: string | null, metadata?: { platform?: string } | null) {
  if (providerId === "demo" && metadata?.platform) return metadata.platform;
  return providerId ?? undefined;
}

export function ProviderBadge({
  providerId,
  metadata,
  isDemo,
  className,
}: {
  providerId?: string | null;
  metadata?: { platform?: string } | null;
  isDemo?: boolean;
  className?: string;
}) {
  const platformId = resolvePlatform(providerId, metadata);
  const meta = platformId ? providerById(platformId) : undefined;
  if (!meta) return null;
  return (
    <span
      className={cn(
        "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-bold text-white",
        className,
      )}
      style={{ backgroundColor: meta.color }}
      title={`${meta.name}${isDemo ? " (demo data)" : ""}`}
      aria-label={meta.name}
    >
      {meta.badge}
    </span>
  );
}
