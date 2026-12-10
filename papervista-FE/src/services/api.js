/**
 * API Service for PaperVista Backend
 * All backend API calls are centralized here
 */

const API_BASE_URL = 'https://papervista.kgisl.in';

/**
 * Generic API fetch wrapper with error handling
 */
const apiFetch = async (endpoint, options = {}) => {
  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });

    let data;
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      data = await response.json();
    } else {
      const textResponse = await response.text();
      data = textResponse ? { error: textResponse } : { error: 'Unknown error occurred' };
    }

    console.log(`🔵 API ${options.method || 'GET'} ${endpoint}:`, {
      status: response.status,
      statusText: response.statusText,
      data,
    });

    if (!response.ok) {
      const errorMessage =
        data?.message ||
        data?.error ||
        data?.detail ||
        data?.error_message ||
        `API request failed with status ${response.status} (${response.statusText})`;
      throw new Error(errorMessage);
    }

    return data;
  } catch (error) {
    console.error(`🔴 API Error ${endpoint}:`, error);
    throw error;
  }
};

export const searchResearch = async (query, uid, session_id = null) => {
  return apiFetch('/research', {
    method: 'POST',
    body: JSON.stringify({
      query: query.trim(),
      uid,
      session_id,
    }),
  });
};

/**
 * 2. GET /sessions/user/{uid}
 * Fetch all sessions for a user
 */
export const getUserSessions = async (uid) => {
  return apiFetch(`/sessions/user/${uid}`);
};

/**
 * 3. GET /session/{session_id}
 * Fetch a single session with messages/history
 */
export const getSession = async (session_id) => {
  return apiFetch(`/session/${session_id}`);
};

/**
 * 4. DELETE /session/{session_id}
 * Delete a session
 */
export const deleteSession = async (session_id) => {
  return apiFetch(`/session/${session_id}`, {
    method: 'DELETE',
  });
};

export const checkPlagiarism = async (file) => {
  const LOCAL_API_URL = 'http://127.0.0.1:8001';
  const endpoint = '/api/plagiarism';
  const formData = new FormData();
  formData.append('document', file);

  const response = await fetch(`${LOCAL_API_URL}${endpoint}`, {
    method: 'POST',
    body: formData,
  });

  let data;
  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    data = await response.json();
  } else {
    const text = await response.text();
    data = text ? { error: text } : { error: 'Unknown error occurred' };
  }

  console.log(`🔵 API POST ${endpoint}:`, {
    status: response.status,
    statusText: response.statusText,
    data,
  });

  if (!response.ok) {
    const errorMessage =
      data?.message ||
      data?.error ||
      data?.detail ||
      `API request failed with status ${response.status} (${response.statusText})`;
    throw new Error(errorMessage);
  }

  return data;
};

/**
 * 6. Search arXiv papers
 * Returns arXiv-style paper objects for Research Library
 */
export const searchArxiv = async (query, maxResults = 5) => {
  try {
    const primaryUrl = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${maxResults}&sortBy=relevance&sortOrder=descending`;
    const primaryProxy = `https://api.allorigins.win/get?url=${encodeURIComponent(primaryUrl)}`;
    const tryPrimary = async () => {
      const r = await fetch(primaryProxy, { method: 'GET' });
      if (!r.ok) return null;
      const j = await r.json();
      return j && j.contents ? j.contents : null;
    };
    const fallbackUrl = `https://arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${maxResults}&sortBy=relevance&sortOrder=descending`;
    const fallbackProxy = `https://api.allorigins.win/raw?url=${encodeURIComponent(fallbackUrl)}`;
    const tryFallback = async () => {
      const r = await fetch(fallbackProxy, { method: 'GET', headers: { Accept: 'application/atom+xml' } });
      if (!r.ok) return null;
      return await r.text();
    };
    const altProxyUrl = `https://r.jina.ai/http://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${maxResults}&sortBy=relevance&sortOrder=descending`;
    const tryAlt = async () => {
      const r = await fetch(altProxyUrl, { method: 'GET' });
      if (!r.ok) return null;
      return await r.text();
    };
    let xmlText = await tryPrimary();
    if (!xmlText || !xmlText.includes('<entry>')) {
      xmlText = await tryFallback();
    }
    if (!xmlText || !xmlText.includes('<entry>')) {
      xmlText = await tryAlt();
    }
    if (!xmlText || !xmlText.includes('<entry>')) return [];
    const entries = (xmlText.match(/<entry>[\s\S]*?<\/entry>/g) || []).slice(0, maxResults);
    const results = entries.map((entry) => {
      const idMatch = entry.match(/<id>(.*?)<\/id>/);
      if (!idMatch) return null;
      const arxivId = idMatch[1].split('/abs/')[1] || idMatch[1].split('/').pop();
      const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
      const summaryMatch = entry.match(/<summary>([\s\S]*?)<\/summary>/);
      return {
        title: titleMatch ? titleMatch[1].trim().replace(/\s+/g, ' ') : 'Untitled',
        description: summaryMatch ? summaryMatch[1].trim().replace(/\s+/g, ' ').substring(0, 400) : '',
        source: 'arXiv',
        sourceUrl: `https://arxiv.org/abs/${arxivId}`,
        pdfUrl: `https://arxiv.org/pdf/${arxivId}.pdf`,
      };
    }).filter(Boolean);
    return results;
  } catch {
    return [];
  }
};

