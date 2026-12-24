import os
from dotenv import load_dotenv, dotenv_values
from google import genai
from agent.interaction import Interaction
from .helper import constants
from .helper.tools import reader, stock
from .database import Database
from .helper.logger import Logger
from agent.agent import Agent

MODEL_NAME = "gemini-3.1-flash-lite"

load_dotenv()
API_KEY = os.getenv("GEM_KEY")
if not API_KEY:
    raise ValueError("GEM_KEY not loaded")

"""Handles the communications between AI and Front-end"""
class Handler:
    def __init__(self):
        self.client = None
        self.database = None
        
    def setup(self):
        self.client = Agent(API_KEY=API_KEY)
        self.client.setup()
        self.database = Database()
        self.database.setup()

    # matches the handler call to the correct task
    def __call__(self, task : str = None, **kwargs):
        data = None
        match task:
            # ai call
            case constants.CHAT_CALL:
                data = self.chat(**kwargs)
            # database call
            case constants.DATA_CALL:
                data = self.fetch_stocks(**kwargs)
            # user call
            case constants.USER_CALL:
                data = self.fetch_user(**kwargs)
            # historical portfolio value call
            case constants.HISTORY_CALL:
                data = self.fetch_account_history(**kwargs)
            # previous sessions
            case constants.SESSION_CALL:
                data = self.fetchPreviousSessions(**kwargs)
            # deletes session
            case constants.DELETE_SESSION_CALL:
                data = self.deleteSession(**kwargs)
            # current account fetch
            case constants.CURRENT_ACCOUNT_CALL:
                data = self.loadCurrentAccount(**kwargs)
            # savings account fetch
            case constants.SAVINGS_ACCOUNT_CALL:
                data = self.loadSavingAccount(**kwargs)

        return data
    
    # taking kwargs from the bridge seems kinda unsafe...
    def chat(self, **kwargs) -> str:
        request = {}
        last_interaction = None
        current_session = None
        user_id = kwargs["user_id"]

        if "session_id" in kwargs:
            last_interaction = self.database.getLastInteractionID(kwargs["session_id"])

            # new session started
            if last_interaction is None:
                current_session = self.database.insertSession(kwargs["session_id"], user_id)
                Logger.log_session(user_id=user_id, session_id=kwargs["session_id"])
            else:
                current_session = kwargs["session_id"]
        else:
            return 

        if last_interaction is not None:
            request["previous_interaction_id"] = last_interaction

        request["input"] = kwargs["input"]
        
        response, tools_used = self.client.chat(user_id, current_session, **request)

        if tools_used is []:
            tools_used = None
        else:
            tools_used = ",".join(tools_used)
        
        self.database.insertInteraction(str(response.id), current_session, request["input"], response.output_text, tools_used)
        Logger.log_interaction(
            user_id=user_id,
            session_id=current_session,
            interaction_id=last_interaction,
            input=request["input"],
            output=response.output_text
        )        
        return response.output_text

    # fetches investment portfolio
    def fetch_stocks(self, **kwargs):
        stocks = self.database.getAllInvestments(kwargs["user_id"])
        return stocks

    # user info
    def fetch_user(self, **kwargs):
        user = self.database.getUsers(str(kwargs["userID"]))
        return user[str(kwargs["userID"])]

    # historical total value of all investments over the requested period
    def fetch_account_history(self, **kwargs):
        stocks = self.database.getAllInvestments(kwargs["user_id"])
        period = kwargs["period"]
        return stock.Stock.account_history(user_id=kwargs["user_id"], investments=stocks, period=period)

    # loads all previous sessions upon loading site
    def fetchPreviousSessions(self, **kwargs):
        sessions = self.database.getAllSessionIds(kwargs["user_id"])
        return [
            {
                "session_id": session_id,
                "interactions": self.database.getAllInteractions(session_id),
            }
            for session_id in sessions
        ]

    # deletes a given session
    def deleteSession(self, **kwargs):
        success = self.database.deleteSession(kwargs["session_id"])
        Logger.log_data_delete(kwargs["user_id"], kwargs["session_id"])
        return success

    # loads current account
    def loadCurrentAccount(self, **kwargs):
        accounts = self.database.getCurrentAccounts(kwargs["user_id"])
        account = accounts[0] if accounts else None
        transactions = (
            self.database.getCurrentTransactions(account["current_account_id"])
            if account
            else []
        )
        return {"account": account, "transactions": transactions}

    # loads savings account
    def loadSavingAccount(self, **kwargs):
        accounts = self.database.getSavingsAccounts(kwargs["user_id"])
        account = accounts[0] if accounts else None
        transactions = (
            self.database.getSavingsTransactions(account["savings_account_id"])
            if account
            else []
        )
        return {"account": account, "transactions": transactions}
