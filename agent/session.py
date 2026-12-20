from backend.helper.tools.reader import JSON_Reader
from backend.helper.constants import SESSION_PATH
import os

"""Tracks the interaction history of a given session"""
class Session:
    def __init__(self, session_code : int):
        self.session_code = session_code
        self.interaction_history = {}
        self.path = f"{os.getcwd()}/{SESSION_PATH}/{session_code}.json"

    def addInteraction(self, interaction_id : int, interaction_result : str):
        """Adds an interaction to the history"""
        try:
            self.interaction_history[interaction_id] = interaction_result
        except KeyError:
            raise KeyError(f"Invalid interaction_id {interaction_id}")

    def writeSession(self):
        """Writes history to disk"""
        JSON_Reader.write_json(self.path, self.interaction_history)

    def getSession(self):
        """Fetches history from disk"""
        self.interaction_history = JSON_Reader.read_json(self.path)

    def getLastInteraction(self):
        """Gets last interaction"""
        if len(self.interaction_history.keys()) != 0:
            return list(self.interaction_history.keys())[-1]