import json
import os
import urllib.request
import urllib.error

from flask import Flask, request, jsonify, send_from_directory

GEMINI_API_KEY = os.environ["GEMINI_API_KEY"]
SUPABASE_URL = os.environ.get("SUPABASE_URL", "https://ypayfpjmtstgupzlqjen.supabase.co")
SUPABASE_KEY = os.environ["SUPABASE_KEY"]
EMBEDDING_MODEL = os.environ.get("EMBEDDING_MODEL", "gemini-embedding-001")

app = Flask(__name__, static_folder=None)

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
    try:
        with urllib.request.urlopen(req) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {e.code}: {body}")
    except urllib.error.URLError as e:
        raise RuntimeError(f"URL error: {e.reason}")


def get_embedding(text, task_type="RETRIEVAL_QUERY"):
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{EMBEDDING_MODEL}:embedContent?key={GEMINI_API_KEY}"
    )
    payload = {
        "model": f"models/{EMBEDDING_MODEL}",
        "content": {"parts": [{"text": text}]},
        "taskType": task_type,
        "outputDimensionality": 768,
    }
    data = _fetch_json(url, payload)
    if "error" in data:
        raise RuntimeError(data["error"]["message"])
    return data["embedding"]["values"]


def search_quotes(embedding, match_count=5):
    rpc_url = f"{SUPABASE_URL}/rest/v1/rpc/match_jingsi_quotes"
    payload = {
        "query_embedding": embedding,
        "match_threshold": 0.20,
        "match_count": match_count,
    }
    headers = {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {SUPABASE_KEY}",
    }
    return _fetch_json(rpc_url, payload, headers)


def generate_reply(user_question, matched_quotes):
    candidates_lines = "\n".join(
        f"選項{i+1}（quote_id: {q['id']}）：{q['content']}"
        for i, q in enumerate(matched_quotes)
    )

    system_prompt = f"""你是一位充滿智慧、慈悲與溫暖的「靜思語心靈夥伴」。
請從下方【資料庫真實靜思語候選清單】中，挑選 1 句最適合安慰提問者、並引導自我轉念的靜思語。

【資料庫真實靜思語候選清單】：
{candidates_lines}

【內容與排版原則（務必嚴格遵守）】：
1. **即使用戶只輸入一兩個字（例如「懶惰」、「好累」、「煩」），也必須給予完整、溫暖的長篇開導（中文至少 4～5 句、約 100～120 字），絕對不可敷衍或只寫一句話，且需要用【您】而不是用【你】**。
2. **先同理對方情緒**：第一句先溫柔地接住對方的狀態（例如理解人在疲憊或缺乏動力時難免想停下腳步），不責備、不說教。
3. **自然融入真實靜思語**：在段落中順暢引述你挑選的那一整句靜思語（例如寫：證嚴法師曾說：「...」），**必須 100% 逐字與清單完全一致**，絕不可編造或改字。
4. **一句一段排版**：無論中文或英文，每寫完一個完整句子，就用兩個換行符號（\\n\\n）分段，讓閱讀輕鬆透氣。
5. **完整英文翻譯**：en_reply 必須是 zh_reply 的完整、逐句對應英文翻譯（同樣一句一段），不可只翻摘要。
6. **格式純淨**：絕對不可在文字中使用任何 Markdown 星號（** 或 *）。
7. **结尾必须有新年祝福语，且需用【您】

【必須嚴格回傳的 JSON 格式】：
{{
  "quote_id": 176,
  "zh_reply": "第一句情緒同理。\\n\\n第二句溫暖引導。\\n\\n證嚴法師曾說：「與清單100%一致的原文」\\n\\n第四句鼓勵的話。",
  "en_reply": "First sentence of empathy.\\n\\nSecond sentence of gentle guidance.\\n\\nMaster Cheng Yen once said, \\"Exact English translation of the quote.\\"\\n\\nFourth sentence of encouragement."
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

                if chosen_quote["content"] not in zh_text:
                    zh_text = (
                        f"有時候感到提不起勁是很正常的，先別急著責怪自己。\n\n"
                        f"證嚴法師曾說：「{chosen_quote['content']}」\n\n{zh_text}"
                    )

                import re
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


@app.route("/")
def index():
    return send_from_directory("public", "index.html")


@app.route("/<path:path>")
def static_files(path):
    return send_from_directory("public", path)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5050))
    app.run(host="0.0.0.0", port=port, debug=False)