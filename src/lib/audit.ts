import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";

/**
 * Records an audit event. Fire-and-forget: auditing must never take down the
 * operation being audited, so failures are logged and swallowed.
 * Callers must pre-redact metadata — never pass tokens or message bodies.
 */
export function audit(event: {
  organizationId?: string;
  userId?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}): void {
  prisma.auditEvent
    .create({
      data: {
        organizationId: event.organizationId,
        userId: event.userId,
        action: event.action,
        targetType: event.targetType,
        targetId: event.targetId,
        metadata: event.metadata as object | undefined,
        ipAddress: event.ipAddress,
      },
    })
    .catch((err) => logger.warn("audit write failed", { action: event.action, error: err.message }));
}
