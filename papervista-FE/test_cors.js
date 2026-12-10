const checkCors = async () => {
    const arxivUrl = `https://export.arxiv.org/api/query?search_query=all:machine+learning&start=0&max_results=1`;
    const response = await fetch(arxivUrl);
    console.log("Headers:");
    for (let [key, value] of response.headers.entries()) {
        console.log(`${key}: ${value}`);
    }
};
checkCors();
