import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import type { PdfPage } from "./load-pdf";

export const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1000,
    chunkOverlap: 200
})

export type ChunkPart = {
    page: number
    sectionTitle: string | null
    content: string
}

const HEADING_RE = /^(?:\d+(?:\.\d+)*\.?\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇ\s\-\/–,()]{3,}|ANEXO\s+[IVXLC\d]+.*)$/
const SUBTITLE_RE = /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇ\s\-\/–,()]{3,}$/

function extractHeading(text: string): { title: string; lineIndex: number }[] {
    const lines = text.split(/\r?\n/).map((l) => l.trim())
    const found: { title: string; lineIndex: number }[] = []

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i]
        if (!line || line.length > 120 || !HEADING_RE.test(line)) continue

        let title = line
        const next = lines[i + 1]
        if (/^ANEXO\s+/i.test(line) && next && next.length <= 100 && SUBTITLE_RE.test(next)) {
            title = `${line} — ${next}`
        }
        found.push({ title, lineIndex: i })
    }
    return found
}

export async function splitPagesWithSections(pages: PdfPage[]): Promise<ChunkPart[]> {
    const parts: ChunkPart[] = []
    let currentSection: string | null = null

    for (const p of pages) {
        const chunk = await splitText(p.text)
        for (const content of chunk) {
            const headings = extractHeading(content)
            const startWithHeading = headings.length > 0 && headings[0].lineIndex <= 1

            const sectionTitle = startWithHeading ? headings[0].title : (currentSection ?? headings[0]?.title ?? null)

            if (headings.length > 0) {
                currentSection = headings.at(-1)!.title
            }
            parts.push({ page: p.page, sectionTitle, content })
        }
    }

    return parts
}

export function splitText(text: string): Promise<string[]> {
    return splitter.splitText(text)
}