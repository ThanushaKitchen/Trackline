import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrismaClient() {
  const connectionString = process.env.NODE_ENV === "production" ? process.env.DATABASE_URL_SERVERLESS || process.env.DATABASE_URL : process.env.DATABASE_URL;
  if (!connectionString) throw new Error("A PostgreSQL connection string is not configured");
  if (!connectionString.startsWith("postgresql://") && !connectionString.startsWith("postgres://")) {
    throw new Error("The PostgreSQL connection string must begin with postgresql:// or postgres://");
  }
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString, connectionTimeoutMillis: 5000, max: process.env.NODE_ENV === "production" ? 1 : 10 }),
  });
}

export const db = globalForPrisma.prisma ?? createPrismaClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
