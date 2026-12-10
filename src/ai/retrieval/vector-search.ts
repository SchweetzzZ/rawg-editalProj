import { and, cosineDistance, desc, eq, sql, type SQL } from "drizzle-orm";
import { db } from "../../db/client"
import { chunk, document } from "../../db/schema"
import { embeddings } from "../models";

export type SearchResult = {
    id: string,
    documentId: string,
    content: string,
    chunkIndex: number,
    title: string,
    sectionTitle: string | null,
    page: number,
    similarity: number
}

export type SearchFilter = {
    documentId?: string
    orgao?: string,
    ano?: number
}

export type VectorSearchOptions = {
    filters?: SearchFilter
    minScore?: number
}

export function buildFilterConditions(filters?: SearchFilter): SQL[] {
    const conditions: SQL[] = []
    if (filters?.documentId) conditions.push(eq(chunk.documentId, filters.documentId))
    if (filters?.orgao) conditions.push(eq(document.orgao, filters.orgao))
    if (filters?.ano !== undefined) conditions.push(eq(document.ano, filters.ano))
    return conditions
}

export async function vectorSearch(question: string, k = 5, options: VectorSearchOptions = {}): Promise<SearchResult[]> {
    const queryVector = await embeddings.embedQuery(question)
    const similarity = sql<number>`1 - (${cosineDistance(chunk.embedding, queryVector)})`

    const conditions = buildFilterConditions(options.filters)
    if (options.minScore !== undefined) {
        conditions.push(sql`${similarity} >= ${options.minScore}`)
    }

    return db.select({
        id: chunk.id,
        documentId: chunk.documentId,
        content: chunk.content,
        chunkIndex: chunk.chunkIndex,
        sectionTitle: chunk.sectionTitle,
        title: document.title,
        page: chunk.page,
        similarity
    }).from(chunk)
        .innerJoin(document, eq(chunk.documentId, document.id))
        .where(conditions.length ? and(...conditions) : undefined)
        .orderBy(desc(similarity))
        .limit(k)
}