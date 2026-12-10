import path from "node:path"
import { db } from "../db/client"
import { chunk, document } from "../db/schema"
import { eq } from "drizzle-orm"
import { loadPdfPages } from "./load-pdf"
import { splitPagesWithSections } from "./splitter"
import { embedInBatches } from "./embed"
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"

export type IngestOptions = {
    reindex?: boolean
    title?: string
    orgao?: string
    ano?: number
    editalNumero?: string
}


export async function ingestFile(filePath: string, options: IngestOptions = {}) {
    const filename = path.basename(filePath)
    const title = options.title ?? path.parse(filename).name
    const contentHash = createHash("sha256").update(await readFile(filePath)).digest("hex")

    const [existing] = await db.select({ id: document.id, contentHash: document.contentHash }).from(document).where(eq(document.filename, filename))

    if (existing && !options.reindex && existing.contentHash === contentHash) {
        console.log(`⏭️ pulando ${filename} (já ingerido e idêntico)`)
        return
    }

    const pages = await loadPdfPages(filePath)
    if (pages.length === 0) {
        console.warn(`⚠️  ${filename}: nenhum texto extraído (PDF escaneado?)`)
        return
    }

    const parts = await splitPagesWithSections(pages)
    console.log(`📄 ${filename}: ${parts.length} chunks (${existing ? "re-indexando" : "novo"})`)

    const contextualTexts = parts.map((p) => {
        const header = [title, p.sectionTitle, `p. ${p.page}`].filter(Boolean).join(" | ")
        return `[${header}]\n${p.content}`
    })

    const vectors = await embedInBatches(contextualTexts)

    await db.transaction(async (tx) => {
        let documentId: string

        if (existing) {
            documentId = existing.id
            await tx.update(document).set({
                title,
                orgao: options.orgao ?? null,
                ano: options.ano ?? null,
                editalNumero: options.editalNumero ?? null,
                contentHash
            }).where(eq(document.id, documentId))
            await tx.delete(chunk).where(eq(chunk.documentId, documentId))
        } else {
            const [doc] = await tx.insert(document).values({
                title,
                filename,
                orgao: options.orgao ?? null,
                ano: options.ano ?? null,
                editalNumero: options.editalNumero ?? null,
                contentHash
            }).returning({ id: document.id })
            documentId = doc.id
        }
        await tx.insert(chunk).values(
            parts.map((p, i) => ({
                documentId,
                chunkIndex: i,
                page: p.page,
                sectionTitle: p.sectionTitle,
                content: p.content,
                embedding: vectors[i]
            }))
        )
        console.log(`✅ ${filename}: ${parts.length} chunks salvos`)
    })
}
