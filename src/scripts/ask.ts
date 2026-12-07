import { answerQuestion } from "../ai/rag/answer";

async function main() {
    const question = process.argv.slice(2).join(" ")
    if (!question) {
        console.log("Uso: npm run ask -- Sua pergunta")
        return
    }
    const { answer, sources } = await answerQuestion(question)
    console.log(`\n❓ ${question}\n`)
    console.log(answer)
    const pages = [...new Set(sources.map((s) => s.page).sort((a, b) => a - b))]
    console.log(`\n📚 trechos recuperados das páginas: ${pages.join(", ")}`)

}

main()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error("❌", err)
        process.exit(1)
    })