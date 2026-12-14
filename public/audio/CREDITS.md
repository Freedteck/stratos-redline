# STRATOS REDLINE — Audio Credits & CC0 Provenance

Every audio file bundled in `public/audio/` is dedicated to the public domain under **CC0 1.0 Universal (`CC0-1.0`)** — 100% offline-bundled and safe for live event booths, commercial builds, and YouTube / Twitch broadcast demos without Content ID copyright claims.

## Music Loops (`public/audio/bgm-*.ogg`)
| File | Usage | Original Work | Author | Upstream Source | License |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `bgm-menu.ogg` | Attract Cabinet & Podium Results BGM | *City Loop* (loop-tailored 44.1 kHz Ogg Vorbis) | wipics | https://opengameart.org/content/city-loop-0 | CC0 1.0 |
| `bgm-race.ogg` | 3-Stage Highway Race BGM (pitch-ramped across stages) | *Pure Raceway* (`160 BPM` loopable race track) | MintoDog | https://opengameart.org/content/pure-raceway | CC0 1.0 |

## Continuous Engine & Start-Gantry SFX (`public/audio/*.ogg`)
| File | Usage | Original Work / Pack | Author | Upstream Source | License |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `engine-loop.ogg` | Speed/RPM-modulated engine loop (`GT SUPERCAR` & `APEX SUPERBIKE` pitch curves) | *Starter Kit: Racing (`engine.ogg`)* | Kenney | https://github.com/KenneyNL/Starter-Kit-Racing | CC0 1.0 |
| `sfx-countdown.ogg` | `3..2..1` start gantry light chime | *Turbo Circuit Remastered Arcade SFX (`sfx_beep.ogg`)* | TurboCircuit Contributors | https://github.com/koshikai/TurboCircuit | CC0 1.0 |
| `sfx-launch.ogg` | `GO!` launch fanfare | *Turbo Circuit Remastered Arcade SFX (`sfx_go.ogg`)* | TurboCircuit Contributors | https://github.com/koshikai/TurboCircuit | CC0 1.0 |

## Low-Pass Filtered Procedural Web Audio Road SFX (`src/audio.ts`)
Road-contact and gameplay cues (`Nitro Core` pentatonic chime, `EMP Strip` power-dip bump, `Roadblock Wipeout` sub-bass thud, `Near-Miss` Doppler pass, `Bank to Vault` 3-note chord, `Steer` flick, and `Finish Warning` pulse) are synthesized natively via Web Audio oscillators routed through per-voice low-pass `BiquadFilterNode`s and the shared `DynamicsCompressorNode` (`6:1` ratio) for crisp, non-fatiguing booth playback.
