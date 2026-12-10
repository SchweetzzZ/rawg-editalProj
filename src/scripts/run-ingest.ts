import { readdir } from "node:fs/promises";
import path from "node:path"
import { ingestFile } from "../ingest/ingest";
import { parseArgs } from "node:util";

const DOCS_DIR = "docs"

async function main() {
    const { values } = parseArgs({
        options: {
            reindex: { type: "boolean", default: false },
            orgao: { type: "string" },
            ano: { type: "string" },
            edital: { type: "string" }
        },
        allowPositionals: true
    })

    const files = (await readdir(DOCS_DIR)).filter((f) => f.toLowerCase().endsWith(".pdf"))

    if (files.length === 0) {
        console.log(`Nenhum PDF em ${DOCS_DIR}/`)
        return
    }

    const ano = values.ano ? Number(values.ano) : undefined

    for (const file of files) {
        await ingestFile(path.join(DOCS_DIR, file), {
            reindex: values.reindex,
            orgao: values.orgao,
            ano: Number.isNaN(ano) ? undefined : ano,
            editalNumero: values.edital
        })
    }
}
main()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error("X", err)
        process.exit(1)
    })