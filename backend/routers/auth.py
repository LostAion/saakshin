from typing import Dict

from fastapi import APIRouter, Depends, HTTPException, Request, Response

import config
import database
from schemas import LoginRequest, LoginResponse, UserInfoResponse
from services.security import create_access_token, get_current_user

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _is_secure_request(request: Request) -> bool:
    forwarded_proto = request.headers.get("x-forwarded-proto", "").lower()
    return config.IS_PRODUCTION and (request.url.scheme == "https" or forwarded_proto == "https")


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest, request: Request, response: Response):
    user = database.authenticate_user(payload.email, payload.pin)
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or 4-digit PIN")

    token = create_access_token(user)
    response.set_cookie(
        key=config.SESSION_COOKIE_NAME,
        value=token,
        max_age=config.TOKEN_TTL_SECONDS,
        httponly=True,
        samesite="lax",
        secure=_is_secure_request(request),
        path="/",
    )
    return LoginResponse(
        token=token,
        role=user["role"],
        name=user["name"],
        email=user["email"],
    )


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(key=config.SESSION_COOKIE_NAME, path="/")
    return {"status": "logged_out"}


@router.get("/me", response_model=UserInfoResponse)
def get_me(user: Dict = Depends(get_current_user)):
    return UserInfoResponse(
        id=user["id"],
        role=user["role"],
        name=user["name"],
        email=user["email"],
    )
