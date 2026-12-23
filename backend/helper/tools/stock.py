from datetime import datetime, timezone
import yfinance as yf
from backend.database import Database

def _load_investments_from_db(user_id: int) -> dict:
    """Loads all investments for a user from the SQLite database."""
    db = Database()
    db.setup()
    try:
        return db.getAllInvestments(user_id)
    finally:
        db.connection.close()


def _insert_investment_to_db(
    user_id: int,
    ticker: str,
    name: str,
    price_of_purchase: float,
    volume: float,
    purchased_at: str,
) -> int:
    """Inserts a new investment for a user into the SQLite database."""
    db = Database()
    db.setup()
    try:
        return db.insertInvestment(user_id, ticker, name, price_of_purchase, volume, purchased_at)
    finally:
        db.connection.close()


TICKER_ALIASES = {
    "BTC": "BTC-USD",
    "ETH": "ETH-USD",
}
RANGE_TO_PERIOD = {
    "1M": "1mo",
    "6M": "6mo",
    "1Y": "1y",
    "ALL": "max",
    "1mo": "1mo",
    "6mo": "6mo",
    "1y": "1y",
    "max": "max",
}

class Stock:
    reader_description = {
        "type": "function",
        "name": "stock_reader",
        "description": "Fetches the latest 1-day market price data for a given stock ticker.",
        "parameters": {
            "type": "object",
            "properties": {
                "ticker_name": {
                    "type": "string",
                    "description": "The ticker symbol of a given stock (e.g. AAPL, VOO, BTC-USD).",
                },
            },
            "required": ["ticker_name"],
        },
    }

    @staticmethod
    def stock_reader(ticker_name: str) -> dict:
        """Fetches historical market data for the last day as a JSON-serialisable dict."""
        symbol = TICKER_ALIASES.get(ticker_name.upper(), ticker_name.upper())
        ticker = yf.Ticker(symbol)
        historical_data = ticker.history(period="1d")

        if historical_data.empty:
            return {"ticker": symbol, "error": f"No market data found for '{symbol}'."}

        latest = historical_data[["Open", "High", "Low", "Close", "Volume"]].iloc[-1]
        return {
            "ticker": symbol,
            "open": round(float(latest["Open"]), 2),
            "high": round(float(latest["High"]), 2),
            "low": round(float(latest["Low"]), 2),
            "close": round(float(latest["Close"]), 2),
            "volume": int(latest["Volume"]),
        }

    purchase_description = {
        "type": "function",
        "name": "price_at_purchase",
        "description": "Returns all investments with their price and volume at the time of purchase.",
        "parameters": {
            "type": "object",
            "properties": {
                "investment": {
                    "type": "object",
                    "description": "Optional dictionary of investments keyed by ISO timestamp. Defaults to the database.",
                }
            },
        },
    }

    @staticmethod
    def price_at_purchase(investment: dict, user_id : int) -> list:
        """The price of investments at time of purchase."""
        if investment is None:
            investment = _load_investments_from_db(user_id)

        out = []
        for key, value in investment.items():
            out.append({
                "timestamp": key,
                "ticker": value["ticker"],
                "name": value["name"],
                "price_of_purchase": float(value["price_of_purchase"]),
                "volume": float(value["volume"]),
            })

        return out

    current_description = {
        "type": "function",
        "name": "current_price",
        "description": "Fetches the current market price, value, and gain/loss for all investments.",
        "parameters": {
            "type": "object",
            "properties": {
                "investments": {
                    "type": "object",
                    "description": "Optional dictionary of investments keyed by ISO timestamp. Defaults to the database.",
                }
            },
        },
    }

    @staticmethod
    def current_price(investments: dict, user_id: int) -> list:
        """The price and current value of investments given current market prices."""
        if investments is None:
            investments = _load_investments_from_db(user_id)

        out = []
        for key, value in investments.items():
            ticker = value["ticker"]
            volume = float(value["volume"])
            purchase_price = float(value["price_of_purchase"])
            market = Stock.stock_reader(ticker)

            entry = {
                "timestamp": key,
                "ticker": ticker,
                "name": value["name"],
                "volume": volume,
                "price_of_purchase": purchase_price,
            }
            if "error" in market:
                entry["error"] = market["error"]
            else:
                latest_price = market["close"]
                cost_basis = round(purchase_price * volume, 2)
                current_value = round(latest_price * volume, 2)
                entry["current_price"] = latest_price
                entry["current_value"] = current_value
                entry["gain_loss"] = round(current_value - cost_basis, 2)

            out.append(entry)

        return out

    add_stock_description = {
        "type": "function",
        "name": "add_stock",
        "description": "Dynamically adds a new stock/investment entry to the database.",
        "parameters": {
            "type": "object",
            "properties": {
                "ticker": {
                    "type": "string",
                    "description": "The stock ticker symbol (e.g. AAPL, TSLA, BTC).",
                },
                "name": {
                    "type": "string",
                    "description": "The full company or asset name (e.g. Tesla, Inc.).",
                },
                "price_of_purchase": {
                    "type": "number",
                    "description": "The price per share/unit at the time of purchase.",
                },
                "volume": {
                    "type": "number",
                    "description": "The number of shares/units purchased.",
                },
            },
            "required": ["ticker", "name", "price_of_purchase", "volume"],
        },
    }

    @staticmethod
    def add_stock(ticker: str, name: str, price_of_purchase: float, volume: float, user_id: int) -> dict:
        """Validates and inserts a new investment entry into the SQLite database."""
        ticker = ticker.strip().upper()
        name = name.strip()
        price_of_purchase = float(price_of_purchase)
        volume = float(volume)

        if not ticker or not name:
            return {"error": "Both 'ticker' and 'name' are required."}
        if price_of_purchase < 0:
            return {"error": "'price_of_purchase' must be non-negative."}
        if volume <= 0:
            return {"error": "'volume' must be greater than 0."}

        timestamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        investment_id = _insert_investment_to_db(
            user_id=user_id,
            ticker=ticker,
            name=name,
            price_of_purchase=price_of_purchase,
            volume=volume,
            purchased_at=timestamp,
        )

        entry = {
            "ticker": ticker,
            "name": name,
            "price_of_purchase": price_of_purchase,
            "volume": volume,
        }
        return {"status": "added", "investment_id": investment_id, "timestamp": timestamp, "investment": entry}

    history_description = {
        "type": "function",
        "name": "account_history",
        "description": "Returns the daily total value of all user investments over the requested period.",
        "parameters": {
            "type": "object",
            "properties": {
                "period": {
                    "type": "string",
                    "description": "Time range such as '1M', '6M', '1Y', 'ALL' (or yfinance periods '1mo', '6mo', '1y', 'max').",
                },
            },
        },
    }

    @staticmethod
    def account_history(investments: dict, period: str, user_id: int) -> list:
        """Returns daily total portfolio value over the requested period as [{'date': 'YYYY-MM-DD', 'value': float}, ...]."""
        if investments is None:
            investments = _load_investments_from_db(user_id)

        yf_period = RANGE_TO_PERIOD.get(period, "1y")
        all_dates = set()
        holdings = []

        for value in investments.values():
            raw_ticker = value["ticker"]
            symbol = TICKER_ALIASES.get(raw_ticker.upper(), raw_ticker.upper())
            volume = float(value["volume"])
            hist = yf.Ticker(symbol).history(period=yf_period)
            if hist.empty:
                continue

            prices = {}
            for ts, row in hist.iterrows():
                date_str = ts.strftime("%Y-%m-%d")
                prices[date_str] = float(row["Close"])
                all_dates.add(date_str)

            holdings.append((volume, prices))

        if not all_dates or not holdings:
            return []

        last_known = [None] * len(holdings)
        result = []
        for date_str in sorted(all_dates):
            total = 0.0
            has_any = False
            for idx, (volume, prices) in enumerate(holdings):
                if date_str in prices:
                    last_known[idx] = prices[date_str]
                if last_known[idx] is not None:
                    total += last_known[idx] * volume
                    has_any = True
            if has_any:
                result.append({"date": date_str, "value": round(total, 2)})

        return result