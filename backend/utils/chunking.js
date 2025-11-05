import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";

/**
 * Splits document pages more intelligently by headings and paragraphs.
 */
export async function chunkPagesToDocs(pages, options = {}) {
  const {
    maxChunkSize = 1200,
    minChunkSize = 400,
    overlap = 100,
  } = options;

  const allChunks = [];

  for (const page of pages) {
    const text = page.pageContent || page.text || "";
    const pageNumber = page.metadata?.pageNumber ?? page.pageNumber ?? null;

    // Step 1: Split by headings and major breaks
    // Headings are often uppercase lines, numbered sections, or lines ending with colons.
    const sections = text.split(
      /(?=^([A-Z][A-Z\s\d\.\-:]{3,}|Section\s+\d+|Article\s+\d+|[A-Z][a-z]+:))/gm
    );

    for (const section of sections) {
      // Step 2: Split within sections by paragraph or double newlines
      const paragraphs = section
        .split(/\n\s*\n+/)
        .map(p => p.trim())
        .filter(Boolean);

      // Step 3: Combine small paragraphs into larger chunks
      let temp = "";
      let chunkIndex = 0;

      for (const para of paragraphs) {
        if ((temp + para).length < maxChunkSize) {
          temp += (temp ? "\n\n" : "") + para;
        } else {
          if (temp.length < minChunkSize && para.length < maxChunkSize / 2) {
            temp += "\n\n" + para;
          } else {
            allChunks.push({ text: temp, pageNumber, chunkIndex: chunkIndex++ });
            temp = para;
          }
        }
      }

      if (temp.trim()) {
        allChunks.push({ text: temp, pageNumber, chunkIndex: chunkIndex++ });
      }
    }
  }

  // Step 4: Optional: minor overlapping (preserve continuity)
  const overlappedChunks = [];
  for (let i = 0; i < allChunks.length; i++) {
    const chunk = allChunks[i];
    if (i > 0) {
      const prev = allChunks[i - 1];
      const overlapText = prev.text.slice(-overlap);
      chunk.text = overlapText + "\n\n" + chunk.text;
    }
    overlappedChunks.push(chunk);
  }

  return overlappedChunks;
}
