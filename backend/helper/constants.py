from typing import Final

USER_CALL : Final[str] = "user"
CHAT_CALL : Final[str] = "chat"
DATA_CALL : Final[str] = "data"
HISTORY_CALL : Final[str] = "history"
SESSION_CALL : Final[str] = "sessions"
DELETE_SESSION_CALL : Final[str] = "delete session"
CURRENT_ACCOUNT_CALL : Final[str] = "current account"
SAVINGS_ACCOUNT_CALL : Final[str] = "savings account"
INVESTMENT_ACCOUNT_CALL : Final[str] = "investments account"

FETCH_STOCK : Final[str] = "current"
FETCH_HISTORICAL : Final[str] = "historical"

MAX_INTERACTIONS : Final[int] = 5

SESSION_PATH : Final[str] = "data"
LOGGING_PATH : Final[str] = "data/app.log"
