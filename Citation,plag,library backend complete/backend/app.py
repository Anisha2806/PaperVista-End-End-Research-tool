import os
import uuid
import shutil
import logging
import difflib
from fastapi import FastAPI, Request, UploadFile, File, Form, HTTPException
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from dotenv import load_dotenv
from pymongo import MongoClient
from fastapi.responses import Response
from fastapi.responses import JSONResponse
from backend.src.plagiarism import PlagiarismEngine
from backend.src.grammar_checker import GectorGrammarEngine
from backend.src.data_processor import extract_text_from_pdf, extract_text_from_docx
from backend.src.citation import (
    search_ieee_papers,
    fetch_ieee_metadata_by_doi,
    crossref_to_csl,
    generate_multiple_citations
)


logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

engine = GectorGrammarEngine()

load_dotenv()

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, ".."))

UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")
REPORT_DIR = os.path.join(BASE_DIR, "reports")
TEMPLATE_DIR = os.path.join(PROJECT_ROOT, "frontend", "templates")
STATIC_DIR = os.path.join(PROJECT_ROOT, "frontend", "static")

os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(REPORT_DIR, exist_ok=True)

app = FastAPI(title="Papervista")

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
app.mount("/reports", StaticFiles(directory=REPORT_DIR), name="reports")

from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "*"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

templates = Jinja2Templates(directory=TEMPLATE_DIR)

MONGO_URI = os.getenv("MONGO_URI")
def init_mongodb():
    if not MONGO_URI:
        return None
    try:
        client = MongoClient(MONGO_URI)
        client.admin.command("ping")
        return client["PapervistaDB"]
    except Exception:
        return None

db = init_mongodb()

@app.get("/", response_class=HTMLResponse)
@app.get("/citation", response_class=HTMLResponse)
async def citation_page(request: Request):
    return templates.TemplateResponse(
        "citation.html",
        {
            "request": request,
            "results": None,
            "citations": None,
            "style": None,
            "error": None
        }
    )


@app.post("/citation/search", response_class=HTMLResponse)
async def citation_search(
    request: Request,
    query: str = Form(...)
):
    try:
        results = search_ieee_papers(query)

        if not results:
            raise Exception("No IEEE papers found for the given query")

        return templates.TemplateResponse(
            "citation.html",
            {
                "request": request,
                "results": results,
                "citations": None,
                "style": None,
                "error": None
            }
        )
    except Exception as e:
        return templates.TemplateResponse(
            "citation.html",
            {
                "request": request,
                "results": None,
                "citations": None,
                "style": None,
                "error": str(e)
            }
        )

@app.post("/citation/generate", response_class=HTMLResponse)
async def citation_generate(
    request: Request,
    selected_dois: list[str] = Form(...),
    style: str = Form(...)
):
    try:
        items = []

        for doi in selected_dois:
            meta = fetch_ieee_metadata_by_doi(doi)
            if not meta:
                continue

            items.append(crossref_to_csl(meta))

        if not items:
            raise Exception("No valid IEEE citations generated")

        citations = generate_multiple_citations(items, style.lower())

        return templates.TemplateResponse(
            "citation.html",
            {
                "request": request,
                "results": None,
                "citations": citations,
                "style": style.upper(),
                "error": None
            }
        )

    except Exception as e:
        return templates.TemplateResponse(
            "citation.html",
            {
                "request": request,
                "results": None,
                "citations": None,
                "style": style.upper(),
                "error": str(e)
            }
        )

@app.get("/plagiarism", response_class=HTMLResponse)
async def plagiarism_page(request: Request):
    return templates.TemplateResponse(
        "plagiarism.html",
        {
            "request": request,
            "score": None,
            "matches": None,
            "report_file": None,
            "error": None
        }
    )

