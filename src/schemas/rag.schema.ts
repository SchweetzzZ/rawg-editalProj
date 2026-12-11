import { z } from "zod";
import type { SearchResult } from "../ai/retrieval/vector-search";

export const answerSchema = z.object({
    found: z.boolean().describe("true se a resposta está nos trechos fornecidos; false caso contrário"),
    answer: z.string().describe("Resposta direta em português citando páginas (p. N), ou a mensagem padrão se não encontrou"),
    citations: z.array(z.number().int()).describe("Números das páginas dos trechos efetivamente usados na resposta"),
});

export type AnswerOutputDto = z.infer<typeof answerSchema>;

export type RagAnswerDto = {
    found: boolean;
    answer: string;
    citations: number[];
    invalidCitations: number[];
    sources: SearchResult[];
};
