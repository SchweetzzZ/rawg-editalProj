import { cosineDistance, desc, eq, sql } from "drizzle-orm";
import { db } from "../../db/client"
import { chunk, document } from "../../db/schema"
import { embeddings } from "../models";

export type SearchResult = {
    id: string,
    content: string,
    chunkIndex: number,
    title: string,
    page: number,
    similarity: number
}

export async function vectorSearch(question: string, k = 5): Promise<SearchResult[]> {
    const queryVector = await embeddings.embedQuery(question)

    const similarity = sql<number>`1 - (${cosineDistance(chunk.embedding, queryVector)})`

    return db.select({
        id: chunk.id,
        content: chunk.content,
        chunkIndex: chunk.chunkIndex,
        title: document.title,
        page: chunk.page,
        similarity
    }).from(chunk)
        .innerJoin(document, eq(chunk.documentId, document.id))
        .orderBy(desc(similarity))
        .limit(k)
}