import torch
from sentence_transformers import util

def compare_semantic_embeddings(suspect_embeddings, reference_embeddings):
    """
    Computes cosine similarity between two sets of embeddings.
    """
    if suspect_embeddings is None or reference_embeddings is None:
        return None
    # util.cos_sim returns a tensor of size (len(suspect), len(ref))
    cosine_scores = util.cos_sim(suspect_embeddings, reference_embeddings)
    # Convert to numpy for easier indexing in plagiarism engine if needed
    return cosine_scores.cpu().numpy()

def find_semantic_matches(suspect_chunks, reference_chunks, similarity_matrix, threshold=0.85):
    if similarity_matrix is None:
        return []
        
    semantic_matches = []
    
    
    for i in range(similarity_matrix.size(0)):
        
        best_score, best_idx = torch.max(similarity_matrix[i], dim=0)
        score = best_score.item()
        idx = best_idx.item()
        
       
        
        if score >= threshold:
            
            confidence = "high" if score > 0.70 else "medium"
            
            semantic_matches.append({
                "suspect_chunk_index": i,
                "reference_chunk_index": idx,
                "similarity_score": score,
                "type": f"SEMANTIC ({confidence.upper()})",
                "suspect_text": suspect_chunks[i],
                "reference_text": reference_chunks[idx],
                "confidence": confidence
            })
            
    return semantic_matches

def generate_full_report(semantic_matches, lexical_matches, total_suspect_chunks):
    
    return ""
    all_matches = semantic_matches + lexical_matches
    if not all_matches:
        print("Plagiarism Status: NO PLAGIARISM DETECTED")
        return ""
    plagiarized_chunks = set([m['suspect_chunk_index'] for m in all_matches])
    plagiarism_ratio = len(plagiarized_chunks) / total_suspect_chunks
    print(f"Plagiarism Likely: {len(plagiarized_chunks)}/{total_suspect_chunks} chunks flagged")
    print(f"Plagiarism Coverage Ratio: {plagiarism_ratio * 100:.2f}%")
    print("Detailed Matches (Top 5 by Score):")
    top_matches = sorted(all_matches, key=lambda x: x['similarity_score'], reverse=True)[:5]
    for match in top_matches:
        score_type = match['type']
        if match['similarity_score'] > 0.95 and match['type'] == 'LEXICAL (DIRECT/GLOBAL)':
            score_type = "GLOBAL/DIRECT"
        print(f"\nScore: {match['similarity_score'] * 100:.2f}% ({score_type})")
        print(f"Suspect (Chunk {match['suspect_chunk_index'] + 1}): \"{match['suspect_text'][:80]}...\"")
        print(f"Source (Chunk {match['reference_chunk_index'] + 1}): \"{match['reference_text'][:80]}...\"")
    return ""