@app.post("/plagiarism/check", response_class=HTMLResponse)
async def plagiarism_check(
    request: Request,
    document: UploadFile = File(...)
):
    try:
        ext = os.path.splitext(document.filename)[1]
        unique_name = f"{uuid.uuid4()}{ext}"
        file_path = os.path.join(UPLOAD_DIR, unique_name)

        with open(file_path, "wb") as f:
            shutil.copyfileobj(document.file, f)

        engine = PlagiarismEngine()
        result = engine.run(file_path)

        report_url = None
        docx_url = None

        
        if result.get("report_file"):
            try:
                report_data = result["report_file"]
                report_dest = os.path.join(REPORT_DIR, report_data["name"])
                with open(report_dest, "w", encoding="utf-8") as f:
                    f.write(report_data["html"])
                report_url = f"/reports/{report_data['name']}"
            except Exception as e:
                logger.error(f"Failed to save HTML report: {e}")

        
        if result.get("report_docx"):
            try:
                docx_data = result["report_docx"]
                docx_dest = os.path.join(REPORT_DIR, docx_data["name"])
                with open(docx_dest, "wb") as f:
                    f.write(docx_data["content"])
                docx_url = f"/reports/{docx_data['name']}"
            except Exception as e:
                logger.error(f"Failed to save DOCX report: {e}")

        return templates.TemplateResponse(
            "plagiarism.html",
            {
                "request": request,
                "score": result["score"],
                "summary": result.get("summary"),
                "segments": result.get("segments"),
                "sources": result.get("sources"),
                "matches": result["matches"],
                "annotated_html": result.get("report_file", {}).get("html", ""),
                "report_file": report_url,
                "report_docx": docx_url
            }
        )

    except Exception as e:
        return templates.TemplateResponse(
            "plagiarism.html",
            {
                "request": request,
                "error": str(e),
                "score": None,
                "matches": None,
                "report_file": None,
                "report_docx": None
            }
        )



@app.post("/api/plagiarism")
async def plagiarism_api(document: UploadFile = File(...)):
    logger.info(f"Received plagiarism check request for file: {document.filename}")
    try:
        if not document.filename:
            raise HTTPException(status_code=400, detail="No file uploaded")
            
        ext = os.path.splitext(document.filename)[1].lower()
        if ext not in ['.pdf', '.txt', '.docx']:
             raise HTTPException(status_code=400, detail=f"Unsupported file type: {ext}. Allowed: .pdf, .txt, .docx")

        unique_name = f"{uuid.uuid4()}{ext}"
        file_path = os.path.join(UPLOAD_DIR, unique_name)
        
        logger.info(f"Saving file to: {file_path}")
        with open(file_path, "wb") as f:
            shutil.copyfileobj(document.file, f)
            
        logger.info("File saved. Initializing PlagiarismEngine...")
        engine = PlagiarismEngine()
        
        logger.info("Running plagiarism detection...")
        result = engine.run(file_path)
        
        
        report_url = None
        if result.get("report_file"):
            try:
                report_data = result["report_file"]
                report_dest = os.path.join(REPORT_DIR, report_data["name"])
                with open(report_dest, "w", encoding="utf-8") as f:
                    f.write(report_data["html"])
                report_url = f"/reports/{report_data['name']}"
            except Exception as e:
                logger.error(f"Failed to save HTML report: {e}")

        
        docx_url = None
        if result.get("report_docx"):
            try:
                docx_data = result["report_docx"]
                docx_dest = os.path.join(REPORT_DIR, docx_data["name"])
                with open(docx_dest, "wb") as f:
                    f.write(docx_data["content"])
                docx_url = f"/reports/{docx_data['name']}"
            except Exception as e:
                logger.error(f"Failed to save DOCX report: {e}")
        
        logger.info("Plagiarism check completed successfully.")
        return JSONResponse({
            "summary": result.get("summary"),
            "segments": result.get("segments"),
            "sources": result.get("sources"),
            "score": result.get("score", 0),
            "matches": result.get("matches", []),
            "report": report_url,
            "report_docx": docx_url
        })

    except HTTPException as he:
        logger.warning(f"Bad Request: {he.detail}")
        raise he
    except Exception as e:
        logger.exception("Internal Server Error in /api/plagiarism")
        return JSONResponse(
            {"error": str(e), "detail": "An error occurred while processing the document."},
            status_code=500
        )

sapling_engine = GectorGrammarEngine()

@app.get("/grammar", response_class=HTMLResponse)
async def grammar_page(request: Request):
    return templates.TemplateResponse("grammar.html", {"request": request, "result": None})

@app.post("/grammar/check", response_class=HTMLResponse)
async def check_grammar(request: Request, text: str = Form(...)):
    result = sapling_engine.check(text)
    return templates.TemplateResponse("grammar.html", {"request": request, "result": result})

@app.post("/grammar/rectify")
async def rectify_text(text: str = Form(...)):
    
    
    result = sapling_engine.check(text)
    return {"corrected_text": result["corrected_preview"]}

