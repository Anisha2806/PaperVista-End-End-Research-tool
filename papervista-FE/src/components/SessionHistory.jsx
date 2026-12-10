import { useState, useEffect } from 'react';
import { Clock, Trash2, MessageSquare, Loader2 } from 'lucide-react';
import { getUserSessions, deleteSession } from '../services/api';
import { useAuth } from '../context/AuthContext';

const SessionHistory = ({ onSelectSession, currentSessionId }) => {
  const { user } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState(null);

  const uid = user?.id;

  // Fetch user sessions on mount and when user changes
  useEffect(() => {
    fetchSessions();
  }, [uid]);

  const fetchSessions = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getUserSessions(uid);
      // Handle both array and object responses
      const sessionsList = Array.isArray(data) ? data : data?.sessions || data?.data || [];
      setSessions(sessionsList);
    } catch (err) {
      setError(err.message || 'Failed to load sessions');
      console.error('Error fetching sessions:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (sessionId, e) => {
    e.stopPropagation();
    
    if (!window.confirm('Are you sure you want to delete this session?')) {
      return;
    }

    setDeletingId(sessionId);
    try {
      await deleteSession(sessionId);
      // Remove from local state
      setSessions((prev) => prev.filter((s) => {
        const id = s.session_id || s.id || s;
        return id !== sessionId;
      }));
      
      // If deleted session was current, clear it
      if (currentSessionId === sessionId && onSelectSession) {
        onSelectSession(null);
      }
    } catch (err) {
      setError(err.message || 'Failed to delete session');
      console.error('Error deleting session:', err);
    } finally {
      setDeletingId(null);
    }
  };

  const handleSessionClick = (session) => {
    const sessionId = session.session_id || session.id || session;
    if (onSelectSession) {
      onSelectSession(sessionId);
    }
  };

  return (
    <div className="bg-gray-50 rounded-lg border border-gray-200 p-4 h-full">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-md font-semibold text-gray-800 flex items-center">
          <MessageSquare className="h-5 w-5 mr-2 text-gray-500" />
          Sessions
        </h3>
        <button
          onClick={fetchSessions}
          disabled={loading}
          className="text-sm text-gray-600 hover:text-gray-800 transition-colors font-medium disabled:opacity-50"
          title="Refresh sessions"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            'Refresh'
          )}
        </button>
      </div>

      {error && (
        <div className="mb-4 p-2 bg-red-50 border border-red-200 rounded text-red-600 text-xs">
          {error}
        </div>
      )}

      {loading && sessions.length === 0 ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
          <span className="ml-2 text-sm text-gray-500">Loading sessions...</span>
        </div>
      ) : sessions.length === 0 ? (
        <p className="text-gray-500 text-sm text-center mt-8">
          No sessions found. Start a search to create a session.
        </p>
      ) : (
        <div className="space-y-2 max-h-[600px] overflow-y-auto">
          {sessions.map((session, index) => {
            const sessionId = session.session_id || session.id || session;
            const sessionTitle = session.title || session.query || `Session ${index + 1}`;
            const sessionDate = session.created_at || session.timestamp || session.date;
            const isActive = currentSessionId === sessionId;

            return (
              <div
                key={sessionId || index}
                className={`flex items-center justify-between p-3 rounded-lg border transition-all duration-200 ease-in-out shadow-sm cursor-pointer ${
                  isActive
                    ? 'bg-blue-50 border-blue-300 hover:bg-blue-100'
                    : 'bg-white border-gray-200 hover:bg-gray-100 hover:border-gray-300'
                }`}
                onClick={() => handleSessionClick(session)}
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">
                    {sessionTitle}
                  </p>
                  {sessionDate && (
                    <p className="text-xs text-gray-500 mt-1">
                      {new Date(sessionDate).toLocaleDateString()}
                    </p>
                  )}
                </div>
                <button
                  onClick={(e) => handleDelete(sessionId, e)}
                  disabled={deletingId === sessionId}
                  className="ml-2 p-1 rounded-full hover:bg-red-100 transition-colors disabled:opacity-50"
                  title="Delete session"
                >
                  {deletingId === sessionId ? (
                    <Loader2 className="h-4 w-4 animate-spin text-red-500" />
                  ) : (
                    <Trash2 className="h-4 w-4 text-red-500" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default SessionHistory;

