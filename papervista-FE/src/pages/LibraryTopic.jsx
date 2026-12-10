import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { ArrowLeft, ExternalLink, Trash2, FileText, FileDown } from 'lucide-react';
import { getTopics, getPapers as apiGetPapers, deletePaper as apiDeletePaper } from '../services/libraryService';

const TEST_UID = 'aUrAc2bO9ONE6BNbKW4TFvRadnQ2';
// Keep API_BASE_URL for fallback logic until fully migrated/verified
const API_BASE_URL = 'https://papervista.kgisl.in';

const LibraryTopic = () => {
  const { topicId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [topic, setTopic] = useState(null);
  const [papers, setPapers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchTopicDetails();
    fetchPapers();
  }, [user, topicId]);

  const fetchTopicDetails = async () => {
    const uid = user?.id || TEST_UID;
    try {
      // Fetch all topics and find the current one to ensure we have the name
      // This is a fallback in case the papers endpoint doesn't return topic info
      const response = await getTopics(uid);
      // Use loose equality (==) as topicId from URL is string but API might return number
      // Also handle _id vs id
      const foundTopic = response.data.find(t => (t._id || t.id) == topicId);
      if (foundTopic) {
        setTopic(foundTopic);
      }
    } catch (error) {
      console.error('Error fetching topic details:', error);
    }
  };

  const fetchPapers = async () => {
    const uid = user?.id || TEST_UID;
    console.log(`🔍 fetching papers for topicId: ${topicId}, uid: ${uid}`);
    try {
      // Use the service function
      const response = await apiGetPapers(uid, topicId);
      console.log('🔍 API Response:', response.data);
      
      let papersData = [];
      if (Array.isArray(response.data)) {
        papersData = response.data;
      } else if (response.data && Array.isArray(response.data.papers)) {
        papersData = response.data.papers;
      }
      
      console.log('🔍 Parsed Papers:', papersData);
      setPapers(papersData);
    } catch (error) {
      console.error('Error fetching papers:', error);
      // Try fallback endpoint pattern if the first one fails
      try {
          console.log('⚠️ First attempt failed/empty. Trying fallback: /library/papers?topic_id=...');
          const fallbackUrl = `${API_BASE_URL}/library/papers?uid=${uid}&topic_id=${topicId}`;
          const res2 = await axios.get(fallbackUrl);
          console.log('🔍 Fallback Response:', res2.data);
          let p2 = [];
          if (Array.isArray(res2.data)) p2 = res2.data;
          else if (res2.data?.papers) p2 = res2.data.papers;
          if (p2.length > 0) setPapers(p2);
      } catch (e2) {
          console.error('Fallback fetch failed:', e2);
      }
    } finally {
      setLoading(false);
    }
  };

  const deletePaper = async (paperId) => {
    const uid = user?.id || TEST_UID;
    if (!window.confirm('Are you sure you want to remove this paper?')) return;
    try {
      await apiDeletePaper(uid, paperId);
      fetchPapers();
    } catch (error) {
      console.error('Error deleting paper:', error);
    }
  };

  return (
    <div className="max-w-7xl mx-auto p-6">
      <button 
        onClick={() => navigate('/library')}
        className="flex items-center text-gray-500 hover:text-gray-700 mb-6 transition-colors"
      >
        <ArrowLeft className="h-4 w-4 mr-2" />
        Back to Library
      </button>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <h1 className="text-2xl font-bold text-gray-900">
          {topic?.name || 'Topic Details'}
        </h1>
        <button
          onClick={() => navigate(`/manual-report?topic=${topicId}`)}
          className="flex items-center px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
        >
          <FileDown className="h-5 w-5 mr-2" />
          Load in Report Generator
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center items-center h-64">
           <div className="w-8 h-8 border-4 border-primary-600 border-t-transparent rounded-full animate-spin"></div>
        </div>
      ) : papers.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-gray-200 shadow-sm">
          <FileText className="h-12 w-12 mx-auto text-gray-400 mb-4" />
          <h3 className="text-lg font-medium text-gray-900">No papers saved</h3>
          <p className="text-gray-500 mt-2">Save papers from the Research Assistant to see them here.</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <ul className="divide-y divide-gray-200">
            {papers.map((paper, index) => (
              <li key={index} className="p-4 hover:bg-gray-50 transition-colors flex items-start gap-4">
                <div className="flex-shrink-0 mt-1">
                  <FileText className="h-5 w-5 text-gray-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm font-medium text-gray-900 line-clamp-2">{paper.paper_title}</h4>
                  <p className="text-xs text-gray-500 mt-1">{paper.source}</p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={paper.paper_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                    title="Open Link"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                  {/* Optional delete button - Visual only as per current API specs */}
                  <button className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default LibraryTopic;
