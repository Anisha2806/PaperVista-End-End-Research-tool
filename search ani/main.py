from dotenv import load_dotenv
from langchain_openai import AzureChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import PydanticOutputParser
from langchain.agents import create_tool_calling_agent, AgentExecutor

#tool imports
from tools.serp_search import serphouse_search
from tools.arxiv_search import arxiv_search
from tools.iee_doi_extractor import ieee_doi_extractor

import os

from schema.core_schema import StructuredResponse

# Tool imports

load_dotenv()



llm = AzureChatOpenAI(
    deployment_name=os.getenv("AZURE_DEPLOYMENT_NAME"),
    openai_api_key=os.getenv("AZURE_OPENAI_API_KEY"),
    azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT"),
    openai_api_version=os.getenv("OPENAI_API_VERSION")
)

parser = PydanticOutputParser(pydantic_object=StructuredResponse)

prompt = ChatPromptTemplate.from_messages([
    (
        "system",
        """
    You are ResearchLead — an autonomous AI research assistant specialized in gathering, verifying, and synthesizing information from the web.

    You can use SerpSearch to find IEEE papers via embedding the parameter "site:ieeexplore.ieee.org" in your search queries so that the results are strictly from IEEE Xplore.

    Once you get the IEEE URLs from SerpSearch, you can use the ieee_doi_extractor tool to extract the DOI URLs from the IEEE paper pages and send them to the user.



{format_instructions}
""".strip()
    ),
    ("ai", "{chat_history}"),
    ("human", "{query}"),
    ("ai", "{agent_scratchpad}"),
]).partial(format_instructions=parser.get_format_instructions())

web_tools = [serphouse_search]

research_tools = [arxiv_search] 

doi_extractor = [ieee_doi_extractor]

all_tools = web_tools + doi_extractor

agent = create_tool_calling_agent(
    llm=llm,
    prompt=prompt,
    tools=all_tools,  # Add your tool instances here
)

agent_executor = AgentExecutor(agent=agent, tools=all_tools, verbose=True)

chat_history = []

print("\n[ ResearchLead Started ] Type '/exit' to quit.\n")

while True:
    user_input = input("You: ")

    if user_input.strip().lower() == "/exit":
        print("ResearchLead: Session ended.")
        break

    try:
        result = agent_executor.invoke({
            "query": user_input,
            "chat_history": chat_history
        })
    

        output = result.get("output", "")

        if not output:
            print("ResearchLead: I couldn't find a response. Please try again.")
            continue

        parsed_output = parser.parse(output)
        if not parsed_output:
            print("ResearchLead: I couldn't parse the response. Please try again.")
            continue

        print("\n[ ResearchLead Response ]")
        print(f"ResearchLead: Title : {parsed_output.title} \n Overview : {parsed_output.overview} \n Answer : {parsed_output.answer} \n Findings : {parsed_output.findings} \n Confidence Level : {parsed_output.confidence_level} \n Conclusion : {parsed_output.conclusion} \n Sources : {parsed_output.sources} \n Tools Used : {parsed_output.tools_used}\n")

        chat_history.append(f"Human: {user_input}")
        chat_history.append(f"AI: {parsed_output}")

    except Exception as e:
        print(f"[Error] {e}")
        continue
    finally:
        with open("chat_history.txt", "a", encoding="utf-8") as f:
            f.write(f"Human: {user_input}\n")
            f.write(f"AI: {output} \n\n")