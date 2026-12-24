from backend.database import Database

"""Provides information about the user"""
class User:
    current_description = {
        "type": "function",
        "name": "current_transaction_history",
        "description": "Fetches the transaction history of the user in their Current account.",
        "parameters": {
            "type": "object",
            "properties": {
                "user_id": {
                    "type": "integer",
                    "description": "The user's unique identifier.",
                },
            },
            "required": ["user_id"],
        },
    }

    @staticmethod
    def currentTransactionHistory(user_id : int):
        # inits a new instance of DB, idk how I feel about this
        # fix later
        db = Database()
        db.setup()
        try:
            accounts = db.getCurrentAccounts(user_id)
            account = accounts[0] if accounts else None
            transactions = (
                db.getCurrentTransactions(account["current_account_id"])
                if account
                else []
            )
            return {"account": account, "transactions": transactions}
        finally:
            db.connection.close()

    savings_description = {
        "type": "function",
        "name": "savings_transaction_history",
        "description": "Fetches the transaction history of the user in their Savings account.",
        "parameters": {
            "type": "object",
            "properties": {
                "user_id": {
                    "type": "integer",
                    "description": "The user's unique identifier.",
                },
            },
            "required": ["user_id"],
        },
    }

    @staticmethod
    def savingsTransactionHistory(user_id : int):
        db = Database()
        db.setup()
        try:
            accounts = db.getSavingsAccounts(user_id)
            account = accounts[0] if accounts else None
            transactions = (
                db.getSavingsTransactions(account["savings_account_id"])
                if account
                else []
            )
            return {"account": account, "transactions": transactions}
        finally:
            db.connection.close()


    transaction_description = {
        "type": "function",
        "name": "transaction_history",
        "description": "Fetches the transaction history of the user in all of their accounts",
        "parameters": {
            "type": "object",
            "properties": {
                "user_id": {
                    "type": "integer",
                    "description": "The user's unique identifier.",
                },
            },
            "required": ["user_id"],
        },
    }

    @staticmethod
    def transactionHistory(user_id : int):
        current_account = User.currentTransactionHistory(user_id)
        savings_account = User.savingsTransactionHistory(user_id)

        return {"current" : current_account, "savings" : savings_account}
    
