const searchArxiv = async (query, maxResults = 5) => {
  try {
    const arxivUrl = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${maxResults}&sortBy=relevance&sortOrder=descending`;
    
    // Direct fetch (works in Node.js, we want to see if arxiv returns data quickly)
    console.log("Fetching directly:", arxivUrl);
    const t0 = Date.now();
    const response = await fetch(arxivUrl, {
      method: 'GET',
    });

    if (!response.ok) {
        console.log("Response not OK:", response.status, response.statusText);
        return [];
    }

    const xmlText = await response.text();
    console.log("Success in", Date.now() - t0, "ms");
    console.log("Length:", xmlText.length);
  } catch (err) {
    console.log("Error:", err);
  }
};

searchArxiv("machine learning");
