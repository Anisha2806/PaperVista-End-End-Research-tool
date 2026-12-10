const checkAllOriginsGet = async (query) => {
    const arxivUrl = `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=5&sortBy=relevance&sortOrder=descending`;
    const corsProxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent(arxivUrl)}`;
    
    console.log("Fetching:", corsProxyUrl);
    try {
        const response = await fetch(corsProxyUrl);
        if (!response.ok) {
            console.log("Not ok:", response.status);
            return;
        }
        const data = await response.json();
        const xmlText = data.contents;
        console.log("Got contents of length:", xmlText.length);
        if (xmlText.includes('<entry>')) {
            console.log("Contains <entry>");
        }
    } catch(err) {
        console.log("Error:", err);
    }
};

checkAllOriginsGet("machine learning");
