import json
import sqlite3
from typing import Any, Optional

"""Will store the users, sessions, and interactions"""
class Database:
    def __init__(self):
        self.connection = None
        self.cursor = None

    def setup(self):
        try:
            # previous error with db being restricted to single thread
            self.connection = sqlite3.connect("user.db", check_same_thread=False)
            self.cursor = self.connection.cursor()

            # enables foreign keys
            self.cursor.execute("PRAGMA foreign_keys = ON;")
            self.createTableUsers()
            self.createTableSessions()
            self.createTableInteraction()
            self.createTableInvestments()
        except Exception:
            raise Exception("Error during database setup.")

        try:
            # some sample data
            self.populateFromJson()
        except Exception:
            raise FileNotFoundError("Files not found")
        
    def createTableUsers(self):
        """user_id to name and surname""" 
        self.cursor.execute("""
            CREATE TABLE IF NOT EXISTS users (
                user_id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'Investor'
            )
        """)

    def createTableSessions(self):
        """user_id to all sessions"""
        self.cursor.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                session_id TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) references users (user_id) ON DELETE CASCADE
            ) 
        """)

    def createTableInteraction(self):
        """session_id to all interactions"""
        self.cursor.execute("""
            CREATE TABLE IF NOT EXISTS interactions (
                interaction_id TEXT PRIMARY KEY,
                session_id TEXT NOT NULL,
                input TEXT NOT NULL,
                output TEXT NOT NULL,
                tool_calls TEXT DEFAULT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (session_id) REFERENCES sessions (session_id) ON DELETE CASCADE
            )
        """)

    def createTableInvestments(self):
        """user_id to all investments"""
        self.cursor.execute("""
            CREATE TABLE IF NOT EXISTS investments (
                investment_id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                ticker TEXT NOT NULL,
                name TEXT NOT NULL,
                price_of_purchase REAL NOT NULL,
                volume REAL NOT NULL,
                purchased_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
            )
        """)

    def populateFromJson(
        self,
        user_json_path: str = "data/user.json",
        investments_json_path: str = "data/investments.json",
        default_user_id: int = 1,
    ):
        """pre-populates users and investments tables from JSON files."""
        with open(user_json_path, "r", encoding="utf-8") as f:
            users_data = json.load(f)

        for user_id, info in users_data.items():
            self.cursor.execute(
                """
                INSERT OR IGNORE INTO users (user_id, name, role)
                VALUES (?, ?, ?)
                """,
                (int(user_id), info["name"], info.get("role", "Investor")),
            )

        with open(investments_json_path, "r") as f:
            investments_data = json.load(f)

        for purchased_at, info in investments_data.items():
            self.cursor.execute(
                """
                SELECT 1 FROM investments
                WHERE user_id = ? AND ticker = ? AND purchased_at = ?
                """,
                (default_user_id, info["ticker"], purchased_at),
            )
            if self.cursor.fetchone() is None:
                self.cursor.execute(
                    """
                    INSERT INTO investments (user_id, ticker, name, price_of_purchase, volume, purchased_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        default_user_id,
                        info["ticker"],
                        info["name"],
                        info["price_of_purchase"],
                        info["volume"],
                        purchased_at,
                    ),
                )

        self.connection.commit()

    def insertUser(self, name: str, role: str = "Investor", user_id: Optional[int] = None):
        """inserts a user and returns its user_id."""
        if user_id is not None:
            self.cursor.execute(
                "INSERT INTO users (user_id, name, role) VALUES (?, ?, ?)",
                (user_id, name, role),
            )
        else:
            self.cursor.execute(
                "INSERT INTO users (name, role) VALUES (?, ?)",
                (name, role),
            )
        self.connection.commit()
        return self.cursor.lastrowid

    def insertSession(self, session_id: str, user_id: int):
        """inserts a chat session and returns its session_id."""
        self.cursor.execute(
            "INSERT INTO sessions (session_id, user_id) VALUES (?, ?)",
            (session_id, user_id),
        )
        self.connection.commit()
        return session_id

    def insertInteraction(
        self,
        interaction_id: str,
        session_id: str,
        input_text: str,
        output_text: str,
        tool_calls: Optional[Any] = None,
    ):
        """inserts an interaction for a session and returns its interaction_id."""
        if tool_calls is not None and not isinstance(tool_calls, str):
            tool_calls = json.dumps(tool_calls)

        self.cursor.execute(
            """
            INSERT INTO interactions (interaction_id, session_id, input, output, tool_calls)
            VALUES (?, ?, ?, ?, ?)
            """,
            (interaction_id, session_id, input_text, output_text, tool_calls),
        )
        self.connection.commit()
        return interaction_id

    def insertInvestment(
        self,
        user_id: int,
        ticker: str,
        name: str,
        price_of_purchase: float,
        volume: float,
        purchased_at: str,
    ):
        """inserts an investment record and returns its investment_id."""
        self.cursor.execute(
            """
            INSERT INTO investments (user_id, ticker, name, price_of_purchase, volume, purchased_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (user_id, ticker, name, price_of_purchase, volume, purchased_at),
        )
        self.connection.commit()
        return self.cursor.lastrowid

    def getAllSessionIds(self, user_id: Optional[int] = None):
        """returns all session_ids ordered by creation time, optionally filtered by user_id."""
        if user_id is not None:
            self.cursor.execute(
                "SELECT session_id FROM sessions WHERE user_id = ? ORDER BY created_at ASC, rowid ASC",
                (user_id,),
            )
        else:
            self.cursor.execute("SELECT session_id FROM sessions ORDER BY created_at ASC, rowid ASC")
        return [row[0] for row in self.cursor.fetchall()]

    def getAllInteractionIds(self, session_id: Optional[str] = None):
        """returns all interaction_ids ordered by creation time, optionally filtered by session_id."""
        if session_id is not None:
            self.cursor.execute(
                "SELECT interaction_id FROM interactions WHERE session_id = ? ORDER BY created_at ASC, rowid ASC",
                (session_id,),
            )
        else:
            self.cursor.execute("SELECT interaction_id FROM interactions ORDER BY created_at ASC, rowid ASC")
        return [row[0] for row in self.cursor.fetchall()]

    def getLastInteractionID(self, session_id: str):
        """returns the interaction_id of the last interaction"""
        self.cursor.execute(
            """
            SELECT interaction_id FROM interactions
            WHERE session_id = ?
            ORDER BY created_at DESC, rowid DESC
            LIMIT 1
            """,
            (session_id,),
        )
        row = self.cursor.fetchone()
        return row[0] if row else None

    def getAllInteractions(self, session_id: Optional[str] = None):
        """returns all interaction for a session"""
        if session_id is not None:
            self.cursor.execute(
                "SELECT input, output FROM interactions WHERE session_id = ? ORDER BY created_at ASC, rowid ASC",
                (session_id,),
            )
        else:
            self.cursor.execute(
                "SELECT input, output FROM interactions ORDER BY created_at ASC, rowid ASC"
            )
        return [{"input": row[0], "output": row[1]} for row in self.cursor.fetchall()]
    

    def getAllInvestments(self, user_id: Optional[int] = None) -> dict:
        """returns all investments formatted like data/investments.json."""
        if user_id is not None:
            self.cursor.execute(
                """
                SELECT purchased_at, ticker, name, price_of_purchase, volume
                FROM investments
                WHERE user_id = ?
                ORDER BY purchased_at ASC, investment_id ASC
                """,
                (user_id,),
            )
        else:
            self.cursor.execute(
                """
                SELECT purchased_at, ticker, name, price_of_purchase, volume
                FROM investments
                ORDER BY purchased_at ASC, investment_id ASC
                """
            )

        return {
            purchased_at: {
                "ticker": ticker,
                "name": name,
                "price_of_purchase": price_of_purchase,
                "volume": volume,
            }
            for purchased_at, ticker, name, price_of_purchase, volume in self.cursor.fetchall()
        }

    def getUsers(self, user_id : Optional[int] = None) -> dict:
        """gets user or all users"""
        if user_id is not None:
            self.cursor.execute(
                "SELECT name, role FROM users WHERE user_id = ?",
                (user_id)
            )
        else:
            self.cursor.execute("SELECT name, role FROM users")

        return {
            user_id : {
                "name" : name,
                "role" : role 
            }
            for name, role in self.cursor.fetchall()
        }

    def deleteSession(self, session_id : str) -> bool:
        """deletes a session, and all of its interactions"""
        try:
            self.cursor.execute(
                "DELETE FROM sessions WHERE session_id= ?",
                (session_id,),
            )
            self.connection.commit()
            return True;
        except Exception:
            return False
