const searchArxiv = async (query, maxResults = 5) => {
  try {
    const arxivUrl = `https://arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${maxResults}&sortBy=relevance&sortOrder=descending`;
    const corsProxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(arxivUrl)}`;

    const response = await fetch(corsProxyUrl, {
      method: 'GET',
      headers: { Accept: 'application/atom+xml' },
    });

    if (!response.ok) {
        console.log("Response not OK:", response.status, response.statusText);
        return [];
    }

    const xmlText = await response.text();
    console.log("XML response length:", xmlText.length);
    if (!xmlText.includes('<entry>')) {
        console.log("No <entry> found in xmlText");
        console.log("Preview:", xmlText.substring(0, 100));
        return [];
    }

    const entryRegex = /<entry>[\s\S]*?<\/entry>/g;
    const entries = xmlText.match(entryRegex) || [];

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
    console.log("Error:", err);
    return [];
  }
};

searchArxiv("machine learning").then(res => console.log(res));
