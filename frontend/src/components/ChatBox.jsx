import { useState } from "react";
import { askChat } from "../utils/api";

export default function ChatBox({ userId, docId }) {
  const [query, setQuery] = useState("");
  const [answer, setAnswer] = useState("");
  const [citations, setCitations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [queryTime, setQueryTime] = useState(null); // new state for timing

  const ask = async () => {
    if (!query.trim()) return;
    setLoading(true);
    setAnswer("");
    setCitations([]);
    setQueryTime(null);

    const start = performance.now(); // start timer
    try {
      const res = await askChat({ userId, query, docId });
      const end = performance.now(); // end timer
      setQueryTime((end - start).toFixed(2)); // duration in ms

      setAnswer(res.answer);
      setCitations(res.citations || []);
    } catch (e) {
      setAnswer(`Error: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white p-4 rounded shadow">
      <h2 className="text-lg font-semibold mb-3">Chat about the Policy</h2>

      <div className="flex gap-2">
        <input
          className="flex-1 border rounded px-3 py-2"
          placeholder="Ask a question about the document..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          className="px-4 py-2 bg-green-600 text-white rounded disabled:opacity-50"
          onClick={ask}
          disabled={loading || !query.trim()}
        >
          {loading ? "Asking..." : "Ask"}
        </button>
      </div>

      {answer && (
        <div className="mt-4 space-y-2">
          <p className="whitespace-pre-wrap">{answer}</p>

          {queryTime && (
            <p className="text-sm text-gray-500">
              ⏱ Query Time: {queryTime} ms
            </p>
          )}

          {citations.length > 0 && (
            <div className="mt-2 text-sm text-gray-600">
              <strong>Sources:</strong>
              <ul className="list-disc ml-4">
                {citations.map((c, i) => (
                  <li key={i}>
                    Source {c.source} — Page {c.pageNumber}, Chunk {c.chunkIndex}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
