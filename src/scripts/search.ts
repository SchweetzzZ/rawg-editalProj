import { retrieveWithRerank } from "../ai/retrieval/rerank";

async function main() {
    const question = process.argv.slice(2).join(" ");
    if (!question) {
        console.log('Uso: npm run search -- "sua pergunta"');
        return;
    }

    const results = await retrieveWithRerank(question);

    console.log(`\n🔎 "${question}"\n`);
    for (const r of results) {
        console.log(`── ${r.title} · p. ${r.page} · #${r.chunkIndex}  (score ${r.similarity.toFixed(4)})`);
        console.log(r.content.slice(0, 300).replace(/\s+/g, " "), "...\n");
    }
}

main()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error("❌", err);
        process.exit(1);
    });