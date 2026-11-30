import uuid
from fastapi import APIRouter, HTTPException

from schemas import LoginRequest, LoginResponse

router = APIRouter(prefix="/api/auth", tags=["auth"])

SEEDED_USERS = {
    "ramesh@saakshin.in": {
        "pin": "1234",
        "role": "agronomist",
        "name": "Ramesh Patil",
        "email": "ramesh@saakshin.in",
    },
    "anjali@saakshin.in": {
        "pin": "1234",
        "role": "manager",
        "name": "Anjali Deshmukh",
        "email": "anjali@saakshin.in",
    },
}


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest):
    email = payload.email.strip().lower()
    user = SEEDED_USERS.get(email)
    if not user or user["pin"] != payload.pin.strip():
        raise HTTPException(status_code=401, detail="Invalid email or 4-digit PIN")

    token = f"saakshin-{user['role']}-{uuid.uuid4().hex[:12]}"
    return LoginResponse(
        token=token,
        role=user["role"],
        name=user["name"],
        email=user["email"],
    )
