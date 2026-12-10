# response_validator.py

import uuid
import json
from datetime import datetime
from typing import Optional, List, Dict, Any
from pymongo import DESCENDING
import re

from conf.config import agent_executor, parser, get_collection
from utils.chat_name_generator import generate_chat_name  # ✅ Add import


class ResponseValidator:
    """Validate AI responses to detect potential hallucinations."""
    
    @staticmethod
    def extract_urls(text: str) -> List[str]:
        """Extract all URLs from text."""
        url_pattern = r'https?://[^\s\]\)\}\"\'\<\>]+'
        return re.findall(url_pattern, text)
    
    @staticmethod
    def extract_tool_urls(intermediate_steps: List) -> set:
        """Extract all URLs that appeared in tool outputs."""
        tool_urls = set()
        
        for step in intermediate_steps:  
            if len(step) >= 2:
                tool_output = str(step[1])
                urls = ResponseValidator.extract_urls(tool_output)
                tool_urls.update(urls)
        
        return tool_urls
    
    @staticmethod
    def validate_sources(
        sources: List[str],
        tool_urls: set
    ) -> tuple:  
        """
        Validate that sources came from tool outputs.
        
        Returns:
            Tuple of (validated_sources, hallucinated_sources)
        """
        validated = []
        hallucinated = []
        
        for source in sources:
            urls_in_source = ResponseValidator.extract_urls(source)
            
            if not urls_in_source:  
                # No URL in source, keep it
                validated.append(source)
                continue
            
            # Check if any URL came from tools
            is_valid = any(
                any(tool_url in url or url in tool_url for tool_url in tool_urls)
                for url in urls_in_source
            )
            
            if is_valid:
                validated.append(source)
            else:
                hallucinated.append(source)
        
        return validated, hallucinated
    
    @staticmethod
    def check_tool_usage(tools_used: List[str], intermediate_steps: List) -> Dict:
        """
        Verify that claimed tools were actually used.
        
        Returns:
            Dict with validation info
        """
        actual_tools = set()
        
        for step in intermediate_steps:  
            if len(step) >= 1 and hasattr(step[0], 'tool'):
                actual_tools.add(step[0].tool)
        
        claimed_tools = set(tools_used)
        
        return {
            "claimed":  list(claimed_tools),
            "actual": list(actual_tools),
            "missing": list(claimed_tools - actual_tools),
            "extra": list(actual_tools - claimed_tools),
            "accurate": claimed_tools == actual_tools
        }
    
    @staticmethod
    def check_arxiv_fallback_needed(intermediate_steps: List) -> Dict:
        """
        Check if arXiv fallback was needed and used.
        
        Returns:
            Dict with fallback analysis
        """
        doi_extractor_used = False
        doi_failed = False
        arxiv_used = False
        
        for step in intermediate_steps: 
            if len(step) >= 1:  
                tool_name = getattr(step[0], 'tool', '')
                
                if tool_name == 'ieee_doi_extractor':
                    doi_extractor_used = True
                    
                    # Check if it failed
                    if len(step) >= 2:
                        output = str(step[1])
                        if 'not_found' in output.lower() or 'error' in output.lower():
                            doi_failed = True
                
                if tool_name == 'arxiv_search':
                    arxiv_used = True
        
        return {
            "doi_extractor_used": doi_extractor_used,
            "doi_failed": doi_failed,
            "arxiv_used":  arxiv_used,
            "fallback_triggered": doi_failed and arxiv_used,
            "missing_fallback": doi_failed and not arxiv_used
        }
    
    @staticmethod
    def generate_validation_report(
        parsed_data: Dict,
        intermediate_steps: List
    ) -> Dict:
        """
        Generate a comprehensive validation report. 
        
        Returns: 
            Dict with validation results and warnings
        """
        tool_urls = ResponseValidator.extract_tool_urls(intermediate_steps)
        
        validated_sources, hallucinated = ResponseValidator.validate_sources(
            parsed_data.get("sources", []),
            tool_urls
        )
        
        tool_check = ResponseValidator.check_tool_usage(
            parsed_data.get("tools_used", []),
            intermediate_steps
        )
        
        fallback_check = ResponseValidator.check_arxiv_fallback_needed(intermediate_steps)
        
        warnings = []
        recommendations = []
        
        if hallucinated:
            warnings.append(
                f"⚠️ {len(hallucinated)} URL(s) not found in search results"
            )
        
        if not tool_check["accurate"]:
            if tool_check["missing"]: 
                warnings.append(
                    f"⚠️ Claimed to use tools that weren't called: {', '.join(tool_check['missing'])}"
                )
        
        if len(intermediate_steps) == 0 and parsed_data.get("sources"):
            warnings.append(
                "⚠️ No tools were used but sources are provided - possible hallucination"
            )
        
        # Check for missing arXiv fallback
        if fallback_check["missing_fallback"]:
            warnings.append(
                "⚠️ DOI extraction failed but arXiv fallback was not used"
            )
            recommendations.append(
                "💡 Consider searching arXiv for open-access versions of these papers"
            )
        
        # Positive feedback for good fallback usage
        if fallback_check["fallback_triggered"]:
            recommendations.append(
                "✅ arXiv fallback successfully used when DOI was unavailable"
            )
        
        return {
            "is_valid": len(warnings) == 0,
            "validated_sources": validated_sources,
            "hallucinated_sources":  hallucinated,
            "tool_validation": tool_check,
            "fallback_check": fallback_check,
            "warnings": warnings,
            "recommendations": recommendations,
            "tool_urls_found": len(tool_urls)
        }


