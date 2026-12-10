from langchain.tools import tool
import requests
from bs4 import BeautifulSoup

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
    "Accept": "*/*"
}

SCI_HUB_DOMAINS = [
    "https://sci-hub.se/",
    "https://sci-hub.st/",
    "https://sci-hub.ru/"
]

def find_pdf_in_html(html):
    soup = BeautifulSoup(html, "html.parser")

    iframe = soup.find("iframe")
    if iframe and iframe.get("src"):
        return iframe["src"]

    embed = soup.find("embed")
    if embed and embed.get("src"):
        return embed["src"]

    obj = soup.find("object")
    if obj and obj.get("data"):
        return obj["data"]

    return None

def is_pdf_response(resp):
    ct = resp.headers.get("Content-Type", "").lower()
    if "pdf" in ct:
        return True

    try:
        return resp.content.startswith(b"%PDF")
    except Exception:
        return False


@tool("get_scihub_pdf", return_direct=False)
def get_scihub_pdf(doi_url: str) -> dict:
    """
    Given a DOI URL, attempt to retrieve a Sci Hub PDF URL.
    Returns structured JSON only.
    """

    doi = doi_url.split("doi.org/")[-1] if "doi.org/" in doi_url else doi_url

    for domain in SCI_HUB_DOMAINS:
        landing = domain.rstrip("/") + "/" + doi

        try:
            html_resp = requests.get(landing, headers=HEADERS, timeout=15)
            if html_resp.status_code != 200:
                continue

            pdf_url = find_pdf_in_html(html_resp.text)
            if not pdf_url:
                continue

            if pdf_url.startswith("//"):
                pdf_url = "https:" + pdf_url
            elif pdf_url.startswith("/"):
                pdf_url = domain.rstrip("/") + pdf_url

            pdf_resp = requests.get(
                pdf_url,
                headers=HEADERS,
                timeout=15,
                allow_redirects=True
            )

            if pdf_resp.status_code == 200 and is_pdf_response(pdf_resp):
                return {
                    "status": "success",
                    "pdf_url": pdf_url,
                    "source": domain
                }

        except Exception:
            continue

    return {
        "status": "not_found",
        "message": "No valid PDF found on Sci Hub"
    }
