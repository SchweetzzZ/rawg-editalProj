import path from "node:path"
import { db } from "../db/client"
import { chunk, document } from "../db/schema"
import { eq } from "drizzle-orm"
import { loadPdfPages } from "./load-pdf"
import { splitText } from "./splitter"
import { embedInBatches } from "./embed"

export async function ingestFile(filePath: string) {
    const filename = path.basename(filePath)
    const title = path.parse(filename).name

    //idepotencia
    const searchDocument = await db.select({ id: document.id }).from(document).where(eq(document.filename, filename))
    if (searchDocument.length > 0) {
        console.log(`⏭️  pulando ${filename} (já ingerido)`);
        return;
    }
    //PDF-TEXT-CHUK
    const pages = await loadPdfPages(filePath)
    if (pages.length === 0) {
        console.warn(`⚠️  ${filename}: nenhum texto extraído (PDF escaneado?)`)
        return
    }

    const parts: { content: string, page: number }[] = []
    for (const p of pages) {
        for (const content of await splitText(p.text)) {
            parts.push({ content, page: p.page })
        }
    }
    console.log(`📄 ${filename}: ${parts.length} chunks`)
    const vectors = await embedInBatches(parts.map((p) => p.content))

    await db.transaction(async (tx) => {
        const [doc] = await tx.insert(document).values({ title, filename }).returning({ id: document.id })

        await tx.insert(chunk).values(
            parts.map((p, i) => ({
                documentId: doc.id,
                chunkIndex: i,
                page: p.page,
                content: p.content,
                embedding: vectors[i]
            }))
        )
    })
    console.log(`✅ ${filename}: ${parts.length} chunks salvos`)
}