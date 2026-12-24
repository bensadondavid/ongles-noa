import { PrismaClient } from "./prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import "dotenv/config";

const createPrismaClient = () => {
  const adapter = new PrismaNeon({
    connectionString: process.env.DATABASE_URL!,
  });
  return new PrismaClient({ adapter });
};

// Hot reload can keep an instance built before Prisma regenerated its client.
// Reuse it only while the generated constructor is still the same.
const globalForPrisma = globalThis as typeof globalThis & {
  prismaCache?: { client: PrismaClient; generated: typeof PrismaClient };
};
const cached = globalForPrisma.prismaCache;
export const prisma =
  cached?.generated === PrismaClient ? cached.client : createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prismaCache = { client: prisma, generated: PrismaClient };
}
