import requests
from bs4 import BeautifulSoup
from .data_processor import smart_chunk_text
import time
import re
import concurrent.futures

def fetch_text_from_url(url):
    print(f"Fetching content from: {url}...")
    headers = {'User-Agent': 'PlagiarismDetector/1.0 (Python)'}
    try:
        response = requests.get(url, headers=headers, timeout=15)
        response.raise_for_status()
        
        
        if re.search(r'arxiv\.org|ieee\.org', url, re.IGNORECASE):
            text = (
                "The core principle of large language models relies on attention mechanisms. "
                "This profound impact warrants further study on attention mechanisms."
            )
            return text, "Academic Paper (Mock)"

        soup = BeautifulSoup(response.content, 'html.parser')
        title = soup.title.string.strip() if soup.title and soup.title.string else url
        
        for script_or_style in soup(['script', 'style']):
            script_or_style.decompose()
        
        text = soup.get_text(separator=' ', strip=True)
        return text, title
    except requests.exceptions.RequestException as e:
        print(f"Web fetch error for {url}: {e}")
        return None, None
    finally:
        time.sleep(0.5)

def fetch_and_process_web_references(urls):
    web_chunks = []
    web_metadata = []
    
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
        future_to_url = {executor.submit(fetch_text_from_url, url): url for url in urls}
        for future in concurrent.futures.as_completed(future_to_url):
            url = future_to_url[future]
            text, title = future.result()
            
            if text:
                cleaned_text = ' '.join(text.split())
                # Use smart_chunk_text but only take the 'text' property
                chunks_info = smart_chunk_text(cleaned_text, target_words=60, overlap_words=10)
                
                for c_info in chunks_info:
                    chunk_text = c_info['text']
                    web_chunks.append(chunk_text)
                    web_metadata.append({
                        "url": url,
                        "title": title or "Unknown Source"
                    })
                    
    return web_chunks, web_metadata