import json
import os
import requests
from citeproc import CitationStylesBibliography, CitationStylesStyle, Citation, CitationItem, formatter
from citeproc.source.json import CiteProcJSON

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def search_ieee_papers(query: str, limit: int = 10):
    url = "https://api.crossref.org/works"
    params = {
        "query": query,
        "filter": "member:263",  # 263 is the Member ID for IEEE
        "rows": limit
    }

    r = requests.get(url, params=params, timeout=10)
    if r.status_code != 200:
        return []

    items = r.json()["message"]["items"]
    results = []

    for item in items:
        # Double check publisher just in case, though filter should be sufficient
        publisher = item.get("publisher", "")
        # if "ieee" not in publisher.lower():
        #     continue

        title = item.get("title", [])
        if not title:
            continue

        results.append({
            "doi": item.get("DOI"),
            "title": title[0],
            "authors": ", ".join(
                a.get("family", "")
                for a in item.get("author", [])
            ),
            "year": item.get("issued", {}).get("date-parts", [[None]])[0][0],
            "publisher": publisher # Added for debugging/verification
        })

    return results



def fetch_ieee_metadata_by_doi(doi: str):
    url = f"https://api.crossref.org/works/{doi}"
    r = requests.get(url, timeout=10)
    if r.status_code != 200:
        return None

    meta = r.json()["message"]
    if "ieee" not in meta.get("publisher", "").lower():
        return None

    return meta


def crossref_to_csl(meta):
    return {
        "id": meta["DOI"],
        "type": "article-journal",
        "title": meta["title"][0],
        "author": [
            {"family": a.get("family"), "given": a.get("given")}
            for a in meta.get("author", [])
        ],
        "issued": {
            "date-parts": [meta["issued"]["date-parts"][0]]
        },
        "container-title": meta.get("container-title", ["IEEE"])[0],
        "DOI": meta["DOI"],
        "URL": meta.get("URL")
    }


def generate_multiple_citations(items: list[dict], style: str) -> list[str]:
    style_path = os.path.join(BASE_DIR, "csl_styles", f"{style}.csl")

    source = CiteProcJSON(items)
    style_obj = CitationStylesStyle(style_path, validate=False)
    bibliography = CitationStylesBibliography(style_obj, source, formatter.plain)

    citation_items = [CitationItem(item["id"]) for item in items]
    bibliography.register(Citation(citation_items))

    return [str(entry) for entry in bibliography.bibliography()]
