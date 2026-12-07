import { defineConfig } from "drizzle-kit"

process.loadEnvFile()

export default defineConfig({
    dialect: "postgresql",
    schema: "./src/db/schema.ts",
    out: "./drizzle",
    dbCredentials: { url: process.env.AI_DATABASE_URL! }
})