import { desc, sql, eq, and } from "drizzle-orm"
import { db } from "../../db/client"
import { chunk, document } from "../../db/schema"
import { buildFilterConditions, type SearchFilter, type SearchResult } from "./vector-search"

export async function lexicalSearch(question: string, k = 20, filters?: SearchFilter): Promise<SearchResult[]> {
    const text = question.trim()
    if (!text) return []

    const tsQuery = sql`replace(websearch_to_tsquery('portuguese', ${text})::text, ' & ', ' | ')::tsquery`
    const rank = sql<number>`ts_rank(${chunk.searchVector}, ${tsQuery})`.mapWith(Number)

    const conditions = [sql`${chunk.searchVector} @@ ${tsQuery}`,
    ...buildFilterConditions(filters)
    ]

    return db.select({
        id: chunk.id,
        content: chunk.content,
        documentId: chunk.documentId,
        chunkIndex: chunk.chunkIndex,
        title: document.title,
        sectionTitle: chunk.sectionTitle,
        page: chunk.page,
        similarity: rank
    })
        .from(chunk)
        .innerJoin(document, eq(chunk.documentId, document.id))
        .where(and(...conditions))
        .orderBy(desc(rank))
        .limit(k)
}