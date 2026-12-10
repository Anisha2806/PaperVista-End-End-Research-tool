from googleapiclient.discovery import build
import random
import logging
from backend.src.config import MAX_SEARCH_QUERIES, MAX_WEB_RESULTS_PER_CHUNK

# Silence the discovery cache INFO logs
logging.getLogger('googleapiclient.discovery_cache').setLevel(logging.ERROR)

API_KEY = "AIzaSyAHYEq-cGRYI_O-xUqwYyfVpusr0GCCQL8"
CSE_ID = "020bea6ec470c4189"

def generate_search_queries(chunks):
    """
    Extracts key phrases and creates optimized search queries for chunks.
    """
    if not chunks:
        return []
    
    # Preprocessing: remove very short chunks
    valid_chunks = [c for c in chunks if len(c.split()) > 10]
    if not valid_chunks:
        valid_chunks = chunks
        
    total_chunks = len(valid_chunks)
    if total_chunks == 0:
        return []

    # Strategy: Select most complex/unique chunks to search
    if total_chunks <= MAX_SEARCH_QUERIES:
        selected_chunks = valid_chunks
    else:
        # Sort by average word length as a proxy for complexity/uniqueness
        selected_chunks = sorted(valid_chunks, key=lambda c: sum(len(w) for w in c.split())/len(c.split()), reverse=True)[:MAX_SEARCH_QUERIES]

    queries = []
    # Stopwords to filter out from query to make it more specific
    stopwords = {"the", "is", "at", "which", "on", "in", "a", "an", "and", "or", "for", "to", "of", "with", "as", "by", "this", "that"}
    
    for chunk in selected_chunks:
        words = chunk.split()
        # Create a more specific query by taking a meaningful span
        # Google search works best with 10-20 words
        query_words = [w for w in words if w.lower() not in stopwords]
        query = " ".join(query_words[:25]) # Limit to 25 words
        if query:
            queries.append(query)
        
    return queries

def fetch_web_results(suspect_chunks):
    """
    Performs Google Custom Search for provided chunks and returns top URLs.
    """
    search_terms = generate_search_queries(suspect_chunks)
    service = build("customsearch", "v1", developerKey=API_KEY, cache_discovery=False)
    all_urls = set()
    
    # Use a small cache for the session to avoid duplicate queries
    seen_queries = set()
    
    for term in search_terms:
        if term in seen_queries or not term.strip():
            continue
        seen_queries.add(term)
        
        try:
            res = service.cse().list(
                q=term,
                cx=CSE_ID,
                num=MAX_WEB_RESULTS_PER_CHUNK
            ).execute()
            if 'items' in res:
                for item in res['items']:
                    all_urls.add(item['link'])
        except Exception as e:
            # Silently continue on API limits or network errors
            continue
            
    return list(all_urls)