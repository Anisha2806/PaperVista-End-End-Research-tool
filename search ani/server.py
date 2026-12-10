from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from conf.config import init_mongodb, close_mongodb, mongodb_client
from service import ResearchService
from schema.core_schema import (
    ResearchRequest,
    ResearchResponse,
    SessionHistoryResponse,
    UserSessionsResponse,
    DeleteSessionResponse
)
from utils.library import router as library_router
from firebase_service import verify_firebase_uid
from fastapi import Request, Response, status
import secrets

# Initialize FastAPI app
app = FastAPI(
    title="ResearchLead API",
    version="1.0.0",
    description="AI-powered research assistant API with session management"
)

app.include_router(library_router)


# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Startup and shutdown events
@app.on_event("startup")
async def startup_event():
    """Initialize database connection on startup."""
    await init_mongodb()

@app.on_event("shutdown")
async def shutdown_event():
    """Close database connection on shutdown."""
    await close_mongodb()

USERNAME = "root"
PASSWORD = "papervista-2025"

def check_basic_auth(request: Request):
    auth = request.headers.get("Authorization")
    if not auth:
        return False

    try:
        scheme, credentials = auth.split()
        if scheme.lower() != "basic":
            return False

        decoded = credentials.encode("ascii")
        decoded = decoded.decode("base64")
    except Exception:
        return False

    user, pwd = decoded.split(":", 1)
    return secrets.compare_digest(user, USERNAME) and secrets.compare_digest(pwd, PASSWORD)


@app.middleware("http")
async def docs_auth_middleware(request: Request, call_next):
    protected_paths = ["/docs", "/redoc", "/openapi.json", "/scalars"]
    if request.url.path in protected_paths:
        auth = request.headers.get("Authorization")
        if not auth:
            return Response(
                status_code=status.HTTP_401_UNAUTHORIZED,
                headers={"WWW-Authenticate": "Basic"},
            )
        else:
            import base64
            try:
                scheme, encoded = auth.split()
                decoded = base64.b64decode(encoded).decode()
                user, pwd = decoded.split(":", 1)
            except Exception:
                return Response(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    headers={"WWW-Authenticate": "Basic"},
                )

            if not (secrets.compare_digest(user, USERNAME) and secrets.compare_digest(pwd, PASSWORD)):
                return Response(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    headers={"WWW-Authenticate": "Basic"},
                )

    return await call_next(request)


# API Endpoints
@app.get("/")
def root():
    """Root endpoint with API information."""
    return {
        "message": "ResearchLead API is running!",
        "version":  "1.0.0",
        "endpoints": {
            "POST /research": "Submit a research query",
            "GET /session/{session_id}": "Get session history",
            "GET /sessions/user/{uid}": "Get all sessions for a user",
            "DELETE /session/{session_id}": "Delete a session",
            "GET /health": "Check API health"
        }
    }

@app.get("/health")
def health_check():
    """Health check endpoint."""
    return {
        "status": "healthy",
        "database": "connected" if mongodb_client else "disconnected"
    }

@app.post("/research", response_model=ResearchResponse)
async def research(request: ResearchRequest):
    """
    Main research endpoint that processes queries using the AI agent.
    """
    try:  
        # Verify Firebase UID
        if not verify_firebase_uid(request.uid):
            raise HTTPException(status_code=401, detail="Invalid user UID")
        
        result = await ResearchService.process_research_query(
            query=request.query,
            session_id=request.session_id,
            uid=request.uid
        )
        
        # Use the sanitized parsed_data instead of raw parsed_output
        parsed_data = result["parsed_data"]
        
        return ResearchResponse(
            session_id=result["session_id"],
            chat_name=result["chat_name"],  # ✅ Add chat_name
            title=parsed_data["title"],
            overview=parsed_data["overview"],
            answer=parsed_data["answer"],
            findings=parsed_data["findings"],
            confidence_level=parsed_data["confidence_level"],
            conclusion=parsed_data["conclusion"],
            sources=parsed_data["sources"],
            tools_used=parsed_data["tools_used"],
            doi_urls=parsed_data["doi_urls"],
            pdf_urls=parsed_data["pdf_urls"],
            paper_summaries=parsed_data["paper_summaries"],
            raw_output=result["raw_output"],
            message_count=result["message_count"]
        )
        
    except ValueError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Research error: {str(e)}"
        )

@app.get("/session/{session_id}", response_model=SessionHistoryResponse)
async def get_session(uid:str, session_id: str):
    """
    Get complete session history by session ID.
    
    Args:
        session_id: The unique session identifier
        
    Returns:
        SessionHistoryResponse with complete session history
    """
    try: 
        #verify Firebase UID
        if not verify_firebase_uid(uid):
            raise HTTPException(status_code=401, detail="Invalid user UID")

        session = await ResearchService.get_session_by_id(session_id)
        
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        
        formatted = await ResearchService.format_session_history(session)
        
        return SessionHistoryResponse(**formatted)
        
    except HTTPException: 
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error retrieving session:  {str(e)}"
        )

@app.get("/sessions/user/{uid}", response_model=UserSessionsResponse)
async def get_user_sessions(uid: str, limit: int = 10):
    """
    Get all sessions for a specific user.
    
    Args:
        uid: The user identifier
        limit: Maximum number of sessions to return (default: 10)
        
    Returns:
        UserSessionsResponse with list of user sessions
    """
    try: 
        # Verify Firebase UID
        if not verify_firebase_uid(uid):
            raise HTTPException(status_code=401, detail="Invalid user UID")
        
        sessions = await ResearchService.get_user_sessions(uid, limit)
        formatted_sessions = await ResearchService.format_user_sessions(sessions)
        
        return UserSessionsResponse(
            uid=uid,
            session_count=len(formatted_sessions),
            sessions=formatted_sessions
        )
        
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error retrieving user sessions: {str(e)}"
        )

@app.delete("/session/{session_id}", response_model=DeleteSessionResponse)
async def delete_session(uid:str, session_id: str):
    """
    Delete a session by session ID.
    
    Args:
        session_id: The unique session identifier
        
    Returns: 
        DeleteSessionResponse confirming deletion
    """
    try:
        # Verify Firebase UID
        if not verify_firebase_uid(uid):
            raise HTTPException(status_code=401, detail="Invalid user UID")
        
        deleted = await ResearchService.delete_session(session_id)
        
        if not deleted:
            raise HTTPException(status_code=404, detail="Session not found")
        
        return DeleteSessionResponse(
            message="Session deleted successfully",
            session_id=session_id
        )
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error deleting session: {str(e)}"
        )

if __name__ == "__main__": 
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)