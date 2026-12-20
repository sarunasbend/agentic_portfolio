class Calculator:
    description = {
      "type" : "function",
      "name" : "json_reader",
      "description" : "Reads the contents of a JSON file given a specified path.",
      "parameters" : {
        "type" : "object",
        "properties" : {
          "path_to_file" : {
            "type" : "string",
            "description" : "Relative path to the JSON file."
          },
        },
        "required" : ["path_to_file"]
      }
    }

    