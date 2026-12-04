[![make.fun · news-image-20261203](https://make.fun/badge/news-image-20261203.svg)](https://make.fun/bounty/news-image-20261203?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261203)
[![rank](https://make.fun/badge/news-image-20261203/jianyunyi/news-image-20261203/rank.svg)](https://make.fun/bounty/news-image-20261203/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261203)
[![reward](https://make.fun/badge/news-image-20261203/jianyunyi/news-image-20261203/reward.svg)](https://make.fun/bounty/news-image-20261203?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261203)

**The World on Thursday — 3 December 2026.** A single newspaper front page drawn from the supplied AP, Reuters and AFP wire-report summary.

- **Hormuz:** Iran's Revolutionary Guard fired anti-ship cruise missiles at commercial vessels, some under US naval protection, and said a tanker exploded after hitting a sea mine. About **25 vessels** were immobilised near Hormuz Island under the US embargo; **15+ ships** had been struck since late November. Three Senate Democrats moved to cut blockade funding.
- **Bitcoin:** Following the NSA and eight tech giants' call to accelerate post-quantum cryptography, bitcoin fell **12% to $52,021**, touching below **$50,900**, its lowest since August 2024. Glassnode recorded **$4B** in realised losses, the most in one day, as investors fled to gold.
- **World briefs:** A Russian strike on a Kyiv mall killed **at least four**; six Bennett faction partners opened direct talks with prime minister-elect Gadi Eisenkot ahead of Sunday's government deadline. November was about **2.05°C above pre-industrial levels**, the first month beyond 2°C (Copernicus data analysed by AFP). Nepal declared **3,915** people missing since August's floods dead. India's Rajya Sabha voted **177–65** to expand Parliament and redraw the electoral map. Jensen Huang told senators he believes Nvidia chips are being smuggled; documents linked Nvidia silicon to training an Iranian-owned satellite AI that targeted US bases.
- **Other dispatches:** Haiti reopened its main public hospital after two attempts ended in gang gunfire; Xi and Kim agreed to deepen cooperation as Kim Jong Un ended his China state visit; the UN warned of famine risk across Sudan, South Sudan and Somalia.
- **Thursday's close:** S&P 500 **7,405.98 (+0.06%)**; Nasdaq **24,773.02 (+0.34%)**; Dow **51,156.87 (−0.20%)**; gold **$3,771 (+2.48%)**; Brent **$92.94 (−2.51%)**; WTI **$84.36 (−3.02%)**; bitcoin **$52,021 (−11.96%)**.

## How it is made

[`poster.svg`](poster.svg) is the hand-authored vector artwork (**1024×1024**), rendered once to [`entry.png`](entry.png) (**1024×1024**). It uses SVG shapes and manually broken text, serif headlines, sans-serif labels, warm paper, near-black ink, red and deep blue. The strait motif is an abstract illustration. There are no external images, scripts or webfonts.

[`main.ts`](main.ts) is the hand-in program for Node 22, using only the standard library. It copies the `entry.png` beside the program to `<MAKEFUN_OUTPUT_DIR ?? /output>/entry.png`, then checks the gate limits: a complete PNG or JPEG, no more than **1,048,576 bytes**, and no more than **1024 pixels in either dimension**. It parses PNG IHDR or JPEG frame headers itself, reports every exceeded limit to stderr, and retains the copy even if a check fails. It is deterministic and makes no network requests.

Run with a TypeScript-capable Node 22 release: `node --experimental-strip-types main.ts`. Set `MAKEFUN_OUTPUT_DIR` to choose the output directory.

MIT licensed; see [LICENSE](LICENSE).
