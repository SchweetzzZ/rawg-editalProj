import { embeddings } from "../ai/models"
import { EMBEDDING_DIMENSIONS } from "../db/schema"

const BATCH_SIZE = 50
const MAX_TRIES = 4

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// O embedDocuments do @langchain/google-genai manda todos os lotes em PARALELO
// e, se um lote falha (ex.: rate limit 429), devolve [] no lugar dos vetores, sem lançar erro.
// Aqui a gente manda um lote por vez, confere cada vetor e tenta de novo se vier vazio.
export async function embedInBatches(texts: string[]): Promise<number[][]> {
    const all: number[][] = []

    for (let start = 0; start < texts.length; start += BATCH_SIZE) {
        const batch = texts.slice(start, start + BATCH_SIZE)

        for (let attempt = 1; ; attempt++) {
            const vectors = await embeddings.embedDocuments(batch)
            const ok = vectors.length === batch.length && vectors.every((v) => v.length === EMBEDDING_DIMENSIONS)

            if (ok) {
                all.push(...vectors)
                console.log(`   🔢 embeddings ${Math.min(start + BATCH_SIZE, texts.length)}/${texts.length}`)
                break
            }

            if (attempt === MAX_TRIES) {
                const sizes = [...new Set(vectors.map((v) => v.length))].join(", ")
                throw new Error(
                    `Lote ${start}-${start + batch.length} falhou ${MAX_TRIES}x (tamanhos recebidos: ${sizes}; esperado: ${EMBEDDING_DIMENSIONS}). ` +
                    `Provável rate limit/cota do Gemini ou dimensão errada.`,
                )
            }

            const wait = 2 ** attempt * 5_000 // 10s, 20s, 40s
            console.warn(`   ⏳ lote ${start}-${start + batch.length} veio vazio, tentando de novo em ${wait / 1000}s...`)
            await sleep(wait)
        }
    }

    return all
}
