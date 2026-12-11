import { answerQuestion } from "../ai/rag/answer";

async function main() {
    const question = process.argv.slice(2).join(" ");
    if (!question) {
        console.log('Uso: npm run ask -- "Sua pergunta"');
        return;
    }

    const { found, answer, citations, invalidCitations, sources } = await answerQuestion(question);

    console.log(`\n❓ ${question}\n`);
    console.log(answer);

    if (found) {
        console.log(`\n📌 Citações validadas: p. ${citations.join(", ")}`);
    }
    if (invalidCitations.length > 0) {
        console.log(`⚠️  Citações bloqueadas (não estavam nos trechos): p. ${invalidCitations.join(", ")}`);
    }

    const pages = [...new Set(sources.map((s) => s.page))].sort((a, b) => a - b);
    console.log(`📚 Trechos recuperados das páginas: ${pages.length > 0 ? pages.join(", ") : "nenhuma"}`);
}

main()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error("❌", err);
        process.exit(1);
    });