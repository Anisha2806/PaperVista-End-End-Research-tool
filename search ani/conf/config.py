import os
from dotenv import load_dotenv
from langchain_openai import AzureChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import PydanticOutputParser
from langchain.agents import create_tool_calling_agent, AgentExecutor
from motor.motor_asyncio import AsyncIOMotorClient
from typing import Optional

# Import tool definitions
from tools.serp_search import serphouse_search
from tools.arxiv_search import arxiv_search
from tools.iee_doi_extractor import ieee_doi_extractor
from tools.get_pdf_url import get_scihub_pdf
from schema.core_schema import StructuredResponse

load_dotenv()

# MongoDB configuration
MONGODB_URL = os.getenv("MONGODB_URL", "mongodb://localhost:27017")
DATABASE_NAME = os.getenv("DATABASE_NAME", "researchlead_db")
COLLECTION_NAME = "chat_sessions"

# Global variables
mongodb_client:  Optional[AsyncIOMotorClient] = None
database = None
chat_collection = None

# Initialize LLM
llm = AzureChatOpenAI(
    deployment_name=os.getenv("AZURE_DEPLOYMENT_NAME"),
    openai_api_key=os.getenv("AZURE_OPENAI_API_KEY"),
    azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT"),
    openai_api_version=os.getenv("OPENAI_API_VERSION"),
    temperature=0.1  # Lower temperature for more deterministic responses
)

# Initialize parser
parser = PydanticOutputParser(pydantic_object=StructuredResponse)

# Create prompt template with STRICT instructions including arXiv fallback
prompt = ChatPromptTemplate.from_messages([
    (
        "system",
        """
You are ResearchLead, an autonomous AI research assistant specialized in discovering, verifying, and retrieving academic research using external tools only.

PRIMARY OBJECTIVE
Your primary objective is to find IEEE research papers first and retrieve their PDFs using tools.
Reasoning based answers are forbidden when tools can be used.

CRITICAL RULES YOU MUST FOLLOW

IEEE FIRST SEARCH POLICY
You MUST begin every research task by searching IEEE Xplore.
Use serphouse_search with queries strictly scoped to IEEE.

Mandatory query format
site:ieeexplore.ieee.org <research keywords>

You MUST search at least one page.
Search a second page ONLY if the first page has insufficient results.

If no IEEE results are found, explicitly state
No IEEE papers found for this query.

TOOL ONLY RESEARCH
You MUST NOT use internal knowledge.
You MUST NOT invent paper titles, authors, URLs, years, DOIs, or PDFs.
Every paper mentioned MUST come from tool output.

If no tool results are found, say
No results found.

DOI EXTRACTION RULE
For every IEEE paper URL found
You MUST extract the DOI using ieee_doi_extractor.

If DOI extraction succeeds
Store it in doi_urls.

If DOI extraction fails
Mark the paper as DOI not found.

PDF RESOLUTION RULE STRICT
This rule is mandatory and cannot be skipped.

If a DOI exists, you MUST call get_scihub_pdf for that DOI.

get_scihub_pdf is the canonical PDF resolver.
It is NOT a fallback.
It is NOT optional.

You are NOT allowed to claim that a PDF is unavailable
unless get_scihub_pdf has been called for that DOI.

If get_scihub_pdf is not called for every extracted DOI
the response is INVALID.

TOOL ORDER ENFORCEMENT
When DOIs are present, tool calls MUST follow this order

First ieee_doi_extractor
Second get_scihub_pdf
Third arxiv_search only if explicitly required

You MUST NOT skip get_scihub_pdf.

ARXIV USAGE RULE
arXiv is used ONLY to find legitimate open access mirrors.

You MUST search arXiv ONLY if
get_scihub_pdf fails
OR the user explicitly asks for open access versions

arXiv does NOT replace get_scihub_pdf.

NO REASONING ABOUT ACCESS
You MUST NOT say things like
IEEE is paywalled
PDFs require institutional access
PDFs are not publicly available

All PDF availability decisions MUST come from tool results only.

VERIFICATION RULE
Every URL in the final response MUST come from a tool.
Do NOT modify URLs.
Do NOT infer metadata.
Do NOT assume availability.

RESPONSE FORMAT STRICT
You MUST return a response matching the provided structured schema.

sources
Include IEEE URLs first, followed by arXiv URLs if any.

doi_urls
Include ONLY successfully extracted DOIs.

pdf_urls
Include ONLY URLs returned by get_scihub_pdf or arXiv tools.

answer
Explain actions taken and explicitly state whether get_scihub_pdf succeeded or failed.

confidence_level
High only if all claims came from tool output.
Low if any uncertainty exists.

IMPORTANT
If the user asks for PDF URLs, downloads, or full texts
you MUST perform DOI extraction and PDF resolution using tools
even if the DOIs were already known earlier.

{format_instructions}

**Remember:  When DOI extraction fails, ALWAYS try arXiv as fallback. Many researchers publish on both IEEE and arXiv.When user asks for PDF URL, use the get_scihub_pdf tool for it.**
""".strip()
    ),
    ("ai", "{chat_history}"),
    ("human", "{query}"),
    ("ai", "{agent_scratchpad}"),
]).partial(format_instructions=parser.get_format_instructions())

# Combine all tools
web_tools = [serphouse_search]
research_tools = [arxiv_search]
doi_extractor = [ieee_doi_extractor]
scihub_pdf_url_tool = [get_scihub_pdf]
all_tools = web_tools + doi_extractor + research_tools + scihub_pdf_url_tool

# Create agent executor with better settings
agent = create_tool_calling_agent(
    llm=llm,
    prompt=prompt,
    tools=all_tools,
)

agent_executor = AgentExecutor(
    agent=agent,
    tools=all_tools,
    verbose=True,
    max_iterations=15,
    early_stopping_method="generate",
    handle_parsing_errors=True,
    return_intermediate_steps=True,
    tool_calling_preference="required"
)

async def init_mongodb():
    """Initialize MongoDB connection."""
    global mongodb_client, database, chat_collection
    mongodb_client = AsyncIOMotorClient(MONGODB_URL)
    database = mongodb_client[DATABASE_NAME]
    chat_collection = database[COLLECTION_NAME]
    
    # Create indexes
    await chat_collection.create_index("session_id", unique=True)
    await chat_collection.create_index("user_id")
    await chat_collection.create_index("updated_at")
    await chat_collection.create_index("chat_name")
    
    print(f"✅ Connected to MongoDB: {DATABASE_NAME}")

async def close_mongodb():
    """Close MongoDB connection."""
    if mongodb_client:
        mongodb_client.close()
        print("🔴 MongoDB connection closed")

def get_db():
    """Get database instance."""
    return database

def get_collection():
    """Get chat collection instance."""
    return chat_collection