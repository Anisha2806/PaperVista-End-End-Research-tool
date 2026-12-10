import torch
from sentence_transformers import SentenceTransformer
from backend.src.config import SENTENCE_MODEL_NAME

class TextEncoder:
    def __init__(self, model_name=SENTENCE_MODEL_NAME):
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.model = self._load_model(model_name)
    
    def _load_model(self, model_name):
        print(f"Loading S-BERT Model: {model_name} on {self.device}...")
        try:
            model = SentenceTransformer(
                model_name, 
                device=self.device,
                model_kwargs={"torch_dtype": torch.float16} 
            )
            
            if hasattr(torch, "compile"):
                try:
                    model = torch.compile(model)
                except Exception:
                    pass
                    
            print(f"Model loaded successfully on {self.device} in FP16.")
            return model
        except Exception as e:
            print(f"Error loading model: {e}")
            return None

    def get_embeddings(self, texts):
        if not self.model or not texts:
            return None
            
        embeddings = self.model.encode(
            texts, 
            convert_to_tensor=True, 
            device=self.device, 
            batch_size=128,
            show_progress_bar=True
        )
        return embeddings