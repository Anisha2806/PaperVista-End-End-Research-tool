import os
import uuid
import math
from docx import Document
from docx.shared import Pt, RGBColor
from docx.enum.text import WD_COLOR_INDEX
from io import BytesIO
from difflib import SequenceMatcher
from backend.src.config import (
    CHUNK_TARGET_WORDS, 
    CHUNK_OVERLAP_WORDS,
    SEMANTIC_THRESHOLD, 
    STRONG_MATCH_THRESHOLD,
    MIN_DOMAIN_MATCH_CHUNKS,
    MAX_WEB_RESULTS_PER_CHUNK,
    MAX_SEARCH_QUERIES
)
from backend.src.data_processor import process_file_to_chunks, preprocess_text, clean_text_for_analysis
from backend.src.auto_searcher import fetch_web_results
from backend.src.web_scraper import fetch_and_process_web_references
from backend.src.encoder import TextEncoder
from backend.src.similarity_checker import compare_semantic_embeddings
import concurrent.futures
from urllib.parse import urlparse

class PlagiarismEngine:
    def __init__(self):
        self.encoder = TextEncoder()
        self._search_cache = {}

    def run(self, suspect_file_path):
        # 1. Text Preprocessing & Smart Chunking
        # process_file_to_chunks now returns list of {text, start_index, end_index}
        chunks_info = process_file_to_chunks(suspect_file_path)
        if not chunks_info:
            return self._empty_response()

        full_text = " ".join([c['text'] for c in chunks_info])
        word_count = len(full_text.split())
        char_count = len(full_text)

        # 2. Parallel Chunk Analysis & Web Search
        # To stay under 5 mins, we limit search queries and parallelize
        unique_chunks = list(set([c['text'] for c in chunks_info]))
        # Limit search queries for speed
        search_chunks = unique_chunks[:MAX_SEARCH_QUERIES]
        
        all_web_urls = set()
        with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
            future_to_chunk = {executor.submit(fetch_web_results, [chunk]): chunk for chunk in search_chunks}
            for future in concurrent.futures.as_completed(future_to_chunk):
                urls = future.result()
                if urls:
                    all_web_urls.update(urls[:MAX_WEB_RESULTS_PER_CHUNK])

        # 3. Source Retrieval & Paragraph Embeddings
        reference_chunks, reference_metadata = fetch_and_process_web_references(list(all_web_urls))

        if not reference_chunks:
            return self._unique_response(chunks_info, word_count, char_count)

        # 4. Semantic Similarity Matching (Batch Embedding Generation)
        suspect_texts = [c['text'] for c in chunks_info]
        suspect_emb = self.encoder.get_embeddings(suspect_texts)
        ref_emb = self.encoder.get_embeddings(reference_chunks)
        
        # Cosine similarity matrix
        similarity_matrix = compare_semantic_embeddings(suspect_emb, ref_emb)

        # 5. Multi-Chunk Source Validation
        # sources_map: {url: {id, title, url, domain, matched_chunks: set(suspect_idx), matched_words: 0}}
        sources_map = {}
        domain_to_urls = {}
        
        matches = []
        for i, suspect_chunk in enumerate(chunks_info):
            # Find best match in reference
            best_ref_idx = similarity_matrix[i].argmax()
            best_score = similarity_matrix[i][best_ref_idx]
            
            if best_score > SEMANTIC_THRESHOLD:
                ref_meta = reference_metadata[best_ref_idx]
                url = ref_meta['url']
                domain = urlparse(url).netloc
                
                if url not in sources_map:
                    sources_map[url] = {
                        'id': len(sources_map) + 1,
                        'title': ref_meta.get('title', 'Web Source'),
                        'url': url,
                        'domain': domain,
                        'matched_chunks': set(),
                        'matched_words': 0,
                        'similarity': 0,
                        'preview': reference_chunks[best_ref_idx][:200]
                    }
                
                sources_map[url]['matched_chunks'].add(i)
                
                if domain not in domain_to_urls:
                    domain_to_urls[domain] = set()
                domain_to_urls[domain].add(url)
                
                matches.append({
                    'suspect_idx': i,
                    'ref_idx': best_ref_idx,
                    'score': float(best_score),
                    'url': url,
                    'domain': domain
                })

        # Filter sources by multi-chunk validation (2+ chunks per domain)
        valid_domains = {d for d, urls in domain_to_urls.items() if sum(len(sources_map[u]['matched_chunks']) for u in urls) >= MIN_DOMAIN_MATCH_CHUNKS}
        
        # 6. Final Result Construction
        final_segments = []
        plagiarized_words = 0
        final_sources_map = {}
        formatted_matches = []
        
        # Sort matches by score to prioritize better matches for a chunk
        matches.sort(key=lambda x: x['score'], reverse=True)
        chunk_to_best_match = {}
        for m in matches:
            if m['suspect_idx'] not in chunk_to_best_match and m['domain'] in valid_domains:
                chunk_to_best_match[m['suspect_idx']] = m

        for i, chunk in enumerate(chunks_info):
            if i in chunk_to_best_match:
                m = chunk_to_best_match[i]
                url = m['url']
                if url not in final_sources_map:
                    final_sources_map[url] = sources_map[url].copy()
                    # Clean up non-serializable fields
                    if 'matched_chunks' in final_sources_map[url]:
                        del final_sources_map[url]['matched_chunks']
                    if 'domain' in final_sources_map[url]:
                        del final_sources_map[url]['domain']
                    final_sources_map[url]['id'] = len(final_sources_map) + 1
                
                sid = final_sources_map[url]['id']
                score = m['score']
                is_exact = score > STRONG_MATCH_THRESHOLD
                
                match_info = {
                    'text': chunk['text'],
                    'status': 'plagiarized',
                    'match_type': 'exact' if is_exact else 'partial',
                    'score': round(score * 100, 2),
                    'source_id': sid,
                    'start_index': chunk['start_index'],
                    'end_index': chunk['end_index']
                }
                final_segments.append(match_info)
                
                # For HTML report
                formatted_matches.append({
                    "text": chunk['text'],
                    "level": "high" if is_exact else "medium",
                    "type": "SEMANTIC",
                    "score": round(score * 100, 2)
                })
                
                # Update source similarity stats
                chunk_word_count = len(chunk['text'].split())
                final_sources_map[url]['matched_words'] += chunk_word_count
                plagiarized_words += chunk_word_count
            else:
                final_segments.append({
                    'text': chunk['text'],
                    'status': 'unique',
                    'start_index': chunk['start_index'],
                    'end_index': chunk['end_index']
                })

        total_plagiarism = round((plagiarized_words / max(1, word_count)) * 100)
        
        # Calculate source percentages
        final_sources_list = []
        for url, data in final_sources_map.items():
            data['similarity'] = round((data['matched_words'] / max(1, word_count)) * 100)
            final_sources_list.append(data)
        
        final_sources_list.sort(key=lambda x: x['similarity'], reverse=True)

        return {
            'summary': {
                'total_plagiarism': total_plagiarism,
                'sources_count': len(final_sources_list),
                'word_count': word_count,
                'char_count': char_count,
                'exact_match': round(sum(1 for s in final_segments if s.get('match_type') == 'exact') / max(1, len(chunks_info)) * 100),
                'partial_match': round(sum(1 for s in final_segments if s.get('match_type') == 'partial') / max(1, len(chunks_info)) * 100),
                'unique': 100 - total_plagiarism
            },
            'segments': final_segments,
            'sources': final_sources_list,
            'score': total_plagiarism,
            'matches': formatted_matches,
            'report_file': self._generate_report(full_text, formatted_matches, total_plagiarism),
            'report_docx': self._generate_docx_report(final_segments, total_plagiarism)
        }

    def _empty_response(self):
        return {
            'summary': {'total_plagiarism': 0, 'sources_count': 0, 'word_count': 0, 'char_count': 0, 'unique': 100},
            'segments': [],
            'sources': [],
            'score': 0
        }

    def _unique_response(self, chunks_info, word_count, char_count):
        return {
            'summary': {
                'total_plagiarism': 0, 
                'sources_count': 0, 
                'word_count': word_count, 
                'char_count': char_count, 
                'unique': 100,
                'exact_match': 0,
                'partial_match': 0
            },
            'segments': [{**c, 'status': 'unique'} for c in chunks_info],
            'sources': [],
            'score': 0
        }

    def _generate_docx_report(self, segments, score):
        doc = Document()
        doc.add_heading("Plagiarism Analysis Result", 0)

        p_score = doc.add_paragraph()
        run_score = p_score.add_run(f"Total Score: {score}%")
        run_score.bold = True
        run_score.font.size = Pt(14)

        doc.add_paragraph("_" * 50)

        p = doc.add_paragraph()
        for seg in segments:
            text = seg["text"] + " "
            run = p.add_run(text)

            if seg["status"] != "unique":
                if seg["match_type"] == "exact":
                    run.font.highlight_color = WD_COLOR_INDEX.PINK
                else:
                    run.font.highlight_color = WD_COLOR_INDEX.YELLOW

        buffer = BytesIO()
        doc.save(buffer)
        buffer.seek(0)

        report_name = f"plagiarism_report_{uuid.uuid4().hex}.docx"
        return {"name": report_name, "content": buffer.getvalue()}

    def _generate_report(self, text, matches, score):
        colors = {"high": "#fecaca", "medium": "#fde68a"}
        annotated = text

        report_name = f"plagiarism_report_{uuid.uuid4().hex}.html"

        for m in sorted(matches, key=lambda x: len(x["text"]), reverse=True):
            highlight = f"<span style='background:{colors.get(m['level'], '#f3f4f6')};' title='{m['type']}'>{m['text']}</span>"
            annotated = annotated.replace(m["text"], highlight)

        html_content = f"""
        <html>
        <body style="font-family: sans-serif; padding: 20px; line-height: 1.6;">
            <h2>Plagiarism Analysis Result</h2>
            <p><strong>Total Score: {score}%</strong></p>
            <hr>
            <div>{annotated}</div>
        </body>
        </html>
        """
        return {"name": report_name, "html": html_content}