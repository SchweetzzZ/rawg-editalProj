import { z } from "zod";

export const judgeSchema = z.object({
    faithfulness: z.number().min(0).max(1).describe("Nota de 0 a 1 para fidelidade aos trechos recuperados"),
    correctness: z.number().min(0).max(1).describe("Nota de 0 a 1 para corretude em relação ao gabarito"),
    reason: z.string().describe("Justificativa objetiva em até 1 frase"),
});

export type JudgeResultDto = z.infer<typeof judgeSchema>;

export type JudgeInputDto = {
    question: string;
    context: string;
    referenceAnswer: string;
    modelAnswer: string;
};

export const evalCaseSchema = z.object({
    id: z.string().min(1),
    category: z.enum(["factual", "semantic", "lexical", "table", "unanswerable"]),
    question: z.string().min(1),
    answerable: z.boolean(),
    expectedPages: z.array(z.number().int().positive()),
    referenceAnswer: z.string().min(1),
});

export const evalDatasetSchema = z.array(evalCaseSchema);

export type EvalCaseDto = z.infer<typeof evalCaseSchema>;
