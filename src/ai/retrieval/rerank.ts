import { env } from "../../config/env"
import { hybridSearch, type HybridSearchOptions } from "./hybrid-search"
import type { SearchResult } from "./vector-search"

const COHERE_RERANK_URL = "https://api.cohere.com/v2/rerank"
const MAX_RETRIES = 3

type CohereRerankResponse = {
    results: {
        index: number,
        relevance_score: number
    }[]
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function formatCandidate(c: SearchResult): string {
    const header = [c.title, c.sectionTitle, `p. ${c.page}`].filter(Boolean).join(" | ")
    return `[${header}]\n${c.content}`
}

export async function rerank(question: string, candidates: SearchResult[], topK = 5): Promise<SearchResult[]> {
    if (candidates.length === 0) return []

    const body = JSON.stringify({
        model: env.COHERE_RERANK_MODEL,
        query: question,
        documents: candidates.map(formatCandidate),
        top_n: Math.min(topK, candidates.length)
    })

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        const res = await fetch(COHERE_RERANK_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${env.COHERE_API_KEY}`
            },
            body
        })
        if (res.status === 429 && attempt < MAX_RETRIES) {
            const retryAfter = Number(res.headers.get("retry-after"))
            const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 8_000 * 2 ** attempt
            console.warn(`⏳ Rate limit no Cohere Rerank. Aguardando ${Math.round(waitMs / 1000)}s...`);
            await sleep(waitMs)
            continue
        }

        if (!res.ok) {
            const detail = await res.text()
            throw new Error(`Cohere Rerank falhou (${res.status}): ${detail}`);
        }

        const data = (await res.json() as CohereRerankResponse)

        return data.results
            .filter((r) => r.index >= 0 && r.index < candidates.length)
            .map((r) => ({
                ...candidates[r.index],
                similarity: r.relevance_score,
            }));
    }
    throw new Error("Cohere Rerank excedeu o limite de tentativas.");
}

export async function retrieveWithRerank(question: string, k = 5, options: HybridSearchOptions = {}): Promise<SearchResult[]> {
    const candidatesCount = options.candidates ?? 20

    const candidates = await hybridSearch(question, candidatesCount, options)

    return rerank(question, candidates, k)
}