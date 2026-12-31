# Wanaka Game Play Page Redesign Comparison

Side-by-side interactive replica and Figma redesign comparison for Wanaka's web game play page (`Pixel Bloom` / `gam_0hwGZPYPmc1Ld93`).

## Usage

- Press **`P`** to seamlessly toggle between:
  - **Optimized Design** (`?mode=redesign`, default) — redesigned 400px unified sidebar & full-height 16px-rounded game stage per Figma `53160:53661`
  - **Current Live Page** (`?mode=current`) — faithful replica of `https://wanaka.games/g/gam_0hwGZPYPmc1Ld93`
- Both modes share the same persistent live game `<iframe>` with full `WANAKA_BRIDGE_HELLO` / `WANAKA_BRIDGE_ACK` handshake support (no reload when toggling).

## Local Preview

```bash
./start.sh
# Opens at http://localhost:4330/g/gam_0hwGZPYPmc1Ld93
```
