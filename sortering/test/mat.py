"""Mäter modellens hastighet på den påhittade chatten."""
import sys; from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1])); import sortera as s
m = s.las_chatt(Path(__file__).with_name("pahittad_android.txt"))
modell = sys.argv[1] if len(sys.argv) > 1 else "gemma4:12b"
r = s.ollama("/api/chat", {"model": modell, "stream": False, "think": False, "format": s.DELSCHEMA,
  "messages": [{"role": "system", "content": s.DELPROMPT}, {"role": "user", "content": s.som_text(m, 0, len(m), 12000)}],
  "options": {"temperature": 0.2, "num_ctx": 16384, "num_predict": 4096}})
g = 1e9
print(modell, r["done_reason"], "laddning %.1fs" % (r["load_duration"]/g),
  "in %d tok %.1fs" % (r["prompt_eval_count"], r["prompt_eval_duration"]/g),
  "ut %d tok %.1fs = %.0f tok/s" % (r["eval_count"], r["eval_duration"]/g, r["eval_count"]/(r["eval_duration"]/g)))
