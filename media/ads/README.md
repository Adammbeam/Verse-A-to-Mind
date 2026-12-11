# Verse Ad Campaign (`media/ads/`)

End-to-end v2 ad campaign for **Verse** (`https://a-to-mind.com`), re-recorded after landing all 14 site-polish fixes (PRs `#430`, `#431`, `#432`) and verified live across Ask, Store 3D + Stripe Checkout, Arcade, and `$25` One-Time Fix.

Every finished file passes:
- `30 fps` H.264 (`yuv420p`) + AAC `192k` (`48 kHz`), zero watermarks, `$0` spend
- `freezedetect`: **0 freezes > 1.5s** (`freezes=[]`)
- `volumedetect`: calibrated peaks around **`-1.5 dB`** (`-1.10 dB` to `-2.40 dB`, zero `0.0 dB` clipping)
- Hook in the first `1.0s`, captions >= `1.6s` in dedicated dark safe bars outside UI, animated `2.5s` end card with one clear verb + URL

## Finished Ads (v2)

| File | Format | Dimensions | Duration | Peak Volume | Features Shown (100% Real UI) |
|---|---|---|---:|---:|---|
| `ad1-ask-verse-vertical.mp4` | 9:16 Vertical | `1080×1920` | `11.27s` | `-1.10 dB` | Phone & Desktop Ask Verse live answer (`Try it free at a-to-mind.com`) |
| `ad1-ask-verse-wide.mp4` | 16:9 Wide | `1920×1080` | `11.27s` | `-1.10 dB` | Desktop & Phone Ask Verse live answer (`Try it free at a-to-mind.com`) |
| `ad2-store-3d-vertical.mp4` | 9:16 Vertical | `1080×1920` | `11.27s` | `-2.40 dB` | 32-piece 3D Chess spin, custom SVG store art, clean cart & Stripe pay page (`Shop a-to-mind.com/store`) |
| `ad2-store-3d-wide.mp4` | 16:9 Wide | `1920×1080` | `11.27s` | `-2.40 dB` | 32-piece 3D Chess spin, custom SVG store art, clean cart & Stripe pay page (`Shop a-to-mind.com/store`) |
| `ad3-arcade-vertical.mp4` | 9:16 Vertical | `1080×1920` | `11.27s` | `-1.40 dB` | Phone 8-row & Desktop widescreen `Verse Breaker` gameplay + clean HUD (`Play free at a-to-mind.com/arcade`) |
| `ad3-arcade-wide.mp4` | 16:9 Wide | `1920×1080` | `11.27s` | `-1.40 dB` | Desktop widescreen & Phone `Verse Breaker` gameplay + clean HUD (`Play free at a-to-mind.com/arcade`) |
| `ad4-verse-overview-vertical.mp4` | 9:16 Vertical | `1080×1920` | `13.10s` | `-1.70 dB` | `$25` One-Time Fix broken automation hero, masked Ask paste & proof (`Fix it at a-to-mind.com/fix/one-time`) |
| `ad4-verse-overview-wide.mp4` | 16:9 Wide | `1920×1080` | `13.10s` | `-1.70 dB` | `$25` One-Time Fix broken automation hero, masked Ask paste & proof (`Fix it at a-to-mind.com/fix/one-time`) |

## Raw Clips (`media/ads/raw/`)

- **Live Desktop (`1920×1080`, 30 fps):** `raw-desktop-ask.mp4`, `raw-desktop-store-3d.mp4`, `raw-desktop-arcade.mp4`, `raw-desktop-fix.mp4`, `raw-desktop-stripe.mp4`
- **Live Phone (`1080×1920`, 30 fps):** `raw-phone-ask.mp4`, `raw-phone-store-3d.mp4`, `raw-phone-arcade.mp4`, `raw-phone-fix.mp4`, `raw-phone-stripe.mp4`
- **Watermark-free AI Framing Clips (`30 fps`, no audio):**
  - `ai-flow-orb-9x16.mp4` — Google Flow (`Veo 3.1 - Lite`)
  - `ai-flow-prism-16x9.mp4` — Google Flow (`Veo 3.1 - Lite`)
  - `ai-flow-aurora-9x16.mp4` — Google Flow (`Veo 3.1 - Lite`)
  - `ai-ltx2-orb-vertical.mp4` — Hugging Face (`alexnasa/ltx-2-TURBO`)

## Repeatable Capture & Edit Pipeline

1. **Real Browser Capture (`playwright-core` + Chrome + ANGLE WebGL):**
   - Desktop recorded at `1280×720` (`lanczos` to `1920×1080`), Phone recorded at `432×768` (`deviceScaleFactor: 1`, `lanczos` to `1080×1920`). Matching Playwright `viewport` to `recordVideo.size` prevents grey margins.
   - Capture live Stripe Payment Link (`buy.stripe.com`) after waiting for `$5.00` text so no loading skeleton appears in the cut.
2. **Audio Mastering (`ffmpeg`):**
   - Mux directly from uncompressed 48 kHz WAV stems into single-pass AAC (`-c:v copy -c:a aac -b:a 192k -ar 48000`) to avoid multi-pass AAC MDCT overshoot and hold peaks near `-1.5 dB`.
3. **Automated QA Verification:**
   - Run `ffprobe` (confirm `30/1` fps, dimensions, audio stream), `ffmpeg -vf freezedetect=n=0.002:d=1.5` (confirm `0` freezes), and `ffmpeg -af volumedetect` (confirm peaks `-1.1..-2.4 dB`), plus contact-sheet frame inspection.
