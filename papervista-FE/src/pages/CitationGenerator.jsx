import { useState } from 'react';
import { searchIEEE } from '../services/api';

const CitationGenerator = () => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);

  const [selectedIds, setSelectedIds] = useState(new Set());
  const [citationStyle, setCitationStyle] = useState('apa');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedCitations, setGeneratedCitations] = useState([]);

  const citationOptions = [
    { id: 'apa', label: 'APA' },
    { id: 'ieee', label: 'IEEE' },
    { id: 'mla', label: 'MLA' },
    { id: 'chicago', label: 'Chicago' },
    { id: 'harvard', label: 'Harvard' },
    { id: 'vancouver', label: 'Vancouver' }
  ];

  const runSearch = async () => {
    if (!query.trim()) {
      setResults([]);
      return;
    }

    setIsSearching(true);
    setSearchError(null);

    try {
      // Use the new backend citation search (IEEE Only)
      const data = await searchIEEE(query.trim()); // The backend now returns {"papers": [...]} object, or array depending on implementation
      const items = data.papers || data; // Handle both {papers: [...]} and [...] formats
      
      const normalized = (Array.isArray(items) ? items : []).map((it, idx) => ({
        _id: it.doi || it.url || `${idx}`,
        title: it.title || 'Untitled',
        authors: Array.isArray(it.author) 
          ? it.author.map(a => `${a.given} ${a.family}`).join(', ') 
          : (it.authors || 'Unknown Author'),
        year: it.year || (it.published ? it.published['date-parts'][0][0] : ''),
        journal: it.journal || (it['container-title'] ? it['container-title'][0] : 'IEEE Source'),
        pages: it.page || '',
        doi: it.doi || it.DOI || '',
        url: it.url || it.URL || ''
      }));

      setResults(normalized);
    } catch (err) {
      console.error(err);
      setSearchError('Search failed. Please try again.');
      setResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const clearSelection = () => setSelectedIds(new Set());

  const formatCitation = (paper, format) => {
    const { title = '', authors = '', journal = '', year = '', volume = '', issue = '', pages = '', doi = '' } = paper;

    switch (format) {
      case 'apa':
        return `${authors} (${year}). ${title}. ${journal}${volume ? `, ${volume}` : ''}${issue ? `(${issue})` : ''}${pages ? `, ${pages}` : ''}${doi ? `. https://doi.org/${doi}` : ''}`;
      case 'ieee':
        return `${authors}, "${title}," ${journal}${volume ? `, vol. ${volume}` : ''}${issue ? `, no. ${issue}` : ''}${pages ? `, pp. ${pages}` : ''}, ${year}.`;
      case 'mla':
        return `${authors}. "${title}." ${journal}${volume ? `, vol. ${volume}` : ''}${issue ? `, no. ${issue}` : ''}, ${year}, pp. ${pages}.`;
      case 'chicago':
        return `${authors}. "${title}." ${journal}${volume ? ` ${volume}` : ''}${issue ? `, no. ${issue}` : ''} (${year}): ${pages}.`;
      case 'harvard':
        return `${authors} ${year}, '${title}', ${journal}${volume ? `, vol. ${volume}` : ''}${issue ? `, no. ${issue}` : ''}, pp. ${pages}.`;
      case 'vancouver':
        return `${authors}. ${title}. ${journal}. ${year};${volume}${issue ? `(${issue})` : ''}:${pages}.`;
      default:
        return `${authors} (${year}). ${title}. ${journal}`;
    }
  };

  const handleGenerate = () => {
    if (selectedIds.size === 0) return;
    setIsGenerating(true);

    const selected = results.filter((r) => selectedIds.has(r._id));

    // Simulate generation (keeps logic on front-end only)
    setTimeout(() => {
      const citations = selected.map((item) => formatCitation(item, citationStyle));
      setGeneratedCitations(citations);
      setIsGenerating(false);
    }, 500);
  };

  return (
    <div className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LEFT - Search & Controls */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Search Papers</h2>

          <div className="flex gap-2 mb-4">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search paper"
              className="flex-1 border border-gray-200 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={runSearch}
              disabled={isSearching}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-60"
            >
              {isSearching ? 'Searching...' : 'Search'}
            </button>
          </div>

          {searchError && <div className="text-sm text-red-600 mb-3">{searchError}</div>}

          <div className="space-y-3 mb-4">
            {isSearching && <div className="text-sm text-gray-500">Searching...</div>}

            {!isSearching && results.length === 0 && query.trim() !== '' && (
              <div className="text-sm text-gray-500">No results found</div>
            )}

            {!isSearching && results.length > 0 && (
              <div className="space-y-2 max-h-72 overflow-auto">
                {results.map((r) => (
                  <label key={r._id} className="flex items-start gap-3 bg-white border border-gray-100 rounded-lg p-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(r._id)}
                      onChange={() => toggleSelect(r._id)}
                      className="mt-1 h-4 w-4 text-blue-600"
                    />
                    <div>
                      <div className="text-sm font-medium text-gray-900">{r.title}</div>
                      <div className="text-xs text-gray-500">{r.authors}{r.year ? ` • ${r.year}` : ''}</div>
                    </div>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">Citation Style</label>
            <select
              value={citationStyle}
              onChange={(e) => setCitationStyle(e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {citationOptions.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>

            <div className="mt-4">
              <button
                onClick={handleGenerate}
                disabled={selectedIds.size === 0 || isGenerating}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-lg font-medium disabled:opacity-60"
              >
                {isGenerating ? 'Generating...' : 'Generate Citation'}
              </button>
            </div>

            <div className="mt-3 text-sm text-gray-500">
              <button onClick={clearSelection} className="text-blue-600">Clear selection</button>
            </div>
          </div>
        </div>

        {/* RIGHT - Output */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Generated Citations</h2>

          {generatedCitations.length === 0 ? (
            <div className="text-sm text-gray-500">No citations selected</div>
          ) : (
            <div className="space-y-4">
              {generatedCitations.map((c, idx) => (
                <div key={idx} className="bg-white border border-gray-100 rounded-lg p-4">
                  <pre className="text-sm text-gray-800 whitespace-pre-wrap">{c}</pre>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CitationGenerator;
