import { z } from "zod";

export const envSchema = z.object({
    AI_DATABASE_URL: z.string().min(1),
    GEMINI_API_KEY: z.string().min(1),
    AI_CHAT_MODEL: z.string().min(1),
    AI_EMBEDDING_MODEL: z.string().min(1),
    COHERE_API_KEY: z.string().min(1),
    COHERE_RERANK_MODEL: z.string().min(1),
});

export type EnvDto = z.infer<typeof envSchema>;
