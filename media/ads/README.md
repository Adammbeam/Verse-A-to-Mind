# Verse Ad Campaign (`media/ads/`)

First end-to-end ad campaign for **Verse** (`https://a-to-mind.com`), combining real 30 fps live browser captures with 100% watermark-free AI framing shots and original 128 BPM beat-synced electronic tracks.

## Finished Ads

| File | Format | Dimensions | Duration | Music | Features Shown (100% Real UI) |
|---|---|---|---:|---|---|
| `ad1-ask-verse-vertical.mp4` | 9:16 Vertical | `1080×1920` | `11.25s` (6 bars @ 128 BPM) | Synthesized 128 BPM CC0 | Google Flow Veo orb hook -> Phone & Desktop Ask Verse live answer -> Veo aurora end card (`a-to-mind.com`) |
| `ad2-store-3d-vertical.mp4` | 9:16 Vertical | `1080×1920` | `11.25s` (6 bars @ 128 BPM) | Synthesized 128 BPM CC0 | HuggingFace LTX-2 orb hook -> Phone `/store/` live WebGL 3D Chess spin + Cart drawer -> Desktop `/store/` grid -> End card (`a-to-mind.com/store`) |
| `ad3-arcade-vertical.mp4` | 9:16 Vertical | `1080×1920` | `11.25s` (6 bars @ 128 BPM) | Synthesized 128 BPM CC0 | Google Flow Veo prism warp hook -> Phone & Desktop `Verse Breaker` gameplay -> End card (`a-to-mind.com`) |
| `ad4-verse-overview-wide.mp4` | 16:9 Wide | `1920×1080` | `13.125s` (7 bars @ 128 BPM) | Synthesized 128 BPM CC0 | Google Flow Veo prism hook -> Desktop Ask Verse -> Store 3D spin -> Verse Breaker -> Wide end card (`a-to-mind.com`) |

## Raw Clips (`media/ads/raw/`)

- **Live Desktop (`1920×1080`, 30 fps):** `raw-desktop-ask.mp4`, `raw-desktop-store-3d.mp4`, `raw-desktop-arcade.mp4`
- **Live Phone (`1080×1920`, 30 fps):** `raw-phone-ask.mp4`, `raw-phone-store-3d.mp4`, `raw-phone-arcade.mp4`
- **Watermark-free AI Framing Clips (`30 fps`, no audio):**
  - `ai-flow-orb-9x16.mp4` — Google Flow (`Veo 3.1 - Lite`)
  - `ai-flow-prism-16x9.mp4` — Google Flow (`Veo 3.1 - Lite`)
  - `ai-flow-aurora-9x16.mp4` — Google Flow (`Veo 3.1 - Lite`)
  - `ai-ltx2-orb-vertical.mp4` — Hugging Face (`alexnasa/ltx-2-TURBO`)

## AI Video Tool Benchmark (Dec 2026)

| Tool / Space | Free-Tier Access | Watermark Policy | Quality & Repeatable Notes |
|---|---|---|---|
| **Google Flow (`flow.google.com`) — Best Overall** | Google account login; monthly free credit pool (`10 credits` per `Veo 3.1 - Lite` 8s generation) | **No visible watermark** ("Visible watermarking" setting OFF) | Best visual fidelity, coherent plasma/prism physics, native `9:16` and `16:9` at `720p`. **Prompt tip:** never include the phrase `"no text"` or `"text"`—AI models sometimes render literal garbled text when `"text"` appears in prompts; describe pure visual geometry instead. |
| **Hugging Face `alexnasa/ltx-2-TURBO`** | Open without login up to shared ZeroGPU IP quota | **100% watermark-free** | Fast (~25–35s for `3s`), supports `9:16` / `16:9` / `1:1`. Same prompt rule: avoid the word `"text"` (use `"pure abstract motion"`). Shared ZeroGPU IP quota runs out quickly without an HF token. |
| **Hugging Face `Lightricks/ltx-video-distilled` & Wan Spaces** | Shared ZeroGPU IP quota (or private paid GPU on `fffiloni/Wan2.1`) | **100% watermark-free** | Good open-weights fallback with an authenticated HF token; `multimodalart/wan2-1-fast` is Image-to-Video only. |
| **Runway** (`runwayml.com`) | 125 one-time credits (login required) | **Watermarked** on free tier | Clean export requires paid plan (`$12–$15/mo`). Skipped. |
| **Luma Dream Machine** (`lumalabs.ai`) | Login required; public pricing starts at paid Plus `$30/mo` | Watermarked on legacy/trial tiers | Skipped. |
| **Hailuo AI / Kling AI** | Login required for trial credits | Free-tier exports stamped with platform watermark | Skipped. |

## Repeatable Capture & Edit Pipeline

1. **Best AI Prompts & Settings (Zero Watermark):**
   - **Google Flow (`Veo 3.1 - Lite`, `8s`, `720p`, `9:16` or `16:9`):**
     - Hook orb (`9:16`): `"Minimalist pitch-black obsidian cosmos, a glowing electric violet and neon cyan translucent glass energy orb igniting and pulsing outward over a dark reflective horizon, smooth cinematic push-in camera movement, ultra-clean commercial lighting"`
     - Prism tunnel (`16:9`): `"Sleek futuristic dark obsidian glass prism corridor sweeping forward rapidly with luminous electric violet and cyan light beams and optical reflections, smooth hyperlapse glide"`
     - Reveal horizon (`9:16`): `"Pitch-black obsidian cosmos, a razor-thin glowing electric violet to cyan aurora light arc rising gently along the lower horizon leaving clean pitch-black center space, slow cinematic camera drift"`
   - **Hugging Face (`alexnasa/ltx-2-TURBO`, `3s`, `9:16`, `No LoRA`):**
     - Hook orb: `"Minimalist dark obsidian cosmos, a glowing electric violet and cyan glass energy orb igniting and pulsing outward over a dark reflective horizon, smooth cinematic camera push-in, 4k studio lighting, pure abstract motion"`
2. **Real Browser Capture (`playwright-core` + Chrome + ANGLE WebGL):**
   - Desktop recorded at `1280×720` (scaled cleanly with `lanczos` to `1920×1080`); Phone recorded at `540×960` (scaled `2× lanczos` to `1080×1920`). Match Playwright `viewport` to `recordVideo.size` before scaling in `ffmpeg` so Playwright does not pad frames with `#808080` grey margins.
   - Use `--use-gl=angle --use-angle=d3d11 --enable-webgl --ignore-gpu-blocklist` so `/store/` Three.js 3D previews render sharply in headless Chrome.
3. **128 BPM Cut & Mastering (`ffmpeg`):**
   - `1 beat = 0.46875s`, `1 bar = 1.875s`. Every cut and two-beat caption swap lands on an exact beat/bar boundary (`0.00s`, `1.875s`, `3.75s`, `5.625s`, `9.375s`, `11.25s`).
   - Encode finished deliverables with `libx264 -preset slow -crf 22 -pix_fmt yuv420p -r 30 -c:a aac -b:a 160k -movflags +faststart`.
