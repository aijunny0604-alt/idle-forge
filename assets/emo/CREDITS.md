# assets/emo — illustrated emoji replacement icons

All icons in this folder were generated locally for this game (no stock or third-party artwork),
then cut out, trimmed, square-padded and exported as 128px `<slug>.webp` + 256px `<slug>@2x.webp`.
The emoji → icon mapping lives in `js/emoji.js` (generator spec: `C:\ai\icons\specs.py`).

## Models and licenses

| Icon set | Model | License | Commercial use |
|---|---|---|---|
| Objects, items, symbols, creatures/animals (model `j` in specs) | [stabilityai/stable-diffusion-xl-base-1.0](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0) (fp16) | CreativeML Open RAIL++-M | Allowed (subject to the license's use-based restrictions) |
| VAE used with SDXL base | [madebyollin/sdxl-vae-fp16-fix](https://huggingface.co/madebyollin/sdxl-vae-fp16-fix) | MIT | Allowed |
| Anime busts: characters, emotions, goblins/troll/witch (model `a` in specs) | [cagliostrolab/animagine-xl-4.0](https://huggingface.co/cagliostrolab/animagine-xl-4.0) | CreativeML Open RAIL++-M | Allowed (subject to the license's use-based restrictions) |
| Background removal (all) | rembg `isnet-general-use` (IS-Net / DIS) and `isnet-anime` (SkyTNT anime-segmentation) | Apache-2.0 | Allowed |
| Derived icons (`star_empty`, `mute`, `speaker_low`) | Composited with Pillow from the icons above | — | — |

Juggernaut XL was **not** used for any shipped icon (its license restricts commercial use).

Under CreativeML Open RAIL++-M the generated outputs belong to the user; the model's use-based
restrictions (Attachment A) apply to how the model is used, not to these images.

## Icon list by model
124 icons in total.

### SDXL base 1.0 (objects/creatures) — 90
`coin_pouch` 💰 · `hammer` 🔨 · `sparkle` ✨ · `shield` 🛡️ · `rune` ✦ · `swords` ⚔️ · `scroll` 📜 · `gem` 💎 · `pickaxe` ⛏️ · `crown` 👑 · `bow` 🏹 · `book` 📖 · `star` ⭐ ★ · `backpack` 🎒 · `ticket` 🎟️ · `basket` 🧺 · `gift` 🎁 · `shop` 🏪 · `fire` 🔥 · `anvil` ⚒️ · `dagger` 🗡️ · `burst` 💥 · `trophy` 🏆 · `speech` 💬 · `bolt` ⚡ · `crate` 📦 · `cart` 🛒 · `wrench` 🔧 · `hourglass` ⏳ ⌛ · `vortex` 🌀 · `wheel` 🎡 · `handshake` 🤝 · `axe` 🪓 · `helmet` 🪖 · `news` 📰 · `lock` 🔒 · `frame` 🖼️ · `tophat` 🎩 · `fang` 🦷 · `drop` 💧 · `moon` 🌙 · `slime` 🟢 · `orb` 🔮 · `horn` 🔊 · `house` 🏠 · `epic` 🟣 · `greenbook` 📗 · `question` ❔ ❓ · `note` 🎵 · `glowstar` 🌟 · `heartstone` 💠 · `tear` 🫧 · `snowflake` ❄️ · `tincan` 🥫 · `magnifier` 🔍 · `hide` 🟫 · `shard` 🌑 · `sewer` 🕳️ · `tree` 🌲 · `fog` 🌫️ · `mountain` 🏔️ · `candle` 🕯️ · `starfall` 🌠 · `herald` 📢 · `sunrise` 🌅 · `bell` 🔔 · `mouse` 🖱️ · `phone` 📱 · `fleur` ⚜️ · `globe` 🌍 · `helm` ⛑️ · `horseshoe` 🐴 · `ring` 💍 · `compass` 🧭 · `letter` 💌 · `chest_open` 📭 · `apron` 👕 · `boots` 🏃 · `warehouse` 🏭 · `tag` 🏷️ · `rat` 🐀 · `dog` 🐕 · `ratboss` 🐭 · `wolf` 🐺 · `boar` 🐗 · `bat` 🦇 · `golem` 🗿 · `wyvern` 🐉 · `shadowhound` 🐕‍🦺 · `dragon` 🐲

### SDXL base 1.0 img2img from hand-drawn shape (UI symbols) — 8
`heart` ♥ ❤️ · `play` ▶ · `anger` 💢 · `check` ✔ ✓ ✅ · `exclaim` ❗ · `cross` ✗ ✕ ✖ · `skip` ⏭️ · `pause` ⏸

### Animagine XL 4.0 (anime busts) — 23
`rine` 👩‍🔧 👩‍🦰 · `rine_hand` 🙋 · `dork` 🧔 · `guard_f` 💂‍♀️ · `guard_m` 💂 · `kael` 🤵 · `monocle` 🧐 · `kid` 🧒 · `oldman` 👴 · `farmer` 👨‍🌾 · `apprentice` 🧑‍🏭 · `peddler` 🧙‍♂️ · `witch` 🧙 · `goblin` 👺 · `goblinboss` 👹 · `troll` 🧌 · `emo_cool` 😎 · `emo_dizzy` 😵 · `emo_smile` 🙂 · `emo_laugh` 😆 · `emo_blush` 😳 · `emo_sad` 😞 · `emo_huff` 😤

### Derived (Pillow composite) — 3
`star_empty` ☆ · `mute` 🔇 · `speaker_low` 🔈
