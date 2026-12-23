"""narration.json 과 합성한 wav 로 장면별 타임라인(timeline.json)과 내레이션 트랙(voice.wav)을 만든다.

usage: python3 voice.py <wav_dir> s0:6 s1:11.5 ...   (장면 이름:애니메이션 길이)
애니메이션은 1배속으로 흐르다가, 다음 문장의 기준 시각(at)에 먼저 닿으면 그 문장이 시작될 때까지 멈춘다.
"""
import json, subprocess, sys
from pathlib import Path

D = Path(__file__).parent
GAP, TAIL = 0.15, 0.5
wav_dir, specs = Path(sys.argv[1]), [s.split(":") for s in sys.argv[2:]]
nar = json.loads((D / "narration.json").read_text())

def trim(p):
    # 문장 앞뒤 무음을 잘라 낸 사본을 만든다
    out = p.with_name(p.stem + ".trim.wav")
    if not out.exists():
        f = "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(p), "-af", f, str(out)], check=True)
    return out


def dur(p):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)], capture_output=True, text=True, check=True).stdout)

timeline, clips, offset = [], [], 0.0
for name, anim_len in specs:
    anim_len = float(anim_len)
    anchors, v_prev, a_prev, end_prev = [], 0.0, 0.0, 0.0
    for k, ln in enumerate(nar.get(name, [])):
        a = ln["at"]
        v = max(v_prev + (a - a_prev), end_prev + GAP if k else a)
        w = trim(wav_dir / f"{name}_{k}.wav")
        d = dur(w)
        anchors.append([a, round(v, 3)])
        clips.append((offset + v, w))
        v_prev, a_prev, end_prev = v, a, v + d
    length = max(v_prev + (anim_len - a_prev), end_prev + TAIL)
    timeline.append({"name": name, "anim": anim_len, "len": round(length, 3), "anchors": anchors})
    offset += length

(D / "timeline.json").write_text(json.dumps(timeline, ensure_ascii=False, indent=1))
inputs, filt = [], []
for i, (t, p) in enumerate(clips):
    inputs += ["-i", str(p)]
    filt.append(f"[{i}]aresample=44100,adelay={int(t * 1000)}:all=1[c{i}]")
mix = "".join(f"[c{i}]" for i in range(len(clips))) + f"amix=inputs={len(clips)}:normalize=0,apad,atrim=0:{offset:.3f},loudnorm=I=-16:TP=-1.5[out]"
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *inputs, "-filter_complex", ";".join(filt) + ";" + mix, "-map", "[out]", "-ar", "44100", "-ac", "2", str(D / "voice.wav")], check=True)
print(f"total {offset:.1f}s, {len(clips)} clips")
for s in timeline: print(s["name"], s["len"], s["anchors"])
