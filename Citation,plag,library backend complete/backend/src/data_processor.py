import PyPDF2
from docx import Document
from nltk.tokenize import sent_tokenize
import nltk
import os
import re

try:
    nltk.data.find('tokenizers/punkt')
except LookupError:
    nltk.download('punkt')
except Exception as e:
    print(f"Warning: NLTK punkt download check failed: {e}")

def extract_text_from_pdf(filepath):
    text = ""
    try:
        with open(filepath, 'rb') as file:
            reader = PyPDF2.PdfReader(file)
            for page in reader.pages:
                text += page.extract_text() or ''
        return text
    except Exception as e:
        print(f"Error processing PDF {filepath}: {e}")
        return ""

def extract_text_from_docx(filepath):
    try:
        doc = Document(filepath)
        return "\n".join([para.text for para in doc.paragraphs])
    except Exception as e:
        print(f"Error processing DOCX {filepath}: {e}")
        return ""

def preprocess_text(text):
    """
    Standardizes text for NLP processing.
    """
    if not text:
        return ""
    # Lowercase
    text = text.lower()
    # Normalize whitespace
    text = ' '.join(text.split())
    # Remove punctuation for similarity but keep it for segmentation if needed
    # For now, we normalize it for clean comparison
    return text

def smart_chunk_text(text, target_words=60, overlap_words=10):
    """
    Splits text into semantic chunks with word overlap and character index mapping.
    """
    if not text:
        return []
    
    # Normalize whitespace but keep character positions as much as possible
    # Actually, to maintain indices, we should work with the original text
    words_with_offsets = []
    for match in re.finditer(r'\S+', text):
        words_with_offsets.append({
            'word': match.group(),
            'start': match.start(),
            'end': match.end()
        })
    
    if not words_with_offsets:
        return []

    chunks = []
    i = 0
    while i < len(words_with_offsets):
        end_idx = min(i + target_words, len(words_with_offsets))
        chunk_words = words_with_offsets[i:end_idx]
        
        chunk_text = text[chunk_words[0]['start']:chunk_words[-1]['end']]
        chunks.append({
            'text': chunk_text,
            'start_index': chunk_words[0]['start'],
            'end_index': chunk_words[-1]['end']
        })
        
        if end_idx == len(words_with_offsets):
            break
            
        i += (target_words - overlap_words)
        
    return chunks

def process_file_to_chunks(filepath):
    """
    Reads file and returns smart semantic chunks with index mapping.
    """
    extension = os.path.splitext(filepath)[1].lower()
    raw_text = ""
    if extension == '.pdf':
        raw_text = extract_text_from_pdf(filepath)
    elif extension == '.docx':
        raw_text = extract_text_from_docx(filepath)
    elif extension == '.txt':
        try:
            with open(filepath, 'r', encoding='utf-8', errors='ignore') as f:
                raw_text = f.read()
        except:
            return []
    
    if not raw_text:
        return []

    # Basic cleaning
    raw_text = "".join(ch for ch in raw_text if ch.isprintable() or ch in '\n\t')
    
    # Return smart chunks
    return smart_chunk_text(raw_text)

def clean_text_for_analysis(text):
    """
    Aggressive cleaning for comparison logic (removes punctuation, lowercases).
    """
    if not text:
        return ""
    text = text.lower()
    
    text = re.sub(r'[^a-z0-9\s]', '', text)
    
    return ' '.join(text.split())