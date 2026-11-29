[![make.fun](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/c/best-two-player-fighting-game-20261129-1200)
[![Rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/yuklcool/best-two-player-fighting-game/rank.svg)](https://make.fun/c/best-two-player-fighting-game-20261129-1200)
[![Reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/yuklcool/best-two-player-fighting-game/reward.svg)](https://make.fun/c/best-two-player-fighting-game-20261129-1200)

# VOLT & BASALT

An original two-player tactical 2D arena fighting game built with pure Canvas 2D, modular ES modules, and synthesized WebAudio sound effects — zero external assets, zero build step, 60 FPS offline play.

## Fighters

- **VOLTA (P1 — Storm Striker)**: High-mobility electric striker with quick jabs, long lightning sweeps, dash afterimages, and the **Storm Surge** piercing bolt special.
- **BASALT (P2 — Tectonic Titan)**: Heavy armored monolith brawler with crushing reach, high-impact magma slams, sturdy guard frames, and the **Fault Breaker** seismic wave special.

## Controls

| Action | Player 1 (VOLTA) | Player 2 (BASALT) |
| --- | --- | --- |
| Move / Dash (Double-Tap) | `A` / `D` | `←` / `→` |
| Jump | `W` | `↑` |
| Crouch / Guard | `S` (or Hold Back) | `↓` (or Hold Back) |
| Light Strike | `F` | `K` |
| Heavy Strike | `G` | `L` |
| Surge Special (50% Meter) | `H` (or `F+G`) | `;` (or `K+L`) |

## Play Locally

```bash
node serve.ts
# Open http://localhost:8080 in Chrome
```

Run the automated battle verification in a browser:
`http://localhost:8080/?autotest=1`

## Build Submission Dossier

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
