from fastapi import FastAPI, APIRouter, HTTPException, Header, Request
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import uuid
import logging
import httpx
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
from datetime import datetime, timezone, timedelta

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI()
api_router = APIRouter(prefix="/api")

# Admin allowlist
ADMIN_EMAILS = {"devanshusharma105@gmail.com"}

EMERGENT_SESSION_URL = "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data"

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


# ====================== MODELS ======================
def now_utc():
    return datetime.now(timezone.utc)


class SessionExchange(BaseModel):
    session_id: str


class User(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    role: str = "user"
    created_at: datetime


class Wedding(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    bride_name: Optional[str] = ""
    groom_name: Optional[str] = ""
    wedding_date: Optional[str] = None  # ISO date string
    location: Optional[str] = ""
    owner_id: str
    member_emails: List[str] = []
    created_at: datetime = Field(default_factory=now_utc)


class WeddingCreate(BaseModel):
    name: str
    bride_name: Optional[str] = ""
    groom_name: Optional[str] = ""
    wedding_date: Optional[str] = None
    location: Optional[str] = ""


class InviteMember(BaseModel):
    email: EmailStr


class Event(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    wedding_id: str
    name: str
    date: Optional[str] = None
    time: Optional[str] = None
    venue: Optional[str] = ""
    notes: Optional[str] = ""
    color: Optional[str] = "#F3E3E2"
    created_at: datetime = Field(default_factory=now_utc)


class EventCreate(BaseModel):
    name: str
    date: Optional[str] = None
    time: Optional[str] = None
    venue: Optional[str] = ""
    notes: Optional[str] = ""
    color: Optional[str] = "#F3E3E2"


class Expense(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    wedding_id: str
    event_id: Optional[str] = None
    category: str
    item: str
    amount: float
    paid_amount: float = 0
    paid: bool = False
    notes: Optional[str] = ""
    created_at: datetime = Field(default_factory=now_utc)


class ExpenseCreate(BaseModel):
    event_id: Optional[str] = None
    category: str
    item: str
    amount: float
    paid_amount: float = 0
    paid: bool = False
    notes: Optional[str] = ""


class ChecklistItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    wedding_id: str
    event_id: Optional[str] = None
    title: str
    done: bool = False
    assignee: Optional[str] = ""
    created_at: datetime = Field(default_factory=now_utc)


class ChecklistCreate(BaseModel):
    event_id: Optional[str] = None
    title: str
    assignee: Optional[str] = ""


class ChecklistUpdate(BaseModel):
    title: Optional[str] = None
    done: Optional[bool] = None
    assignee: Optional[str] = None


# ====================== AUTH HELPERS ======================
async def get_current_user(authorization: Optional[str] = Header(None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing auth")
    token = authorization.split(" ", 1)[1].strip()
    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=401, detail="Invalid session")
    expires_at = session.get("expires_at")
    if expires_at and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at and expires_at < now_utc():
        raise HTTPException(status_code=401, detail="Session expired")
    user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


async def ensure_wedding_access(wedding_id: str, user: dict) -> dict:
    wedding = await db.weddings.find_one({"id": wedding_id}, {"_id": 0})
    if not wedding:
        raise HTTPException(status_code=404, detail="Wedding not found")
    user_email = (user.get("email") or "").lower()
    member_emails = [m.lower() for m in wedding.get("member_emails", [])]
    if (wedding["owner_id"] != user["user_id"]
            and user_email not in member_emails
            and user.get("role") != "admin"):
        raise HTTPException(status_code=403, detail="Access denied")
    return wedding


# ====================== AUTH ROUTES ======================
@api_router.post("/auth/google/session")
async def google_session(payload: SessionExchange):
    """Exchange Emergent session_id for our session_token."""
    async with httpx.AsyncClient(timeout=15) as hc:
        r = await hc.get(EMERGENT_SESSION_URL, headers={"X-Session-ID": payload.session_id})
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid Emergent session")
    data = r.json()
    email = data.get("email")
    name = data.get("name") or email
    picture = data.get("picture")
    session_token = data.get("session_token")
    if not email or not session_token:
        raise HTTPException(status_code=400, detail="Bad session payload")

    # Upsert user
    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
        role = "admin" if email in ADMIN_EMAILS else existing.get("role", "user")
        await db.users.update_one(
            {"user_id": user_id},
            {"$set": {"name": name, "picture": picture, "role": role}}
        )
    else:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        role = "admin" if email in ADMIN_EMAILS else "user"
        await db.users.insert_one({
            "user_id": user_id,
            "email": email,
            "name": name,
            "picture": picture,
            "role": role,
            "created_at": now_utc(),
        })

    # Store session
    await db.user_sessions.update_one(
        {"session_token": session_token},
        {"$set": {
            "session_token": session_token,
            "user_id": user_id,
            "expires_at": now_utc() + timedelta(days=7),
            "created_at": now_utc(),
        }},
        upsert=True,
    )
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    return {"session_token": session_token, "user": user}


@api_router.get("/auth/me")
async def auth_me(user: dict = None, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    return {"user": user}


@api_router.post("/auth/logout")
async def logout(authorization: Optional[str] = Header(None)):
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ", 1)[1].strip()
        await db.user_sessions.delete_one({"session_token": token})
    return {"ok": True}


# ====================== WEDDING ROUTES ======================
@api_router.get("/weddings")
async def list_weddings(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    user_email = (user.get("email") or "").lower()
    query = {"$or": [
        {"owner_id": user["user_id"]},
        {"member_emails": {"$in": [user_email, user.get("email")]}},
    ]}
    if user.get("role") == "admin":
        query = {}
    cursor = db.weddings.find(query, {"_id": 0}).sort("created_at", -1)
    items = await cursor.to_list(500)
    return {"weddings": items}


@api_router.post("/weddings")
async def create_wedding(body: WeddingCreate, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only admins can create weddings")
    wedding = Wedding(
        name=body.name,
        bride_name=body.bride_name or "",
        groom_name=body.groom_name or "",
        wedding_date=body.wedding_date,
        location=body.location or "",
        owner_id=user["user_id"],
        member_emails=[(user.get("email") or "").lower()],
    )
    await db.weddings.insert_one(wedding.model_dump())
    return {"wedding": wedding.model_dump()}


@api_router.get("/weddings/{wedding_id}")
async def get_wedding(wedding_id: str, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    wedding = await ensure_wedding_access(wedding_id, user)
    return {"wedding": wedding}


@api_router.delete("/weddings/{wedding_id}")
async def delete_wedding(wedding_id: str, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    wedding = await ensure_wedding_access(wedding_id, user)
    if wedding["owner_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only owner/admin")
    await db.weddings.delete_one({"id": wedding_id})
    await db.events.delete_many({"wedding_id": wedding_id})
    await db.expenses.delete_many({"wedding_id": wedding_id})
    await db.checklist.delete_many({"wedding_id": wedding_id})
    return {"ok": True}


@api_router.post("/weddings/{wedding_id}/invite")
async def invite_member(wedding_id: str, body: InviteMember, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    wedding = await ensure_wedding_access(wedding_id, user)
    if wedding["owner_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only owner/admin can invite")
    email = body.email.lower()
    if email in wedding.get("member_emails", []):
        return {"wedding": wedding}
    await db.weddings.update_one(
        {"id": wedding_id},
        {"$addToSet": {"member_emails": email}},
    )
    updated = await db.weddings.find_one({"id": wedding_id}, {"_id": 0})
    return {"wedding": updated}


@api_router.post("/weddings/{wedding_id}/remove-member")
async def remove_member(wedding_id: str, body: InviteMember, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    wedding = await ensure_wedding_access(wedding_id, user)
    if wedding["owner_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only owner/admin")
    await db.weddings.update_one(
        {"id": wedding_id},
        {"$pull": {"member_emails": body.email.lower()}},
    )
    updated = await db.weddings.find_one({"id": wedding_id}, {"_id": 0})
    return {"wedding": updated}


# ====================== EVENTS ======================
@api_router.get("/weddings/{wedding_id}/events")
async def list_events(wedding_id: str, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    await ensure_wedding_access(wedding_id, user)
    cursor = db.events.find({"wedding_id": wedding_id}, {"_id": 0}).sort("date", 1)
    return {"events": await cursor.to_list(500)}


@api_router.post("/weddings/{wedding_id}/events")
async def create_event(wedding_id: str, body: EventCreate, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    await ensure_wedding_access(wedding_id, user)
    event = Event(wedding_id=wedding_id, **body.model_dump())
    await db.events.insert_one(event.model_dump())
    return {"event": event.model_dump()}


@api_router.put("/weddings/{wedding_id}/events/{event_id}")
async def update_event(wedding_id: str, event_id: str, body: EventCreate, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    await ensure_wedding_access(wedding_id, user)
    await db.events.update_one(
        {"id": event_id, "wedding_id": wedding_id},
        {"$set": body.model_dump()},
    )
    updated = await db.events.find_one({"id": event_id}, {"_id": 0})
    return {"event": updated}


@api_router.delete("/weddings/{wedding_id}/events/{event_id}")
async def delete_event(wedding_id: str, event_id: str, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    await ensure_wedding_access(wedding_id, user)
    await db.events.delete_one({"id": event_id, "wedding_id": wedding_id})
    return {"ok": True}


# ====================== EXPENSES ======================
@api_router.get("/weddings/{wedding_id}/expenses")
async def list_expenses(wedding_id: str, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    await ensure_wedding_access(wedding_id, user)
    cursor = db.expenses.find({"wedding_id": wedding_id}, {"_id": 0}).sort("created_at", -1)
    return {"expenses": await cursor.to_list(1000)}


@api_router.post("/weddings/{wedding_id}/expenses")
async def create_expense(wedding_id: str, body: ExpenseCreate, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    await ensure_wedding_access(wedding_id, user)
    expense = Expense(wedding_id=wedding_id, **body.model_dump())
    await db.expenses.insert_one(expense.model_dump())
    return {"expense": expense.model_dump()}


@api_router.put("/weddings/{wedding_id}/expenses/{expense_id}")
async def update_expense(wedding_id: str, expense_id: str, body: ExpenseCreate, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    await ensure_wedding_access(wedding_id, user)
    await db.expenses.update_one(
        {"id": expense_id, "wedding_id": wedding_id},
        {"$set": body.model_dump()},
    )
    updated = await db.expenses.find_one({"id": expense_id}, {"_id": 0})
    return {"expense": updated}


@api_router.delete("/weddings/{wedding_id}/expenses/{expense_id}")
async def delete_expense(wedding_id: str, expense_id: str, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    await ensure_wedding_access(wedding_id, user)
    await db.expenses.delete_one({"id": expense_id, "wedding_id": wedding_id})
    return {"ok": True}


# ====================== CHECKLIST ======================
@api_router.get("/weddings/{wedding_id}/checklist")
async def list_checklist(wedding_id: str, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    await ensure_wedding_access(wedding_id, user)
    cursor = db.checklist.find({"wedding_id": wedding_id}, {"_id": 0}).sort("created_at", 1)
    return {"items": await cursor.to_list(2000)}


@api_router.post("/weddings/{wedding_id}/checklist")
async def create_checklist(wedding_id: str, body: ChecklistCreate, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    await ensure_wedding_access(wedding_id, user)
    item = ChecklistItem(wedding_id=wedding_id, **body.model_dump())
    await db.checklist.insert_one(item.model_dump())
    return {"item": item.model_dump()}


@api_router.put("/weddings/{wedding_id}/checklist/{item_id}")
async def update_checklist(wedding_id: str, item_id: str, body: ChecklistUpdate, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    await ensure_wedding_access(wedding_id, user)
    updates = {k: v for k, v in body.model_dump().items() if v is not None}
    if updates:
        await db.checklist.update_one(
            {"id": item_id, "wedding_id": wedding_id},
            {"$set": updates},
        )
    updated = await db.checklist.find_one({"id": item_id, "wedding_id": wedding_id}, {"_id": 0})
    return {"item": updated}


@api_router.delete("/weddings/{wedding_id}/checklist/{item_id}")
async def delete_checklist(wedding_id: str, item_id: str, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    await ensure_wedding_access(wedding_id, user)
    await db.checklist.delete_one({"id": item_id, "wedding_id": wedding_id})
    return {"ok": True}


# ====================== HEALTH ======================
@api_router.get("/")
async def root():
    return {"message": "Shaadi Planner API"}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    # Indexes
    await db.users.create_index("email", unique=True)
    await db.users.create_index("user_id", unique=True)
    await db.user_sessions.create_index("session_token", unique=True)
    await db.user_sessions.create_index("user_id")
    await db.user_sessions.create_index("expires_at", expireAfterSeconds=0)
    await db.weddings.create_index("owner_id")
    await db.events.create_index("wedding_id")
    await db.expenses.create_index("wedding_id")
    await db.checklist.create_index("wedding_id")

    # Backfill paid_amount on existing expenses for partial-payment feature
    await db.expenses.update_many({"paid_amount": {"$exists": False}, "paid": True}, [{"$set": {"paid_amount": "$amount"}}])
    await db.expenses.update_many({"paid_amount": {"$exists": False}, "paid": {"$ne": True}}, {"$set": {"paid_amount": 0}})

    # Pre-seed admin
    for admin_email in ADMIN_EMAILS:
        existing = await db.users.find_one({"email": admin_email})
        if existing:
            await db.users.update_one({"email": admin_email}, {"$set": {"role": "admin"}})


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
