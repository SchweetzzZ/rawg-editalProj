import { lexicalSearch } from "./lexical-search";
import { vectorSearch, type SearchFilter, type SearchResult } from "./vector-search";

export type HybridSearchOptions = {
    candidates?: number
    filters?: SearchFilter
    minScore?: number
}

export function reciprocalRankFusion(lists: SearchResult[][], rrfk = 60): SearchResult[] {
    const scores = new Map<string, { item: SearchResult; score: number }>()

    for (const list of lists) {
        list.forEach((item, index) => {
            const rank = index + 1
            const current = scores.get(item.id) ?? { item, score: 0 }
            current.score += 1 / (rrfk + rank)
            scores.set(item.id, current)
        })
    }

    return [...scores.values()]
        .sort((a, b) => b.score - a.score)
        .map(({ item, score }) => ({ ...item, similarity: score }))
}

export async function hybridSearch(question: string, k = 5, options: HybridSearchOptions = {}): Promise<SearchResult[]> {
    const { candidates = 20, filters, minScore } = options
    const [vectorResult, lexicalResult] = await Promise.all([
        vectorSearch(question, candidates, { filters, minScore }),
        lexicalSearch(question, candidates, filters)
    ])

    return reciprocalRankFusion([vectorResult, lexicalResult]).slice(0, k)
}
