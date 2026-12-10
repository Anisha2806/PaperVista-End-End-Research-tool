from fastapi import APIRouter, HTTPException
from datetime import datetime
import conf.config as config
from firebase_service import verify_firebase_uid
from bson import ObjectId
router = APIRouter(prefix="/library", tags=["Library"])


def get_db():
    return config.mongodb_client["papervista_db"]


@router.post("/topics")
async def create_topic(uid: str, topic_name: str):
    if not verify_firebase_uid(uid):
        raise HTTPException(status_code=401, detail="Invalid user UID")

    db = config.mongodb_client["papervista_db"]

    # 🔒 Check if topic already exists for this user
    existing = await db.topics.find_one({
        "uid": uid,
        "name": topic_name
    })

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Topic already exists in your library"
        )

    topic = {
        "uid": uid,
        "name": topic_name,
        "created_at": datetime.utcnow()
    }

    result = await db.topics.insert_one(topic)

    return {
        "topic_id": str(result.inserted_id),
        "name": topic_name
    }


@router.get("/topics")
async def get_topics(uid: str):
    if not verify_firebase_uid(uid):
        raise HTTPException(status_code=401, detail="Invalid user UID")

    db = get_db()

    cursor = db.topics.find({"uid": uid})
    topics = await cursor.to_list(length=100)

    for t in topics:
        t["_id"] = str(t["_id"])
    return topics


@router.post("/papers")
async def add_paper(
    uid: str,
    topic_id: str,
    paper_title: str,
    paper_url: str,
    source: str
):
    if not verify_firebase_uid(uid):
        raise HTTPException(status_code=401, detail="Invalid user UID")

    db = get_db()

    exists = await db.library_papers.find_one({
        "uid": uid,
        "paper_url": paper_url
    })

    if exists:
        raise HTTPException(status_code=400, detail="Paper already exists")

    paper = {
        "uid": uid,
        "topic_id": topic_id,
        "paper_title": paper_title,
        "paper_url": paper_url,
        "source": source,
        "added_at": datetime.utcnow()
    }

    await db.library_papers.insert_one(paper)

    return {"message": "Paper added successfully"}


@router.get("/topics/{topic_id}/papers")
async def get_papers(uid: str, topic_id: str):
    if not verify_firebase_uid(uid):
        raise HTTPException(status_code=401, detail="Invalid user UID")

    db = get_db()

    cursor = db.library_papers.find({
        "uid": uid,
        "topic_id": topic_id
    })

    papers = await cursor.to_list(length=100)

    for p in papers:
        p["_id"] = str(p["_id"])
    return papers



@router.delete("/topics/{topic_id}")
async def delete_topic(uid: str, topic_id: str):
    if not verify_firebase_uid(uid):
        raise HTTPException(status_code=401, detail="Invalid user UID")

    db = config.mongodb_client["papervista_db"]

    try:
        oid = ObjectId(topic_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid topic ID")

    topic = await db.topics.find_one({
        "_id": oid,
        "uid": uid
    })

    if not topic:
        raise HTTPException(
            status_code=404,
            detail="Topic not found or does not belong to user"
        )

    await db.library_papers.delete_many({
        "uid": uid,
        "topic_id": topic_id
    })

    await db.topics.delete_one({
        "_id": oid,
        "uid": uid
    })

    return {
        "message": "Topic deleted successfully",
        "topic_id": topic_id
    }
