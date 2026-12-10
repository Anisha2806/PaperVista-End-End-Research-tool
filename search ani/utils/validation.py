import re
from typing import List, Dict, Tuple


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
    ) -> Tuple[List[str], List[str]]: 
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
        
        warnings = []
        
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
        
        return {
            "is_valid": len(warnings) == 0,
            "validated_sources": validated_sources,
            "hallucinated_sources":  hallucinated,
            "tool_validation": tool_check,
            "warnings": warnings,
            "tool_urls_found": len(tool_urls)
        }