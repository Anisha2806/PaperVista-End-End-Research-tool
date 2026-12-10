import os
import re
import torch
# 🔥 FORCE CPU MODE FOR CUDA-SAVED MODELS
torch.cuda.is_available = lambda: False
torch.serialization.default_restore_location = lambda storage, loc: storage
from pathlib import Path
from gector import GECToR, predict, load_verb_dict
from transformers import AutoTokenizer

class GectorGrammarEngine:
    def __init__(self, model_filename="roberta_1_gectorv2.th"):
        self.root_dir = Path(__file__).resolve().parent.parent.parent
        
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        
        model_path = str(self.root_dir / "backend" / model_filename)
        vocab_path = str(self.root_dir / "data" / "output_vocabulary")
        verb_dict_path = str(self.root_dir / "data" / "verb-form-vocab.txt")

        self.gector_model = GECToR.from_official_pretrained(
            model_path, 
            transformer_model='roberta-base',
            vocab_path=vocab_path,
            special_tokens_fix=1 
        ).to(self.device)
        
        self.tokenizer = AutoTokenizer.from_pretrained(
            'roberta-base', 
            add_prefix_space=True
        )
        self.encode, self.decode = load_verb_dict(verb_dict_path)

        print(f"✅ Local GECToR Engine initialized on {self.device}.")

    def _clean_spacing(self, text: str) -> str:
        """Utility to fix punctuation artifacts and white space issues."""
        text = re.sub(r"[ \t]+", " ", text)
        text = re.sub(r"\s+([,.!?;:])", r"\1", text)
        return text.strip()

    def _gector_fix(self, text: str):
        """Neural Grammar Correction using local GECToR."""
        if not text.strip():
            return text, 0
            
        srcs = [text] 
        
        corrected_list = predict(
            self.gector_model, 
            self.tokenizer, 
            srcs, 
            self.encode, 
            self.decode, 
            n_iteration=5
        )
        
        corrected_text = corrected_list[0]
        
        original_words = text.split()
        fixed_words = corrected_text.split()
        edits = abs(len(fixed_words) - len(original_words)) + \
                sum(1 for w1, w2 in zip(original_words, fixed_words) if w1 != w2)
        
        return self._clean_spacing(corrected_text), edits

    def check(self, text: str):
        """Main entry point for the FastAPI backend."""
        if not text or not text.strip():
            return {"corrected_preview": "", "error_count": 0, "score": 100}

        paragraphs = text.splitlines()
        final_paras = []
        total_errors = 0

        for para in paragraphs:
            if not para.strip():
                final_paras.append("")
                continue

            fixed_text, edits = self._gector_fix(para)
            total_errors += edits
            final_paras.append(fixed_text)

        final_text = "\n".join(final_paras)
        
        score = max(10, 100 - (total_errors * 1.5))

        return {
            "original_text": text,
            "corrected_preview": final_text,
            "error_count": total_errors,
            "score": round(score, 1),
            "status": "Success (Local Engine)"
        }