import { pipeline } from "@xenova/transformers";

let reranker = null;

export async function rerankResults(query, candidates, topK = 5) {
    if (!reranker) {
        reranker = await pipeline("text-classification", "Xenova/ms-marco-MiniLM-L-6-v2");
    }

    const scored = [];
    for (const c of candidates) {
        const score = await reranker(`${query} </s> ${c.text}`);
        scored.push({ ...c, score: score[0].score });
    }

    // Sort by descending score and keep top K
    return scored.sort((a, b) => b.score - a.score).slice(0, topK);
}
