import os
import uuid
import asyncio
from datetime import datetime, timezone, timedelta
import pytest
import requests
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv
from pathlib import Path

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

BASE_URL = (os.environ.get("EXPO_PUBLIC_BACKEND_URL")
            or os.environ.get("EXPO_BACKEND_URL")
            or "https://shaadi-planner-app.preview.emergentagent.com").rstrip("/")
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]


def _run(coro):
    return asyncio.get_event_loop().run_until_complete(coro)


async def _seed_user(db, email, name, role):
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    await db.users.update_one(
        {"email": email},
        {"$set": {"user_id": user_id, "email": email, "name": name,
                  "role": role, "created_at": datetime.now(timezone.utc)}},
        upsert=True,
    )
    u = await db.users.find_one({"email": email}, {"_id": 0})
    token = f"TEST_tok_{uuid.uuid4().hex}"
    await db.user_sessions.insert_one({
        "session_token": token,
        "user_id": u["user_id"],
        "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
        "created_at": datetime.now(timezone.utc),
    })
    return u, token


@pytest.fixture(scope="session")
def seeded():
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]

    async def setup():
        admin_email = "devanshusharma105@gmail.com"
        member_email = f"TEST_member_{uuid.uuid4().hex[:6]}@example.com"
        outsider_email = f"TEST_outsider_{uuid.uuid4().hex[:6]}@example.com"
        admin, admin_tok = await _seed_user(db, admin_email, "Admin", "admin")
        member, member_tok = await _seed_user(db, member_email, "Member", "user")
        outsider, outsider_tok = await _seed_user(db, outsider_email, "Outsider", "user")
        return {
            "admin": admin, "admin_token": admin_tok,
            "member": member, "member_token": member_tok,
            "outsider": outsider, "outsider_token": outsider_tok,
            "db": None,
        }

    data = loop.run_until_complete(setup())
    yield {"base_url": BASE_URL, **data}

    async def cleanup():
        for email in [data["admin"]["email"], data["member"]["email"], data["outsider"]["email"]]:
            u = await db.users.find_one({"email": email})
            if u:
                await db.user_sessions.delete_many({"user_id": u["user_id"]})
        await db.users.delete_many({"email": {"$regex": "^TEST_"}})
        # Remove test weddings created
        await db.weddings.delete_many({"name": {"$regex": "^TEST_"}})
        # Orphan cleanup
        wedding_ids = []
        await db.events.delete_many({"wedding_id": {"$in": wedding_ids}})

    loop.run_until_complete(cleanup())
    client.close()
    loop.close()


@pytest.fixture
def api():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def auth_headers(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
