from google import genai 
from dotenv import load_dotenv, dotenv_values
from backend.helper.tools.stock import Stock
from backend.helper.tools.reader import JSON_Reader
from backend.helper.tools.user import User
from agent.guardrails.system import System
from backend.helper.logger import Logger
from typing import Optional
from agent.interaction import Interaction

class Agent:
    _model_name = "gemini-3.1-flash-lite"
    
    def __init__(self, API_KEY : str):
        self.client = genai.Client(api_key=API_KEY)
        self.interaction_config = {}
        self.tool_registry = {}

    def setup(self, system_prompt=True, tool_calls=True, max_tokens: Optional[int] = None):
        """Configuration for agent and interaction"""
        self.interaction_config["model"] = self._model_name

        if system_prompt:
            self.interaction_config["system_instruction"] = System.SYSTEM_PROMPT
        
        if tool_calls:
            self.interaction_config["tools"] = [
                Stock.reader_description,
                Stock.purchase_description,
                Stock.current_description,
                Stock.add_stock_description,
                Stock.history_description,
                JSON_Reader.description,
                User.current_description,
                User.savings_description,
                User.transaction_description
            ]

            self.tool_registry = {
                "stock_reader" : Stock.stock_reader,
                "price_at_purchase" : Stock.price_at_purchase,
                "current_price" : Stock.current_price,
                "add_stock" : Stock.add_stock,
                "account_history" : Stock.account_history,
                "json_reader" : JSON_Reader.read_json,
                "current_transaction_history" : User.currentTransactionHistory,
                "savings_transaction_history" : User.savingsTransactionHistory,
                "transaction_history" : User.transactionHistory
            }

        if max_tokens is not None:
            self.interaction_config["generation_config"] = {"max_output_tokens" : max_tokens}

    def chat(self, user_id, session_id, **kwargs) -> str:
        """Interaction with client"""
        request = self.interaction_config

        if "previous_interaction_id" in kwargs:
            request["previous_interaction_id"] = kwargs["previous_interaction_id"]

        request["input"] = [{"type" : "text", "text" : kwargs["input"]}]

        interaction = Interaction()

        response, tools_used = interaction(
            self.client, 
            user_id, 
            session_id, 
            self.tool_registry, 
            **self.interaction_config
        )

        return response, tools_used

