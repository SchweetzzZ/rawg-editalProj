import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { chatModel } from "../models";
import type { SearchResult } from "../retrieval/vector-search";
import { retrieveWithRerank } from "../retrieval/rerank";
import { answerSchema, type RagAnswerDto } from "../../schemas/rag.schema";

export const NOT_FOUND_MESSAGE = "Não encontrei essa informação no edital.";

const SYSTEM_PROMPT = `Você responde perguntas sobre editais de concurso público.

Regras:
- Use SOMENTE as informações dos trechos fornecidos. Nunca use conhecimento externo.
- Se os trechos não tiverem a resposta completa ou suficiente, retorne found=false, citations=[] e answer="${NOT_FOUND_MESSAGE}".
- Quando found=true, responda em português de forma direta, cite as páginas no texto no formato (p. N) e liste esses mesmos números em citations.
- Só cite páginas que estejam explicitamente no atributo pagina dos trechos recebidos.`

const structuredModel = chatModel.withStructuredOutput(answerSchema);

export type { RagAnswerDto };



export function buildContext(results: SearchResult[]): string {
    return results
        .map((r) => {
            const secao = r.sectionTitle ? ` secao="${r.sectionTitle}"` : "";
            return `<trecho documento="${r.title}"${secao} pagina="${r.page}">\n${r.content}\n</trecho>`;
        })
        .join("\n\n");
}

function extractMentionedPages(text: string): number[] {
    const pages: number[] = [];
    for (const match of text.matchAll(/\bpp?\.\s*(\d+)/gi)) {
        pages.push(Number(match[1]));
    }
    for (const match of text.matchAll(/\(\s*(?:pp?\.|p[áa]gs?\.|p[áa]ginas?)\s*(\d+(?:\s*(?:,|e)\s*(?:pp?\.\s*)?\d+)*)\s*\)/gi)) {
        for (const num of match[1].matchAll(/\d+/g)) {
            pages.push(Number(num[0]));
        }
    }
    return pages;
}

export async function answerQuestion(question: string, k = 5): Promise<RagAnswerDto> {
    const sources = await retrieveWithRerank(question, k)

    if (sources.length === 0) {
        return {
            found: false,
            answer: NOT_FOUND_MESSAGE,
            citations: [],
            invalidCitations: [],
            sources: [],
        };
    }

    const result = await structuredModel.invoke([
        new SystemMessage(SYSTEM_PROMPT),
        new HumanMessage(`${buildContext(sources)}\n\nPergunta: ${question}`)
    ])

    const allowedPages = new Set(sources.map((s) => s.page))
    const allCitedPages = [... new Set([...result.citations, ...extractMentionedPages(result.answer)])]

    const validCitations = allCitedPages.filter((p) => allowedPages.has(p)).sort((a, b) => a - b)
    const invalidCitations = allCitedPages.filter((p) => !allowedPages.has(p)).sort((a, b) => a - b)

    // Bloqueia resposta sem nenhuma fonte válida ou quando o modelo indicou abstenção
    if (!result.found || validCitations.length === 0) {
        return {
            found: false,
            answer: NOT_FOUND_MESSAGE,
            citations: [],
            invalidCitations,
            sources,
        };
    }

    // Se o modelo inventou alguma página que não estava nos trechos, força abstenção segura
    if (invalidCitations.length > 0) {
        return {
            found: false,
            answer: NOT_FOUND_MESSAGE,
            citations: [],
            invalidCitations,
            sources,
        };
    }

    return {
        found: true,
        answer: result.answer.trim(),
        citations: validCitations,
        invalidCitations: [],
        sources,
    };
}

