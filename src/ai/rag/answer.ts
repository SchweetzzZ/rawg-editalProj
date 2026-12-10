import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { chatModel } from "../models";
import type { SearchResult } from "../retrieval/vector-search";
import { hybridSearch } from "../retrieval/hybrid-search";

const SYSTEM_PROMPT = `Você responde perguntas sobre editais de concurso público.

Regras:
- Use SOMENTE as informações dos trechos fornecidos. Não use conhecimento próprio
- Cite cada página de cada informação no formato (p. N)
- Se os trechos não tiverem a resposta, diga exatamente: "Não encontrei essa informação no edital"
- Responda em português, de forma direta`

export type RagAnswer = {
    answer: string,
    sources: SearchResult[]
}

function buildContext(results: SearchResult[]): string {
    return results.map((r) => `<trecho documento="${r.title}" pagina="${r.page}">\n${r.content}\n</trecho>`).join("\n\n")
}

export async function answerQuestion(question: string, k = 5): Promise<RagAnswer> {
    const sources = await hybridSearch(question, k)

    if (sources.length === 0) {
        return { answer: "Nenhum documento foi ingerido ainda. Rode npm run ingest.", sources }
    }

    const response = await chatModel.invoke([
        new SystemMessage(SYSTEM_PROMPT),
        new HumanMessage(`${buildContext(sources)}\n\nPergunta: ${question}`)
    ])

    return { answer: response.text, sources }
}