import "dotenv/config";
import { hashPassword } from "../src/lib/crypto.js";
import { prisma } from "../src/lib/prisma.js";

async function main() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@paysplit.local";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "AdminPass123!";

  const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existing) {
    const passwordHash = await hashPassword(adminPassword);
    await prisma.user.create({
      data: {
        role: "ADMIN",
        firstName: "PaySplit",
        lastName: "Admin",
        email: adminEmail,
        passwordHash,
        emailVerifiedAt: new Date(),
        countryCode: "NG",
        kycStatus: "APPROVED",
      },
    });
    console.log(`Seeded admin account: ${adminEmail}`);
  } else {
    console.log(`Admin account already exists: ${adminEmail}`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
