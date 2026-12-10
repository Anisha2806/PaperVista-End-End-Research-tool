import { useState, useEffect, useRef } from 'react';
import { Send, MessageCircle, Paperclip, X, ExternalLink, Bot, User, Plus, Bookmark, Book } from 'lucide-react';
import ChatHistoryList from '../components/ChatHistoryList';
import { searchResearch, getSession, searchArxiv, searchIEEEPublic, resolveUrlToStamp } from '../services/api';
import { useAuth } from '../context/AuthContext';
import ResearchResult from '../components/ResearchResult';
import SaveToLibraryModal from '../components/SaveToLibraryModal';

const toPdf = (src) => {
  try {
    const u = new URL(src);
    const host = u.hostname.toLowerCase();
    // Handle arXiv
    if (host.includes('arxiv.org') && u.pathname.startsWith('/abs')) {
      const id = u.pathname.replace('/abs/', '');
      if (id) {
        return `https://arxiv.org/pdf/${id}.pdf`;
      }
    }
    // Handle generic PDF links
    if (u.pathname.toLowerCase().endsWith('.pdf')) {
      return src;
    }

    // Handle IEEE Xplore
    if (host.includes('ieeexplore.ieee.org') || host.includes('ieee.org')) {
      let id = null;
      // Try to find /document/ID
      if (u.pathname.includes('/document/')) {
        const parts = u.pathname.split('/document/');
        if (parts[1]) {
          id = parts[1].split('/')[0];
        }
      } 
      // Try to find arnumber=ID
      else if (u.searchParams.has('arnumber')) {
        id = u.searchParams.get('arnumber');
      }

      if (id) {
        return `https://ieeexplore.ieee.org/stamp/stamp.jsp?tp=&arnumber=${id}`;
      }
    }
  } catch (e) { return src; }
  return src;
};

