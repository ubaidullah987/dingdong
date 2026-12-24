import { Router } from "express";
import { z } from "zod";
import { prisma } from "../prisma.js";
import { requireAuth } from "../auth.js";

const router = Router();
router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const { q } = z.object({ q: z.string().trim().max(80).optional() }).parse(req.query);
    const users = await prisma.user.findMany({
      where: {
        id: { not: req.user.id },
        ...(q ? { username: { contains: q, mode: "insensitive" } } : {}),
      },
      select: { id: true, username: true, avatarUrl: true, isOnline: true, lastSeen: true },
      orderBy: [{ isOnline: "desc" }, { username: "asc" }],
      take: 50,
    });
    res.json({ users });
  } catch (error) {
    next(error);
  }
});

export default router;
