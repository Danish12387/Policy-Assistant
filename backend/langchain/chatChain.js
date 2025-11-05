import { ChatOpenAI } from "@langchain/openai";
import { retrieveRelevantChunks } from "./vectorStore.js";
import { pipeline } from "@xenova/transformers";

// Lazy-load the reranker once globally
let reranker = null;
async function getReranker() {
  if (!reranker) {
    reranker = await pipeline("text-classification", "Xenova/ms-marco-MiniLM-L-6-v2");
  }
  return reranker;
}

export async function askQuestion({
  userId,
  query,
  docId,
  modelName = "gpt-4o-mini",
  session,
}) {
  // 1. Retrieve top N candidates from Chroma (say 15)
  const contextChunks = await retrieveRelevantChunks({ userId, docId, query, k: 15 });

  // 2. Apply reranking using cross-encoder
  const rerankerModel = await getReranker();
  const scored = [];
  for (const chunk of contextChunks) {
    const score = await rerankerModel(`${query} </s> ${chunk.text}`);
    scored.push({ ...chunk, rerankScore: score[0].score });
  }

  // Sort and keep top 5 most relevant after reranking
  const topChunks = scored.sort((a, b) => b.rerankScore - a.rerankScore).slice(0, 5);

  // 3. Build context and citations from reranked results
  const contextText = topChunks
    .map(
      (c, idx) => `Source ${idx + 1} (p.${c.metadata.pageNumber}):\n${c.text}`
    )
    .join("\n\n");

  const citations = topChunks.map((c, idx) => ({
    source: idx + 1,
    pageNumber: c.metadata.pageNumber,
    chunkIndex: c.metadata.chunkIndex,
  }));

  // 4. System prompt and conversation context
  const systemInstruction = `
You are a compliance assistant with memory of past user interactions.
You must:
- Use previous conversation to maintain context.
- If the user asks “what was my last question”, recall it from memory.
- If the user has shared their name, address them by it.
- When answering about policies, rely strictly on the provided sources.
- If information is missing in sources, say you don’t have enough information.
`;

  const historyMessages = session.messages.map((m) => ({
    role: m.role,
    content: m.content,
  }));

  const userPrompt = `
User question:
${query}

Relevant policy document sources:
${contextText}

Return the answer first. At the end, add a "Citations" line listing relevant page numbers, e.g., "Citations: p.3, p.7".
`;

  // 5. Generate final answer
  const model = new ChatOpenAI({
    temperature: 0.2,
    modelName,
    openAIApiKey: process.env.OPENAI_API_KEY,
  });

  const messages = [
    { role: "system", content: systemInstruction.trim() },
    ...(session.userName
      ? [
        {
          role: "system",
          content: `User's name is ${session.userName}. Address them by their name when speaking.`,
        },
      ]
      : []),
    ...historyMessages,
    { role: "user", content: userPrompt.trim() },
  ];

  const response = await model.invoke(messages);

  return {
    answer: response?.content ?? "",
    citations,
  };
}
