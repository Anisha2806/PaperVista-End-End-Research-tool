# utils/chat_name_generator.py

import os
from langchain_openai import AzureChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from dotenv import load_dotenv

load_dotenv()

# Initialize lightweight LLM for chat naming
naming_llm = AzureChatOpenAI(
    deployment_name=os.getenv("AZURE_DEPLOYMENT_NAME"),
    openai_api_key=os.getenv("AZURE_OPENAI_API_KEY"),
    azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT"),
    openai_api_version=os.getenv("OPENAI_API_VERSION"),
    temperature=0.7,
    max_tokens=50
)

def generate_chat_name(first_query: str) -> str:
    """
    Generate a concise, semantic chat name from the first user query.
    
    Args:
        first_query: The first message in the chat
        
    Returns:
        A short, descriptive chat name (max 60 characters)
    """
    prompt = ChatPromptTemplate.from_messages([
        (
            "system",
            """You are a chat naming assistant.Generate a SHORT, descriptive chat title from the user's query.

Rules:
- Maximum 60 characters
- Use Title Case
- Be specific but concise
- Include key topics and year if mentioned
- No quotes or special characters
- Focus on the main research topic

Examples:
Query: "Find recent IEEE papers on AI in healthcare 2024"
Title: "AI Healthcare Papers 2024"

Query: "transformer architectures for NLP"
Title: "Transformer NLP Architectures"

Query: "applications of machine learning in coal mining industry"
Title: "ML Coal Mining Applications"

Query: "AI in coal mining 2023-2024"
Title: "AI Coal Mining 2023-2024"

Now generate a title for the following query. Return ONLY the title, nothing else."""
        ),
        ("human", "{query}")
    ])
    
    try:
        chain = prompt | naming_llm
        response = chain.invoke({"query":  first_query})
        
        # Extract and clean the chat name
        chat_name = response.content.strip()
        
        # Remove quotes if present
        chat_name = chat_name.strip('"').strip("'")
        
        # Ensure it's not too long
        if len(chat_name) > 60:
            chat_name = chat_name[:57] + "..."
        
        # Fallback if empty
        if not chat_name: 
            chat_name = "Research Chat"
            
        return chat_name
        
    except Exception as e: 
        print(f"Error generating chat name:  {e}")
        # Fallback:  Use first 50 chars of query
        fallback = first_query[:50].strip()
        if len(first_query) > 50:
            fallback += "..."
        return fallback or "Research Chat"