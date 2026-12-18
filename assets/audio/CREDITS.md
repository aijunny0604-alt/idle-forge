# Audio credits — 망치 하나로 / Hammer & Hearth

All files in this folder are either generated locally with an open-licensed model (outputs free for commercial use) or taken from CC0 (public domain) sources. No attribution is legally required for CC0, but sources are listed for traceability.

## BGM (generated locally with ACE-Step 1.5)

- Model: ACE-Step 1.5 (https://github.com/ace-step/ACE-Step-1.5), code MIT; weights https://huggingface.co/ACE-Step/Ace-Step1.5 (MIT; model card: generated music may be used commercially) and https://huggingface.co/ACE-Step/acestep-v15-xl-turbo (MIT). Per-track model is in the table: `acestep-v15-xl-turbo` (4B DiT, 8 steps, run DiT-only because the 1.7B LM planner could not be loaded next to it in RAM) or `acestep-v15-turbo` (2B DiT) + `acestep-5Hz-lm-1.7B` planner. VAE + Qwen3-Embedding-0.6B text encoder from the main repo. Instrumental mode (lyrics `[Instrumental]`).
- Post-processing: loop point chosen by beat-aligned chroma/mel similarity, 2 s equal-power crossfade of the tail into the head, constant-gain loudness normalization to -16 LUFS (measured over two loop passes), peak soft-limit at -1 dBFS, 44.1 kHz stereo Ogg Vorbis q5.

| File | Length | Model | Prompt (caption) | Seed |
|---|---|---|---|---|
| bgm_shop.ogg | 100.01 s | acestep-v15-xl-turbo | instrumental, cozy medieval fantasy town theme, JRPG anime game soundtrack, Atelier series style, warm acoustic guitar and lute arpeggios, cheerful fiddle melody, tin whistle, light hand percussion, frame drum, pizzicato strings, hopeful, heartwarming, bright, crafting workshop atmosphere, no vocals | 760744098 |
| bgm_alley.ogg | 104.61 s | acestep-v15-xl-turbo | instrumental, gentle melancholic but hopeful piano solo with harp, soft warm string pad, anime game soundtrack, quiet lonely back alley, tender, emotional, slow, intimate, hope rising, no vocals | 4191726556 |
| bgm_battle.ogg | 102.4 s | acestep-v15-xl-turbo | instrumental, epic orchestral fantasy battle theme, JRPG anime game soundtrack, fast driving strings ostinato, powerful brass melody, french horns, taiko and snare drums, timpani, cymbals, heroic, energetic, adventurous, march, no vocals | 3709828011 |
| bgm_mine.ogg | 90.0 s | acestep-v15-turbo + lm-1.7B | instrumental, playful rhythmic dwarf mine theme, fantasy game soundtrack, marimba and xylophone, pizzicato strings, bassoon and tuba bass line, low tom drums, anvil percussion hits, quirky, bouncy, mischievous, underground cave adventure, no vocals | 1104033521 |
| bgm_market.ogg | 127.99 s | acestep-v15-xl-turbo | instrumental, lively festive medieval town market, fantasy anime game soundtrack, accordion melody, flute and tin whistle, fiddle, tambourine, acoustic guitar strumming, hand claps, celebratory folk dance, bustling, joyful, no vocals | 3776014899 |
| bgm_story.ogg | 130.61 s | acestep-v15-xl-turbo | instrumental, emotional anime story scene soundtrack, soft piano melody, warm legato string ensemble, cello, gentle and heartfelt, nostalgic, tender, cinematic, reflective, no vocals | 1215124248 |
| bgm_town.ogg | 124.44 s | acestep-v15-turbo + lm-1.7B | instrumental, lively medieval fantasy village plaza theme, anime JRPG game soundtrack, bustling market square, bright accordion and mandolin melody, acoustic guitar strumming, recorder flute, tambourine and light hand drums, pizzicato strings, warm, cheerful, friendly townsfolk, festive but relaxed, seamless loop, no vocals | 2880918637 |
| bgm_field.ogg | 120.0 s | acestep-v15-turbo + lm-1.7B | instrumental, adventurous open field exploration theme, anime JRPG game soundtrack, sweeping orchestral strings, heroic french horn melody, flute countermelody, driving light percussion, hopeful sunny meadow, sense of journey and freedom, energetic but not battle, seamless loop, no vocals | 2624866958 |

### Rotation tracks (added 2026-12-18)

Five of the runner-up candidates below were promoted so each home scene rotates 2–3 tracks (js/audio.js `ROTATE`). Same models, same license (MIT, generated music usable commercially), same loop + -16 LUFS processing; the .m4a copies are AAC 112 kbps re-encodes of the .ogg made with ffmpeg.

| File in `bgm/` | Source candidate | Length |
|---|---|---|
| shop_2.ogg / .m4a | bgm_shop__xl-turbo_r0_0.ogg | 115.0 s |
| shop_3.ogg / .m4a | bgm_shop__turbo_r0_1.ogg | 131.0 s |
| alley_2.ogg / .m4a | bgm_alley__xl-turbo_r0_0.ogg | 92.1 s |
| alley_3.ogg / .m4a | bgm_alley__turbo_r1_1.ogg | 130.9 s |
| town_2.ogg / .m4a | bgm_market__turbo_r1_1.ogg (festive market prompt, used as a second plaza track) | 106.0 s |

Runner-up candidates (30 files, same models/license, same loop+loudness processing) are in `candidates/`, named `bgm_<track>__<model>_<run>.ogg`: bgm_alley__turbo_r0_0.ogg, bgm_alley__turbo_r0_1.ogg, bgm_alley__turbo_r1_0.ogg, bgm_alley__turbo_r1_1.ogg, bgm_alley__xl-turbo_r0_0.ogg, bgm_battle__turbo_r0_0.ogg, bgm_battle__turbo_r0_1.ogg, bgm_battle__turbo_r1_0.ogg, bgm_battle__turbo_r1_1.ogg, bgm_battle__xl-turbo_r0_0.ogg, bgm_market__turbo_r0_0.ogg, bgm_market__turbo_r0_1.ogg, bgm_market__turbo_r1_0.ogg, bgm_market__turbo_r1_1.ogg, bgm_market__xl-turbo_r0_0.ogg, bgm_mine__turbo_r0_1.ogg, bgm_mine__turbo_r1_0.ogg, bgm_mine__turbo_r1_1.ogg, bgm_mine__xl-turbo_r0_0.ogg, bgm_mine__xl-turbo_r0_1.ogg, bgm_shop__turbo_r0_0.ogg, bgm_shop__turbo_r0_1.ogg, bgm_shop__turbo_r1_0.ogg, bgm_shop__turbo_r1_1.ogg, bgm_shop__xl-turbo_r0_0.ogg, bgm_story__turbo_r0_0.ogg, bgm_story__turbo_r0_1.ogg, bgm_story__turbo_r1_0.ogg, bgm_story__turbo_r1_1.ogg, bgm_story__xl-turbo_r0_0.ogg

## SFX

| File | Source | Author | URL | License | Edit |
|---|---|---|---|---|---|
| sfx/clank_1.ogg | Freesound: "Anvil - Lokomo 125 kg - Hammer on 6mm steel 1 time short" | ldezem | https://freesound.org/people/ldezem/sounds/386130/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/clank_2.ogg | Freesound: "Clanks.wav" | markgia | https://freesound.org/people/markgia/sounds/176226/ | CC0 1.0 | cut 0.0–0.58 s; HP 60 Hz; trim, fade, peak normalize, mono |
| sfx/clank_3.ogg | Freesound: "Clanks.wav" | markgia | https://freesound.org/people/markgia/sounds/176226/ | CC0 1.0 | cut 0.58–1.18 s; HP 60 Hz; trim, fade, peak normalize, mono |
| sfx/clank_4.ogg | Freesound: "Metal hit_1(sword, hammer, blacksmith).wav" | o_ciz | https://freesound.org/people/o_ciz/sounds/475416/ | CC0 1.0 | cut 0.6–1.9 s; HP 90 Hz; trim, fade, peak normalize, mono |
| sfx/clank_6.ogg | Freesound: "Clanks.wav" | markgia | https://freesound.org/people/markgia/sounds/176226/ | CC0 1.0 | cut 1.18–1.78 s; HP 60 Hz; trim, fade, peak normalize, mono |
| sfx/clank_5.ogg | Freesound: "Metal Plate Hit 5" | loganzsound | https://freesound.org/people/loganzsound/sounds/784156/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/perfect_1.ogg | Freesound: "Sparkle Burst" | Qvantor | https://freesound.org/people/Qvantor/sounds/880771/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/perfect_2.ogg | Freesound: "Gem Sparkle" | Qvantor | https://freesound.org/people/Qvantor/sounds/878614/ | CC0 1.0 | cut 0–1.8 s; trim, fade, peak normalize, mono |
| sfx/perfect_3.ogg | Freesound: "Shine Chime" | Qvantor | https://freesound.org/people/Qvantor/sounds/879797/ | CC0 1.0 | cut 0–1.8 s; trim, fade, peak normalize, mono |
| sfx/good_1.ogg | Freesound: "Glockenspiel_31_b3_04" | cabled_mess | https://freesound.org/people/cabled_mess/sounds/348906/ | CC0 1.0 | cut 0–0.9 s; HP 150 Hz; trim, fade, peak normalize, mono |
| sfx/good_2.ogg | Freesound: "Kalimba C3" | dvdfu | https://freesound.org/people/dvdfu/sounds/536549/ | CC0 1.0 | HP 120 Hz; trim, fade, peak normalize, mono |
| sfx/good_3.ogg | Freesound: "E5 soft - kalimba" | hollandm | https://freesound.org/people/hollandm/sounds/691797/ | CC0 1.0 | cut 0–1.2 s; HP 150 Hz; trim, fade, peak normalize, mono |
| sfx/miss_1.ogg | Freesound: "DullThud.wav" | TriqyStudio | https://freesound.org/people/TriqyStudio/sounds/653370/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/miss_2.ogg | Freesound: "Low Thud" | Qvantor | https://freesound.org/people/Qvantor/sounds/879272/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/miss_3.ogg | Kenney impact-sounds pack: impactSoft_heavy_000.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/miss_4.ogg | Kenney impact-sounds pack: impactPunch_medium_000.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/hiss_1.ogg | Freesound: "Steam/hiss" | wubitog | https://freesound.org/people/wubitog/sounds/234782/ | CC0 1.0 | trim, fade, loudness normalize, mono |
| sfx/hiss_2.ogg | Freesound: "Steam.wav" | SukritSen | https://freesound.org/people/SukritSen/sounds/398077/ | CC0 1.0 | cut 0.3–3.6 s; trim, fade, loudness normalize, mono |
| sfx/hiss_3.ogg | Freesound: "R19-39-Steam Hiss.wav" | craigsmith | https://freesound.org/people/craigsmith/sounds/479296/ | CC0 1.0 | cut 0–1.6 s; trim, fade, loudness normalize, mono |
| sfx/whoosh_1.ogg | Freesound: "Fast whoosh, bamboo swoosh through air, version 1" | zapsplat.com | https://freesound.org/people/zapsplat.com/sounds/719636/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/whoosh_2.ogg | Freesound: "Fast whoosh, bamboo swoosh through air, version 2" | zapsplat.com | https://freesound.org/people/zapsplat.com/sounds/719637/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/whoosh_3.ogg | Freesound: "Whoosh 03" | velcronator | https://freesound.org/people/velcronator/sounds/733890/ | CC0 1.0 | cut 0–0.7 s; trim, fade, peak normalize, mono |
| sfx/whoosh_4.ogg | Freesound: "Whoosh Fast Pass-By" | Qvantor | https://freesound.org/people/Qvantor/sounds/877978/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/fire_1.ogg | Freesound: "fire loop" | Tegeirian | https://freesound.org/people/Tegeirian/sounds/729313/ | CC0 1.0 | cut 1.0–3.8 s; trim, fade, loudness normalize, mono |
| sfx/fire_2.ogg | Freesound: "fire loop" | Tegeirian | https://freesound.org/people/Tegeirian/sounds/729313/ | CC0 1.0 | cut 6.0–8.5 s; trim, fade, loudness normalize, mono |
| sfx/fire_loop.ogg | Freesound: "fire loop" | Tegeirian | https://freesound.org/people/Tegeirian/sounds/729313/ | CC0 1.0 | cut 0.5–13.5 s; seamless loop (crossfade); trim, fade, loudness normalize, mono |
| sfx/coin_1.ogg | Kenney rpg-audio pack: handleCoins.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/rpg-audio | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/coin_2.ogg | Freesound: "Heavy Money Bag - 5.wav" | SpaceJoe | https://freesound.org/people/SpaceJoe/sounds/485776/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/coin_3.ogg | Freesound: "Coin_Drop_With_Coins" | Mediasaur | https://freesound.org/people/Mediasaur/sounds/788073/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/coin_4.ogg | Freesound: "Drop Coin.wav" | abstraktgeneriert | https://freesound.org/people/abstraktgeneriert/sounds/233410/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/coin_pile_1.ogg | Freesound: "Coin Dropped Flat on Wooden Desk (Relatively Short Sound).mp3" | dominictreis | https://freesound.org/people/dominictreis/sounds/334938/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/coin_pile_2.ogg | Freesound: "Coins.wav" | eZZin | https://freesound.org/people/eZZin/sounds/613312/ | CC0 1.0 | cut 0–2.6 s; trim, fade, loudness normalize, mono |
| sfx/coin_pile_3.ogg | Freesound: "Coin dropped on table 5" | HoseNoseSounds | https://freesound.org/people/HoseNoseSounds/sounds/510735/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/pop_1.ogg | Freesound: "Bubble Pop" | YehawSnail | https://freesound.org/people/YehawSnail/sounds/683587/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/pop_2.ogg | Freesound: "UI Bubble Pop" | Qvantor | https://freesound.org/people/Qvantor/sounds/878245/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/pop_3.ogg | Kenney interface-sounds pack: pluck_002.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/interface-sounds | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/click_1.ogg | Freesound: "UI Click Wooden" | Qvantor | https://freesound.org/people/Qvantor/sounds/878238/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/click_2.ogg | Freesound: "Videogame Menu BUTTON CLICK" | Christopherderp | https://freesound.org/people/Christopherderp/sounds/342200/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/click_3.ogg | Kenney ui-audio pack: click3.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/ui-audio | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/click_4.ogg | Kenney rpg-audio pack: bookFlip1.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/rpg-audio | CC0 1.0 | cut 0.5–0.77 s; trim, fade, peak normalize, mono |
| sfx/bell_1.ogg | Freesound: "broken-door-bell.flac" | ondrosik | https://freesound.org/people/ondrosik/sounds/332858/ | CC0 1.0 | cut 0.0–1.15 s; trim, fade, peak normalize, mono |
| sfx/bell_2.ogg | Freesound: "Shop Door Chime" | Qvantor | https://freesound.org/people/Qvantor/sounds/879804/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/bell_3.ogg | Freesound: "Ryuuzan_shop_door_bell00.wav" | ryuuzan | https://freesound.org/people/ryuuzan/sounds/192761/ | CC0 1.0 | trim, fade, peak normalize, mono |
| sfx/reveal_1.ogg | Freesound: "Whoosh Magic Sparkle" | Qvantor | https://freesound.org/people/Qvantor/sounds/877981/ | CC0 1.0 | cut 0–3.2 s; trim, fade, normalize, stereo |
| sfx/reveal_2.ogg | Freesound: "Level Up Bells" | Qvantor | https://freesound.org/people/Qvantor/sounds/878595/ | CC0 1.0 | trim, fade, normalize, stereo |
| sfx/reveal_3.ogg | ACE-Step 1.5 generation: 'instrumental, magical item reveal, rising harp glissando, celesta and glockenspiel sparkle...' | generated locally (ACE-Step 1.5 turbo + 5Hz LM 1.7B) | https://huggingface.co/ACE-Step/Ace-Step1.5 | MIT model; output free for commercial use | cut 0–3.2 s; trim, fade, normalize, stereo |
| sfx/fanfare_1.ogg | Freesound: "Success Fanfare Trumpets.mp3" | FunWithSound | https://freesound.org/people/FunWithSound/sounds/456966/ | CC0 1.0 | trim, fade, normalize, stereo |
| sfx/fanfare_2.ogg | Freesound: "Victory Fanfare" | Qvantor | https://freesound.org/people/Qvantor/sounds/878608/ | CC0 1.0 | trim, fade, normalize, stereo |
| sfx/fanfare_3.ogg | Freesound: "Ta-Da Fanfare" | Qvantor | https://freesound.org/people/Qvantor/sounds/878609/ | CC0 1.0 | trim, fade, normalize, stereo |
| sfx/sad_1.ogg | Freesound: "You failed (game jingle)" | Rolly-SFX | https://freesound.org/people/Rolly-SFX/sounds/626260/ | CC0 1.0 | trim, fade, normalize, stereo |
| sfx/sad_2.ogg | Freesound: "horn_fail_wahwah_1.wav" | TaranP | https://freesound.org/people/TaranP/sounds/362206/ | CC0 1.0 | trim, fade, normalize, stereo |
| sfx/sad_3.ogg | Freesound: "Dramatic Piano Sting" | Qvantor | https://freesound.org/people/Qvantor/sounds/879280/ | CC0 1.0 | cut 0–4.5 s; trim, fade, normalize, stereo |
| sfx/fanfare_4.ogg | ACE-Step 1.5 generation: 'instrumental, short orchestral victory fanfare jingle, level up, triumphant brass trumpets...' | generated locally (ACE-Step 1.5 turbo + 5Hz LM 1.7B) | https://huggingface.co/ACE-Step/Ace-Step1.5 | MIT model; output free for commercial use | cut 0–4.6 s; trim, fade, normalize, stereo |

Notes:
- `fire_loop.ogg` is a seamless ambience loop for the forge (the other fire_* are one-shots).
- `coin_pile_*` are the bigger coin-pile variants of `coin`.

## Combat SFX (added 2026-12-09)

Processing: mono 44.1 kHz, DC removed, silence trimmed (-40 dB onset / -50 dB tail), 2 ms fade-in + squared fade-out (long sounds capped: boom 1.6 s, explode/breath 1.3 s), gain = min(peak -1 dBFS, max momentary loudness -16 LUFS), Ogg Vorbis q4 + AAC 96k.

| File | Source | Author | URL | License | Edit |
|---|---|---|---|---|---|
| sfx/swing_1.ogg | OpenGameArt "80 CC0 RPG SFX": blade_01.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.26 s) |
| sfx/swing_2.ogg | OpenGameArt "80 CC0 RPG SFX": blade_02.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.305 s) |
| sfx/swing_3.ogg | OpenGameArt "80 CC0 RPG SFX": blade_03.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.299 s) |
| sfx/slash_1.ogg | Kenney rpg-audio pack: knifeSlice.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/rpg-audio | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.403 s) |
| sfx/slash_2.ogg | Kenney rpg-audio pack: knifeSlice2.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/rpg-audio | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.473 s) |
| sfx/hitflesh_1.ogg | Kenney impact-sounds pack: impactPunch_heavy_000.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.524 s) |
| sfx/hitflesh_2.ogg | Kenney impact-sounds pack: impactPunch_heavy_001.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.444 s) |
| sfx/hitflesh_3.ogg | Kenney impact-sounds pack: impactPunch_heavy_002.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.399 s) |
| sfx/hitflesh_4.ogg | Kenney impact-sounds pack: impactPunch_heavy_003.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.396 s) |
| sfx/hitheavy_1.ogg | Kenney impact-sounds pack: impactSoft_heavy_000.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.527 s) |
| sfx/hitheavy_2.ogg | Kenney impact-sounds pack: impactSoft_heavy_001.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.569 s) |
| sfx/hitheavy_3.ogg | Kenney impact-sounds pack: impactSoft_heavy_002.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.569 s) |
| sfx/hitheavy_4.ogg | Kenney impact-sounds pack: impactSoft_heavy_003.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.541 s) |
| sfx/hitarmor_1.ogg | Kenney impact-sounds pack: impactPlate_heavy_000.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.463 s) |
| sfx/hitarmor_2.ogg | Kenney impact-sounds pack: impactPlate_heavy_001.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.349 s) |
| sfx/hitarmor_3.ogg | Kenney impact-sounds pack: impactPlate_heavy_002.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.494 s) |
| sfx/hitslime_1.ogg | OpenGameArt "80 CC0 RPG SFX": creature_slime_01.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.582 s) |
| sfx/hitslime_2.ogg | OpenGameArt "80 CC0 RPG SFX": creature_slime_02.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.488 s) |
| sfx/hitslime_3.ogg | OpenGameArt "80 CC0 RPG SFX": creature_slime_03.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.439 s) |
| sfx/hitslime_4.ogg | Kenney sci-fi-sounds pack: slime_000.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/sci-fi-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.498 s) |
| sfx/hitstone_1.ogg | Kenney impact-sounds pack: impactMining_000.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.705 s) |
| sfx/hitstone_2.ogg | Kenney impact-sounds pack: impactMining_001.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.655 s) |
| sfx/hitstone_3.ogg | Kenney impact-sounds pack: impactMining_002.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.552 s) |
| sfx/hitstone_4.ogg | Kenney impact-sounds pack: impactMining_003.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.698 s) |
| sfx/shing_1.ogg | Kenney rpg-audio pack: drawKnife1.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/rpg-audio | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.385 s) |
| sfx/shing_2.ogg | Kenney rpg-audio pack: drawKnife2.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/rpg-audio | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.446 s) |
| sfx/boom_1.ogg | Kenney sci-fi-sounds pack: lowFrequency_explosion_000.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/sci-fi-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (1.6 s) |
| sfx/boom_2.ogg | Kenney sci-fi-sounds pack: lowFrequency_explosion_001.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/sci-fi-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.996 s) |
| sfx/explode_1.ogg | Kenney sci-fi-sounds pack: explosionCrunch_000.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/sci-fi-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.777 s) |
| sfx/explode_2.ogg | Kenney sci-fi-sounds pack: explosionCrunch_001.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/sci-fi-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (1.3 s) |
| sfx/explode_3.ogg | Kenney sci-fi-sounds pack: explosionCrunch_002.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/sci-fi-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (1.256 s) |
| sfx/debris_1.ogg | OpenGameArt "80 CC0 RPG SFX": stones_01.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.495 s) |
| sfx/debris_2.ogg | OpenGameArt "80 CC0 RPG SFX": stones_03.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.72 s) |
| sfx/cast_1.ogg | OpenGameArt "80 CC0 RPG SFX": spell_01.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.558 s) |
| sfx/cast_2.ogg | OpenGameArt "80 CC0 RPG SFX": spell_02.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.448 s) |
| sfx/castfire_1.ogg | OpenGameArt "80 CC0 RPG SFX": spell_fire_06.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.968 s) |
| sfx/castfire_2.ogg | OpenGameArt "80 CC0 RPG SFX": spell_fire_02.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.729 s) |
| sfx/breath_1.ogg | OpenGameArt "80 CC0 RPG SFX": spell_fire_03.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (1.3 s) |
| sfx/breath_2.ogg | OpenGameArt "80 CC0 RPG SFX": spell_fire_04.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (1.281 s) |
| sfx/roar_1.ogg | OpenGameArt "80 CC0 RPG SFX": creature_roar_01.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.631 s) |
| sfx/roar_2.ogg | OpenGameArt "80 CC0 RPG SFX": creature_roar_02.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.895 s) |
| sfx/ice_1.ogg | Kenney impact-sounds pack: impactGlass_heavy_000.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.238 s) |
| sfx/ice_2.ogg | Kenney impact-sounds pack: impactGlass_heavy_001.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.429 s) |
| sfx/ice_3.ogg | Kenney impact-sounds pack: impactGlass_heavy_002.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.244 s) |
| sfx/ice_4.ogg | Kenney impact-sounds pack: impactGlass_heavy_003.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/impact-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.169 s) |
| sfx/gem_1.ogg | OpenGameArt "80 CC0 RPG SFX": item_gem_04.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.539 s) |
| sfx/bubble_1.ogg | OpenGameArt "80 CC0 RPG SFX": creature_slime_04.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.524 s) |
| sfx/arcane_1.ogg | Kenney sci-fi-sounds pack: forceField_000.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/sci-fi-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.786 s) |
| sfx/arcane_2.ogg | Kenney sci-fi-sounds pack: forceField_002.ogg | Kenney (kenney.nl) | https://kenney.nl/assets/sci-fi-sounds | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.79 s) |
| sfx/death_1.ogg | OpenGameArt "80 CC0 RPG SFX": creature_die_01.ogg | rubberduck | https://opengameart.org/content/80-cc0-rpg-sfx | CC0 1.0 | trim, fade, loudness/peak normalize, mono (0.98 s) |

Synthesized at runtime in js/audio.js (WebAudio noise + filters + oscillators, no files): meteor whistle, lightning crack + rumble layer, holy chime, frost shimmer, shock zap, poison bubbles, kill poof, low thump (heavy hit/crit), combo tick.
