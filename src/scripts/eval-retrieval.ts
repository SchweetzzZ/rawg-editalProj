import { readFile } from "node:fs/promises";
import { mean, pageRanks, recallAtK, reciprocalRank } from "../ai/evals/metrics"
import { vectorSearch } from "../ai/retrieval/vector-search";
import { hybridSearch } from "../ai/retrieval/hybrid-search";

type EvalCase = {
    id: string,
    category: string,
    question: string,
    answerable: boolean,
    expectedPages: number[]
}

const pct = (n: number) => `${(n * 100).toFixed(1)}%`

async function main() {
    const mode = process.argv[2] === "hybrid" ? "hybrid" : "vector";
    const search = mode === "hybrid" ? hybridSearch : vectorSearch;
    const raw = await readFile("src/ai/evals/dataset.json", "utf-8")
    const dataset: EvalCase[] = JSON.parse(raw)
    const cases = dataset.filter((c) => c.answerable)

    const allRanks: (number | null)[][] = []
    const table = []

    for (const c of cases) {
        const resuls = await search(c.question, 5)
        const retrievalPages = resuls.map((r) => r.page)
        const ranks = pageRanks(retrievalPages, c.expectedPages)

        allRanks.push(ranks)
        table.push({
            id: c.id,
            category: c.category,
            ok: recallAtK(ranks, 5) > 0 ? "sim" : "Não",
            posição: ranks.map((r) => r ?? "-").join(","),
            esperado: c.expectedPages.join(","),
            retornado: retrievalPages.join(",")
        })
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
