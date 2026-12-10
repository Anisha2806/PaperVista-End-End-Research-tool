from langchain.tools import tool
import requests
import xml.etree.ElementTree as ET


def _search_arxiv(query: str, max_results: int = 5) -> str:
    """
    Core function to search Arxiv.
    """
    base_url = "http://export.arxiv.org/api/query"
    params = {
        "search_query": query,
        "start": 0,
        "max_results": max_results
    }

    response = requests.get(base_url, params=params)

    if response.status_code != 200:
        return f"Error fetching results from Arxiv. Status code: {response.status_code}"

    # Parse XML
    root = ET.fromstring(response.text)
    entries = root.findall("{http://www.w3.org/2005/Atom}entry")

    if not entries:
        return "No results found."

    results = []
    for entry in entries:
        title = entry.find("{http://www.w3.org/2005/Atom}title").text.strip()
        summary = entry.find("{http://www.w3.org/2005/Atom}summary").text.strip()
        link = entry.find("{http://www.w3.org/2005/Atom}id").text.strip()
        authors = [author.find("{http://www.w3.org/2005/Atom}name").text for author in entry.findall("{http://www.w3.org/2005/Atom}author")]

        results.append(
            f"Title: {title}\n"
            f"Authors: {', '.join(authors)}\n"
            f"Link: {link}\n"
            f"Summary: {summary[:400]}...\n"
        )

    return "\n\n".join(results)


@tool("arxiv_search", return_direct=False)
def arxiv_search(query: str) -> str:
    """
    Search for academic papers from Arxiv using the Arxiv API.

    Args:
        query (str): The search query string (e.g., 'quantum computing', 'LLM fine-tuning').

    Returns:
        str: A formatted summary of the top 5 results.
    """
    return _search_arxiv(query, max_results=5)



if __name__ == "__main__":
    query = input("Enter a topic to search in Arxiv: ").strip()
    print("\nFetching results...\n")
    # Call the raw function for CLI usage
    print(_search_arxiv(query, max_results=3))
