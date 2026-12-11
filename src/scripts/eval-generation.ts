import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "../config/env";
import { mean } from "../ai/evals/metrics";
import { judgeAnswer } from "../ai/evals/judge";
import { answerQuestion, buildContext } from "../ai/rag/answer";
import { evalDatasetSchema } from "../schemas/evals.schema";

type CaseResult = {
    id: string;
    category: string;
    answerable: boolean;
    found: boolean;
    abstainedCorrectly: boolean | null;
    falseRefusal: boolean | null;
    validCitations: boolean;
    citations: number[];
    invalidCitations: number[];
    faithfulness: number | null;
    correctness: number | null;
    reason: string;
    answer: string;
};

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
    const raw = await readFile("src/ai/evals/dataset.json", "utf-8");
    const dataset = evalDatasetSchema.parse(JSON.parse(raw));

    const results: CaseResult[] = [];

    for (let i = 0; i < dataset.length; i++) {
        const c = dataset[i];
        console.log(`[${i + 1}/${dataset.length}] Avaliando ${c.id} (${c.category})...`);

        const rag = await answerQuestion(c.question, 5);
        const validCitations = rag.invalidCitations.length === 0 && (!rag.found || rag.citations.length > 0);

        let abstainedCorrectly: boolean | null = null;
        let falseRefusal: boolean | null = null;
        let faithfulness: number | null = null;
        let correctness: number | null = null;
        let reason = "";

        if (!c.answerable) {
            abstainedCorrectly = !rag.found;
            reason = abstainedCorrectly
                ? "Absteve corretamente"
                : "ERRO: respondeu pergunta sem resposta no edital";
        } else {
            falseRefusal = !rag.found;
            if (falseRefusal) {
                if (rag.invalidCitations.length > 0) {
                    faithfulness = 0;
                    correctness = 0;
                    reason = `Bloqueada por citações inválidas: p. ${rag.invalidCitations.join(", ")}`;
                } else {
                    faithfulness = 1;
                    correctness = 0;
                    reason = "Falsa recusa: não encontrou resposta existente no edital";
                }
            } else {
                const judged = await judgeAnswer({
                    question: c.question,
                    context: buildContext(rag.sources),
                    referenceAnswer: c.referenceAnswer,
                    modelAnswer: rag.answer,
                });
                faithfulness = judged.faithfulness;
                correctness = judged.correctness;
                reason = judged.reason;
            }
        }

        results.push({
            id: c.id,
            category: c.category,
            answerable: c.answerable,
            found: rag.found,
            abstainedCorrectly,
            falseRefusal,
            validCitations,
            citations: rag.citations,
            invalidCitations: rag.invalidCitations,
            faithfulness,
            correctness,
            reason,
            answer: rag.answer,
        });

        // Respeita limite da Cohere Trial Key (10 req/min)
        if (i < dataset.length - 1) {
            await sleep(6_500);
        }
    }

    const answerable = results.filter((r) => r.answerable);
    const unanswerable = results.filter((r) => !r.answerable);

    const summary = {
        totalCases: results.length,
        abstentionRate: mean(unanswerable.map((r) => (r.abstainedCorrectly ? 1 : 0))),
        falseRefusalRate: mean(answerable.map((r) => (r.falseRefusal ? 1 : 0))),
        validCitationsRate: mean(results.map((r) => (r.validCitations ? 1 : 0))),
        avgFaithfulness: mean(answerable.map((r) => r.faithfulness ?? 0)),
        avgCorrectness: mean(answerable.map((r) => r.correctness ?? 0)),
    };

    console.table(
        results.map((r) => ({
            id: r.id,
            cat: r.category,
            found: r.found ? "sim" : "não",
            citOk: r.validCitations ? "sim" : "NÃO",
            faith: r.faithfulness !== null ? r.faithfulness.toFixed(2) : "-",
            corr: r.correctness !== null ? r.correctness.toFixed(2) : "-",
            obs: r.reason.slice(0, 60),
        }))
    );

    console.log(`\n=== Eval de Geração (${results.length} casos) ===`);
    console.log(`Abstenção (${unanswerable.length} unanswerable):  ${pct(summary.abstentionRate)}`);
    console.log(`Falsa recusa (${answerable.length} answerable): ${pct(summary.falseRefusalRate)}`);
    console.log(`Citações válidas (${results.length} casos):  ${pct(summary.validCitationsRate)}`);
    console.log(`Faithfulness médio:           ${pct(summary.avgFaithfulness)}`);
    console.log(`Correctness médio:            ${pct(summary.avgCorrectness)}`);

    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const outDir = "eval-results";
    await mkdir(outDir, { recursive: true });
    const outPath = path.join(outDir, `generation-${timestamp}.json`);

    await writeFile(
        outPath,
        JSON.stringify(
            {
                timestamp: new Date().toISOString(),
                config: {
                    chatModel: env.AI_CHAT_MODEL,
                    embeddingModel: env.AI_EMBEDDING_MODEL,
                    rerankModel: env.COHERE_RERANK_MODEL,
                },
                summary,
                results,
            },
            null,
            2
        ),
        "utf-8"
    );

    console.log(`\n💾 Histórico salvo em: ${outPath}`);
}

main()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error("❌", err);
        process.exit(1);
    });
