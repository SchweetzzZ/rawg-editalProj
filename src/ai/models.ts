import { ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import { env } from "../config/env";
import { EMBEDDING_DIMENSIONS } from "../db/schema";

export const chatModel = new ChatGoogleGenerativeAI({
    model: env.AI_CHAT_MODEL,
    apiKey: env.GEMINI_API_KEY,
    temperature: 0
})

export const embeddings = new GoogleGenerativeAIEmbeddings({
    model: env.AI_EMBEDDING_MODEL,
    apiKey: env.GEMINI_API_KEY,
    outputDimensionality: EMBEDDING_DIMENSIONS, // força o tamanho do vetor a bater com a coluna vector(768)
})