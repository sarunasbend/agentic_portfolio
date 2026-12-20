import json
import os

"""Also a writer but wtv"""
class JSON_Reader:
    description = {
      "type" : "function",
      "name" : "json_reader",
      "description" : "Reads the contents of a JSON file given a specified path.",
      "parameters" : {
        "type" : "object",
        "properties" : {
          "path_to_file" : {
            "type" : "string",
            "description" : "Relatvie path to the JSON file."
          },
        },
        "required" : ["path_to_file"]
      }
    }

    @staticmethod
    def read_json(path_to_file : str) -> dict:
        """Reads a JSON file"""
        try:    
          with open(path_to_file, "r") as file:
              data = json.load(file)

          return data
        except Exception:
            raise FileNotFoundError(f"{path_to_file} doesn't exist")

    @staticmethod
    def write_json(path_to_file : str, data : dict) -> None:
        """Writes a dict to a JSON file."""
        try:
          with open(path_to_file, "w") as file:
              json.dump(data, file, indent=4)
        except Exception:
            raise FileExistsError(f"{path_to_file} write error")

