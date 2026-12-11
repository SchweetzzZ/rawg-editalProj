import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { chatModel } from "../models";
import { judgeSchema, type JudgeInputDto, type JudgeResultDto } from "../../schemas/evals.schema";

const JUDGE_PROMPT = `Você é um avaliador rigoroso de sistemas RAG sobre editais de concurso.

Avalie a resposta do sistema com duas notas independentes de 0 a 1:

1. faithfulness (fidelidade ao contexto):
   - 1.0: toda afirmação da resposta está diretamente sustentada pelos trechos fornecidos.
   - 0.5: a maior parte está nos trechos, mas há alguma extrapolação menor.
   - 0.0: inventou fatos, números ou regras que não aparecem nos trechos.

2. correctness (corretude frente ao gabarito):
   - 1.0: resposta correta e completa em relação ao gabarito (mesmo com palavras diferentes).
   - 0.5: parcialmente correta (acertou parte, mas omitiu detalhe importante ou errou um item menor).
   - 0.0: incorreta, contradiz o gabarito ou deixou de responder o essencial.

Seja objetivo e justo. Diferenças de redação não diminuem a nota se os fatos e números estiverem certos.`;

const judgeModel = chatModel.withStructuredOutput(judgeSchema);

export type { JudgeInputDto, JudgeResultDto };

export async function judgeAnswer(input: JudgeInputDto): Promise<JudgeResultDto> {
    return judgeModel.invoke([
        new SystemMessage(JUDGE_PROMPT),
        new HumanMessage(
            [
                `Pergunta: ${input.question}`,
                `\nTrechos recuperados:\n${input.context}`,
                `\nGabarito esperado:\n${input.referenceAnswer}`,
                `\nResposta do sistema:\n${input.modelAnswer}`,
            ].join("\n")
        ),
    ]);
}