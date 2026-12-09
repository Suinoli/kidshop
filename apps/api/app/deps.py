from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Employee
from app.security import decode_access_token

bearer = HTTPBearer(auto_error=False)


def get_current_employee(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> Employee:
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated"
        )
    employee_id = decode_access_token(credentials.credentials)
    if employee_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token"
        )
    employee = db.get(Employee, employee_id)
    if employee is None or employee.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Account not active"
        )
    return employee


def require_permission(permission: str):
    def dependency(employee: Employee = Depends(get_current_employee)) -> Employee:
        if permission not in (employee.permissions or []):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Missing permission: {permission}",
            )
        return employee

    return dependency


def ensure_shop_access(employee: Employee, shop_id: str) -> None:
    """Tenant guard (FR-X-1): an employee may only touch its own shop."""
    if employee.shop_id != shop_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Cross-shop access denied"
        )
