import yfinance as yf

class Stock:
    reader_description = {
      "type" : "function",
      "name" : "stock_reader",
      "description" : "Fetches the current price of a given stock.",
      "parameters" : {
        "type" : "object",
        "properties" : {
          "ticker_name" : {
            "type" : "string",
            "description" : "The ticker of a given stock."
          },
        },
        "required" : ["ticker_name"]
      }
    }
    
    def stock_reader(ticker_name : str):
      """Fetches historical market data for the last day"""
      ticker = yf.Ticker(ticker_name)
      historical_data = ticker.history(period="1d")

      return historical_data[['Open', 'High', 'Low', 'Close', 'Volume']]

    purchase_description = {
      "type" : "function",
      "name" : "price_at_purchase",
      "description" : "The price of all the investments at time of purchase.",
    }

    def price_at_purchase(investment : dict):
      """The price of investments at time of purchase."""
      out = []
      for key in investment.keys():
        value = investment[key]
        to_add = {"ticker" : value["ticker"],
                  "name" : value["name"],
                  "price_of_purchase" : float(value["price_of_purchase"]),
                  "volume" : float(value["volume"])
                  }
        out.append(to_add)

      return out 

    purchase_description = {
      "type" : "function",
      "name" : "current_price",
      "description" : "The price of all the investments at current time.",
    }

    def current_price(investments : dict):
      """The price of investments given current prices."""
      pass