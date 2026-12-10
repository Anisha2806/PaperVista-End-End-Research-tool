from langchain.tools import tool
import requests
import os
import json
import time
from dotenv import load_dotenv

load_dotenv()


@tool("web_search", return_direct=False)
def serphouse_search(query: str, page: str = "1") -> str:
    """
    Search the web for papers, articles, and current information using SerpHouse.
    This tool provides REAL, CURRENT information from live web search.
    
    **IMPORTANT**:  
    - ALWAYS use this tool when asked about recent papers, research, or specific URLs
    - For IEEE papers, include "site:ieeexplore.ieee.org" in your query
    - ONLY cite URLs and papers that appear in the search results
    - NEVER use information from your training data when this tool is available
    
    Args:
        query: The search query (use site:domain.com to search specific sites)
        page: Page number for results (default: "1")
    
    Returns:
        JSON string with verified search results including titles, URLs, and descriptions
    """
    api_key = os.getenv("SERPHOUSE_API_KEY")
    if not api_key: 
        return json.dumps({
            "status": "error",
            "message": "SERPHOUSE_API_KEY missing from environment variables.  Please configure API key.",
            "query": query,
            "suggestion": "Add SERPHOUSE_API_KEY to your .env file"
        })

    url = "https://api.serphouse.com/serp/live"

    payload = {
        "data": {
            "q": query,
            "page": str(page),
            "domain": "google.com",
            "device": "desktop",
            "loc": "Abernathy,Texas,United States",
            "lang": "en",
            "serp_type": "web",
            "verbatim": "0"
        }
    }

    headers = {
        "accept": "application/json",
        "content-type": "application/json",
        "authorization": f"Bearer {api_key}",
    }
    
    # Retry logic
    max_retries = 3
    retry_delay = 2  # seconds
    
    for attempt in range(max_retries):
        try:
            response = requests.post(url, json=payload, headers=headers, timeout=20)
            
            # Handle rate limiting
            if response.status_code == 429:
                if attempt < max_retries - 1:
                    time.sleep(retry_delay * (attempt + 1))  # Exponential backoff
                    continue
                return json.dumps({
                    "status": "error",
                    "message": "Rate limit exceeded.  Please try again in a few moments.",
                    "query": query,
                    "suggestion": "Wait 30 seconds and retry your query"
                })
            
            # Handle authentication errors
            if response.status_code == 401:
                return json.dumps({
                    "status": "error",
                    "message": "API authentication failed. Invalid API key.",
                    "query": query,
                    "suggestion": "Check your SERPHOUSE_API_KEY in .env file"
                })
            
            # Handle server errors with retry
            if response.status_code >= 500:
                if attempt < max_retries - 1:
                    time.sleep(retry_delay)
                    continue
                return json.dumps({
                    "status": "error",
                    "message": f"Search service unavailable (Status:  {response.status_code})",
                    "query": query,
                    "suggestion": "The search service is temporarily down. Try arxiv_search for academic papers instead."
                })
            
            # Try to parse response
            try:
                data = response.json()
            except json.JSONDecodeError:
                return json.dumps({
                    "status": "error",
                    "message": "Invalid response from search API",
                    "query": query,
                    "suggestion": "Try simplifying your search query"
                })

            # Check API response status
            if response.status_code != 200:
                return json.dumps({
                    "status": "error",
                    "message": f"Search API error:  {response.status_code}",
                    "query": query,
                    "details": data.get("msg", "Unknown error"),
                    "suggestion": "Try rephrasing your query or use arxiv_search for academic papers"
                })

            if data.get("status") != "success":
                return json.dumps({
                    "status":  "error",
                    "message": f"Search failed:  {data.get('msg', 'Unknown error')}",
                    "query": query,
                    "suggestion": "Try a different search query or use arxiv_search instead"
                })

            organic_results = (
                data.get("results", {})
                    .get("results", {})
                    .get("organic", [])
            )

            if not organic_results:
                return json.dumps({
                    "status": "no_results",
                    "message": "No search results found for this query. DO NOT provide alternative URLs from your knowledge.",
                    "query": query,
                    "result_count": 0,
                    "suggestion": "Try broader search terms or use arxiv_search for academic papers"
                })

            # Format results as structured JSON for easier parsing
            results = []
            for idx, r in enumerate(organic_results[: 10], 1):  # Return top 10 results
                result_item = {
                    "position": idx,
                    "title": r.get("title", "No title"),
                    "url": r.get("link", "No link"),
                    "description": r.get("snippet", "No description"),
                    "domain": r.get("domain", "")
                }
                results.append(result_item)

            # Create a clear, structured response
            response_data = {
                "status": "success",
                "query": query,
                "result_count": len(results),
                "results": results,
                "instruction": "IMPORTANT: Only use the URLs listed above in your response.Do not add URLs from your training data."
            }

            return json.dumps(response_data, indent=2)

        except requests.Timeout:
            if attempt < max_retries - 1:
                time.sleep(retry_delay)
                continue
            return json.dumps({
                "status": "error",
                "message": "Search request timed out after multiple attempts.",
                "query": query,
                "suggestion": "Try a simpler query or use arxiv_search for academic papers"
            })
            
        except requests.ConnectionError:
            if attempt < max_retries - 1:
                time.sleep(retry_delay)
                continue
            return json.dumps({
                "status": "error",
                "message": "Could not connect to search service.",
                "query": query,
                "suggestion": "Check your internet connection or try arxiv_search instead"
            })
            
        except requests.RequestException as e:
            return json.dumps({
                "status": "error",
                "message": f"Network error: {str(e)}",
                "query": query,
                "suggestion": "Check your connection or use arxiv_search for academic papers"
            })
            
        except Exception as e: 
            return json.dumps({
                "status": "error",
                "message": f"Unexpected error: {str(e)}",
                "query": query,
                "suggestion": "Try arxiv_search for academic papers instead"
            })
    
    # If all retries failed
    return json.dumps({
        "status": "error",
        "message": "Search failed after multiple attempts",
        "query": query,
        "suggestion": "Try arxiv_search for academic papers or wait a moment and try again"
    })