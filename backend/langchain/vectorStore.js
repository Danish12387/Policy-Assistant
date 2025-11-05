import { OpenAIEmbeddings } from "@langchain/openai";
import { ChromaClient } from "chromadb";
import PolicyChunk from "../models/PolicyChunk.js";

// Initialize Chroma client once
const client = new ChromaClient({ path: "http://localhost:8000" });

// Initialize the embedding function once globally (better performance)
const embeddings = new OpenAIEmbeddings({ model: "text-embedding-3-large" });

// Helper: Embed a batch of texts
async function embedBatch(texts) {
  if (!texts?.length) throw new Error("No texts provided for embedding.");
  return await embeddings.embedDocuments(texts);
}

// Get or create Chroma collection
async function getOrCreateCollection(userId) {
  const collectionName = `user_${userId}_policies`;

  try {
    const collection = await client.getCollection({ name: collectionName });
    return collection;
  } catch {
    // Create new collection without forcing an embeddingFunction config
    return await client.createCollection({
      name: collectionName
    });
  }
}

// Store chunks and embeddings
export async function storeChunksWithEmbeddings({ userId, docId, chunks }) {
  if (!chunks?.length) throw new Error("No chunks provided.");

  const collection = await getOrCreateCollection(userId);

  // Extract and clean text
  const texts = chunks.map(c => c.text?.trim()).filter(Boolean);
  if (!texts.length) throw new Error("Chunks have no valid text content.");

  // Generate embeddings
  const vectors = await embedBatch(texts);

  // Create stable unique IDs
  const ids = chunks.map((_, i) => `${docId}_${i}`);

  try {
    // Insert into Chroma
    await collection.add({
      ids,
      embeddings: vectors,
      metadatas: chunks.map((c, i) => ({
        userId: String(userId),
        docId: String(docId),
        pageNumber: Number(c.pageNumber ?? 0),
        chunkIndex: Number(c.chunkIndex ?? i)
      })),
      documents: texts
    });
  } catch (err) {
    console.error("Chroma insertion failed:", err);
    throw new Error("Vector DB insertion error");
  }

  // Store metadata reference in MongoDB (no embeddings)
  const mongoDocs = chunks.map((c, i) => ({
    userId,
    docId,
    pageNumber: c.pageNumber ?? 0,
    chunkIndex: c.chunkIndex ?? i,
    text: c.text,
    vectorId: ids[i]
  }));

  await PolicyChunk.insertMany(mongoDocs);
  return mongoDocs.length;
}

// Retrieve relevant chunks
export async function retrieveRelevantChunks({ userId, docId, query, k = 4 }) {
  if (!query?.trim()) throw new Error("Query cannot be empty.");

  const queryVector = await embeddings.embedQuery(query);
  const collectionName = `user_${userId}_policies`;

  const collection = await client.getCollection({ name: collectionName });
  const where = docId ? { docId: String(docId) } : {};

  const results = await collection.query({
    queryEmbeddings: [queryVector],
    where,
    nResults: k
  });

  const docs = results.documents?.[0] || [];
  const metas = results.metadatas?.[0] || [];

  return docs.map((text, i) => ({
    text,
    metadata: metas[i],
    score: 1 - (results.distances?.[0]?.[i] ?? 0) // higher = more similar
  }));
}
