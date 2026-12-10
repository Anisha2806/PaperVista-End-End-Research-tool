import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Plus, Trash2, BookOpen, Calendar } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getTopics, createTopic as apiCreateTopic, deleteTopic as apiDeleteTopic } from '../services/libraryService';

const TEST_UID = 'aUrAc2bO9ONE6BNbKW4TFvRadnQ2';

const ResearchLibrary = () => {
  const { user } = useAuth();
  const [topics, setTopics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [newTopicName, setNewTopicName] = useState('');

  useEffect(() => {
    fetchTopics();
  }, [user]);

  const fetchTopics = async () => {
    const uid = user?.id || TEST_UID;
    try {
      const response = await getTopics(uid);
      setTopics(response.data);
    } catch (error) {
      console.error('Error fetching topics:', error);
    } finally {
      setLoading(false);
    }
  };

  const createTopic = async () => {
    const uid = user?.id || TEST_UID;
    if (!newTopicName.trim()) return;
    try {
      await apiCreateTopic(uid, newTopicName);
      setNewTopicName('');
      setShowModal(false);
      fetchTopics();
    } catch (error) {
      console.error('Error creating topic:', error);
    }
  };

  const deleteTopic = async (topicId) => {
    const uid = user?.id || TEST_UID;
    if (!window.confirm('Are you sure you want to delete this topic?')) return;
    try {
      await apiDeleteTopic(uid, topicId);
      fetchTopics();
    } catch (error) {
      console.error('Error deleting topic:', error);
    }
  };

  return (
    <div className="max-w-7xl mx-auto p-6">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Research Library</h1>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
        >
          <Plus className="h-5 w-5 mr-2" />
          New Topic
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center items-center h-64">
           <div className="w-8 h-8 border-4 border-primary-600 border-t-transparent rounded-full animate-spin"></div>
        </div>
      ) : topics.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-gray-200 shadow-sm">
          <BookOpen className="h-12 w-12 mx-auto text-gray-400 mb-4" />
          <h3 className="text-lg font-medium text-gray-900">No topics yet</h3>
          <p className="text-gray-500 mt-2">Create a topic to start saving research papers.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {topics.map((topic) => (
            <div key={topic._id || topic.id} className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow p-6">
              <div className="flex justify-between items-start mb-4">
                <h3 className="text-lg font-semibold text-gray-900 line-clamp-2">{topic.name}</h3>
                <button
                  onClick={() => deleteTopic(topic._id || topic.id)}
                  className="text-gray-400 hover:text-red-600 transition-colors"
                >
                  <Trash2 className="h-5 w-5" />
                </button>
              </div>
              <div className="flex items-center text-sm text-gray-500 mb-6">
                <Calendar className="h-4 w-4 mr-2" />
                {new Date(topic.created_at).toLocaleDateString()}
              </div>
              <Link
                to={`/library/${topic._id || topic.id}`}
                className="block w-full text-center py-2 px-4 bg-gray-50 text-primary-600 font-medium rounded-lg hover:bg-primary-50 hover:text-primary-700 transition-colors border border-gray-200 hover:border-primary-200"
              >
                View Papers
              </Link>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Create New Topic</h2>
            <input
              type="text"
              value={newTopicName}
              onChange={(e) => setNewTopicName(e.target.value)}
              placeholder="Enter topic name..."
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent mb-6"
              autoFocus
            />
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={createTopic}
                disabled={!newTopicName.trim()}
                className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ResearchLibrary;
