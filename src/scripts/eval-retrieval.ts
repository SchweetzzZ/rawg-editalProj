import { readFile } from "node:fs/promises";
import { mean, pageRanks, recallAtK, reciprocalRank } from "../ai/evals/metrics";
import { vectorSearch } from "../ai/retrieval/vector-search";
import { hybridSearch } from "../ai/retrieval/hybrid-search";
import { retrieveWithRerank } from "../ai/retrieval/rerank";
import { evalDatasetSchema } from "../schemas/evals.schema";

type EvalMode = "vector" | "hybrid" | "rerank"

const pct = (n: number) => `${(n * 100).toFixed(1)}%`
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function resolveMode(arg?: string): EvalMode {
    if (arg === "hybrid" || arg === "rerank") return arg
    return "vector"
}

async function main() {

    const mode = resolveMode(process.argv[2])
    const search =
        mode === "rerank"
            ? retrieveWithRerank
            : mode === "hybrid"
                ? hybridSearch
                : vectorSearch;

    const raw = await readFile("src/ai/evals/dataset.json", "utf-8");
    const dataset = evalDatasetSchema.parse(JSON.parse(raw));
    const cases = dataset.filter((c) => c.answerable)

    const allRanks: (number | null)[][] = []
    const table = []

    for (let i = 0; i < cases.length; i++) {
        const c = cases[i]
        const results = await search(c.question, 5)
        const retrievalPages = results.map((r) => r.page)
        const ranks = pageRanks(retrievalPages, c.expectedPages)

        allRanks.push(ranks)
        table.push({
            id: c.id,
            category: c.category,
            ok: recallAtK(ranks, 5) > 0 ? "sim" : "não",
            posição: ranks.map((r) => r ?? "-").join(","),
            esperado: c.expectedPages.join(","),
            retornado: retrievalPages.join(",")
        })
        if (mode === "rerank" && i < cases.length - 1) {
            await sleep(6_500)
        }
    }
    console.table(table);

    console.log(`\n=== Retrieval (${mode}, k=5) ===`);
    console.log(`Recall@1: ${pct(mean(allRanks.map((r) => recallAtK(r, 1))))}`);
    console.log(`Recall@3: ${pct(mean(allRanks.map((r) => recallAtK(r, 3))))}`);
    console.log(`Recall@5: ${pct(mean(allRanks.map((r) => recallAtK(r, 5))))}`);
    console.log(`MRR:      ${mean(allRanks.map(reciprocalRank)).toFixed(3)}`);
}
main()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error("❌", err);
        process.exit(1);
    });
