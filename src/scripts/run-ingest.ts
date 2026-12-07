import { readdir } from "node:fs/promises";
import path from "node:path"
import { ingestFile } from "../ingest/ingest";

const DOCS_DIR = "docs"

async function main() {
    const files = (await readdir(DOCS_DIR)).filter((f) => f.toLowerCase().endsWith(".pdf"))

    if (files.length === 0) {
        console.log(`Nenhum PDF em ${DOCS_DIR}/`)
        return
    }

    for (const file of files) {
        await ingestFile(path.join(DOCS_DIR, file))
    }
}
main()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error("X", err)
        process.exit(1)
    })