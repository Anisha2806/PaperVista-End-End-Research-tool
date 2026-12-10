import { useEffect, useRef, useState } from 'react';
import { 
  FileText, Upload, X, ZoomIn, ZoomOut, Maximize2, Minimize2, 
  Bold, Italic, Underline, Strikethrough, 
  AlignLeft, AlignCenter, AlignRight, AlignJustify, 
  List, ListOrdered, 
  Image as ImageIcon, Type, Download, 
  ChevronLeft, ChevronRight, ExternalLink, 
  Undo, Redo, Palette, Highlighter, Link as LinkIcon, Minus, 
  Heading1, Heading2, Quote, Code, Eraser,
  AlertTriangle, BookOpen, PenTool
} from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import axios from 'axios';
import { 
  checkGrammar, 
  checkPlagiarism, 
  rectifyGrammar, 
  checkGrammarFile, 
  autoCite,
  resolveUrlToStamp
} from '../services/api';

const API_BASE_URL = 'https://papervista.kgisl.in'

const ManualReportGenerator = () => {
  const location = useLocation();
  const { user } = useAuth();
  const [uploadedFile, setUploadedFile] = useState(null);
  const [filePreview, setFilePreview] = useState(null);
  const [selectedPdfUrl, setSelectedPdfUrl] = useState(null);
  const [retrievedLinks, setRetrievedLinks] = useState([]);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [isFullscreen, setIsFullscreen] = useState(false);
  
  // Editor States
  const [fontSize, setFontSize] = useState(16);
  const [fontName, setFontName] = useState('Arial');
  const [selectedImg, setSelectedImg] = useState(null);
  const [analysis, setAnalysis] = useState({ grammarIssues: 0, similarity: 0, citations: [] });
  
  const [saveStatus, setSaveStatus] = useState('Saved');
  const saveTimeoutRef = useRef(null);
  
  const fileInputRef = useRef(null);
  const editorRef = useRef(null);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const topicId = params.get('topic');
    const uid = user?.id || "aUrAc2bO9ONE6BNbKW4TFvRadnQ2";
    
    if (topicId && uid) {
       axios.get(`${API_BASE_URL}/library/topics/${topicId}/papers?uid=${uid}`)
         .then(async (response) => {
           let papers = [];
           if (Array.isArray(response.data)) {
             papers = response.data;
           } else if (response.data && Array.isArray(response.data.papers)) {
             papers = response.data.papers;
           }
           
          if (papers.length > 0) {
            const initial = papers.map(p => ({
              url: p.paper_url,
              pdf: toPdf(p.paper_url),
              title: p.paper_title,
              source: p.source
            }));
            const filled = await Promise.all(initial.map(async (it) => {
              if (!it.pdf) {
                try {
                  const u = new URL(it.url);
                  if (u.hostname.toLowerCase().includes('doi.org')) {
                    const stamp = await resolveUrlToStamp(u.href);
                    if (stamp) return { ...it, pdf: stamp };
                  }
                  if ((u.hostname.toLowerCase().includes('ieeexplore.ieee.org') || u.hostname.toLowerCase().includes('ieee.org')) && !it.pdf) {
                    const direct = toPdf(it.url);
                    if (direct) {
                      return { ...it, pdf: direct };
                    } else {
                      const stamp = await resolveUrlToStamp(u.href);
                      if (stamp) return { ...it, pdf: stamp };
                    }
                  }
                } catch {}
              }
              return it;
            }));
            setRetrievedLinks(filled);
          }
         })
         .catch(err => console.error('Error fetching topic papers:', err));
    }
  }, [location.search, user]);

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
        // Return direct stamp URL
        return `https://ieeexplore.ieee.org/stamp/stamp.jsp?tp=&arnumber=${id}`;
      }
    }
    } catch (e) { const _E = e }
    return null;
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadedFile(file);

    if (file.type === 'application/pdf') {
      const reader = new FileReader();
      reader.onload = (evt) => setFilePreview(evt.target.result);
      reader.readAsDataURL(file);
    } else {
      alert('Please upload a PDF file.');
    }
  };

  const removeFile = () => {
    setUploadedFile(null);
    setFilePreview(null);
    setSelectedPdfUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleZoomIn = () => setZoomLevel((z) => Math.min(z + 10, 200));
  const handleZoomOut = () => setZoomLevel((z) => Math.max(z - 10, 50));
  const toggleFullscreen = () => setIsFullscreen((f) => !f);

  // --- Editor Functions ---

  const exec = (command, value = null) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(command, false, value);
    checkActiveStyles();
  };

  const checkActiveStyles = () => {
    // Optional: Could implement active state checking here
  };

  const handleFontChange = (e) => {
    const font = e.target.value;
    setFontName(font);
    exec('fontName', font);
  };

  const handleFontSizeChange = (e) => {
    const size = Number(e.target.value);
    setFontSize(size);
    // Use a temporary marker to set pixel size
    exec('fontSize', '7'); // Insert largest standard size
    const fonts = editorRef.current.querySelectorAll('font[size="7"]');
    fonts.forEach((el) => { 
      el.removeAttribute('size'); 
      el.style.fontSize = `${size}px`; 
    });
  };

  const insertImage = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (evt) => {
        exec('insertImage', evt.target.result);
      };
      reader.readAsDataURL(file);
    };
    input.click();
  };

  const insertLink = () => {
    const url = prompt('Enter URL:');
    if (url) exec('createLink', url);
  };

  const handleEditorClick = (e) => {
    if (e.target.tagName === 'IMG') {
      setSelectedImg(e.target);
    } else {
      setSelectedImg(null);
    }
    checkActiveStyles();
  };

  const updateImageSize = (e) => {
    if (selectedImg) {
      selectedImg.style.width = `${e.target.value}%`;
    }
  };

