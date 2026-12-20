from backend.helper.tools.stock import Stock
from backend.helper.tools.reader import JSON_Reader

class Interaction:
  def __call__(self, client, **kwargs):
    kwargs["tools"] = [Stock.description,
                       JSON_Reader.description]

    interaction = client.interactions.create(**kwargs)

    for step in interaction.steps:
      result = None

      if step.type == "function_call":
        print(f"{step.name} | {step.arguments}")
        if step.name == "stock_reader":
          result = Stock.stock_reader(**step.arguments)
        elif step.name == "json_reader":
          result = JSON_Reader.read_json(**step.arguments)

        print(result)

        call_id = getattr(step, "call_id", None) or getattr(step, "id")

        interaction = client.interactions.create(
          model=kwargs["model"],
          previous_interaction_id=interaction.id,
          input=[{
              "type" : "function_result",
              "name" : step.name,
              "result" : str(result),
              "call_id": call_id 
            }],
        )
          
    return interaction