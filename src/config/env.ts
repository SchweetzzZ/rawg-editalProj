import { z } from "zod";

const schema = z.object({
    AI_DATABASE_URL: z.string().min(1),
    GEMINI_API_KEY: z.string().min(1),
    AI_CHAT_MODEL: z.string().min(1),
    AI_EMBEDDING_MODEL: z.string().min(1),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
    console.error("❌ .env inválido:");
    for (const issue of parsed.error.issues) {
        console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
    }
    process.exit(1);
}

export const env = parsed.data;
