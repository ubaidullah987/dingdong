import { prisma } from "../src/prisma.js";

try {
  await prisma.channel.upsert({
    where: { id: "00000000-0000-4000-8000-000000000001" },
    update: {},
    create: {
      id: "00000000-0000-4000-8000-000000000001",
      name: "general",
      description: "A place for everyone to chat.",
    },
  });
  console.log("Seeded the #general channel.");
} finally {
  await prisma.$disconnect();
}
