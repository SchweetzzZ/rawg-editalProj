import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters"

export const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1000,
    chunkOverlap: 200
})

export function splitText(text: string): Promise<string[]> {
    return splitter.splitText(text)
}
