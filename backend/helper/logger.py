import logging
from typing import Optional
import time
from .constants import LOGGING_PATH
from .formatter import Formatter

"""logs all interactions, tool calls and such onto a log"""
class Logger:
    _logger = logging.getLogger("advice")

    @classmethod
    def setup(cls) -> None:
        handler = logging.FileHandler(LOGGING_PATH)
        formatter = logging.Formatter(
            "%(asctime)s | %(name)s | %(levelname)s | %(message)s"
        )
        handler.setFormatter(formatter)
        cls._logger.addHandler(handler)
        cls._logger.setLevel(logging.INFO)

    @staticmethod
    def log_session(user_id : int, session_id : str) -> None:
        """Logs new session started by user"""
        Logger._logger.info(f"Created Session={session_id} by User={user_id}")

    @staticmethod
    def log_interaction(
        user_id : int, 
        session_id : str, 
        interaction_id : Optional[str] = None, 
        input : Optional[str] = None, 
        output : Optional[str] = None
    ) -> None:
        """Logs interaction, including input and output"""
        if input is not None and output is not None:
            input = Formatter.cleanText(input)
            output = Formatter.cleanText(output)
            Logger._logger.info(f"User={user_id} in Session={session_id} of Interaction={interaction_id} had Input={input} and Received Output={output}")

    @staticmethod
    def log_tool_call(
        user_id : int, 
        session_id : str, 
        interaction_id : str,
        tool_used: str,
        arguments: str,
    ) -> None:
        """Logs any AI tool calls, with its arguments"""
        Logger._logger.warning(f"User={user_id} in Session={session_id} of Interaction={interaction_id} used Tool={tool_used} with Arguments={arguments}")
        
    @staticmethod
    def log_data_read() -> None:
        """Logs any reads from database"""
        # @TODO : implement
        pass

    @staticmethod
    def log_data_delete(
        user_id : int,
        session_id: str
    ) -> None:
        """Logs any deleted data from database"""
        Logger._logger.info(f"User={user_id} deleted Session={session_id}")
        
    @staticmethod
    def log_data_write() -> None:
        """Logs any writes from database"""
        # @TODO : implement
        pass

    @staticmethod
    def log_error() -> None:
        """Logs any errors encountered"""
        # @TODO : implement
        pass

    @staticmethod
    def delete_logs() -> None:
        """Deletes any logs"""
        # @TODO : implement
        pass
