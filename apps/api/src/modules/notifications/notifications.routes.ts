import { Router } from "express";
import {
  type AuthenticatedRequest,
  requireAuth,
  requireEmailVerified,
} from "../../middleware/auth.middleware.js";
import { prisma } from "../../lib/prisma.js";

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth, requireEmailVerified);

notificationsRouter.get("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;

    // Ensure every verified user has real persisted onboarding notifications if none exist yet
    const existingCount = await prisma.notification.count({ where: { userId } });
    if (existingCount === 0) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { firstName: true, kycStatus: true },
      });
      const firstName = user?.firstName || "there";
      const now = Date.now();
      const seedItems = [
        {
          userId,
          eventKey: `welcome:${userId}`,
          type: "ONBOARDING",
          title: `Welcome to PaySplit, ${firstName}`,
          body: "Your PaySplit account is verified. Complete setup to activate your dedicated salary account and automated split rules.",
          createdAt: new Date(now - 2 * 60_000),
        },
        {
          userId,
          eventKey: `onboarding-kyc:${userId}`,
          type: "KYC",
          title:
            user?.kycStatus === "APPROVED"
              ? "Identity verified"
              : "Complete KYC verification",
          body:
            user?.kycStatus === "APPROVED"
              ? "Your identity has been verified. You can now provision your dedicated salary account and create wallets."
              : "Verify your BVN or NIN and complete biometric liveness to unlock your dedicated salary account and transfers.",
          createdAt: new Date(now - 60_000),
        },
        {
          userId,
          eventKey: `onboarding-splits:${userId}`,
          type: "SPLIT_RULE",
          title: "Automate your next payday",
          body: "Create savings wallets, add beneficiaries, and set fixed or percentage split rules so every salary deposit partitions automatically.",
          createdAt: new Date(now),
        },
      ];
      await prisma.notification.createMany({
        data: seedItems,
        skipDuplicates: true,
      });
    }

    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.notification.count({
        where: { userId, readAt: null },
      }),
    ]);

    res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.patch("/:id/read", async (req: AuthenticatedRequest, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { id: String(req.params.id), userId: req.user!.id },
      data: { readAt: new Date() },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post("/read-all", async (req: AuthenticatedRequest, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, readAt: null },
      data: { readAt: new Date() },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
