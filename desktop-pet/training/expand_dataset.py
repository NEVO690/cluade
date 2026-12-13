"""
Grow the training set automatically: a bigger "teacher" model (running in
Ollama on your PC) writes new questions and in-character answers, which are
appended to dataset.jsonl. Review the output before training!

    python expand_dataset.py --teacher qwen3:14b --count 300
"""
import argparse, json, random, re, urllib.request

TOPICS = [
    "homework help (math, science, history, English)", "jokes and riddles", "feelings and comfort",
    "Windows tips and keyboard shortcuts", "video games (Minecraft, Roblox, Brawl Stars)",
    "programming basics", "fun facts about animals and space", "daily small talk (morning, night, food)",
    "the pet itself (being dragged, sleeping, peeking at windows)", "refusing unsafe requests politely",
    "questions the pet can't know (live weather, news) answered honestly",
]

def ask(url, model, prompt):
    body = json.dumps({"model": model, "stream": False, "think": False, "format": "json",
                       "messages": [{"role": "user", "content": prompt}],
                       "options": {"temperature": 0.9}}).encode()
    req = urllib.request.Request(f"{url}/api/chat", body, {"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=300) as r:
        return json.loads(r.read())["message"]["content"]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--teacher", default="qwen3:14b")
    ap.add_argument("--url", default="http://127.0.0.1:11434")
    ap.add_argument("--count", type=int, default=200)
    ap.add_argument("--out", default="dataset.jsonl")
    a = ap.parse_args()

    seed = [json.loads(l) for l in open(a.out, encoding="utf-8")]
    system = seed[0]["messages"][0]["content"]
    examples = "\n".join(f"Q: {s['messages'][1]['content']}\nA: {s['messages'][2]['content']}" for s in random.sample(seed, 8))
    made = 0
    with open(a.out, "a", encoding="utf-8") as f:
        while made < a.count:
            lang = random.choice(["Hebrew", "Hebrew", "Hebrew", "English"])
            topic = random.choice(TOPICS)
            prompt = (f"{system}\n\nHere are examples of how the pet talks:\n{examples}\n\n"
                      f"Write 5 NEW, varied user messages in {lang} about: {topic}. "
                      "For each, write the pet's ideal reply in the same language: short, warm, correct, in character. "
                      'Return JSON: {"pairs":[{"q":"...","a":"..."}]}')
            try:
                pairs = json.loads(ask(a.url, a.teacher, prompt)).get("pairs", [])
            except Exception as e:
                print("skip:", e); continue
            for p in pairs:
                q, ans = str(p.get("q", "")).strip(), str(p.get("a", "")).strip()
                ans = re.sub(r"<think>.*?</think>", "", ans, flags=re.S).strip()
                if not q or not ans or len(ans) > 600:
                    continue
                f.write(json.dumps({"messages": [{"role": "system", "content": system},
                                                 {"role": "user", "content": q},
                                                 {"role": "assistant", "content": ans}]}, ensure_ascii=False) + "\n")
                made += 1
            print(f"{made}/{a.count}")

if __name__ == "__main__":
    main()
