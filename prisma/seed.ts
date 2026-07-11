// Seeds a demo workspace: demo user, demo accounts across platforms with
// generated sample data, and a template dashboard wired to those accounts.
// Run with: npx prisma db seed   (Prisma CLI loads .env first)

import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  process.env.DEMO_MODE = "true";
  // Import after env is set so module-level env checks behave.
  const { ensureUserBootstrapped } = await import("../src/server/services/users");
  const { connectDemoAccounts } = await import("../src/server/services/accounts");
  const { DEMO_ACCOUNT_FIXTURES } = await import("../src/server/providers/demo/data");

  const email = "demo@socialdash.local";
  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        name: "Demo User",
        passwordHash: await hash("demo-password-123", 12),
        isDemo: true,
      },
    });
    console.log(`Created demo user ${email} (password: demo-password-123)`);
  } else {
    console.log(`Demo user ${email} already exists`);
  }
  await ensureUserBootstrapped(user.id);

  const fixtures = DEMO_ACCOUNT_FIXTURES.slice(0, 5).map((f) => f.externalId);
  const accountIds = await connectDemoAccounts(user.id, fixtures);
  console.log(`Connected ${accountIds.length} demo accounts and synced sample data`);

  // Bind the default dashboard's widgets to the demo accounts so the first
  // sign-in shows live-looking content immediately.
  const dashboard = await prisma.dashboard.findFirst({
    where: { owner: { email }, isDefault: true },
    include: { widgets: true },
  });
  if (dashboard) {
    for (const widget of dashboard.widgets) {
      if (!widget.connectedAccountId && ["feed", "notifications", "analytics", "inbox"].includes(widget.type)) {
        await prisma.widget.update({
          where: { id: widget.id },
          data: {
            connectedAccountId: accountIds[0],
            config: { ...(widget.config as object), accountIds },
          },
        });
      }
    }
    console.log(`Wired ${dashboard.widgets.length} widgets on "${dashboard.name}" to demo accounts`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
