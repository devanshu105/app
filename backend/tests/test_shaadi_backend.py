"""End-to-end backend tests for Shaadi Planner."""
import uuid


def auth_headers(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


def _no_mongo_id(obj):
    if isinstance(obj, dict):
        assert "_id" not in obj, f"_id leaked: {obj}"
        for v in obj.values():
            _no_mongo_id(v)
    elif isinstance(obj, list):
        for v in obj:
            _no_mongo_id(v)


# ---- Health ----
def test_health(api, seeded):
    r = api.get(f"{seeded['base_url']}/api/")
    assert r.status_code == 200
    assert r.json().get("message")


# ---- Auth ----
def test_google_session_invalid(api, seeded):
    r = api.post(f"{seeded['base_url']}/api/auth/google/session",
                 json={"session_id": "invalid_xxx_" + uuid.uuid4().hex})
    assert r.status_code == 401


def test_protected_requires_bearer(api, seeded):
    r = api.get(f"{seeded['base_url']}/api/weddings")
    assert r.status_code == 401
    r2 = api.get(f"{seeded['base_url']}/api/auth/me")
    assert r2.status_code == 401


def test_auth_me_admin(api, seeded):
    r = api.get(f"{seeded['base_url']}/api/auth/me",
                headers=auth_headers(seeded["admin_token"]))
    assert r.status_code == 200
    body = r.json()
    assert body["user"]["email"] == "devanshusharma105@gmail.com"
    assert body["user"]["role"] == "admin"
    _no_mongo_id(body)


# ---- Wedding RBAC ----
def test_non_admin_cannot_create_wedding(api, seeded):
    r = api.post(f"{seeded['base_url']}/api/weddings",
                 headers=auth_headers(seeded["member_token"]),
                 json={"name": "TEST_w_fail"})
    assert r.status_code == 403


def test_admin_creates_wedding_and_list(api, seeded):
    wname = f"TEST_wed_{uuid.uuid4().hex[:6]}"
    r = api.post(f"{seeded['base_url']}/api/weddings",
                 headers=auth_headers(seeded["admin_token"]),
                 json={"name": wname, "bride_name": "B", "groom_name": "G",
                       "wedding_date": "2026-03-15", "location": "Delhi"})
    assert r.status_code == 200
    w = r.json()["wedding"]
    _no_mongo_id(r.json())
    assert w["name"] == wname and w["owner_id"] == seeded["admin"]["user_id"]
    seeded["wedding_id"] = w["id"]

    r2 = api.get(f"{seeded['base_url']}/api/weddings",
                 headers=auth_headers(seeded["admin_token"]))
    assert r2.status_code == 200
    ids = [x["id"] for x in r2.json()["weddings"]]
    assert w["id"] in ids
    _no_mongo_id(r2.json())


def test_invite_and_member_isolation(api, seeded):
    wid = seeded["wedding_id"]
    # invite member
    r = api.post(f"{seeded['base_url']}/api/weddings/{wid}/invite",
                 headers=auth_headers(seeded["admin_token"]),
                 json={"email": seeded["member"]["email"]})
    assert r.status_code == 200
    assert seeded["member"]["email"].lower() in r.json()["wedding"]["member_emails"]

    # member lists weddings — sees only invited
    r2 = api.get(f"{seeded['base_url']}/api/weddings",
                 headers=auth_headers(seeded["member_token"]))
    assert r2.status_code == 200
    wlist = r2.json()["weddings"]
    assert len(wlist) >= 1
    assert all(seeded["member"]["email"].lower() in w.get("member_emails", [])
               or w["owner_id"] == seeded["member"]["user_id"] for w in wlist)
    assert wid in [w["id"] for w in wlist]

    # outsider should see no weddings containing wid
    r3 = api.get(f"{seeded['base_url']}/api/weddings",
                 headers=auth_headers(seeded["outsider_token"]))
    assert r3.status_code == 200
    assert wid not in [w["id"] for w in r3.json()["weddings"]]


# ---- Events CRUD ----
def test_events_crud(api, seeded):
    wid = seeded["wedding_id"]
    hdr = auth_headers(seeded["admin_token"])
    r = api.post(f"{seeded['base_url']}/api/weddings/{wid}/events",
                 headers=hdr, json={"name": "Sangeet", "date": "2026-03-13",
                                    "venue": "Hall A", "color": "#FFD"})
    assert r.status_code == 200
    eid = r.json()["event"]["id"]

    r2 = api.get(f"{seeded['base_url']}/api/weddings/{wid}/events", headers=hdr)
    assert r2.status_code == 200
    assert any(e["id"] == eid for e in r2.json()["events"])
    _no_mongo_id(r2.json())

    r3 = api.put(f"{seeded['base_url']}/api/weddings/{wid}/events/{eid}",
                 headers=hdr, json={"name": "Sangeet Night", "venue": "Hall B"})
    assert r3.status_code == 200
    assert r3.json()["event"]["name"] == "Sangeet Night"

    r4 = api.delete(f"{seeded['base_url']}/api/weddings/{wid}/events/{eid}", headers=hdr)
    assert r4.status_code == 200
    r5 = api.get(f"{seeded['base_url']}/api/weddings/{wid}/events", headers=hdr)
    assert not any(e["id"] == eid for e in r5.json()["events"])


# ---- Expenses CRUD ----
def test_expenses_crud(api, seeded):
    wid = seeded["wedding_id"]
    hdr = auth_headers(seeded["admin_token"])
    r = api.post(f"{seeded['base_url']}/api/weddings/{wid}/expenses",
                 headers=hdr, json={"category": "Catering", "item": "Dinner",
                                    "amount": 50000.0})
    assert r.status_code == 200
    eid = r.json()["expense"]["id"]
    assert r.json()["expense"]["paid"] is False

    r2 = api.put(f"{seeded['base_url']}/api/weddings/{wid}/expenses/{eid}",
                 headers=hdr, json={"category": "Catering", "item": "Dinner",
                                    "amount": 50000.0, "paid": True})
    assert r2.status_code == 200
    assert r2.json()["expense"]["paid"] is True

    r3 = api.get(f"{seeded['base_url']}/api/weddings/{wid}/expenses", headers=hdr)
    assert r3.status_code == 200
    assert any(x["id"] == eid and x["paid"] for x in r3.json()["expenses"])
    _no_mongo_id(r3.json())

    r4 = api.delete(f"{seeded['base_url']}/api/weddings/{wid}/expenses/{eid}", headers=hdr)
    assert r4.status_code == 200


# ---- Checklist CRUD ----
def test_checklist_crud(api, seeded):
    wid = seeded["wedding_id"]
    hdr = auth_headers(seeded["admin_token"])
    r = api.post(f"{seeded['base_url']}/api/weddings/{wid}/checklist",
                 headers=hdr, json={"title": "Book photographer", "assignee": "Bride"})
    assert r.status_code == 200
    cid = r.json()["item"]["id"]
    assert r.json()["item"]["done"] is False

    r2 = api.put(f"{seeded['base_url']}/api/weddings/{wid}/checklist/{cid}",
                 headers=hdr, json={"done": True})
    assert r2.status_code == 200
    assert r2.json()["item"]["done"] is True

    r3 = api.get(f"{seeded['base_url']}/api/weddings/{wid}/checklist", headers=hdr)
    assert r3.status_code == 200
    assert any(x["id"] == cid and x["done"] for x in r3.json()["items"])
    _no_mongo_id(r3.json())

    r4 = api.delete(f"{seeded['base_url']}/api/weddings/{wid}/checklist/{cid}", headers=hdr)
    assert r4.status_code == 200


# ---- Cross-wedding isolation (outsider) ----
def test_outsider_blocked_from_subresources(api, seeded):
    wid = seeded["wedding_id"]
    hdr = auth_headers(seeded["outsider_token"])
    for path in ["events", "expenses", "checklist"]:
        r = api.get(f"{seeded['base_url']}/api/weddings/{wid}/{path}", headers=hdr)
        assert r.status_code == 403, f"{path} expected 403, got {r.status_code}"
    r2 = api.get(f"{seeded['base_url']}/api/weddings/{wid}", headers=hdr)
    assert r2.status_code == 403


# ---- Cascade delete ----
def test_delete_wedding_cascades(api, seeded):
    # Create fresh wedding with sub-resources to test cascade
    hdr = auth_headers(seeded["admin_token"])
    wr = api.post(f"{seeded['base_url']}/api/weddings",
                  headers=hdr, json={"name": f"TEST_cascade_{uuid.uuid4().hex[:6]}"})
    assert wr.status_code == 200
    wid = wr.json()["wedding"]["id"]

    e = api.post(f"{seeded['base_url']}/api/weddings/{wid}/events",
                 headers=hdr, json={"name": "Mehendi"})
    x = api.post(f"{seeded['base_url']}/api/weddings/{wid}/expenses",
                 headers=hdr, json={"category": "Decor", "item": "Flowers", "amount": 1000})
    c = api.post(f"{seeded['base_url']}/api/weddings/{wid}/checklist",
                 headers=hdr, json={"title": "Send invites"})
    assert all(r.status_code == 200 for r in [e, x, c])

    d = api.delete(f"{seeded['base_url']}/api/weddings/{wid}", headers=hdr)
    assert d.status_code == 200

    # Wedding now gone — sub-resource fetch should now 404 (wedding not found)
    rg = api.get(f"{seeded['base_url']}/api/weddings/{wid}", headers=hdr)
    assert rg.status_code == 404
    for path in ["events", "expenses", "checklist"]:
        rr = api.get(f"{seeded['base_url']}/api/weddings/{wid}/{path}", headers=hdr)
        assert rr.status_code == 404, f"After cascade delete {path} expected 404 got {rr.status_code}"
