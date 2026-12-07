import { chatModel, embeddings } from "../ai/models";
import { EMBEDDING_DIMENSIONS } from "../db/schema";

async function main() {
    const res = await chatModel.invoke("Responda apenas ok")
    console.log("Chat:", res.text)

    //embedding
    const vector = await embeddings.embedQuery("teste")
    console.log("dimensão do embedding", vector.length)

    // 3. A dimensão tem que bater com a coluna vector(N) do banco
    if (vector.length !== EMBEDDING_DIMENSIONS) {
        throw new Error(
            `Dimensão ${vector.length} ≠ EMBEDDING_DIMENSIONS (${EMBEDDING_DIMENSIONS}). Ajuste o schema ou o modelo.`,
        );
    }

    console.log("✅ modelos ok");
}

main().catch((err) => {
    console.log("X", err)
    process.exit(1)
})