class ResearchService:
    """Service class for handling research and session management operations."""
    
    @staticmethod
    async def get_session_history(session_id: str) -> List[str]:
        """
        Retrieve chat history for a given session ID.
        
        Args:
            session_id: The unique session identifier
            
        Returns:  
            List of formatted chat history strings
        """
        collection = get_collection()
        session = await collection.find_one({"session_id": session_id})
        
        if not session:  
            return []
        
        # Format messages for LangChain
        chat_history = []
        for msg in session.get("messages", []):
            if msg["role"] == "user":
                chat_history.append(f"Human: {msg['content']}")
            elif msg["role"] == "assistant":
                chat_history.append(f"AI: {msg['content']}")
        
        return chat_history
    
    @staticmethod
    async def save_message_to_session(
        session_id: str,
        chat_name: str,  # ✅ Add chat_name parameter
        uid: str,
        query: str,
        response: str,
        parsed_data: Dict
    ) -> None:
        """
        Save a new message exchange to the session.
        
        Args:
            session_id: The unique session identifier
            chat_name:  The human-readable chat name
            uid: The user identifier
            query: The user's query
            response: The AI's response
            parsed_data:  Structured parsed response data
        """
        collection = get_collection()
        timestamp = datetime.utcnow()
        
        # Check if session exists
        existing_session = await collection.find_one({"session_id": session_id})
        
        if existing_session:
            # Update existing session - append BOTH user and assistant messages together
            await collection.update_one(
                {"session_id": session_id},
                {
                    "$push": {
                        "messages": {
                            "$each": [
                                {
                                    "role": "user",
                                    "content":  query,
                                    "timestamp": timestamp
                                },
                                {
                                    "role": "assistant",
                                    "content": response,
                                    "parsed_data": parsed_data,
                                    "timestamp": timestamp
                                }
                            ]
                        }
                    },
                    "$set": {
                        "updated_at": timestamp
                    }
                }
            )
        else:
            # Create new session with chat_name
            session_document = {
                "session_id": session_id,
                "chat_name": chat_name,  # ✅ Add chat_name field
                "uid": uid,
                "created_at":  timestamp,
                "updated_at": timestamp,
                "messages": [
                    {
                        "role": "user",
                        "content": query,
                        "timestamp": timestamp
                    },
                    {
                        "role": "assistant",
                        "content": response,
                        "parsed_data": parsed_data,
                        "timestamp": timestamp
                    }
                ]
            }
            await collection.insert_one(session_document)
    
    @staticmethod
    def safe_get_attr(obj:  Any, attr: str, default: Any = None):
        """Safely get attribute from object with default value."""
        try:
            value = getattr(obj, attr, default)
            return value if value is not None else default
        except Exception:
            return default
    
    @staticmethod
    def parse_tool_response(value: Any) -> Dict:
        """
        Try to parse a tool response that might be a JSON string.
        
        Args:
            value: The value to parse (could be string, dict, list, etc.)
            
        Returns:
            Parsed dict if successful, or a dict with the original value
        """
        if isinstance(value, str):
            try:
                # Try to parse as JSON
                parsed = json.loads(value)
                if isinstance(parsed, dict):
                    return parsed
            except (json.JSONDecodeError, TypeError):
                pass
        
        if isinstance(value, dict):
            return value
        
        return {"value": value}
    
    @staticmethod
    def normalize_list_field(value: Any) -> List[str]:
        """
        Normalize a field value to always return a list of strings.
        Handles None, empty values, dicts, strings, JSON strings, and lists.
        
        Args:
            value: The value to normalize
            
        Returns:
            A list of strings
        """
        if value is None:
            return []
        
        # Try to parse if it's a JSON string
        parsed = ResearchService.parse_tool_response(value)
        
        # Check if parsed response indicates error or not found
        if isinstance(parsed, dict):
            status = parsed.get("status", "").lower()
            if status in ["not_found", "error", "no_doi", "no_results"]:
                return []
            
            # Extract meaningful data from successful responses
            if status == "success":
                if "doi_url" in parsed:
                    return [parsed["doi_url"]]
                if "pdf_url" in parsed:  
                    return [parsed["pdf_url"]]
            
            # If dict doesn't have clear structure, skip it
            if not any(key in parsed for key in ["doi_url", "pdf_url", "value"]):
                return []
        
        # Handle list values
        if isinstance(value, list):
            # Filter out None values and convert all to strings
            result = []
            for item in value:
                if item is not None:
                    # Try to parse each item if it's a JSON string
                    parsed_item = ResearchService.parse_tool_response(item)
                    if isinstance(parsed_item, dict) and parsed_item.get("status") == "success":
                        if "doi_url" in parsed_item:
                            result.append(parsed_item["doi_url"])
                        elif "pdf_url" in parsed_item:  
                            result.append(parsed_item["pdf_url"])
                    elif not isinstance(parsed_item, dict) or "status" not in parsed_item:  
                        result.append(str(item))
            return result
        
        # Handle string values
        if isinstance(value, str):
            # Empty strings should return empty list
            if not value or value.strip() == "":
                return []
            return [value]
        
        # For any other type, try to convert to string
        return [str(value)]
    
    @staticmethod
    def normalize_string_field(value: Any) -> str:
        """
        Normalize a field value to always return a string.
        Handles None, dicts, and other types.
        
        Args:
            value: The value to normalize
            
        Returns:
            A string
        """
        if value is None:
            return ""
        
        if isinstance(value, dict):
            # Pretty print dict as JSON
            return json.dumps(value, indent=2)
        
        if isinstance(value, list):
            # Convert list to readable string
            return ", ".join(str(item) for item in value if item is not None)
        
        return str(value)
    
    @staticmethod
    async def get_session_by_id(session_id: str) -> Optional[Dict]:
        """
        Get full session document by session ID.
        
        Args:
            session_id: The unique session identifier
            
        Returns:
            Session document or None if not found
        """
        collection = get_collection()
        return await collection.find_one({"session_id": session_id})
    
    @staticmethod
    async def get_user_sessions(uid: str, limit: int = 10) -> List[Dict]:
        """
        Get all sessions for a user. 
        
        Args:
            uid: The user identifier
            limit: Maximum number of sessions to return
            
        Returns:
            List of session documents
        """
        collection = get_collection()
        cursor = collection.find({"uid":  uid}).sort("updated_at", DESCENDING).limit(limit)
        return await cursor.to_list(length=limit)
    
    @staticmethod
    async def delete_session(session_id: str) -> bool:
        """
        Delete a session by session ID. 
        
        Args: 
            session_id: The unique session identifier
            
        Returns: 
            True if deleted, False if not found
        """
        collection = get_collection()
        result = await collection.delete_one({"session_id": session_id})
        return result.deleted_count > 0
    
    @staticmethod
    async def process_research_query(
        query: str,
        session_id: Optional[str] = None,
        uid: str = "anonymous"
    ) -> Dict:
        """
        Process a research query using the AI agent and save to session.
        
        The order of operations is critical:
        1.Generate or retrieve session_id
        2.Check if this is a new chat
        3.Generate chat_name for new chats using AI
        4.Retrieve EXISTING chat history (without current query)
        5.Send query + history to AI agent (which will auto-fallback to arXiv if DOI fails)
        6.Get AI response
        7.Parse the response
        8.Validate against tool outputs (prevent hallucinations)
        9.Check if arXiv fallback was properly used
        10.Save BOTH user query and AI response to database with chat_name
        
        Args:
            query: The research query
            session_id: Optional session ID for context
            uid: The user identifier
            
        Returns:  
            Dictionary containing processed results and session info
            
        Raises:
            ValueError: If response generation or parsing fails
        """
        # Step 1: Generate or use existing session ID
        if not session_id:
            session_id = str(uuid.uuid4())
        
        # Step 2: Check if this is a new chat
        existing_session = await ResearchService.get_session_by_id(session_id)
        is_new_chat = existing_session is None
        
        # Step 3: Generate chat name for new chats only
        if is_new_chat:
            print(f"🆕 New chat detected. Generating chat name from query: {query[: 50]}...")
            chat_name = generate_chat_name(query)
            print(f"✅ Generated chat name: {chat_name}")
        else:
            # Use existing chat name
            chat_name = existing_session.get("chat_name", "Research Chat")
            print(f"♻️ Continuing existing chat: {chat_name}")
        
        # Step 4: Retrieve EXISTING chat history (this does NOT include the current query)
        chat_history = await ResearchService.get_session_history(session_id)
        
        # Step 5: Invoke the agent with query + existing history
        # The agent will automatically use arXiv fallback based on system prompt
        result = agent_executor.invoke({
            "query": query,
            "chat_history": chat_history  # Only past messages, not current query
        })
        
        # Step 6: Get AI output and intermediate steps (tool usage)
        output = result.get("output", "")
        intermediate_steps = result.get("intermediate_steps", [])
        
        if not output:
            raise ValueError("No response generated. Please try again.")
        
        # Step 7: Parse the output
        try:
            parsed_output = parser.parse(output)
        except Exception as parse_error:
            raise ValueError(f"Failed to parse response: {str(parse_error)}")
        
        # Safely extract data with defaults using helper methods
        safe_get = ResearchService.safe_get_attr
        normalize_list = ResearchService.normalize_list_field
        normalize_string = ResearchService.normalize_string_field
        
        # Prepare parsed data for storage with robust normalization
        parsed_data = {
            "title": normalize_string(safe_get(parsed_output, "title", "")),
            "overview": normalize_string(safe_get(parsed_output, "overview", "")),
            "answer": normalize_string(safe_get(parsed_output, "answer", "")),
            "findings": normalize_string(safe_get(parsed_output, "findings", "")),
            "confidence_level": normalize_string(safe_get(parsed_output, "confidence_level", "")),
            "conclusion": normalize_string(safe_get(parsed_output, "conclusion", "")),
            "sources": normalize_list(safe_get(parsed_output, "sources", [])),
            "tools_used": normalize_list(safe_get(parsed_output, "tools_used", [])),
            "doi_urls": normalize_list(safe_get(parsed_output, "doi_urls", [])),
            "pdf_urls": normalize_list(safe_get(parsed_output, "pdf_urls", [])),
            "paper_summaries": normalize_list(safe_get(parsed_output, "paper_summaries", []))
        }
        
        # Step 8: Validate response against tool outputs to prevent hallucinations
        validation_report = ResponseValidator.generate_validation_report(
            parsed_data,
            intermediate_steps
        )
        
        # Update sources with only validated ones
        parsed_data["sources"] = validation_report["validated_sources"]
        
        # Step 9: Add feedback about arXiv fallback usage
        feedback_messages = []
        
        if validation_report["warnings"]:
            feedback_messages.extend(validation_report["warnings"])
        
        if validation_report["recommendations"]:
            feedback_messages.extend(validation_report["recommendations"])
        
        if feedback_messages:
            feedback_text = "\n\n" + "\n".join(feedback_messages)
            parsed_data["conclusion"] = parsed_data["conclusion"] + feedback_text
            
            # Lower confidence if issues detected
            if validation_report["warnings"] and "High" in parsed_data["confidence_level"]:  
                parsed_data["confidence_level"] = "Medium (some issues detected)"
        
        # Add validation metadata (for debugging and frontend display)
        parsed_data["_validation"] = {
            "is_valid": validation_report["is_valid"],
            "hallucinated_count": len(validation_report["hallucinated_sources"]),
            "tool_urls_found": validation_report["tool_urls_found"],
            "arxiv_fallback_used": validation_report["fallback_check"]["fallback_triggered"],
            "doi_extraction_failed": validation_report["fallback_check"]["doi_failed"]
        }
        
        # Step 10: Save to MongoDB with chat_name (saves both query and response together)
        await ResearchService.save_message_to_session(
            session_id=session_id,
            chat_name=chat_name,  # ✅ Pass chat_name
            uid=uid,
            query=query,
            response=output,
            parsed_data=parsed_data
        )
        
        # Get updated message count
        session = await ResearchService.get_session_by_id(session_id)
        message_count = len(session.get("messages", [])) if session else 0
        
        return {
            "session_id": session_id,
            "chat_name": chat_name,  # ✅ Return chat_name
            "parsed_output": parsed_output,
            "raw_output": output,
            "message_count": message_count,
            "parsed_data": parsed_data,
            "validation_report": validation_report  # Include for frontend visibility
        }
    
    @staticmethod
    async def format_session_history(session:  Dict) -> Dict:
        """
        Format session document for API response.
        
        Args:
            session: The session document
            
        Returns:  
            Formatted session history
        """
        return {
            "session_id":  session["session_id"],
            "chat_name": session.get("chat_name", "Research Chat"),  # ✅ Include chat_name
            "uid":  session["uid"],
            "created_at": session["created_at"].isoformat(),
            "updated_at": session["updated_at"].isoformat(),
            "message_count": len(session.get("messages", [])),
            "messages": session.get("messages", [])
        }
    
    @staticmethod
    async def format_user_sessions(sessions: List[Dict]) -> List[Dict]:
        """
        Format multiple sessions for API response.
        
        Args:
            sessions: List of session documents
            
        Returns:  
            List of formatted session summaries
        """
        formatted_sessions = []
        for session in sessions:
            formatted_sessions.append({
                "session_id": session["session_id"],
                "chat_name": session.get("chat_name", "Research Chat"),  # ✅ Include chat_name
                "uid": session["uid"],
                "created_at": session["created_at"].isoformat(),
                "updated_at": session["updated_at"].isoformat(),
                "message_count": len(session.get("messages", []))
            })
        return formatted_sessions