const downloadAsMarkdown = () => {
  const html = editorRef.current ? editorRef.current.innerHTML : '';

  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `manual_report_${new Date().toISOString().split('T')[0]}.html`;

  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  URL.revokeObjectURL(url);
};

  const handleAnalyzeGrammar = async () => {
    const text = editorRef.current ? editorRef.current.innerText.trim() : '';
    if (!text && !uploadedFile) return;
    try {
      const res = uploadedFile ? await checkGrammarFile(uploadedFile) : await checkGrammar(text);
      const grammarIssues = Array.isArray(res.issues) ? res.issues.length : 0;
      setAnalysis((prev) => ({ ...prev, grammarIssues }));
    } catch (error) {
      console.error('Grammar analysis failed:', error);
      alert('Grammar analysis failed');
    }
  };

  const handleAnalyzePlagiarism = async () => {
    const text = editorRef.current ? editorRef.current.innerText.trim() : '';
    if (!text && !uploadedFile) return;
    try {
      const file = uploadedFile || new File([text], 'document.txt', { type: 'text/plain' });
      const res = await checkPlagiarism(file);
      const similarity = typeof res.score === 'number' ? res.score : 0;
      setAnalysis((prev) => ({ ...prev, similarity }));
    } catch (error) {
      console.error('Plagiarism analysis failed:', error);
      alert('Plagiarism analysis failed');
    }
  };

  const handleAutoCite = async () => {
    const text = editorRef.current ? editorRef.current.innerText.trim() : '';
    if (!text) {
      alert('Please enter some text to generate citations.');
      return;
    }
    try {
      const citations = await autoCite(text);
      if (!citations || citations.length === 0) {
        alert('No citations found for the given text.');
        return;
      }
      const citationText = '\n\nReferences:\n' + citations.map((c) => `${c.citation} - ${c.source}`).join('\n');
      if (editorRef.current) {
        editorRef.current.innerText += citationText;
        if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
        localStorage.setItem('manualReportContent', editorRef.current.innerHTML);
        setSaveStatus('Saved');
      }
      setAnalysis((prev) => ({ ...prev, citations }));
      alert(`Added ${citations.length} citations.`);
    } catch (error) {
      console.error('Auto-citation failed:', error);
      alert('Auto-citation failed. Please try again.');
    }
  };

  const handleFixAll = async () => {
    const text = editorRef.current ? editorRef.current.innerText.trim() : '';
    if (!text) return;
    try {
      const grammarRes = await rectifyGrammar(text);
      let newText = grammarRes.corrected_text || text;
      const citations = await autoCite(newText);
      if (citations && citations.length > 0) {
        const citationText = '\n\nReferences:\n' + citations.map((c) => `${c.citation} - ${c.source}`).join('\n');
        newText += citationText;
      }
      if (editorRef.current) {
        editorRef.current.innerText = newText;
        if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
        localStorage.setItem('manualReportContent', editorRef.current.innerHTML);
        setSaveStatus('Saved');
      }
      setAnalysis((prev) => ({
        ...prev,
        grammarIssues: 0,
        citations: citations || [],
      }));
      alert(`Fixed grammar and added ${citations ? citations.length : 0} citations.`);
    } catch (error) {
      console.error('Failed to fix text:', error);
      alert('Failed to fix text');
    }
  };

  // Load saved content
  useEffect(() => {
    const savedContent = localStorage.getItem('manualReportContent');
    if (savedContent && editorRef.current) {
      editorRef.current.innerHTML = savedContent;
    }
  }, []);

  const handleEditorInput = () => {
    setSaveStatus('Saving...');
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => {
      if (editorRef.current) {
        localStorage.setItem('manualReportContent', editorRef.current.innerHTML);
        setSaveStatus('Saved');
      }
    }, 1000);
  };

  useEffect(() => {
    const loadSources = async () => {
      try {
        const saved = localStorage.getItem('shared:retrievedSources');
        const arr = saved ? JSON.parse(saved) : [];
        const list = Array.isArray(arr) ? arr : [];
        const normalized = await Promise.all(list.map(async (it) => {
          const src = it?.url || '';
          let pdf = it?.pdf || toPdf(src);
          if (!pdf) {
            try {
              const u = new URL(src);
              if (u.hostname.toLowerCase().includes('doi.org')) {
                const stamp = await resolveUrlToStamp(u.href);
                pdf = stamp || pdf;
              } else if (u.hostname.toLowerCase().includes('ieeexplore.ieee.org') || u.hostname.toLowerCase().includes('ieee.org')) {
                const direct = toPdf(src);
                if (!direct) {
                  const stamp = await resolveUrlToStamp(u.href);
                  pdf = stamp || pdf;
                } else {
                  pdf = direct;
                }
              }
            } catch {}
          }
          return { url: src, pdf };
        })).filter((it) => !!it.url);
        setRetrievedLinks(normalized);
      } catch (e) { const _E = e }
    };

    loadSources();
    window.addEventListener('pv:sharedSourcesUpdated', loadSources);
    window.addEventListener('storage', loadSources);

    return () => {
      window.removeEventListener('pv:sharedSourcesUpdated', loadSources);
      window.removeEventListener('storage', loadSources);
    };
  }, []);

  // Toolbar Button Helper
  const Btn = ({ cmd, arg, icon, title, active }) => {
    const IconComponent = icon;
    const handleClick = () => exec(cmd, arg);
    return (
      <button 
        onClick={handleClick} 
        className={`p-1.5 rounded transition-colors ${active ? 'bg-primary-100 text-primary-700' : 'hover:bg-gray-100 text-gray-600'}`}
        title={title}
      >
        {IconComponent && <IconComponent className="h-4 w-4" />}
      </button>
    );
  };

  return (
    <div className="flex flex-col h-[calc(100vh-100px)] max-w-[1920px] mx-auto">
      {/* Header */}
      <div className="flex-none mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Manual Report Generator</h1>
          <p className="text-sm text-gray-500">Analyze sources and write your report side-by-side</p>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:flex-row gap-4 overflow-hidden min-h-0">
        
        {/* Left Panel: Sources (Collapsible on mobile) */}
        {!isFullscreen && (
          <div className="w-full lg:w-64 flex-none flex flex-col bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden h-48 lg:h-full">
            <div className="p-3 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
              <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Sources</h3>
              <span className="text-xs bg-gray-200 px-1.5 py-0.5 rounded-full text-gray-600">{retrievedLinks.length}</span>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-2">
              {retrievedLinks.length === 0 ? (
                <div className="text-center p-4">
                  <p className="text-xs text-gray-400">No links available</p>
                </div>
              ) : (
                retrievedLinks.map((item, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      const pdf = item.pdf || toPdf(item.url);
                      const next = pdf || item.url;
                      setSelectedPdfUrl(next);
                      setUploadedFile(null);
                      setFilePreview(null);
                    }}
                    className={`w-full text-left p-2.5 rounded-lg border transition-all group relative ${
                      (selectedPdfUrl === item.url || selectedPdfUrl === item.pdf)
                        ? 'bg-primary-50 border-primary-200 shadow-sm' 
                        : 'bg-white border-gray-100 hover:border-primary-200 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <div className={`mt-1 w-1.5 h-1.5 rounded-full flex-none ${
                         (selectedPdfUrl === item.url || selectedPdfUrl === item.pdf) ? 'bg-primary-500' : 'bg-gray-300 group-hover:bg-primary-300'
                      }`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-0.5">
                          <p className="text-[10px] font-bold text-gray-400 uppercase">Source {idx + 1}</p>
                          {/* Source Type Badge */}
                          {(() => {
                            const u = item.url.toLowerCase();
                            if (u.includes('arxiv')) return <span className="text-[8px] px-1 rounded bg-red-100 text-red-700 font-bold">ArXiv</span>;
                            if (u.includes('ieee')) return <span className="text-[8px] px-1 rounded bg-blue-100 text-blue-700 font-bold">IEEE</span>;
                            if (u.endsWith('.pdf')) return <span className="text-[8px] px-1 rounded bg-gray-100 text-gray-700 font-bold">PDF</span>;
                            return <span className="text-[8px] px-1 rounded bg-gray-50 text-gray-500">WEB</span>;
                          })()}
                        </div>
                        <p className={`text-xs font-medium truncate ${
                           (selectedPdfUrl === item.url || selectedPdfUrl === item.pdf) ? 'text-primary-900' : 'text-gray-700'
                        }`}>
                          {new URL(item.url).hostname.replace('www.', '')}
                        </p>
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* Middle Panel: PDF Viewer */}
        <div className={`flex-1 flex flex-col bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden h-[500px] lg:h-full ${isFullscreen ? 'fixed inset-4 z-50' : 'relative'}`}>
          <div className="p-2 border-b border-gray-100 flex items-center justify-between bg-white z-10">
            <div className="flex items-center space-x-2">
              <h3 className="text-sm font-semibold text-gray-800 px-2">Document Viewer</h3>
            </div>
            <div className="flex items-center bg-gray-100 rounded-lg p-1">
              {(uploadedFile || selectedPdfUrl) && (
                <>
                  <button onClick={handleZoomOut} className="p-1.5 hover:bg-white rounded shadow-sm text-gray-600 transition-all"><ZoomOut className="h-4 w-4" /></button>
                  <span className="text-xs font-medium w-12 text-center text-gray-600">{zoomLevel}%</span>
                  <button onClick={handleZoomIn} className="p-1.5 hover:bg-white rounded shadow-sm text-gray-600 transition-all"><ZoomIn className="h-4 w-4" /></button>
                  <div className="w-px h-4 bg-gray-300 mx-1"></div>
                  {/* External Link for non-embeddable sites */}
                  <a 
                    href={selectedPdfUrl || (uploadedFile ? '#' : '')} 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    className={`p-1.5 hover:bg-white rounded shadow-sm text-gray-600 transition-all ${uploadedFile ? 'pointer-events-none opacity-50' : ''}`}
                    title="Open in new tab"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                  <button onClick={toggleFullscreen} className="p-1.5 hover:bg-white rounded shadow-sm text-gray-600 transition-all">
                    {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                  </button>
                  <button onClick={removeFile} className="p-1.5 hover:bg-red-50 hover:text-red-600 rounded shadow-sm text-gray-500 transition-all ml-1"><X className="h-4 w-4" /></button>
                </>
              )}
            </div>
          </div>

          <div className="flex-1 bg-gray-100 relative overflow-auto flex items-center justify-center">
            {!uploadedFile && !selectedPdfUrl ? (
              <div className="text-center p-8 max-w-sm">
                <div className="bg-white p-4 rounded-full shadow-sm inline-block mb-4">
                  <FileText className="h-10 w-10 text-primary-400" />
                </div>
                <h4 className="text-lg font-medium text-gray-900 mb-2">No Document Selected</h4>
                <p className="text-sm text-gray-500 mb-6">Select a source from the sidebar or upload a PDF to begin reading.</p>
                <label className="btn-primary inline-flex items-center space-x-2 cursor-pointer shadow-md hover:shadow-lg transition-all transform hover:-translate-y-0.5">
                  <Upload className="h-4 w-4" />
                  <span>Upload PDF</span>
                  <input ref={fileInputRef} type="file" accept=".pdf" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>
            ) : (
              <div className="h-full w-full overflow-auto flex justify-center p-4">
                 {(filePreview || selectedPdfUrl) && (
                    (() => {
                      const url = selectedPdfUrl || '';
                      const isEmbeddable = filePreview || 
                                           url.toLowerCase().endsWith('.pdf') || 
                                           url.includes('arxiv.org/pdf') || 
                                           url.includes('ieeexplore.ieee.org/stamp') ||
                                           url.includes('ieee.org') ||
                                           url.includes('corsproxy.io');
                      
                      if (isEmbeddable) {
                        let src = selectedPdfUrl || filePreview;
                        
                        // For IEEE: allow embedding when using stamp PDF; otherwise show external message
                        if (src && (src.includes('ieeexplore.ieee.org') || src.includes('ieee.org'))) {
                          const isStampPdf = src.includes('/stamp/') || src.toLowerCase().endsWith('.pdf');
                          if (!isStampPdf) {
                            return (
                              <div className="flex flex-col items-center justify-center h-full bg-white p-8 text-center shadow-xl" style={{ width: `${zoomLevel}%`, minWidth: '400px' }}>
                                <div className="bg-orange-50 p-4 rounded-full mb-4">
                                  <ExternalLink className="h-12 w-12 text-orange-500" />
                                </div>
                                <h3 className="text-xl font-bold text-gray-900 mb-2">Authentication Required</h3>
                                <p className="text-gray-600 mb-6 max-w-md">
                                  This IEEE page cannot be embedded. Open in a new tab to view.
                                </p>
                                <a 
                                  href={src} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  className="px-6 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors shadow-sm flex items-center gap-2"
                                >
                                  Open Paper in New Tab <ExternalLink className="h-4 w-4" />
                                </a>
                              </div>
                            );
                          }
                        }

                        return (
                          <iframe
                            src={src}
                            className="bg-white shadow-xl transition-all"
                            style={{ width: `${zoomLevel}%`, minWidth: '400px', height: '100%' }}
                            title="PDF Viewer"
                          />
                        );
                      } else {
                        return (
                          <div className="flex flex-col items-center justify-center h-full p-8 text-center max-w-md mx-auto">
                            <div className="bg-gray-100 p-4 rounded-full mb-4">
                              <ExternalLink className="h-8 w-8 text-gray-400" />
                            </div>
                            <h3 className="text-lg font-medium text-gray-900 mb-2">External Content</h3>
                            <p className="text-sm text-gray-500 mb-6">
                               This source ({(() => { try { return new URL(url).hostname; } catch { return 'web source'; } })()}) cannot be embedded directly due to browser security restrictions.
                             </p>
                            <a 
                              href={url} 
                              target="_blank" 
                              rel="noopener noreferrer" 
                              className="px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-lg hover:bg-primary-700 transition-colors shadow-sm flex items-center gap-2"
                            >
                              Open in New Tab <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        );
                      }
                    })()
                 )}
              </div>
            )}
          </div>
        </div>

        {/* Right Panel: Editor */}
        {!isFullscreen && (
          <div className="w-full lg:w-[450px] xl:w-[500px] flex-none flex flex-col gap-4 h-[600px] lg:h-full">
            {/* Editor Card */}
            <div className="flex-1 flex flex-col bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden relative">
              <div className="p-2 border-b border-gray-100 flex items-center justify-between bg-white">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-gray-800">Report Editor</h3>
                  <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded uppercase tracking-wider transition-colors ${
                    saveStatus === 'Saved' ? 'bg-green-50 text-green-700' : 'bg-yellow-50 text-yellow-700'
                  }`}>
                    {saveStatus === 'Saved' ? 'Auto-Save On' : 'Saving...'}
                  </span>
                </div>
                <button onClick={downloadAsMarkdown} className="text-gray-500 hover:text-primary-600 transition-colors" title="Download Markdown">
                  <Download className="h-4 w-4" />
                </button>
              </div>

              {/* Enhanced Ribbon Toolbar */}
              <div className="bg-gray-50 border-b border-gray-200 flex flex-col">
                {/* Row 1: Primary Formatting */}
                <div className="px-2 py-1.5 flex flex-wrap gap-1 items-center border-b border-gray-200/50">
                   <div className="flex items-center bg-white rounded border border-gray-200 shadow-sm px-1 mr-1">
                      <select 
                        value={fontName} 
                        onChange={handleFontChange} 
                        className="text-xs border-none py-1 pl-1 pr-6 focus:ring-0 text-gray-700 w-24"
                      >
                        <option value="Arial">Arial</option>
                        <option value="Times New Roman">Times</option>
                        <option value="Courier New">Courier</option>
                        <option value="Georgia">Georgia</option>
                        <option value="Verdana">Verdana</option>
                      </select>
                   </div>
                   <div className="flex items-center bg-white rounded border border-gray-200 shadow-sm px-1 mr-2">
                      <select 
                        value={fontSize} 
                        onChange={handleFontSizeChange} 
                        className="text-xs border-none py-1 pl-1 pr-6 focus:ring-0 text-gray-700 w-16"
                      >
                        {[10, 11, 12, 14, 16, 18, 20, 24, 30, 36, 48, 60, 72].map(s => <option key={s} value={s}>{s}px</option>)}
                      </select>
                   </div>
                   <div className="w-px h-4 bg-gray-300 mx-1"></div>
                   <Btn cmd="bold" icon={Bold} title="Bold" />
                   <Btn cmd="italic" icon={Italic} title="Italic" />
                   <Btn cmd="underline" icon={Underline} title="Underline" />
                   <Btn cmd="strikeThrough" icon={Strikethrough} title="Strikethrough" />
                   <div className="w-px h-4 bg-gray-300 mx-1"></div>
                   
                   {/* Color Pickers */}
                   <div className="flex items-center gap-1 mx-1 relative group">
                      <div className="p-1 hover:bg-gray-200 rounded cursor-pointer relative">
                         <Palette className="h-4 w-4 text-gray-600" />
                         <input type="color" className="absolute inset-0 opacity-0 cursor-pointer" title="Text Color" onChange={(e) => exec('foreColor', e.target.value)} />
                      </div>
                   </div>
                   <div className="flex items-center gap-1 mx-1 relative group">
                      <div className="p-1 hover:bg-gray-200 rounded cursor-pointer relative">
                         <Highlighter className="h-4 w-4 text-gray-600" />
                         <input type="color" className="absolute inset-0 opacity-0 cursor-pointer" title="Background Color" onChange={(e) => exec('hiliteColor', e.target.value)} />
                      </div>
                   </div>
                </div>

                {/* Row 2: Paragraph & Insert */}
                <div className="px-2 py-1.5 flex flex-wrap gap-1 items-center">
                   <Btn cmd="justifyLeft" icon={AlignLeft} title="Align Left" />
                   <Btn cmd="justifyCenter" icon={AlignCenter} title="Align Center" />
                   <Btn cmd="justifyRight" icon={AlignRight} title="Align Right" />
                   <Btn cmd="justifyFull" icon={AlignJustify} title="Justify" />
                   <div className="w-px h-4 bg-gray-300 mx-1"></div>
                   <Btn cmd="insertUnorderedList" icon={List} title="Bullet List" />
                   <Btn cmd="insertOrderedList" icon={ListOrdered} title="Numbered List" />
                   <div className="w-px h-4 bg-gray-300 mx-1"></div>
                   <Btn cmd="formatBlock" arg="H1" icon={Heading1} title="Heading 1" />
                   <Btn cmd="formatBlock" arg="H2" icon={Heading2} title="Heading 2" />
                   <Btn cmd="formatBlock" arg="BLOCKQUOTE" icon={Quote} title="Quote" />
                   <div className="w-px h-4 bg-gray-300 mx-1"></div>
                   <button onClick={insertImage} className="p-1.5 hover:bg-gray-100 rounded text-gray-600" title="Insert Image"><ImageIcon className="h-4 w-4" /></button>
                   <button onClick={insertLink} className="p-1.5 hover:bg-gray-100 rounded text-gray-600" title="Insert Link"><LinkIcon className="h-4 w-4" /></button>
                   <Btn cmd="insertHorizontalRule" icon={Minus} title="Horizontal Rule" />
                   <div className="w-px h-4 bg-gray-300 mx-1"></div>
                   <Btn cmd="undo" icon={Undo} title="Undo" />
                   <Btn cmd="redo" icon={Redo} title="Redo" />
                   <Btn cmd="removeFormat" icon={Eraser} title="Clear Formatting" />
                </div>

                {/* Contextual Toolbar: Image Selected */}
                {selectedImg && (
                  <div className="bg-primary-50 px-3 py-1.5 border-t border-primary-100 flex items-center gap-4 animate-in fade-in slide-in-from-top-2">
                    <span className="text-xs font-bold text-primary-700 uppercase tracking-wider">Image Options</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-primary-600">Size:</span>
                      <input 
                        type="range" 
                        min="10" 
                        max="100" 
                        defaultValue={parseInt(selectedImg.style.width) || 100} 
                        onChange={updateImageSize}
                        className="w-32 h-2 bg-primary-200 rounded-lg appearance-none cursor-pointer"
                      />
                      <span className="text-xs font-mono text-primary-700 w-8 text-right">{(parseInt(selectedImg.style.width) || 100)}%</span>
                    </div>
                    <div className="w-px h-3 bg-primary-200"></div>
                    <button onClick={() => { selectedImg.style.float = 'left'; }} className="text-xs hover:underline text-primary-700">Float Left</button>
                    <button onClick={() => { selectedImg.style.float = 'right'; }} className="text-xs hover:underline text-primary-700">Float Right</button>
                    <button onClick={() => { selectedImg.style.float = 'none'; }} className="text-xs hover:underline text-primary-700">None</button>
                    <div className="w-px h-3 bg-primary-200"></div>
                    <button onClick={() => selectedImg.remove()} className="text-xs text-red-600 hover:text-red-800 font-medium">Remove</button>
                  </div>
                )}
              </div>

              <div 
                ref={editorRef}
                className="flex-1 p-6 overflow-y-auto focus:outline-none"
                style={{ 
                  fontFamily: fontName, 
                  fontSize: `${fontSize}px` 
                }}
                contentEditable
                suppressContentEditableWarning
                onInput={handleEditorInput}
                onClick={handleEditorClick}
              >
                <h1 className="text-2xl font-bold mb-4">Report Title</h1>
                <p className="mb-4">Start writing your report here...</p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-3 gap-3 flex-none h-24">
                <div className="bg-white p-3 rounded-xl border border-gray-200 shadow-sm flex flex-col items-center justify-center text-center">
                  <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">Grammar</span>
                  <span className="text-2xl font-bold text-gray-900 leading-none mt-1">{analysis.grammarIssues}</span>
                  <span className="text-[10px] text-red-500 mt-1">Issues</span>
                </div>
                <div className="bg-white p-3 rounded-xl border border-gray-200 shadow-sm flex flex-col items-center justify-center text-center">
                  <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">Similarity</span>
                  <span className="text-2xl font-bold text-gray-900 leading-none mt-1">{analysis.similarity}%</span>
                  <span className="text-[10px] text-orange-500 mt-1">Detected</span>
                </div>
                <div className="bg-white p-3 rounded-xl border border-gray-200 shadow-sm flex flex-col relative overflow-hidden">
                  <span className="text-[10px] uppercase font-bold text-gray-400 tracking-wider text-center mb-1">Citations</span>
                  <div className="flex-1 overflow-y-auto text-center flex items-center justify-center">
                    {analysis.citations.length > 0 ? (
                      <span className="text-lg font-bold text-primary-600">{analysis.citations.length}</span>
                    ) : (
                      <span className="text-[10px] text-gray-300 italic">None</span>
                    )}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={handleAnalyzeGrammar}
                  className="flex flex-col items-center justify-center p-2 bg-white rounded-lg border border-gray-200 shadow-sm hover:bg-gray-50 transition-colors"
                >
                  <Type className="h-4 w-4 text-gray-700 mb-1" />
                  <span className="text-[10px] font-medium text-gray-700 text-center">Check Grammar</span>
                </button>
                <button
                  onClick={handleAnalyzePlagiarism}
                  className="flex flex-col items-center justify-center p-2 bg-white rounded-lg border border-gray-200 shadow-sm hover:bg-gray-50 transition-colors"
                >
                  <AlertTriangle className="h-4 w-4 text-gray-700 mb-1" />
                  <span className="text-[10px] font-medium text-gray-700 text-center">Check Plagiarism</span>
                </button>
                <button
                  onClick={handleAutoCite}
                  className="flex flex-col items-center justify-center p-2 bg-white rounded-lg border border-gray-200 shadow-sm hover:bg-gray-50 transition-colors"
                >
                  <BookOpen className="h-4 w-4 text-gray-700 mb-1" />
                  <span className="text-[10px] font-medium text-gray-700 text-center">Auto-Cite</span>
                </button>
              </div>
              <button
                onClick={handleFixAll}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium shadow-sm transition-colors"
              >
                <PenTool className="h-4 w-4" />
                <span>Fix All</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ManualReportGenerator;