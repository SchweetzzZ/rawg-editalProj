import { env } from "../config/env";

console.log("✅ .env ok");
console.log({
    chat: env.AI_CHAT_MODEL,
    embedding: env.AI_EMBEDDING_MODEL,
    rerank: env.COHERE_RERANK_MODEL,
});