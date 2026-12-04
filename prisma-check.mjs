import { prisma } from "./src/config/database.ts";

try {
  const result = await prisma.$queryRaw`SELECT current_database(), current_user`;
  console.log("PRISMA CONNECTED:", result);
} catch (error) {
  console.error("PRISMA ERROR:", error);
} finally {
  await prisma.$disconnect();
}
