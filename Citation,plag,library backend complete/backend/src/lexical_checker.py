import numpy as np
from backend.src.config import MATCH_MIN_WORDS
from backend.src.data_processor import clean_text_for_analysis
import re

def generate_shingles(text, n=3):
    
    cleaned_text = clean_text_for_analysis(text)
    words = cleaned_text.split()
    if len(words) < n:
        
        return {cleaned_text} if cleaned_text else set()
    shingles = set()
    for i in range(len(words) - n + 1):
        shingle = " ".join(words[i:i + n])
        shingles.add(shingle)
    return shingles

def jaccard_similarity(set1, set2):
    if not set1 and not set2:
        return 0.0
    union = len(set1.union(set2))
    if union == 0:
        return 0.0
    return len(set1.intersection(set2)) / union

def perform_lexical_check(suspect_chunks, reference_chunks):
    
    suspect_shingles = [generate_shingles(chunk) for chunk in suspect_chunks]
    reference_shingles = [generate_shingles(chunk) for chunk in reference_chunks]
    
    matches = []
    
    
    for i, s_set in enumerate(suspect_shingles):
        best_match = None
        best_score = 0.0
        
        for j, r_set in enumerate(reference_shingles):
            score = jaccard_similarity(s_set, r_set)
            if score > best_score:
                best_score = score
                best_match = j
        
        if best_score >= 0.60:
             matches.append({
                "suspect_chunk_index": i,
                "reference_chunk_index": best_match,
                "similarity_score": best_score,
                "type": "LEXICAL (DIRECT)",
                "suspect_text": suspect_chunks[i],
                "reference_text": reference_chunks[best_match]
            })
            
    return matches

def find_lexical_matches(suspect_chunks, reference_chunks, lexical_matrix, threshold=0.60):
    y
    return [] 

