import { useState, useEffect } from 'react';
import { Clock, Trash2, Loader2 } from 'lucide-react';
import { deleteSession } from '../services/api';
import { useAuth } from '../context/AuthContext';

const ChatHistoryList = ({ onSelectChat, onClearHistory }) => {
  const { user } = useAuth();
  const [localHistory, setLocalHistory] = useState([]);
  const [deletingId, setDeletingId] = useState(null);

  const uid = user?.id;

  // Load local search history per user
  useEffect(() => {
    const key = uid ? `searchHistory:${uid}` : 'searchHistory:guest';
    const savedHistory = localStorage.getItem(key);
    setLocalHistory(savedHistory ? JSON.parse(savedHistory) : []);
  }, [uid]);
  
  useEffect(() => {
    const handler = () => {
      const key = uid ? `searchHistory:${uid}` : 'searchHistory:guest';
      const savedHistory = localStorage.getItem(key);
      setLocalHistory(savedHistory ? JSON.parse(savedHistory) : []);
    };
    window.addEventListener('pv:searchHistoryUpdated', handler);
    return () => window.removeEventListener('pv:searchHistoryUpdated', handler);
  }, [uid]);

  // No backend sessions section per latest requirement

  const handleLocalHistoryClick = (item) => {
    const sid = item?.sessionId || null;
    const title = typeof item === 'string' ? item : (item.title || null);
    // If session id exists, load the saved session. Otherwise, re-run the search using the title.
    if (onSelectChat) {
      if (sid && !title) {
        onSelectChat(sid, null, null);
      } else if (title) {
        onSelectChat(null, null, title);
      } else if (sid) {
        onSelectChat(sid, null, null);
      }
    }
  };
  
  // Clear local history for current user and update UI
  const clearLocalHistory = () => {
    const key = uid ? `searchHistory:${uid}` : 'searchHistory:guest';
    localStorage.removeItem(key);
    setLocalHistory([]);
    window.dispatchEvent(new CustomEvent('pv:searchHistoryUpdated', { detail: { key } }));
    if (onClearHistory) onClearHistory();
  };

  const deleteLocalHistoryItem = async (index) => {
    const key = uid ? `searchHistory:${uid}` : 'searchHistory:guest';
    setDeletingId(index);
    try {
      const current = Array.isArray(localHistory) ? localHistory : [];
      const target = current[index];
      const sessionId = typeof target === 'object' ? (target.sessionId || target.sid) : null;
      if (sessionId) {
        try {
          await deleteSession(sessionId);
        } catch (err) {
          console.error('Failed to delete backend session', err);
        }
      }
    } finally {
      const current = Array.isArray(localHistory) ? localHistory : [];
      const next = current.filter((_, i) => i !== index);
      localStorage.setItem(key, JSON.stringify(next));
      setLocalHistory(next);
      window.dispatchEvent(new CustomEvent('pv:searchHistoryUpdated', { detail: { key } }));
      setDeletingId(null);
    }
  };


  const getLocalTitle = (item) =>
    typeof item === 'string' ? item : (item.title || '');

  return (
    <div className="bg-gray-50 rounded-lg border border-gray-200 p-4 h-full flex flex-col">
      <div className="space-y-6 overflow-y-auto">
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-md font-semibold text-gray-800 flex items-center">
              <Clock className="h-5 w-5 mr-2 text-gray-500" />
              Search History
            </h3>
            {localHistory.length > 0 && (
              <button
                onClick={clearLocalHistory}
                className="text-sm text-gray-600 hover:text-gray-800 transition-colors font-medium"
              >
                Clear all
              </button>
            )}
          </div>
          {localHistory.length === 0 ? (
            <p className="text-gray-500 text-xs px-2">No searches yet.</p>
          ) : (
            <div className="space-y-2">
              {localHistory.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3 rounded-lg border bg-white hover:bg-gray-100 hover:border-gray-300 transition-colors"
                >
                  <button
                    onClick={() => handleLocalHistoryClick(item)}
                    className="flex-1 text-left text-sm text-gray-800 truncate"
                    title={getLocalTitle(item)}
                  >
                    {getLocalTitle(item)}
                  </button>
                  <button
                    onClick={() => deleteLocalHistoryItem(idx)}
                    disabled={deletingId === idx}
                    className="ml-2 p-1 rounded-full hover:bg-red-100 transition-colors"
                    title="Delete search"
                  >
                    {deletingId === idx ? (
                      <Loader2 className="h-4 w-4 animate-spin text-red-500" />
                    ) : (
                      <Trash2 className="h-4 w-4 text-red-500" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Chat Sessions section removed per requirement */}
      </div>
    </div>
  );
};

export default ChatHistoryList;

