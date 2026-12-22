import json
import os
import re
import threading
import time
import urllib.error
import urllib.request

from flask import Flask, request, jsonify, send_from_directory

from pinecone import Pinecone, ServerlessSpec

try:
    from config import GEMINI_API_KEY, PINECONE_API_KEY, EMBEDDING_MODEL
except ImportError:
    GEMINI_API_KEY = os.environ["GEMINI_API_KEY"]
    PINECONE_API_KEY = os.environ["PINECONE_API_KEY"]
    EMBEDDING_MODEL = os.environ.get("EMBEDDING_MODEL", "gemini-embedding-001")

PINECONE_INDEX_NAME = "jingsi"
PINECONE_DIMENSION = 768
DATA_DIR = os.path.join(os.path.dirname(__file__), "data")
QUOTES_PATH = os.path.join(DATA_DIR, "quotes.json")

app = Flask(__name__, static_folder=None)

_pc = None
_index = None

FALLBACK_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-flash-lite-latest",
]


def _fetch_json(url, data=None, headers=None):
    req = urllib.request.Request(url, headers=headers or {})
    if data is not None:
        req.data = json.dumps(data).encode("utf-8")
        req.add_header("Content-Type", "application/json")
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="replace")
            if attempt < 2 and e.code in (429, 500, 502, 503):
                time.sleep(3)
                continue
            raise RuntimeError(f"HTTP {e.code}: {body}")
        except (urllib.error.URLError, ConnectionError, TimeoutError, OSError) as e:
            if attempt < 2:
                time.sleep(3)
                continue
            raise RuntimeError(f"Connection error: {e}")


def get_embedding(text, task_type="RETRIEVAL_QUERY"):
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{EMBEDDING_MODEL}:embedContent?key={GEMINI_API_KEY}"
    )
    payload = {
        "model": f"models/{EMBEDDING_MODEL}",
        "content": {"parts": [{"text": text}]},
        "taskType": task_type,
        "outputDimensionality": PINECONE_DIMENSION,
    }
    for attempt in range(5):
        try:
            data = _fetch_json(url, payload)
            break
        except RuntimeError as e:
            if "429" in str(e) or "RESOURCE_EXHAUSTED" in str(e):
                wait = 20 + attempt * 10
                time.sleep(wait)
                continue
            raise
    if "error" in data:
        raise RuntimeError(data["error"]["message"])
    return data["embedding"]["values"]


def get_pinecone_index():
    global _pc, _index
    if _index is not None:
        return _index
    _pc = Pinecone(api_key=PINECONE_API_KEY)
    existing = [i.name for i in _pc.list_indexes()]
    if PINECONE_INDEX_NAME not in existing:
        _pc.create_index(
            name=PINECONE_INDEX_NAME,
            dimension=PINECONE_DIMENSION,
            metric="cosine",
            spec=ServerlessSpec(cloud="aws", region="us-east-1"),
        )
        while not _pc.describe_index(PINECONE_INDEX_NAME).status["ready"]:
            time.sleep(1)
    _index = _pc.Index(PINECONE_INDEX_NAME)
    return _index


def seed_pinecone():
    if not os.path.exists(QUOTES_PATH):
        return
    with open(QUOTES_PATH, "r") as f:
        quotes = json.load(f)
    index = get_pinecone_index()
    stats = index.describe_index_stats()
    if stats.get("total_vector_count", 0) >= len(quotes):
        return
    vectors = []
    for i, (qid, content) in enumerate(quotes.items()):
        emb = get_embedding(content, "RETRIEVAL_DOCUMENT")
        vectors.append({"id": str(qid), "values": emb, "metadata": {"content": content}})
        if len(vectors) >= 100:
            index.upsert(vectors)
            vectors = []
        if i % 10 == 9:
            time.sleep(1)
    if vectors:
        index.upsert(vectors)


def search_quotes(embedding, match_count=5):
    index = get_pinecone_index()
    results = index.query(vector=embedding, top_k=match_count, include_metadata=True)
    matches = []
    for m in results.get("matches", []):
        matches.append({
            "id": int(m["id"]),
            "content": m["metadata"]["content"],
            "similarity": m["score"],
        })
    return matches


