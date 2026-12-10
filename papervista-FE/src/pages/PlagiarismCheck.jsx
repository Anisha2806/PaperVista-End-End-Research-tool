import { useState, useRef } from 'react';
import { checkPlagiarism } from '../services/api';

const PlagiarismCheck = () => {
  const [file, setFile] = useState(null);
  const [isChecking, setIsChecking] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);
  const [activeSourceId, setActiveSourceId] = useState(null);
  
  const sourcesRef = useRef({});

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0] || null;
    if (selected) {
      const allowed = ['.pdf', '.txt', '.docx'];
      const ext = selected.name.slice(selected.name.lastIndexOf('.')).toLowerCase();
      if (!allowed.includes(ext)) {
        alert('Only PDF, TXT, or DOCX files are allowed');
        e.target.value = '';
        return;
      }
    }
    setError(null);
    setResults(null);
    setFile(selected);
  };

  const handleCheck = async () => {
    if (!file || isChecking) return;
    setIsChecking(true);
    setError(null);
    try {
      const data = await checkPlagiarism(file);
      setResults(data);
    } catch (err) {
      console.error('Plagiarism check error:', err);
      setError('Plagiarism check failed. Please try again.');
    } finally {
      setIsChecking(false);
    }
  };

  const scrollToSource = (id) => {
    setActiveSourceId(id);
    if (sourcesRef.current[id]) {
      sourcesRef.current[id].scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  // 1. Upload View (Initial State)
  if (!results) {
    return (
      <div className="max-w-2xl mx-auto py-12 px-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-10">
          <h2 className="text-2xl font-bold text-center mb-8 text-gray-800">
            Plagiarism Checker
          </h2>

          <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-blue-500 transition-colors bg-gray-50">
            <label className="cursor-pointer block">
                <span className="block mb-2 text-gray-500">Upload File (PDF / TXT / DOCX)</span>
                <input
                    type="file"
                    accept=".pdf,.txt,.docx"
                    onChange={handleFileChange}
                    disabled={isChecking}
                    className="hidden"
                />
                <span className="inline-block bg-white border border-gray-300 text-gray-700 py-2 px-4 rounded shadow-sm hover:bg-gray-50">
                    Browse Files
                </span>
            </label>
            {file && (
                <p className="mt-4 text-sm text-green-600 font-medium">
                Selected: {file.name}
                </p>
            )}
          </div>

          <button
            onClick={handleCheck}
            disabled={!file || isChecking}
            className="mt-8 w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white py-3 rounded-lg transition font-semibold shadow-md"
          >
            {isChecking ? 'Analyzing document...' : 'Check Plagiarism'}
          </button>

          {error && (
            <p className="mt-4 text-sm text-red-600 font-medium text-center bg-red-50 p-3 rounded">
              {error}
            </p>
          )}
        </div>
      </div>
    );
  }

  // 2. Report View (Detailed Results)
  const { summary, segments, sources, report, report_docx } = results;
  const safeSummary = summary || {
      total_plagiarism: 0,
      exact_match: 0,
      partial_match: 0,
      unique: 100,
      sources_count: 0,
      word_count: 0,
      char_count: 0
  };

  return (
    <div className="max-w-[1600px] mx-auto py-8 px-4 font-sans text-gray-800">
        {/* Header Summary Section */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 mb-6">
            
            {/* Scan Properties (Side Card) */}
            <div className="md:col-span-3 bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col justify-between">
                <div>
                    <h3 className="font-bold text-gray-800 mb-4 border-b pb-2">Scan Properties</h3>
                    <div className="space-y-4 text-sm">
                        <div className="flex justify-between items-center">
                            <span className="text-gray-500 font-medium">Sources Found</span>
                            <span className="font-bold text-gray-900 bg-gray-100 px-2 py-1 rounded">{safeSummary.sources_count}</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-gray-500 font-medium">Words</span>
                            <span className="font-bold text-gray-900">{safeSummary.word_count}</span>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-gray-500 font-medium">Characters</span>
                            <span className="font-bold text-gray-900">{safeSummary.char_count}</span>
                        </div>
                    </div>
                </div>
                <button className="mt-6 w-full bg-gray-900 text-white text-xs font-bold py-2 rounded hover:bg-gray-800 transition">
                    View More Details
                </button>
            </div>

            {/* Plagiarism Score & Breakdown (Main Card) */}
            <div className="md:col-span-9 bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col lg:flex-row items-center justify-between gap-8">
                 
                 {/* Large Circular Indicator */}
                 <div className="flex items-center gap-6">
                    <div className="relative w-32 h-32 flex-shrink-0">
                        <svg className="w-full h-full transform -rotate-90">
                            <circle cx="64" cy="64" r="56" stroke="#f3f4f6" strokeWidth="12" fill="transparent"></circle>
                            <circle cx="64" cy="64" r="56" stroke="#dc2626" strokeWidth="12" fill="transparent"
                                strokeDasharray="351.86" 
                                strokeDashoffset={351.86 - (351.86 * safeSummary.total_plagiarism / 100)}></circle>
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-sm text-gray-500 font-medium">Plagiarism</span>
                            <span className="text-3xl font-extrabold text-gray-900">{safeSummary.total_plagiarism}%</span>
                        </div>
                    </div>
                 </div>

                 {/* Detailed Stats Cards */}
                 <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-4 w-full">
                    {/* Exact Match */}
                    <div className="flex items-center p-4 bg-red-50 rounded-lg border border-red-100">
                        <div className="relative w-12 h-12 flex-shrink-0 mr-3">
                             <svg className="w-full h-full transform -rotate-90">
                                <circle cx="24" cy="24" r="20" stroke="#fee2e2" strokeWidth="4" fill="transparent"></circle>
                                <circle cx="24" cy="24" r="20" stroke="#ef4444" strokeWidth="4" fill="transparent"
                                    strokeDasharray="125.6" 
                                    strokeDashoffset={125.6 - (125.6 * safeSummary.exact_match / 100)}></circle>
                            </svg>
                        </div>
                        <div>
                            <div className="text-xl font-bold text-gray-900">{safeSummary.exact_match}%</div>
                            <div className="text-xs text-gray-500 font-semibold uppercase">Exact Match</div>
                        </div>
                    </div>

                    {/* Partial Match */}
                    <div className="flex items-center p-4 bg-orange-50 rounded-lg border border-orange-100">
                        <div className="relative w-12 h-12 flex-shrink-0 mr-3">
                             <svg className="w-full h-full transform -rotate-90">
                                <circle cx="24" cy="24" r="20" stroke="#ffedd5" strokeWidth="4" fill="transparent"></circle>
                                <circle cx="24" cy="24" r="20" stroke="#f97316" strokeWidth="4" fill="transparent"
                                    strokeDasharray="125.6" 
                                    strokeDashoffset={125.6 - (125.6 * safeSummary.partial_match / 100)}></circle>
                            </svg>
                        </div>
                        <div>
                            <div className="text-xl font-bold text-gray-900">{safeSummary.partial_match}%</div>
                            <div className="text-xs text-gray-500 font-semibold uppercase">Partial Match</div>
                        </div>
                    </div>

                    {/* Unique */}
                    <div className="flex items-center p-4 bg-green-50 rounded-lg border border-green-100">
                        <div className="relative w-12 h-12 flex-shrink-0 mr-3">
                             <svg className="w-full h-full transform -rotate-90">
                                <circle cx="24" cy="24" r="20" stroke="#dcfce7" strokeWidth="4" fill="transparent"></circle>
                                <circle cx="24" cy="24" r="20" stroke="#22c55e" strokeWidth="4" fill="transparent"
                                    strokeDasharray="125.6" 
                                    strokeDashoffset={125.6 - (125.6 * safeSummary.unique / 100)}></circle>
                            </svg>
                        </div>
                        <div>
                            <div className="text-xl font-bold text-gray-900">{safeSummary.unique}%</div>
                            <div className="text-xs text-gray-500 font-semibold uppercase">Unique</div>
                        </div>
                    </div>
                 </div>
            </div>
        </div>

        {/* Main Content Split View */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[700px] mb-8">
            
            {/* Left Panel: Document Text */}
            <div className="lg:col-span-8 bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col h-full overflow-hidden">
                <div className="p-4 border-b bg-gray-50 font-semibold text-gray-700 flex justify-between items-center flex-shrink-0">
                    <span>Document Viewer</span>
                    <span className="text-xs font-normal text-gray-500 bg-white px-2 py-1 rounded border">
                        {segments?.length || 0} Segments
                    </span>
                </div>
                <div className="p-8 overflow-y-auto font-serif leading-relaxed text-lg text-gray-800 whitespace-pre-wrap break-words h-full">
                    {segments && segments.map((seg, idx) => {
                        if (seg.status === 'unique') return <span key={idx}>{seg.text} </span>;
                        
                        const isExact = seg.match_type === 'exact';
                        const bgClass = isExact ? 'bg-red-100' : 'bg-orange-100';
                        const borderClass = isExact ? 'border-red-300' : 'border-orange-300';
                        
                        return (
                            <span 
                                key={idx} 
                                className={`${bgClass} border-b-2 ${borderClass} cursor-pointer hover:opacity-80 transition px-0.5 rounded-sm`}
                                onClick={() => scrollToSource(seg.source_id)}
                                title={`Click to see source (${isExact ? 'Exact' : 'Partial'} Match)`}
                            >
                                {seg.text} 
                            </span>
                        );
                    })}
                </div>
            </div>

            {/* Right Panel: Sources List */}
            <div className="lg:col-span-4 bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col h-full overflow-hidden">
                <div className="p-4 border-b bg-gray-50 font-semibold text-gray-700 flex-shrink-0">
                    Detected Sources
                </div>
                <div className="p-4 overflow-y-auto space-y-4 flex-1 bg-gray-50">
                    {sources && sources.length > 0 ? (
                        sources.map((src) => (
                            <div 
                                key={src.id}
                                ref={el => sourcesRef.current[src.id] = el}
                                className={`bg-white p-4 rounded-lg shadow-sm border transition-all duration-200 ${
                                    activeSourceId === src.id 
                                    ? 'border-blue-500 ring-1 ring-blue-500 shadow-md' 
                                    : 'border-gray-200 hover:border-gray-300'
                                }`}
                                onClick={() => setActiveSourceId(src.id)}
                            >
                                <div className="flex justify-between items-start mb-2">
                                    <span className="text-xs text-gray-400 font-medium">Similarity: {src.similarity}%</span>
                                </div>
                                
                                <h4 className="font-semibold text-sm text-blue-600 mb-2 leading-tight">
                                    <a href={src.url} target="_blank" rel="noopener noreferrer" className="hover:underline break-words">
                                        {src.title || "Unknown Source"}
                                    </a>
                                </h4>

                                <div className="text-xs text-gray-600 mb-3 bg-gray-50 p-2 rounded border border-gray-100 italic line-clamp-3">
                                    "{src.preview}"
                                </div>

                                <div className="flex items-center text-xs text-green-600 truncate">
                                    <svg className="w-3 h-3 mr-1 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path></svg>
                                    <span className="truncate">{src.url}</span>
                                </div>
                            </div>
                        ))
                    ) : (
                        <div className="flex flex-col items-center justify-center h-full text-gray-400">
                            <svg className="w-12 h-12 mb-2 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                            <p>No plagiarism found</p>
                        </div>
                    )}
                </div>
            </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row justify-end gap-4 border-t pt-6">
             {report && (
                 <a href={`http://localhost:8000${report}`} target="_blank" rel="noopener noreferrer" className="h-12 px-6 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition font-medium flex items-center justify-center shadow-sm min-w-[200px]">
                    <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                    Download PDF Report
                 </a>
             )}
             
             {report_docx && (
                 <a href={`http://localhost:8000${report_docx}`} target="_blank" rel="noopener noreferrer" className="h-12 px-6 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition font-medium flex items-center justify-center shadow-sm min-w-[200px]">
                    <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                    Download Word Report
                 </a>
             )}
             
             <button 
                onClick={() => { setResults(null); setFile(null); }} 
                className="h-12 px-6 bg-gray-800 text-white rounded-md hover:bg-gray-900 transition font-medium flex items-center justify-center shadow-sm min-w-[200px]"
             >
                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>
                Start New Search
             </button>
        </div>
    </div>
  );
};

export default PlagiarismCheck;
