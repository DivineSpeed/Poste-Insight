import { beforeEach, describe, expect, it } from "vitest";
import { env } from "../../config/env";
import { verifyPassword } from "../../lib/password";
import { prisma } from "../../lib/prisma";
import { resetDatabase } from "../../test/resetDatabase";
import { seedBootstrapAdmin } from "./adminBootstrap.service";

describe("seedBootstrapAdmin", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("creates the Admin account from env on first run", async () => {
    await seedBootstrapAdmin();

    const admin = await prisma.user.findUniqueOrThrow({ where: { email: env.ADMIN_EMAIL } });
    expect(admin.role).toBe("ADMIN");
    expect(admin.isActive).toBe(true);
    expect(await verifyPassword(admin.passwordHash, env.ADMIN_PASSWORD)).toBe(true);
  });

  it("is idempotent — a second run doesn't duplicate or reset the account", async () => {
    await seedBootstrapAdmin();
    await prisma.user.update({
      where: { email: env.ADMIN_EMAIL },
      data: { fullName: "Renamed By Admin" },
    });

    await seedBootstrapAdmin();

    const admins = await prisma.user.findMany({ where: { email: env.ADMIN_EMAIL } });
    expect(admins).toHaveLength(1);
    expect(admins[0]?.fullName).toBe("Renamed By Admin");
  });
});
