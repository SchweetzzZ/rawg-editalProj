/** Para cada página esperada, retorna a posição (1 = primeiro) em que apareceu, ou null. */
//Objetivo: descobrir em qual posição do ranking cada página esperada apareceu.
//retrievalPages é as paginas do vectorSearch de 1 a 5
//expectedPages são as paginas certas do dataset.json
export function pageRanks(retrievalPages: number[], expectedPages: number[]): (number | null)[] {
    return expectedPages.map((page) => {
        const index = retrievalPages.indexOf(page)
        return index === -1 ? null : index + 1
    })
}

/** Fração das páginas esperadas que apareceram entre as k primeiras posições. */
//das paginas que eu precisava achar, quais entram no top k?
export function recallAtK(ranks: (number | null)[], k: number): number {
    if (ranks.length === 0) return 0
    return ranks.filter((r) => r !== null && r <= k).length / ranks.length
}

/** 1 / posição da primeira página esperada encontrada (0 se nenhuma veio). A média é o MRR. */
export function reciprocalRank(ranks: (number | null)[]): number {
    const found = ranks.filter((r): r is number => r !== null)
    return found.length ? 1 / Math.min(...found) : 0
}

export function mean(values: number[]): number {
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0
}