const ChatGPT = () => {
  const { user } = useAuth();
  const [chatMessages, setChatMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [retrievedLinks, setRetrievedLinks] = useState([]);
  const messagesEndRef = useRef(null);

  // Library Save State
  const [showModal, setShowModal] = useState(false);
  const [selectedPaper, setSelectedPaper] = useState(null);
  // Use logged-in user ID if available, otherwise fallback to test UID
  const uid = user?.id || "aUrAc2bO9ONE6BNbKW4TFvRadnQ2";

  const [toast, setToast] = useState(null);

  // DEBUG: Log UID to console
  useEffect(() => {
    console.log("Current UID in ChatGPT:", uid);
  }, [uid]);


  const API_BASE_URL = 'https://papervista.kgisl.in';

  const openSaveModal = (paper) => {
    let source = paper.source;
    if (!source) {
      const lowerUrl = (paper.url || '').toLowerCase();
      if (lowerUrl.includes('arxiv.org')) source = 'arXiv';
      else if (lowerUrl.includes('ieee.org') || lowerUrl.includes('ieeexplore')) source = 'IEEE';
      else source = 'Web';
    }
    
    setSelectedPaper({
      title: paper.title || paper.url,
      url: paper.url,
      source: source,
      pdf: paper.pdf || toPdf(paper.url)
    });
    setShowModal(true);
  };
  
  // Scroll to bottom of chat
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [chatMessages]);

  // Handle chat selection from history
  const handleChatSelect = async (selectedSessionId, sessionData, localQuery) => {
    if (localQuery) {
      // Legacy local history - start new search
      setSessionId(null);
      setChatMessages([]);
      setRetrievedLinks([]);
      handleSendMessage(localQuery);
    } else if (selectedSessionId) {
      // Load existing session
      setSessionId(selectedSessionId);
      loadSessionDetails(selectedSessionId);
    } else {
      // Clear/New Chat
      setSessionId(null);
      setChatMessages([]);
      setRetrievedLinks([]);
      // Clear shared sources for Manual Report Generator
      localStorage.removeItem('shared:retrievedSources');
      window.dispatchEvent(new CustomEvent('pv:sharedSourcesUpdated'));
    }
  };

  const loadSessionDetails = async (sid) => {
    setIsLoading(true);
    try {
      const data = await getSession(sid);
      const messages = data.messages || data.conversation || data.chats || [];
      
      const formattedMessages = messages.map(msg => {
        const type = msg.type || msg.role || (msg.user ? 'user' : 'ai');
        const response =
          type === 'ai'
            ? {
                title: msg.title,
                overview: msg.overview,
                answer: msg.answer,
                conclusion: msg.conclusion,
                sources: msg.sources,
                pdf_urls: msg.pdf_urls,
                raw_output: msg.raw_output,
                paper_summaries: msg.paper_summaries,
                session_id: sid
              }
            : undefined;
        return {
          type,
          content: msg.content || msg.text || msg.message || '',
          title: msg.title,
          overview: msg.overview,
          answer: msg.answer,
          conclusion: msg.conclusion,
          sources: msg.sources,
          timestamp: msg.timestamp || msg.created_at || new Date().toISOString(),
          response
        };
      });

      setChatMessages(formattedMessages);
      
      // Update retrieved links from the last AI message
      const lastAiMsg = formattedMessages.slice().reverse().find(m => m.type === 'ai');
      if (lastAiMsg && lastAiMsg.sources) {
        setRetrievedLinks(lastAiMsg.sources.map((url, idx) => ({
          id: `link-${idx}`,
          url: url,
          title: url,
          pdf: lastAiMsg.response?.pdf_urls?.[idx] || toPdf(url) || null
        })));
        try {
          const shared = lastAiMsg.sources.map((src, idx) => ({
            url: src,
            pdf: lastAiMsg.response?.pdf_urls?.[idx] || toPdf(src) || null
          }));
          localStorage.setItem('shared:retrievedSources', JSON.stringify(shared));
          // Dispatch event for other components to update immediately
          window.dispatchEvent(new CustomEvent('pv:sharedSourcesUpdated'));
          
          const raw = lastAiMsg.response?.raw_output;
          if (typeof raw === 'string') {
            const parsed = JSON.parse(raw || '{}');
            if (parsed && parsed.APA_citations) {
              localStorage.setItem('shared:apaCitations', JSON.stringify(parsed.APA_citations));
            }
          }
        } catch {}
      } else {
        setRetrievedLinks([]);
      }
    } catch (err) {
      console.error('Error loading session:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = async (queryOverride = null) => {
    const query = queryOverride || inputMessage;
    if (!query.trim() || isLoading) return;
    const q = query.trim();

    const userMessage = {
      type: 'user',
      content: query,
      timestamp: new Date().toISOString()
    };

    setChatMessages(prev => [...prev, userMessage]);
    setInputMessage('');
    setIsLoading(true);

    try {
      const augmentedQuery = `${q} (Please prioritize sources from IEEE Xplore and arXiv)`;
      const data = await searchResearch(augmentedQuery, uid, sessionId);
      console.log('RESEARCH RESPONSE (ChatGPT):', data);
      console.log('  - Sources:', data?.sources);
      console.log('  - Paper summaries:', data?.paper_summaries);
      console.log('  - PDF URLs:', data?.pdf_urls);

      const arxivPapers = await searchArxiv(q, 5);

      if (Array.isArray(arxivPapers) && arxivPapers.length > 0) {
        if (!Array.isArray(data.sources)) data.sources = [];
        if (!Array.isArray(data.pdf_urls)) data.pdf_urls = [];
        if (!Array.isArray(data.paper_summaries)) data.paper_summaries = [];
        if (!Array.isArray(data.paper_titles)) data.paper_titles = [];

        arxivPapers.forEach((p) => {
          if (!p || !p.sourceUrl) return;
          data.sources.push(p.sourceUrl);
          data.pdf_urls.push(p.pdfUrl || null);
          data.paper_summaries.push(p.description || '');
          data.paper_titles.push(p.title || null);
        });
      }

      const ieeePapers = await searchIEEEPublic(q, 5);
      if (Array.isArray(ieeePapers) && ieeePapers.length > 0) {
        if (!Array.isArray(data.sources)) data.sources = [];
        if (!Array.isArray(data.pdf_urls)) data.pdf_urls = [];
        if (!Array.isArray(data.paper_summaries)) data.paper_summaries = [];
        if (!Array.isArray(data.paper_titles)) data.paper_titles = [];
        ieeePapers.forEach((p) => {
          if (!p || !p.sourceUrl) return;
          data.sources.push(p.sourceUrl);
          data.pdf_urls.push(p.pdfUrl || null);
          data.paper_summaries.push(p.description || '');
          data.paper_titles.push(p.title || null);
        });
      }

      // Resolve IEEE DOIs to stamp PDFs for any backend-provided DOI sources
      if (Array.isArray(data.sources)) {
        const updates = await Promise.all(data.sources.map(async (src, idx) => {
          try {
            const u = new URL(src);
            if (u.hostname.toLowerCase().includes('doi.org')) {
              const full = u.href;
              if ((!data.pdf_urls || !data.pdf_urls[idx])) {
                const stamp = await resolveUrlToStamp(full);
                return { idx, stamp };
              }
            }
          } catch {}
          return { idx, stamp: null };
        }));
        updates.forEach(({ idx, stamp }) => {
          if (stamp) {
            if (!Array.isArray(data.pdf_urls)) data.pdf_urls = [];
            data.pdf_urls[idx] = stamp;
          }
        });
      }

      if (data.session_id && data.session_id !== sessionId) {
        setSessionId(data.session_id);
      }

      const aiMessage = {
        type: 'ai',
        content: data.answer || data.overview || 'Analysis completed.',
        title: data.title,
        overview: data.overview,
        answer: data.answer,
        conclusion: data.conclusion,
        sources: data.sources,
        timestamp: new Date().toISOString(),
        response: data
      };

      setChatMessages(prev => [...prev, aiMessage]);

      if (data.sources && data.sources.length > 0) {
        const links = data.sources.map((url, idx) => ({
          id: `new-link-${Date.now()}-${idx}`,
          url: url,
          title: url,
          pdf: data.pdf_urls?.[idx] || toPdf(url) || null
        }));
        setRetrievedLinks(links);
        try {
          const shared = data.sources.map((src, idx) => ({
            url: src,
            pdf: data.pdf_urls?.[idx] || toPdf(src) || null
          }));
          localStorage.setItem('shared:retrievedSources', JSON.stringify(shared));
          window.dispatchEvent(new CustomEvent('pv:sharedSourcesUpdated'));

          if (typeof data.raw_output === 'string') {
            const parsed = JSON.parse(data.raw_output || '{}');
            if (parsed && parsed.APA_citations) {
              localStorage.setItem('shared:apaCitations', JSON.stringify(parsed.APA_citations));
            }
          }
        } catch {}
      }

      const key = user?.id ? `searchHistory:${user.id}` : 'searchHistory:guest';
      try {
        const saved = localStorage.getItem(key);
        const list = saved ? JSON.parse(saved) : [];
        const normalized = Array.isArray(list) ? list : [];
        const title = generateTitle(data, q);
        const exists = normalized.some(h => (h.title || '') === title);
        const item = { title, sessionId: data.session_id || null };
        const next = exists
          ? normalized.map(h => (h.title === title ? { ...h, sessionId: h.sessionId || item.sessionId } : h))
          : [item, ...normalized].slice(0, 10);
        localStorage.setItem(key, JSON.stringify(next));
        window.dispatchEvent(new CustomEvent('pv:searchHistoryUpdated', { detail: { key } }));
      } catch {}
    } catch (err) {
      console.error('Search error:', err);
      setChatMessages(prev => [
        ...prev,
        {
          type: 'ai',
          content: 'Sorry, I encountered an error while processing your request. Please try again.',
          isError: true,
          timestamp: new Date().toISOString()
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const generateTitle = (data, query) => {
    if (data && data.title) return data.title;
    const q = (query || '').toLowerCase();
    if (q.includes('grind 75')) return 'Coding Interview Study Plan';
    const stop = ['get', 'give', 'me', 'based', 'on', 'study', 'plan', 'papers', 'research', '5', 'ten', 'list', 'about'];
    const words = q.split(/\s+/).filter((w) => !stop.includes(w));
    const cleaned = words.join(' ').trim();
    const titled = cleaned
      .split(' ')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
    return titled || 'Research Topic';
  };

  return (
    <div className="h-[calc(100vh-64px)] max-w-[1600px] mx-auto p-4 flex gap-4">
      {/* LEFT SIDEBAR - HISTORY */}
      <div className="w-64 flex-shrink-0 hidden md:flex flex-col h-full">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 h-full overflow-hidden">
          <ChatHistoryList 
            onSelectChat={handleChatSelect}
            currentSessionId={sessionId}
            onClearHistory={() => {}} // Optional: Implement clear history if needed
          />
        </div>
      </div>

      {/* CENTER - CHAT AREA */}
      <div className="flex-1 flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 h-full overflow-hidden relative">
        {/* Header */}
        <div className="p-4 border-b border-gray-200 flex items-center justify-between bg-white z-10">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-primary-600" />
            <h2 className="font-semibold text-gray-800">Research Assistant</h2>
          </div>
          {sessionId && (
            <div className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">
              Session: {sessionId.slice(0, 8)}...
            </div>
          )}
        </div>

        {/* Messages List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {chatMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400 opacity-60">
              <Bot className="h-16 w-16 mb-4" />
              <p className="text-lg font-medium">Ask me anything about research papers</p>
              <p className="text-sm">I can analyze, summarize, and find citations for you.</p>
            </div>
          ) : (
            chatMessages.map((msg, idx) => (
              <div key={idx} className={`flex gap-4 ${msg.type === 'user' ? 'flex-row-reverse' : ''}`}>
                <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
                  msg.type === 'user' ? 'bg-primary-600' : 'bg-gray-700'
                }`}>
                  {msg.type === 'user' ? <User className="h-5 w-5 text-white" /> : <Bot className="h-5 w-5 text-white" />}
                </div>
                
                <div className={`max-w-[85%] rounded-2xl p-4 ${
                  msg.type === 'user' 
                    ? 'bg-primary-50 text-gray-900 border border-primary-100 rounded-tr-none' 
                    : 'bg-white border border-gray-200 shadow-sm rounded-tl-none'
                }`}>
                  {msg.type === 'ai' ? (
                    <div className="space-y-4 text-sm leading-relaxed">
                      {msg.response ? (
                        <ResearchResult response={msg.response} />
                      ) : (
                        <>
                          {msg.title && <h3 className="text-lg font-bold text-gray-900">{msg.title}</h3>}
                          
                          {msg.overview && (
                            <div>
                              <span className="font-semibold text-gray-700 block mb-1">Overview</span>
                              <p>{msg.overview}</p>
                            </div>
                          )}
                          
                          {msg.answer && (
                            <div>
                              <span className="font-semibold text-gray-700 block mb-1">Answer</span>
                              <p className="whitespace-pre-wrap">{msg.answer}</p>
                            </div>
                          )}
                          
                          {!msg.answer && msg.content && (
                             <p className="whitespace-pre-wrap">{msg.content}</p>
                          )}

                          {msg.conclusion && (
                            <div className="bg-gray-50 p-3 rounded-lg border border-gray-100">
                              <span className="font-semibold text-gray-700 block mb-1">Conclusion</span>
                              <p>{msg.conclusion}</p>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                  )}
                </div>
              </div>
            ))
          )}
          {isLoading && (
            <div className="flex gap-4">
               <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gray-700 flex items-center justify-center">
                 <Bot className="h-5 w-5 text-white" />
               </div>
               <div className="bg-white border border-gray-200 shadow-sm rounded-2xl rounded-tl-none p-4 flex items-center gap-2">
                 <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                 <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                 <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
               </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="p-4 bg-white border-t border-gray-200">
          <div className="relative flex items-center">
            <input
              type="text"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
              placeholder="Type your research question..."
              className="w-full pl-4 pr-12 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-transparent focus:bg-white transition-all shadow-sm"
              disabled={isLoading}
            />
            <button 
              onClick={() => handleSendMessage()}
              disabled={!inputMessage.trim() || isLoading}
              className="absolute right-2 p-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:hover:bg-primary-600 transition-colors"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT SIDEBAR - LINKS */}
      <div className="w-80 flex-shrink-0 hidden xl:flex flex-col h-full">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 h-full overflow-hidden flex flex-col">
          <div className="p-4 border-b border-gray-200 bg-gray-50">
            <h3 className="font-semibold text-gray-800 flex items-center gap-2">
              <ExternalLink className="h-4 w-4" />
              Retrieved Sources
            </h3>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4">
            {retrievedLinks.length === 0 ? (
              <div className="text-center text-gray-400 mt-10">
                <Paperclip className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">Links referenced in the chat will appear here.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {retrievedLinks.map((link, idx) => (
                  <div
                    key={idx}
                    className="relative group rounded-lg border border-gray-200 hover:border-primary-300 hover:shadow-sm bg-white transition-all overflow-hidden"
                  >
                  <a
                    href={link.pdf || toPdf(link.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      try {
                        if (!sessionId) return;
                        const key = `citation:clicked:${sessionId}`;
                        const saved = localStorage.getItem(key);
                        const arr = saved ? JSON.parse(saved) : [];
                        const next = Array.isArray(arr) ? (arr.includes(idx) ? arr : [...arr, idx]) : [idx];
                        localStorage.setItem(key, JSON.stringify(next));
                      } catch {}
                    }}
                    className="block p-3"
                  >
                    <div className="flex items-start gap-2">
                      <div className="mt-1 min-w-[4px] h-4 rounded-full bg-primary-300 group-hover:bg-primary-600 transition-colors"></div>
                      <div className="overflow-hidden">
                        <p className="text-xs font-medium text-gray-500 uppercase mb-0.5">Source {idx + 1}</p>
                        <p className="text-sm text-gray-900 truncate font-medium" title={link.url}>
                          {link.url}
                        </p>
                      </div>
                    </div>
                  </a>
                  <div className="px-3 pb-3 pt-0">
                    <button
                      onClick={() => openSaveModal(link)}
                      className="text-blue-600 underline text-sm"
                    >
                      Save to Library
                    </button>
                  </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Save to Library Modal */}
      {showModal && (
        <SaveToLibraryModal
          paper={selectedPaper}
          uid={uid}
          onClose={() => setShowModal(false)}
        />
      )}
    </div>
  );
};

export default ChatGPT;
