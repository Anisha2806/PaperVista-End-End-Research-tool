from langchain.tools import tool
import requests
from bs4 import BeautifulSoup
import json
import re

@tool("ieee_doi_extractor", return_direct=False)
def ieee_doi_extractor(ieee_url: str) -> str:
    """
    Extract DOI URL from an IEEE paper page given its IEEE URL.
    Always returns a JSON string with status and relevant information.
    """
    try:
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:124.0) Gecko/20100101 Firefox/124.0",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.5",
            "Referer": "https://www.google.com/",
            "DNT": "1",
            "Connection": "keep-alive",
            "Upgrade-Insecure-Requests": "1",
        }

        res = requests.get(ieee_url, headers=headers, timeout=10)
        
        if res.status_code != 200:
            return json.dumps({
                "status": "error",
                "message": f"Failed to fetch page. Status: {res.status_code}",
                "ieee_url":  ieee_url
            })

        soup = BeautifulSoup(res.text, "html.parser")

        # 1.Best method: meta tag
        meta = soup.find("meta", {"name": "citation_doi"})
        if meta and meta.get("content"):
            doi = meta["content"].strip()
            return json.dumps({
                "status": "success",
                "doi_url":  f"https://doi.org/{doi}",
                "method":  "meta_tag",
                "ieee_url": ieee_url
            })

        # 2.Fallback:  any text containing doi.org
        all_text = soup.get_text()
        if "doi.org" in all_text: 
            lines = [line.strip() for line in all_text.splitlines() if "doi.org" in line]
            if lines: 
                # Try to extract clean DOI URL
                doi_match = re.search(r'doi\.org/(10\.\S+)', lines[0])
                if doi_match:
                    doi = doi_match.group(1)
                    return json.dumps({
                        "status": "success",
                        "doi_url": f"https://doi.org/{doi}",
                        "method": "text_search",
                        "ieee_url": ieee_url
                    })

        # 3.Last resort: look for JSON data containing DOI
        if "xplGlobal.document.metadata" in res.text:
            pattern = r'xplGlobal\.document\.metadata\s*=\s*({.*?});'
            match = re.search(pattern, res.text, re.DOTALL)
            if match:
                try:
                    json_data = json.loads(match.group(1))
                    if 'doi' in json_data: 
                        doi = json_data['doi']
                        return json.dumps({
                            "status": "success",
                            "doi_url": f"https://doi.org/{doi}",
                            "method": "javascript_metadata",
                            "ieee_url": ieee_url
                        })
                except json.JSONDecodeError:
                    pass
        
        # No DOI found - return as string, not dict
        return json.dumps({
            "status": "not_found",
            "message":  "No DOI found on the provided IEEE page.",
            "ieee_url": ieee_url
        })

    except requests.Timeout:
        return json.dumps({
            "status": "error",
            "message": "Request timeout while fetching IEEE page.",
            "ieee_url": ieee_url
        })
    except requests.RequestException as e:
        return json.dumps({
            "status": "error",
            "message": f"Network error:  {str(e)}",
            "ieee_url":  ieee_url
        })
    except Exception as e:
        return json.dumps({
            "status": "error",
            "message": f"Unexpected error: {str(e)}",
            "ieee_url": ieee_url
        })