import json, sys
from melo.api import TTS

# usage: melo_kr.py <narration.json> <out_dir> <speed>  -> <out_dir>/<scene>_<k>.wav
nar, out_dir, speed = json.load(open(sys.argv[1])), sys.argv[2], float(sys.argv[3])
model = TTS(language="KR", device="cpu")
spk = model.hps.data.spk2id["KR"]
for scene, lines in nar.items():
    for k, ln in enumerate(lines):
        model.tts_to_file(ln.get("tts", ln["text"]), spk, f"{out_dir}/{scene}_{k}.wav", speed=speed, noise_scale=0.6, quiet=True)
