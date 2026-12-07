import { readFile } from "node:fs/promises"
import { PDFParse } from "pdf-parse"

export async function loadPdfPages(filePath: string) {
    const parser = new PDFParse({ data: await readFile(filePath) })
    try {
        const result = await parser.getText()
        return result.pages
            .map((p) => ({ page: p.num, text: p.text.replace(/\u0000/g, "").trim() }))
            .filter((p) => p.text)
    } finally {
        await parser.destroy()
    }
}