def generate_reply(user_question, matched_quotes):
    candidates_lines = "\n".join(
        f"選項{i+1}（quote_id: {q['id']}）：{q['content']}"
        for i, q in enumerate(matched_quotes)
    )

    system_prompt = f"""You write Jing Si aphorism replies. Output TWO separate fields.

Pick the 1 best quote from:
{candidates_lines}

**zh_reply** — Traditional Chinese only:
Line 1: 「picked quote」 ——证严法师静思语
Line 3+: 3–4 moderate sentences (~120–150 chars total). Warm empathy. Use "您".
Separate EVERY sentence with \\n\\n (one sentence per paragraph).
No English text. Quote only in line 1.

**en_reply** — English only:
Line 1: English quote — "English quote" — Master Cheng Yen
Line 3+: 3–4 moderate sentences (~80–100 words). Same meaning as zh. Separate EVERY sentence with \\n\\n.
No Chinese text. English quote only.

Example format (note each sentence on its own line with \\n\\n):
zh_reply: "「quote」 ——证严法师静思语\\n\\nFirst empathy sentence.\\n\\nSecond empathy sentence.\\n\\nThird sentence."
en_reply: "\\"English quote\\" — Master Cheng Yen\\n\\nFirst empathy sentence.\\n\\nSecond sentence.\\n\\nThird sentence."

JSON:
{{
  "quote_id": 176,
  "zh_reply": "「擁有是負擔，不計較就自在」 ——证严法师静思语\\n\\nEmpathy sentence.\\n\\nNext thought.",
  "en_reply": "\\"Possession is a burden\\" — Master Cheng Yen\\n\\nEmpathy sentence.\\n\\nNext thought."
}}"""

    chat_payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_question}]}],
        "generationConfig": {
            "temperature": 0.3,
            "responseMimeType": "application/json",
        },
    }

    for model in FALLBACK_MODELS:
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model}:generateContent?key={GEMINI_API_KEY}"
        )
        try:
            data = _fetch_json(url, chat_payload)
        except RuntimeError:
            continue

        if data.get("candidates") and data["candidates"][0]:
            raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
            try:
                parsed = json.loads(raw_text)
                chosen_quote = matched_quotes[0]
                if parsed.get("quote_id"):
                    for q in matched_quotes:
                        if int(q["id"]) == int(parsed["quote_id"]):
                            chosen_quote = q
                            break

                zh_text = parsed.get("zh_reply", "").replace("*", "").strip()
                en_text = parsed.get("en_reply", "").replace("*", "").strip()

                if "——" not in zh_text:
                    zh_text = f"「{chosen_quote['content']}」 ——证严法师静思语\n\n{zh_text}"
                import re
                en_text = re.sub(r'「[^」]+」', '', en_text).strip()
                en_text = re.sub(r'[\u4e00-\u9fff]{3,}法師.*?(?:\n|$)', '', en_text).strip()
                if not en_text.startswith('"'):
                    en_text = f"\"{chosen_quote['content']}\" — Master Cheng Yen\n\n{en_text}"

                def fmt(t):
                    t = re.sub(r"([^\n])\n([^\n])", r"\1\n\n\2", t)
                    t = re.sub(r"\n{3,}", "\n\n", t)
                    return t

                zh_text = fmt(zh_text)
                en_text = fmt(en_text)

                return {
                    "quote": chosen_quote["content"],
                    "quote_id": chosen_quote["id"],
                    "zh_reply": zh_text,
                    "en_reply": en_text,
                    "matched_count": len(matched_quotes),
                }
            except (json.JSONDecodeError, KeyError):
                return {"quote": matched_quotes[0]["content"], "zh_reply": raw_text.replace("*", "").strip()}

    return {
        "quote": matched_quotes[0]["content"],
        "zh_reply": f"先給自己一點空間沉澱心情吧。\n\n證嚴法師曾說：「{matched_quotes[0]['content']}」\n\n願這句話陪伴您度過此刻的狀態，為您帶來平靜與力量。",
    }


@app.route("/api/ask", methods=["POST"])
def ask():
    data = request.get_json(silent=True)
    if not data or not data.get("question"):
        return jsonify({"error": "問題不能為空"}), 400

    question = data["question"]
    try:
        embedding = get_embedding(question)
        matched = search_quotes(embedding)

        if not matched or len(matched) == 0:
            return jsonify({
                "zh_reply": "感謝您的分享。\n\n無論遇到什麼困難，請先給自己一個深呼吸，靜下心來，智慧自然會浮現。",
                "en_reply": "Thank you for sharing.\n\nNo matter what difficulties you face, take a deep breath and calm your mind; wisdom will naturally emerge.",
            })

        result = generate_reply(question, matched)
        return jsonify(result)
    except RuntimeError as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/ping")
def ping():
    return jsonify({"ok": True})


@app.route("/")
def index():
    return send_from_directory("public", "index.html")


@app.route("/<path:path>")
def static_files(path):
    return send_from_directory("public", path)


if __name__ == "__main__":
    os.makedirs(DATA_DIR, exist_ok=True)
    threading.Thread(target=seed_pinecone, daemon=True).start()
    port = int(os.environ.get("PORT", 5050))
    app.run(host="0.0.0.0", port=port, debug=False)