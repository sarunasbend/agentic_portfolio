from google import genai
from flask import Flask, render_template, request, jsonify
from agent.interaction import Interaction
from backend.handler import Handler
from backend.helper.constants import CHAT_CALL, DATA_CALL, HISTORY_CALL, USER_CALL
from typing import Final

app = Flask(__name__)
handler = Handler()
handler.setup()

@app.route('/')
def main():
    return render_template("index.html")

@app.route('/data/user', methods=['POST'])
def user():
    data = request.get_json()
    # unique user number
    user = {"userID" : 1}
    out = forward(USER_CALL, **user)
    return jsonify(result=out)

@app.route('/api/chat', methods=['POST'])
def receiver():
    data = request.get_json()
    data = {"input" : data["message"],
            "session_id" : data["session_id"]}
    out = forward(CHAT_CALL, **data)
    return jsonify(result=out)

@app.route('/data/fetch', methods=['POST'])
def dataFetch():
    data = request.get_json()
    data = {"path_to_file" : data}
    print(data)
    out = forward(DATA_CALL, **data)
    return jsonify(result=out)

@app.route('/api/account-history', methods=['POST'])
def accountHistory():
    data = request.get_json(silent=True) or {}
    period = data.get("period", "1Y") if isinstance(data, dict) else str(data)
    out = forward(HISTORY_CALL, period=period)
    return jsonify(result=out)

def forward(task, **kwargs):
    return handler(task=task, **kwargs)

if __name__ == "__main__":
    app.run(port=5000)
