from pydantic import BaseModel, Field, field_validator
from typing import Optional
from typing import Dict, List, Any
import json

class StructuredResponse(BaseModel):
    """
    Structured response format for research queries.
    All fields must be filled based on tool outputs, not training data.
    """
    
    title: str = Field(
        description="A concise title summarizing the research query and findings"
    )
    
    overview: str = Field(
        description="A brief overview of what was searched and what tools were used"
    )
    
    answer: str = Field(
        description="The main answer to the user's query based on tool results"
    )
    
    findings: Any = Field(
        description="Detailed findings from the research. Can be a dict or string with key insights."
    )
    
    confidence_level: str = Field(
        description="Confidence level:  High (all from tool results), Medium (mostly tools), Low (mixed with knowledge), or None (no tool results)"
    )
    
    conclusion: str = Field(
        description="Summary conclusion and any caveats about the information"
    )
    
    sources: List[str] = Field(
        default_factory=list,
        description="List of source URLs - MUST come from tool results only. Never include URLs from training data."
    )
    
    tools_used: List[str] = Field(
        default_factory=list,
        description="List of tools that were actually called (e.g., web_search, arxiv_search, ieee_doi_extractor)"
    )
    
    doi_urls: Optional[List[str]] = Field(
        default=None,
        description="List of DOI URLs extracted from papers"
    )
    
    pdf_urls: Optional[List[str]] = Field(
        default=None,
        description="List of PDF URLs for papers"
    )
    
    paper_summaries: Optional[List[str]] = Field(
        default=None,
        description="Summaries of papers found through search tools"
    )
    
    @field_validator('sources', mode='before')
    @classmethod
    def validate_sources(cls, v):
        """Ensure sources is always a list."""
        if v is None:
            return []
        if isinstance(v, str):
            return [v] if v else []
        if isinstance(v, list):
            return [str(item) for item in v if item]
        return []
    
    @field_validator('tools_used', mode='before')
    @classmethod
    def validate_tools_used(cls, v):
        """Ensure tools_used is always a list."""
        if v is None:
            return []
        if isinstance(v, str):
            return [v] if v else []
        if isinstance(v, list):
            return [str(item) for item in v if item]
        return []
    
    @field_validator('confidence_level', mode='before')
    @classmethod
    def validate_confidence(cls, v):
        """Validate and normalize confidence level."""
        if v is None:
            return "None"
        
        confidence_str = str(v).lower()
        
        if "high" in confidence_str: 
            return "High"
        elif "medium" in confidence_str: 
            return "Medium"
        elif "low" in confidence_str:
            return "Low"
        else:
            return "None"
    
    class Config:
        json_schema_extra = {
            "example": {
                "title": "Recent IEEE Papers on Transformers",
                "overview": "Searched IEEE Xplore using web_search tool for transformer architecture papers",
                "answer": "Found 5 recent papers on transformer architectures from IEEE Xplore...",
                "findings": {
                    "total_papers": 5,
                    "date_range": "2023-2024",
                    "key_topics": ["attention mechanisms", "efficiency", "scalability"]
                },
                "confidence_level": "High",
                "conclusion": "All results verified through web search tools",
                "sources": [
                    "https://ieeexplore.ieee.org/document/12345",
                    "https://ieeexplore.ieee.org/document/67890"
                ],
                "tools_used": ["web_search", "ieee_doi_extractor"],
                "doi_urls": ["https://doi.org/10.1109/example"],
                "pdf_urls": [],
                "paper_summaries":  ["Paper 1 discusses...", "Paper 2 presents..."]
            }
        }


class ResearchRequest(BaseModel):
    query: str
    session_id: Optional[str] = None
    uid: str

class ResearchResponse(BaseModel):
    session_id: str
    title: str
    chat_name: str
    overview: str
    answer: str
    findings: str
    confidence_level: str
    conclusion: str
    sources:  List[str] = Field(default_factory=list)
    tools_used: List[str] = Field(default_factory=list)
    doi_urls: List[str] = Field(default_factory=list)
    pdf_urls: List[str] = Field(default_factory=list)
    paper_summaries: List[str] = Field(default_factory=list)
    raw_output: str
    message_count: int

    @field_validator('findings', mode='before')
    @classmethod
    def validate_findings(cls, v):
        """Convert findings to string if it's a dict or None."""
        if v is None:
            return ""
        if isinstance(v, dict):
            return json.dumps(v, indent=2)
        return str(v)
    
    @field_validator('sources', 'tools_used', 'doi_urls', 'pdf_urls', 'paper_summaries', mode='before')
    @classmethod
    def validate_list_fields(cls, v):
        """Ensure list fields are always lists."""
        if v is None:
            return []
        if isinstance(v, str):
            return [v] if v else []
        if isinstance(v, list):
            return v
        return [str(v)]
    
    @field_validator('title', 'overview', 'answer', 'confidence_level', 'conclusion', mode='before')
    @classmethod
    def validate_string_fields(cls, v):
        """Ensure string fields are always strings."""
        if v is None:
            return ""
        if isinstance(v, dict):
            return json.dumps(v, indent=2)
        return str(v)


class SessionHistoryResponse(BaseModel):
    session_id: str
    chat_name: str  
    uid: str
    created_at: str
    updated_at: str
    message_count: int
    messages: list[dict]

class SessionSummary(BaseModel):
    session_id: str
    chat_name: str  
    uid: str
    created_at: str
    updated_at: str
    message_count: int

class UserSessionsResponse(BaseModel):
    uid: str
    session_count: int
    sessions: list[SessionSummary]

class DeleteSessionResponse(BaseModel):
    message: str
    session_id: str