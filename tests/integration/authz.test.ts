import { beforeAll, describe, expect, it } from "vitest";
import { resetDb } from "../helpers/db";
import { registerUser } from "@/server/services/users";
import {
  createDashboard,
  deleteDashboard,
  duplicateDashboard,
  exportDashboard,
  getDashboardWithWidgets,
  getSharedDashboard,
  createShareLink,
  importDashboard,
  updateDashboard,
} from "@/server/services/dashboards";
import { addWidget, updateWidget, deleteWidget } from "@/server/services/widgets";
import { connectDemoAccounts, listAccounts } from "@/server/services/accounts";
import { getFeed, getNotifications } from "@/server/services/social";
import { ApiError } from "@/lib/errors";

let alice: { id: string };
let bob: { id: string };
let aliceDashboardId: string;
let aliceAccountId: string;

beforeAll(async () => {
  await resetDb();
  alice = await registerUser({ email: "alice@example.com", password: "password-abc-1", name: "Alice" });
  bob = await registerUser({ email: "bob@example.com", password: "password-abc-2", name: "Bob" });

  const dashboard = await createDashboard(alice.id, { name: "Alice Board", templateKey: "overview" });
  aliceDashboardId = dashboard.id;
  const [accountId] = await connectDemoAccounts(alice.id, ["demo-x-account"]);
  aliceAccountId = accountId!;
});

describe("registration bootstrap", () => {
  it("gives new users a personal org and default dashboard", async () => {
    const { prisma } = await import("@/lib/prisma");
    const memberships = await prisma.organizationMember.findMany({ where: { userId: alice.id } });
    expect(memberships).toHaveLength(1);
    expect(memberships[0]!.role).toBe("OWNER");
    const dashboards = await prisma.dashboard.findMany({ where: { ownerId: alice.id } });
    expect(dashboards.some((d) => d.isDefault)).toBe(true);
  });

  it("rejects duplicate emails", async () => {
    await expect(
      registerUser({ email: "alice@example.com", password: "password-abc-3", name: "Clone" }),
    ).rejects.toThrow(ApiError);
  });
});

describe("tenant isolation", () => {
  it("blocks cross-tenant dashboard reads", async () => {
    await expect(getDashboardWithWidgets(bob.id, aliceDashboardId)).rejects.toMatchObject({
      status: 403,
    });
  });

  it("blocks cross-tenant dashboard mutation, duplication, export and delete", async () => {
    await expect(updateDashboard(bob.id, aliceDashboardId, { name: "Hacked" })).rejects.toMatchObject({ status: 403 });
    await expect(duplicateDashboard(bob.id, aliceDashboardId)).rejects.toMatchObject({ status: 403 });
    await expect(exportDashboard(bob.id, aliceDashboardId)).rejects.toMatchObject({ status: 403 });
    await expect(deleteDashboard(bob.id, aliceDashboardId)).rejects.toMatchObject({ status: 403 });
  });

  it("blocks widget creation on someone else's dashboard", async () => {
    await expect(
      addWidget(bob.id, aliceDashboardId, { type: "feed", title: "Sneaky" }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("hides other tenants' connected accounts", async () => {
    const bobAccounts = await listAccounts(bob.id);
    expect(bobAccounts).toHaveLength(0);
  });

  it("blocks reading social data of accounts outside the caller's orgs", async () => {
    await expect(
      getFeed(bob.id, { accountIds: [aliceAccountId], limit: 10 }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      getNotifications(bob.id, { accountIds: [aliceAccountId] }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("prevents binding a widget to an account from another organization", async () => {
    const bobDashboard = await createDashboard(bob.id, { name: "Bob Board" });
    await expect(
      addWidget(bob.id, bobDashboard.id, {
        type: "feed",
        title: "Cross-org",
        connectedAccountId: aliceAccountId,
      }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe("widget lifecycle", () => {
  it("adds, updates, duplicates via snapshot, and deletes with undo snapshot", async () => {
    const widget = await addWidget(alice.id, aliceDashboardId, {
      type: "feed",
      title: "Feed A",
      connectedAccountId: aliceAccountId,
    });
    expect(widget.layouts).toHaveProperty("desktop");
    expect(widget.layouts).toHaveProperty("mobile");

    const renamed = await updateWidget(alice.id, widget.id, { title: "Feed B", isLocked: true });
    expect(renamed.title).toBe("Feed B");
    expect(renamed.isLocked).toBe(true);

    const { snapshot } = await deleteWidget(alice.id, widget.id);
    expect(snapshot.title).toBe("Feed B");

    // Undo = re-adding the snapshot restores an equivalent widget.
    const restored = await addWidget(alice.id, aliceDashboardId, snapshot);
    expect(restored.title).toBe("Feed B");
    expect(restored.layouts).toEqual(snapshot.layouts);
  });

  it("blocks cross-tenant widget updates", async () => {
    const widget = await addWidget(alice.id, aliceDashboardId, { type: "notes", title: "Private" });
    await expect(updateWidget(bob.id, widget.id, { title: "Stolen" })).rejects.toMatchObject({
      status: 403,
    });
    await expect(deleteWidget(bob.id, widget.id)).rejects.toMatchObject({ status: 403 });
  });
});

describe("export / import / share", () => {
  it("round-trips a dashboard through export & import without account bindings", async () => {
    const exported = await exportDashboard(alice.id, aliceDashboardId);
    expect(exported.kind).toBe("socialdash.dashboard");
    const imported = await importDashboard(bob.id, exported);
    expect(imported.widgets.length).toBe(exported.widgets.length);
    // Imported widgets must never carry another org's account binding.
    for (const w of imported.widgets) expect(w.connectedAccountId).toBeNull();
  });

  it("serves shared dashboards read-only by token and hides account data", async () => {
    const { token } = await createShareLink(alice.id, aliceDashboardId);
    const shared = await getSharedDashboard(token);
    expect(shared.name).toBe("Alice Board");
    for (const w of shared.widgets) {
      expect(w).not.toHaveProperty("connectedAccountId");
      expect(w).not.toHaveProperty("config");
    }
    await expect(getSharedDashboard("invalid-token")).rejects.toMatchObject({ status: 404 });
  });
});
