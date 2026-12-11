import { envSchema, type EnvDto } from "../schemas/env.schema";

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
    console.error("❌ .env inválido:");
    for (const issue of parsed.error.issues) {
        console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
    }
    process.exit(1);
}

export const env: EnvDto = parsed.data;
