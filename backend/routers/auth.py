import uuid
from fastapi import APIRouter, HTTPException

import database
from schemas import LoginRequest, LoginResponse

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest):
    user = database.authenticate_user(payload.email, payload.pin)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or 4-digit PIN")

    token = f"saakshin-{user['role']}-{uuid.uuid4().hex[:12]}"
    return LoginResponse(
        token=token,
        role=user["role"],
        name=user["name"],
        email=user["email"],
    )
