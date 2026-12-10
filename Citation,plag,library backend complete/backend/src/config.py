SENTENCE_MODEL_NAME = 'all-MiniLM-L6-v2'
SEMANTIC_THRESHOLD = 0.85  # Higher precision as required
STRONG_MATCH_THRESHOLD = 0.90 # High similarity matches

CHUNK_TARGET_WORDS = 60 # 40-80 range
CHUNK_OVERLAP_WORDS = 10 # Required overlap

MAX_WEB_RESULTS_PER_CHUNK = 5 # Required limit
MAX_SEARCH_QUERIES = 20 # Limit to keep runtime low

MIN_DOMAIN_MATCH_CHUNKS = 2 # Required for source validation
MATCH_MIN_WORDS = 10 # Required for precise matching

IMAGE_HASH_SIZE = 8
IMAGE_THRESHOLD = 5
