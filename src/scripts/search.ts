import { vectorSearch } from "../ai/retrieval/vector-search";

async function main() {
    const question = process.argv.slice(2).join(" ");
    if (!question) {
        console.log('Uso: npm run search -- "sua pergunta"');
        return;
    }

    const results = await vectorSearch(question);

    console.log(`\n🔎 "${question}"\n`);
    for (const r of results) {
        console.log(`── ${r.title} · p. ${r.page} · #${r.chunkIndex}  (similaridade ${r.similarity.toFixed(3)})`);
        console.log(r.content.slice(0, 300).replace(/\s+/g, " "), "...\n");
    }
}

main()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error("❌", err);
        process.exit(1);
    });