/**
 * Grammar JSON APIs (local backend on port 8001)
 */
export const checkGrammar = async (text) => {
  const LOCAL_API_URL = 'http://127.0.0.1:8001';
  const endpoint = '/api/grammar/check';
  const formData = new FormData();
  formData.append('text', text);

  const response = await fetch(`${LOCAL_API_URL}${endpoint}`, {
    method: 'POST',
    body: formData,
  });

  let data;
  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    data = await response.json();
  } else {
    const textResponse = await response.text();
    data = textResponse ? { error: textResponse } : { error: 'Unknown error occurred' };
  }

  if (!response.ok) {
    throw new Error(data.detail || data.error || 'Grammar check failed');
  }

  return data;
};

export const checkGrammarFile = async (file) => {
  const LOCAL_API_URL = 'http://127.0.0.1:8001';
  const endpoint = '/api/grammar/check_file';
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${LOCAL_API_URL}${endpoint}`, {
    method: 'POST',
    body: formData,
  });

  let data;
  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    data = await response.json();
  } else {
    const textResponse = await response.text();
    data = textResponse ? { error: textResponse } : { error: 'Unknown error occurred' };
  }

  if (!response.ok) {
    throw new Error(data.detail || data.error || 'Grammar check failed');
  }

  return data;
};

export const rectifyGrammar = async (text) => {
  const LOCAL_API_URL = 'http://127.0.0.1:8001';
  const endpoint = '/api/grammar/rectify';
  const formData = new FormData();
  formData.append('text', text);

  const response = await fetch(`${LOCAL_API_URL}${endpoint}`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error('Rectify failed');
  }

  return await response.json();
};

export const downloadGrammar = async (text) => {
  const LOCAL_API_URL = 'http://127.0.0.1:8001';
  const endpoint = '/api/grammar/download';
  const formData = new FormData();
  formData.append('text', text);

  const response = await fetch(`${LOCAL_API_URL}${endpoint}`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    throw new Error('Download failed');
  }

  return await response.blob();
};

/**
 * IEEE citation search and auto-citation (local backend)
 */
export const searchIEEE = async (query, maxResults = 5) => {
  const LOCAL_API_URL = 'http://127.0.0.1:8001';
  const endpoint = '/api/citation/search';
  const formData = new FormData();
  formData.append('query', query);
  formData.append('limit', maxResults);

  try {
    const response = await fetch(`${LOCAL_API_URL}${endpoint}`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.statusText}`);
    }

    const data = await response.json();
    console.log('IEEE RAW RESPONSE:', data);
    const articles = Array.isArray(data.articles) ? data.articles : data.papers || [];
    return articles;
  } catch (error) {
    console.error('Backend citation search error:', error);
    return [];
  }
};

export const autoCite = async (text) => {
  const keywords = text
    .split(/\s+/)
    .filter(w => w.length > 4)
    .slice(0, 5)
    .join(' ');
    
  if (!keywords) return [];

  const papers = await searchIEEE(keywords, 3);
  
  return papers.map(p => ({
    title: p.title,
    source: p.publisher || 'IEEE',
    citation: `[${p.title}, ${p.year || 'n.d.'}]`
  }));
};

