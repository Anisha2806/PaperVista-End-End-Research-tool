import { useState, useEffect } from "react";
import { getTopics, savePaper, createTopic } from "../services/libraryService";

const SaveToLibraryModal = ({ paper, uid, onClose }) => {
  const [topics, setTopics] = useState([]);
  const [selectedTopic, setSelectedTopic] = useState("");
  const [newTopic, setNewTopic] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  
  // Local state for editable title
  const [title, setTitle] = useState(() => {
    const t = paper.title || paper.url;
    return (paper.source && !t.includes(paper.source)) ? `${t} [${paper.source}]` : t;
  });

  // Update title if paper prop changes
  useEffect(() => {
    const t = paper.title || paper.url;
    setTitle((paper.source && !t.includes(paper.source)) ? `${t} [${paper.source}]` : t);
  }, [paper]);

  // Load topics when modal opens
  useEffect(() => {
    const loadTopics = async () => {
      try {
        const res = await getTopics(uid);
        setTopics(res.data || []);
      } catch (e) {
        console.error("Error loading topics:", e);
      }
    };

    loadTopics();
  }, [uid]);

  // Save a new paper
  const handleSave = async () => {
    setError("");
    setLoading(true);

    try {
      let topicId = selectedTopic;

      // If user typed a new topic
      if (newTopic.trim() !== "") {
        try {
            const createRes = await createTopic(uid, newTopic);
            // Robust check for ID (backend returns topic_id, _id, or id)
            const resData = createRes.data;
            if (resData && (resData.topic_id || resData._id || resData.id)) {
                topicId = resData.topic_id || resData._id || resData.id;
            } else {
                // Fallback: fetch all topics
                const allTopics = await getTopics(uid);
                const found = allTopics.data.find(t => t.name === newTopic);
                if (found) topicId = found._id || found.id;
            }
        } catch (createErr) {
             console.error("Create topic error:", createErr);
             throw new Error("Failed to create topic: " + (createErr.response?.data?.detail || createErr.message));
        }
      }

      if (!topicId) {
        throw new Error("Please select a topic or create a new one.");
      }

      const urlToSave = paper.pdf || paper.url;
      await savePaper(uid, topicId, title, urlToSave, paper.source || 'Research Assistant');

      alert("Paper saved successfully!");
      onClose();
    } catch (e) {
      console.error("Save error:", e);
      const serverMsg = e.response?.data?.detail || e.response?.data?.message || (typeof e.response?.data === 'string' ? e.response?.data : '') || "";
      
      let displayMsg = serverMsg || e.message || "Could not save paper. Try again.";
      
      // Make error message friendlier for duplicates
      if (displayMsg.toLowerCase().includes("exist")) {
        // Double-check if we can offer a workaround (e.g., maybe user just wants to update it)
        displayMsg = "This paper (URL) is already saved in this topic. You cannot add exact duplicates.";
      }
      
      setError(displayMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white p-6 rounded-xl shadow-xl w-full max-w-md">
        <h2 className="text-xl font-semibold mb-4">Save Research Paper</h2>

        {/* Paper Title */}
        <label className="text-sm font-medium text-gray-700">TITLE</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full p-2 mb-4 border rounded"
        />

        {/* Paper URL */}
        <label className="text-sm font-medium text-gray-700">URL</label>
        <input
          type="text"
          value={paper.pdf || paper.url}
          readOnly
          className="w-full p-2 mb-4 border rounded bg-gray-100"
        />

        {/* Topic Select Dropdown */}
        <label className="text-sm font-medium text-gray-700">Select Topic</label>
        <select
          value={selectedTopic}
          onChange={(e) => setSelectedTopic(e.target.value)}
          className="w-full p-2 border rounded mb-4"
        >
          <option value="">Choose a topic</option>

          {topics.map((t) => (
            <option key={t._id || t.id} value={t._id || t.id}>
              {t.name}
            </option>
          ))}
        </select>

        {/* New topic input */}
        <label className="text-sm font-medium text-gray-700">
          Or Create New Topic
        </label>
        <input
          type="text"
          placeholder="Enter topic name"
          value={newTopic}
          onChange={(e) => setNewTopic(e.target.value)}
          className="w-full p-2 border rounded mb-4"
        />

        {error && <p className="text-red-500 text-sm mb-3">{error}</p>}

        <div className="flex justify-end gap-3">
          <button
            className="px-4 py-2 rounded border"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </button>

          <button
            className="px-4 py-2 bg-blue-600 text-white rounded"
            onClick={handleSave}
            disabled={loading}
          >
            {loading ? "Saving..." : "Save Paper"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default SaveToLibraryModal;
