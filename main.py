from google import genai
from flask import Flask, render_template, request, jsonify
from agent.interaction import Interaction
from backend.handler import Handler
from backend.helper.constants import CHAT_CALL, DATA_CALL, HISTORY_CALL, USER_CALL, SESSION_CALL, DELETE_SESSION_CALL, CURRENT_ACCOUNT_CALL, SAVINGS_ACCOUNT_CALL
from typing import Final
from backend.database import Database
from backend.helper.logger import Logger

app = Flask(__name__)
handler = Handler()
handler.setup()
Logger.setup()

@app.route('/')
def main():
    return render_template("index.html")

@app.route('/api/sessions', methods=['POST'])
def session():
    # empty requests don't fail
    data = request.get_json(silent=True) or {}
    user = {"user_id" : 1}
    out = forward(SESSION_CALL, **user)
    return jsonify(result=out)

@app.route('/data/user', methods=['POST'])
def user():
    # @TODO : implement way for each user to have unique user_id
    data = request.get_json()

    # unique user number
    user = {"userID" : 1}
    out = forward(USER_CALL, **user)
    return jsonify(result=out)

@app.route('/api/chat', methods=['POST'])
def receiver():
    data = request.get_json()
    # temp user_id 
    data = {"input" : data["message"],
            "session_id" : data["session_id"],
            "user_id" : 1}
    out = forward(CHAT_CALL, **data)
    return jsonify(result=out)

@app.route('/data/fetch', methods=['POST'])
def dataFetch():
    data = request.get_json()
    
    # temp user_id
    data = {"user_id" : 1}
    out = forward(DATA_CALL, **data)

    return jsonify(result=out)

@app.route('/api/account-history', methods=['POST'])
def accountHistory():
    data = request.get_json(silent=True) or {}
    period = data.get("period", "1Y") if isinstance(data, dict) else str(data)
    data = {"user_id" : 1,
            "period" : period}
    out = forward(HISTORY_CALL, **data)
    return jsonify(result=out)

@app.route('/api/sessions', methods=['DELETE'])
def deleteSession():
    data = request.get_json()
    data = {"user_id" : 1,
            "session_id": data["session_id"]}
    out = forward(DELETE_SESSION_CALL, **data)
    return jsonify(result=out)

@app.route('/api/account/current', methods=['POST'])
def getCurrentAccount():
    data = request.get_json(silent=True) or {}
    data = {"user_id" : 1}
    out = forward(CURRENT_ACCOUNT_CALL, **data)
    return jsonify(result=out)

@app.route('/api/account/savings', methods=['POST'])
def getSavingAccount():
    data = request.get_json(silent=True) or {}
    data = {"user_id" : 1}
    out = forward(SAVINGS_ACCOUNT_CALL, **data)
    return jsonify(result=out)

def forward(task, **kwargs):
    return handler(task=task, **kwargs)

if __name__ == "__main__":
    app.run(port=5000)