@app.post("/grammar/download")
async def download_grammar_result(text: str = Form(...)):
    return Response(
        content=text,
        media_type="text/plain",
        headers={"Content-Disposition": "attachment; filename=corrected_document.txt"}
    )


@app.post("/api/grammar/check")
async def grammar_check_api(text: str = Form(...)):
    result = sapling_engine.check(text)
    
    
    issues = []
    original = result["original_text"]
    corrected = result["corrected_preview"]
    
    
    s = difflib.SequenceMatcher(None, original.split(), corrected.split())
    for tag, i1, i2, j1, j2 in s.get_opcodes():
        if tag in ['replace', 'delete', 'insert']:
            orig_fragment = " ".join(original.split()[i1:i2])
            corr_fragment = " ".join(corrected.split()[j1:j2])
            
            if tag == 'replace':
                msg = "Grammar issue detected"
                severity = "error"
            elif tag == 'delete':
                msg = "Redundant text"
                severity = "warning"
            elif tag == 'insert':
                msg = "Missing text"
                severity = "info"
                orig_fragment = " " # Context?
            
            issues.append({
                "id": str(uuid.uuid4()),
                "severity": severity,
                "type": "grammar",
                "message": msg,
                "original": orig_fragment,
                "corrected": corr_fragment
            })

    return JSONResponse({
        "score": result["score"],
        "issues": issues,
        "suggestions": ["Consider reviewing the highlighted changes."]
    })

@app.post("/api/grammar/check_file")
async def grammar_check_file_api(file: UploadFile = File(...)):
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file uploaded")
    
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in ['.pdf', '.txt', '.docx']:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {ext}. Allowed: .pdf, .txt, .docx")

    unique_name = f"{uuid.uuid4()}{ext}"
    file_path = os.path.join(UPLOAD_DIR, unique_name)
    
    with open(file_path, "wb") as f:
        shutil.copyfileobj(file.file, f)
        
    text = ""
    if ext == '.pdf':
        text = extract_text_from_pdf(file_path)
    elif ext == '.docx':
        text = extract_text_from_docx(file_path)
    elif ext == '.txt':
        with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
            text = f.read()
            
    if not text.strip():
        return JSONResponse({
            "score": 100,
            "issues": [],
            "suggestions": ["No text extracted from file."]
        })
    
    result = sapling_engine.check(text)
    
    
    issues = []
    original = result["original_text"]
    corrected = result["corrected_preview"]
    
    s = difflib.SequenceMatcher(None, original.split(), corrected.split())
    for tag, i1, i2, j1, j2 in s.get_opcodes():
        if tag in ['replace', 'delete', 'insert']:
            orig_fragment = " ".join(original.split()[i1:i2])
            corr_fragment = " ".join(corrected.split()[j1:j2])
            
            if tag == 'replace':
                msg = "Grammar issue detected"
                severity = "error"
            elif tag == 'delete':
                msg = "Redundant text"
                severity = "warning"
            elif tag == 'insert':
                msg = "Missing text"
                severity = "info"
                orig_fragment = " " 
            
            issues.append({
                "id": str(uuid.uuid4()),
                "severity": severity,
                "type": "grammar",
                "message": msg,
                "original": orig_fragment,
                "corrected": corr_fragment
            })

    return JSONResponse({
        "score": result["score"],
        "issues": issues,
        "suggestions": ["Consider reviewing the highlighted changes."]
    })

@app.post("/api/grammar/rectify")
async def grammar_rectify_api(text: str = Form(...)):
    
    result = sapling_engine.check(text)
    return {"corrected_text": result["corrected_preview"]}

@app.post("/api/grammar/download")
async def grammar_download_api(text: str = Form(...)):
    return Response(
        content=text,
        media_type="text/plain",
        headers={"Content-Disposition": "attachment; filename=corrected_document.txt"}
    )



@app.post("/api/citation/search")
async def citation_search_api(query: str = Form(...), limit: int = Form(5)):
    logger.info(f"Searching IEEE papers for: {query}")
    try:
        
        ieee_results = search_ieee_papers(query, limit)
        
        return JSONResponse({"papers": ieee_results})
    except Exception as e:
        logger.error(f"Citation search failed: {e}")
        return JSONResponse({"error": str(e)}, status_code=500)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.app:app", host="127.0.0.1", port=8001, reload=True)