# import os
# import uuid
# import shutil
# import json
# from datetime import datetime
# from typing import List, Optional, Union

# from fastapi import FastAPI, HTTPException, UploadFile, File, Request
# from fastapi.responses import HTMLResponse
# from fastapi.staticfiles import StaticFiles
# from fastapi.templating import Jinja2Templates
# from pydantic import BaseModel

# import arxiv
# from dotenv import load_dotenv
# from pymongo import MongoClient

# from citeproc import (
#     CitationStylesBibliography,
#     CitationStylesStyle,
#     Citation,
#     CitationItem,
#     formatter
# )
# from citeproc.source.json import CiteProcJSON

# from plagiarism import PlagiarismEngine

# load_dotenv()

# BASE_DIR = os.path.dirname(os.path.abspath(__file__))
# PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, ".."))

# UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")
# REPORT_DIR = os.path.join(BASE_DIR, "reports")
# TEMPLATE_DIR = os.path.join(PROJECT_ROOT, "frontend", "templates")
# STATIC_DIR = os.path.join(PROJECT_ROOT, "frontend", "static")

# os.makedirs(UPLOAD_DIR, exist_ok=True)
# os.makedirs(REPORT_DIR, exist_ok=True)

# app = FastAPI(title="Papervista Backend", version="1.0.0")

# app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
# app.mount("/reports", StaticFiles(directory=REPORT_DIR), name="reports")

# templates = Jinja2Templates(directory=TEMPLATE_DIR)

# MONGO_URI = os.getenv("MONGO_URI")

# def init_mongodb():
#     if not MONGO_URI:
#         return None
#     try:
#         client = MongoClient(MONGO_URI)
#         client.admin.command("ping")
#         return client["PapervistaDB"]
#     except Exception:
#         return None

# db = init_mongodb()

# class CSLName(BaseModel):
#     family: str
#     given: Optional[str] = None

# class CSLDate(BaseModel):
#     date_parts: List[List[Union[int, str]]]

# class CitationItemSchema(BaseModel):
#     id: str
#     type: str = "article-journal"
#     title: str
#     author: List[CSLName]
#     issued: CSLDate
#     container_title: Optional[str] = None
#     URL: Optional[str] = None

# class PaperMetadata(BaseModel):
#     id: str
#     title: str
#     author: List[CSLName]
#     issued: CSLDate
#     container_title: str
#     url: str

# @app.get("/search/papers", response_model=List[PaperMetadata])
# async def search_papers(query: str):
#     client = arxiv.Client(page_size=5)
#     search = arxiv.Search(
#         query=query,
#         max_results=5,
#         sort_by=arxiv.SortCriterion.SubmittedDate
#     )

#     results = []
#     for r in client.results(search):
#         authors = []
#         for a in r.authors:
#             parts = str(a).split()
#             authors.append({
#                 "family": parts[-1],
#                 "given": " ".join(parts[:-1])
#             })

#         results.append({
#             "id": r.entry_id.split("/")[-1],
#             "title": r.title,
#             "author": authors,
#             "issued": {
#                 "date_parts": [[r.published.year, r.published.month, r.published.day]]
#             },
#             "container_title": r.primary_category,
#             "url": r.entry_id
#         })

#     return results

# def generate_csl_citation(item: CitationItemSchema, style: str) -> str:
#     data = [json.loads(item.json(exclude_none=True))]
#     style_path = os.path.join(BASE_DIR, "csl_styles", f"{style}.csl")

#     if not os.path.exists(style_path):
#         return "CSL_STYLE_NOT_FOUND"

#     try:
#         source = CiteProcJSON(data)
#         style_obj = CitationStylesStyle(style_path, validate=False)
#         bibliography = CitationStylesBibliography(
#             style_obj, source, formatter.html
#         )
#         bibliography.register(Citation([CitationItem(item.id)]))
#         result = list(bibliography.bibliography())
#         return str(result[0]) if result else "CSL_FAILED"
#     except Exception:
#         return "CSL_FAILED"

# @app.post("/generate/citation")
# async def generate_citation(item: CitationItemSchema, style: str = "apa"):
#     citation = generate_csl_citation(item, style.lower())

#     if citation.startswith("CSL"):
#         raise HTTPException(status_code=400, detail=citation)

#     if db:
#         db["citations"].insert_one({
#             "paper_id": item.id,
#             "style": style,
#             "citation": citation,
#             "timestamp": datetime.utcnow()
#         })

#     return {
#         "style": style.upper(),
#         "citation": citation
#     }

# @app.get("/plagiarism", response_class=HTMLResponse)
# async def plagiarism_page(request: Request):
#     return templates.TemplateResponse(
#         "plagiarism.html",
#         {"request": request}
#     )

# @app.post("/plagiarism/check", response_class=HTMLResponse)
# async def plagiarism_check(
#     request: Request,
#     document: UploadFile = File(...)
# ):
#     try:
#         if not document.filename.endswith((".pdf", ".txt")):
#             raise Exception("Only PDF or TXT files allowed")

#         file_path = os.path.join(
#             UPLOAD_DIR,
#             f"{uuid.uuid4()}_{document.filename}"
#         )

#         document.file.seek(0)
#         with open(file_path, "wb") as f:
#             shutil.copyfileobj(document.file, f)

#         if os.path.getsize(file_path) == 0:
#             raise Exception("Uploaded file is empty")

#         engine = PlagiarismEngine()
#         result = engine.run(
#             suspect_file=file_path,
#             reference_files=[file_path]
#         )

#         report_name = os.path.basename(result["report_file"])
#         report_dest = os.path.join(REPORT_DIR, report_name)
#         shutil.move(result["report_file"], report_dest)

#         with open(report_dest, encoding="utf-8") as f:
#             annotated_html = f.read()

#         return templates.TemplateResponse(
#             "plagiarism.html",
#             {
#                 "request": request,
#                 "score": result["score"],
#                 "matches": result["matches"],
#                 "annotated_html": annotated_html,
#                 "report_file": f"/reports/{report_name}"
#             }
#         )

#     except Exception as e:
#         return templates.TemplateResponse(
#             "plagiarism.html",
#             {
#                 "request": request,
#                 "error": str(e)
#             }
#         )

# if __name__ == "__main__":
#     import uvicorn
#     uvicorn.run("main:app", host="127.0.0.1", port=8001, reload=True)
