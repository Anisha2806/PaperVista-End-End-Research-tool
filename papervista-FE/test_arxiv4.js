const searchArxiv = async (query, maxResults = 5) => {
  try {
    const arxivUrl = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${maxResults}&sortBy=relevance&sortOrder=descending`;
    const corsProxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent(arxivUrl)}`;

    console.log("Fetching proxy:", corsProxyUrl);
    const response = await fetch(corsProxyUrl, {
      method: 'GET',
    });

    if (!response.ok) {
        console.log("Proxy response not ok:", response.status);
        return [];
    }

    const data = await response.json();
    console.log("Proxy JSON properties:", Object.keys(data));
    const xmlText = data.contents;
    
    if (!xmlText) {
        console.log("No xmlText found in data.contents");
        return [];
    }
    
    if (!xmlText.includes('<entry>')) {
        console.log("No <entry> found in xmlText");
        console.log("xmlText start:", xmlText.substring(0, 200));
        return [];
    }

    const entryRegex = /<entry>[\s\S]*?<\/entry>/g;
    const entries = xmlText.match(entryRegex) || [];
    console.log("Found entries:", entries.length);

    return entries
      .slice(0, maxResults)
      .map((entry) => {
        const idMatch = entry.match(/<id>(.*?)<\/id>/);
        if (!idMatch) return null;

        const arxivId = idMatch[1].split('/abs/')[1] || idMatch[1].split('/').pop();
        const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
        const summaryMatch = entry.match(/<summary>([\s\S]*?)<\/summary>/);

        return {
          title: titleMatch ? titleMatch[1].trim().replace(/\s+/g, ' ') : 'Untitled',
          description: summaryMatch
            ? summaryMatch[1].trim().replace(/\s+/g, ' ').substring(0, 400)
            : '',
          source: 'arXiv',
          sourceUrl: `https://arxiv.org/abs/${arxivId}`,
          pdfUrl: `https://arxiv.org/pdf/${arxivId}.pdf`,
        };
      })
      .filter(Boolean);
  } catch (err) {
    console.log("Error in searchArxiv:", err);
    return [];
  }
};

searchArxiv("machine learning", 2).then(res => console.log("Final:", res));