export const searchIEEEPublic = async (query, maxResults = 5) => {
  const buildPdf = (src) => {
    try {
      const u = new URL(src);
      const host = u.hostname.toLowerCase();
      if (host.includes('ieeexplore.ieee.org') || host.includes('ieee.org')) {
        let id = null;
        if (u.pathname.includes('/document/')) {
          const parts = u.pathname.split('/document/');
          if (parts[1]) {
            id = parts[1].split('/')[0];
          }
        } else if (u.searchParams.has('arnumber')) {
          id = u.searchParams.get('arnumber');
        }
        if (id) {
          return `https://ieeexplore.ieee.org/stamp/stamp.jsp?tp=&arnumber=${id}`;
        }
      }
    } catch { return null; }
    return null;
  };

  const internalResolveDoiToStamp = async (doi) => {
    try {
      const doiUrl = `https://doi.org/${doi}`;
      const proxy = `https://api.allorigins.win/raw?url=${encodeURIComponent(doiUrl)}`;
      const resp = await fetch(proxy, { method: 'GET' });
      if (!resp.ok) return null;
      const html = await resp.text();
      const docMatch = html.match(/\/document\/(\d+)/);
      const arnMatch = html.match(/arnumber[=:"'](\d+)/i);
      const id = (docMatch && docMatch[1]) || (arnMatch && arnMatch[1]) || null;
      if (!id) return null;
      return `https://ieeexplore.ieee.org/stamp/stamp.jsp?tp=&arnumber=${id}`;
    } catch {
      return null;
    }
  };
  
  try {
    const params = new URLSearchParams({
      query: query,
      filter: 'member:263',
      rows: String(maxResults)
    });
    const resp = await fetch(`https://api.crossref.org/works?${params.toString()}`);
    if (!resp.ok) return [];
    const json = await resp.json();
    const items = json?.message?.items || [];
    const sliced = items.slice(0, maxResults);
    const mapped = await Promise.all(sliced.map(async (item) => {
      const title = Array.isArray(item.title) ? item.title[0] : (item.title || '');
      const doi = item.DOI || null;
      const url = item.URL || (doi ? `https://doi.org/${doi}` : null);
      const links = Array.isArray(item.link) ? item.link : [];
      const pdfLink = links.find(l => String(l['content-type'] || '').includes('pdf'))?.URL || null;
      let pdfUrl = pdfLink || (url ? buildPdf(url) : null);
      if (!pdfUrl && doi && String(doi).toLowerCase().startsWith('10.1109')) {
        pdfUrl = await internalResolveDoiToStamp(doi);
      }
      const authors = Array.isArray(item.author) ? item.author.map(a => a.family).filter(Boolean).join(', ') : '';
      const year = item?.issued?.['date-parts']?.[0]?.[0] || null;
      return {
        title,
        sourceUrl: url,
        pdfUrl,
        description: '',
        authors,
        year,
        doi
      };
    }));
    return mapped;
  } catch {
    return [];
  }
};

export const resolveDoiToStamp = async (doi) => {
  try {
    const doiUrl = `https://doi.org/${doi}`;
    const proxy = `https://api.allorigins.win/raw?url=${encodeURIComponent(doiUrl)}`;
    const resp = await fetch(proxy, { method: 'GET' });
    if (!resp.ok) return null;
    const html = await resp.text();
    const docMatch = html.match(/\/document\/(\d+)/);
    const arnMatch = html.match(/arnumber[=:"'](\d+)/i);
    const id = (docMatch && docMatch[1]) || (arnMatch && arnMatch[1]) || null;
    if (!id) return null;
    return `https://ieeexplore.ieee.org/stamp/stamp.jsp?tp=&arnumber=${id}`;
  } catch {
    return null;
  }
};

export const resolveUrlToStamp = async (url) => {
  try {
    const proxy = `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`;
    const resp = await fetch(proxy, { method: 'GET' });
    if (!resp.ok) return null;
    const html = await resp.text();
    const docMatch = html.match(/\/document\/(\d+)/) || html.match(/data-document-id=["'](\d+)["']/i);
    const arnMatch =
      html.match(/arnumber[=:"'](\d+)/i) ||
      html.match(/"arnumber"\s*:\s*"(\d+)"/i) ||
      html.match(/"arnumber"\s*:\s*(\d+)/i) ||
      html.match(/data-arnumber=["'](\d+)["']/i) ||
      html.match(/stamp\.jsp\?tp=&arnumber=(\d+)/i);
    const id = (docMatch && docMatch[1]) || (arnMatch && arnMatch[1]) || null;
    if (!id) return null;
    return `https://ieeexplore.ieee.org/stamp/stamp.jsp?tp=&arnumber=${id}`;
  } catch {
    return null;
  }
};
