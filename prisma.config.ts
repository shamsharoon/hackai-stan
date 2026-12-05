import "dotenv/config";
import { defineConfig } from "prisma/config";

// `prisma generate` runs on install before any database exists, so the URL may be empty here.
const databaseUrl = process.env.DATABASE_URL ?? "";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.cts",
  },
  datasource: {
    url: databaseUrl,
  },
});
