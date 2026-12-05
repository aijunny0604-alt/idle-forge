# Character voice lines (assets/voice/*.mp3)

**AI-generated voices.** Every file in this folder was synthesized with a text-to-speech AI model.
No human voice actor was recorded and no real person's voice was cloned.
(Steam "AI Generated Content" disclosure: pre-generated audio — character voice lines are AI-synthesized.)

## Tool and licenses
| Part | Source | License |
|---|---|---|
| TTS code | MeloTTS, MyShell.ai — https://github.com/myshell-ai/MeloTTS | MIT |
| Korean model weights | `myshell-ai/MeloTTS-Korean` (Hugging Face) | MIT |
| Korean BERT (text features at synthesis time, not shipped) | `kykim/bert-kor-base` (LMkor, https://github.com/kiyoungkim1/LMkor) | Apache-2.0 |
| Korean G2P / morph analysis (synthesis time, not shipped) | g2pkk, python-mecab-ko (mecab-ko-dic) | Apache-2.0 / BSD |

Generated locally on CPU (2026-12-05) with the single `KR` speaker. Per-character variety comes from
post-processing with ffmpeg (pitch shift in semitones via asetrate/atempo, speed, silence trim, loudness
normalization to -16 LUFS), encoded as 64 kbps mono MP3.

## Lines (all original text)
| File | Character | Line | Pitch (st) | Speed |
|---|---|---|---|---|
| rine.mp3 | 리네 | 화로에 불 지펴요! 리네, 갑니다! | +1 | 1.1 |
| dork.mp3 | 도르크 | 허허, 쓸 만한 고물이로구나. | -7 | 0.85 |
| sera.mp3 | 세라 | 경비대장 세라. 실력을 보여 줘. | -1 | 1.0 |
| kael.mp3 | 카엘 | 흥. 왕립 공방의 카엘이다. | -5 | 0.95 |
| oswin.mp3 | 오스윈 | 길드는, 숫자를 보지요. | -6 | 0.9 |
| bram.mp3 | 브람 | 하하! 솜씨 좀 볼까? | -8 | 1.0 |
| mia.mp3 | 미아 | 이음새부터, 볼게요. | +0.5 | 0.95 |
| luka.mp3 | 루카 | 전설의 모험가, 루카님이시다! | -3 | 1.15 |
| dan.mp3 | 단 | 저, 저기! 잘 부탁드려요! | -2 | 1.1 |
| gwen.mp3 | 그웬 | 값은 깎는 맛이지, 안 그래? | +1.5 | 1.1 |
| hilda.mp3 | 힐다 | 기사 힐다. 정직하게 갑시다. | -1.5 | 0.92 |
| teo.mp3 | 테오 | 저 첫 수련 나가요! 테오예요! | +3 | 1.15 |
| dora.mp3 | 도라 | 국경은, 제가 지킵니다. | -1 | 0.95 |
| barg.mp3 | 바르그 | 한 번쯤은, 이기게 해 주고 싶소. | -7 | 0.88 |
| serin.mp3 | 세린 | 은빛 기사단의 명예를 걸고! | +0.5 | 1.0 |
| elba.mp3 | 엘바 | 왕자님을, 부탁드립니다. | -4 | 0.95 |
| kas.mp3 | 카스 | 이번엔, 부러지지 않아. | -6 | 0.95 |
| orin.mp3 | 오린 | 대륙이 기억할 왕관을. | -3 | 0.92 |

(Speed = MeloTTS speed; all files were then sped up a further 1.2x in post.)
Regenerate: venv at `C:\ai\melotts` — `work/gen.py` (TTS) then `work/enc.sh` (ffmpeg).
