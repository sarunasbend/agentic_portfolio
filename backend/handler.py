import os
from dotenv import load_dotenv, dotenv_values
from google import genai
from agent.interaction import Interaction
from agent.session import Session
from .helper import constants
from .helper.tools import reader, stock

MODEL_NAME = "gemini-3.1-flash-lite"

load_dotenv()
API_KEY = os.getenv("GEM_KEY")
if not API_KEY:
    raise ValueError("GEM_KEY not loaded")

"""Handles the communications between AI and Front-end"""
class Handler:
    def __init__(self):
        self.client = None
        self.session = None
        
    def setup(self):
        self.client = genai.Client(api_key=API_KEY)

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

        return data
    
    # taking kwargs from the bridge seems kinda unsafe...
    def chat(self, **kwargs) -> str:
        # @TODO : implement fetches previous
        # if Session.getSession(kwargs["session_id"]):
            # pass
    
        # new session
        if not self.session:
            self.session = Session(kwargs["session_id"])
            kwargs = {
                "model" : MODEL_NAME,
                "input": [
                    {"type" : "text", "text" : kwargs["input"]}
                ],
                "generation_config" : {
                    "max_output_tokens" : 200,
                },
            }
        else:
            last_interaction = self.session.getLastInteraction()
            kwargs = {
                "model" : MODEL_NAME,
                "input": [
                    {"type" : "text", "text" : kwargs["input"]}
                ],
                "generation_config" : {
                    "max_output_tokens" : 200,
                },
                "previous_interaction_id": last_interaction
            }

        interaction = Interaction()
        response = interaction(self.client, **kwargs)
        self.session.addInteraction(response.id, response.output_text)
        self.session.writeSession()
        return response.output_text

    # fetches investment portfolio
    def fetch_stocks(self, **kwargs):
        path_to_file = f"{os.getcwd()}/data/{kwargs["path_to_file"]}"
        data = reader.JSON_Reader.read_json(path_to_file)
        formatted = stock.Stock.price_at_purchase(data)
        return formatted

    # user info
    def fetch_user(self, **kwargs):
        path_to_file = f"{os.getcwd()}/data/user.json"
        data = reader.JSON_Reader.read_json(path_to_file)[str(kwargs['userID'])]
        return data

    # historical total value of all investments over the requested period
    def fetch_account_history(self, **kwargs):
        path_to_file = f"{os.getcwd()}/data/investments.json"
        data = reader.JSON_Reader.read_json(path_to_file)
        period = kwargs.get("period", "1Y")
        return stock.Stock.account_history(investments=data, period=period)