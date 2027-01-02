import jwt from "jsonwebtoken";
import { prisma } from "./prisma.js";

const cookieName = "chat_token";

export function signToken(userId) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not configured.");
  return jwt.sign({ sub: userId }, secret, { expiresIn: "7d" });
}

const isProd = process.env.NODE_ENV === "production";

export function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProd, // required for SameSite=None over HTTPS
    sameSite: isProd ? "none" : "lax", // allows Vercel -> Render cookie
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    path: "/",
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    path: "/",
  });
}
export function verifyToken(token) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not configured.");
  const payload = jwt.verify(token, secret);
  if (typeof payload === "string" || typeof payload.sub !== "string") {
    throw new Error("Invalid authentication token.");
  }
  return payload.sub;
}

export async function requireAuth(req, res, next) {
  try {
    const userId = verifyToken(req.cookies[cookieName]);
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        email: true,
        avatarUrl: true,
        isOnline: true,
        lastSeen: true,
        createdAt: true,
        isVerified: true,
      },
    });
    if (!user) return res.status(401).json({ error: "Authentication required." });
    req.user = user;
    next();
  } catch (error) {
    if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
      return res.status(401).json({ error: "Authentication required." });
    }
    next(error);
  }
}
