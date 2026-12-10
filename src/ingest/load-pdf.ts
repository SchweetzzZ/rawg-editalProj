import { readFile } from "node:fs/promises"
import { PDFParse } from "pdf-parse"

export type PdfPage = {
    page: number,
    text: string
}

const TOP_WINDOW = 6
const BOTTOM_WINDOW = 4

function cleanPages(pages: PdfPage[]): PdfPage[] {
    const lineCounts = new Map<string, number>()

    if (pages.length >= 3) {
        for (const p of pages) {
            const lines = p.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
            const edgeLines = new Set([
                ...lines.slice(0, TOP_WINDOW),
                ...lines.slice(-BOTTOM_WINDOW)
            ])
            for (const line of edgeLines) {
                lineCounts.set(line, (lineCounts.get(line) ?? 0) + 1)
            }
        }
    }

    const threshold = Math.ceil(pages.length * 0.5)
    const repeated = new Set([...lineCounts.entries()].filter(([, count]) => count >= threshold).map(([line]) => line))
    return pages
        .map((p) => {
            const cleaned = p.text
                .split(/\r?\n/)
                .filter((raw) => {
                    const line = raw.trim()
                    if (!line) return true
                    if (repeated.has(line)) return false
                    if (line === String(p.page)) return false
                    return true
                })
                .join("\n")
                .replace(/\n{3,}/g, "\n\n")
                .trim()

            return { page: p.page, text: cleaned }
        })
        .filter((p) => p.text)
}

export async function loadPdfPages(filePath: string): Promise<PdfPage[]> {
    const parser = new PDFParse({ data: await readFile(filePath) })
    try {
        const result = await parser.getText()
        const rawPages = result.pages
            .map((p) => ({ page: p.num, text: p.text.replace(/\u0000/g, "").trim() }))
            .filter((p) => p.text)
        return cleanPages(rawPages)
    } finally {
        await parser.destroy()
    }
}