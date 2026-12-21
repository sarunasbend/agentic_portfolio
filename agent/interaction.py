from backend.helper.tools.stock import Stock
from backend.helper.tools.reader import JSON_Reader
from backend.helper.constants import MAX_INTERACTIONS
from backend.helper.logger import Logger

class Interaction:
  def __call__(self, client, user_id, session_id, **kwargs):
    kwargs["tools"] = [
      Stock.reader_description,
      Stock.purchase_description,
      Stock.current_description,
      Stock.add_stock_description,
      Stock.history_description,
      JSON_Reader.description,
    ]

    # available tools
    tool_registry = {
      "stock_reader" : Stock.stock_reader,
      "price_at_purchase" : Stock.price_at_purchase,
      "current_price" : Stock.current_price,
      "add_stock" : Stock.add_stock,
      "account_history" : Stock.account_history,
      "json_reader" : JSON_Reader.read_json
    }

    interaction = client.interactions.create(**kwargs)
    current_step = 1
    tools_used = []

    while current_step < MAX_INTERACTIONS:
      function_results = []
      
      for step in interaction.steps:
        if step.type == "function_call":
          tool_called = tool_registry[step.name]
          result = tool_called(**step.arguments)
  
          tools_used.append(step.name)

          Logger.log_tool_call(
            user_id=user_id,
            session_id=session_id,
            interaction_id=interaction.id,
            tool_used=step.name,
            arguments=step.arguments
          )

          call_id = getattr(step, "call_id", None) or getattr(step, "id")
          function_results.append({
              "type": "function_result",
              "name": step.name,
              "result": str(result),
              "call_id": call_id,
          })

      if not function_results:
        break

      interaction = client.interactions.create(
        model=kwargs["model"],
        tools=kwargs["tools"],
        previous_interaction_id=interaction.id,
        input=[{
            "type" : "function_result",
            "name" : step.name,
            "result" : str(result),
            "call_id": call_id 
          }],
      )

      current_step += 1

    return interaction, tools_used