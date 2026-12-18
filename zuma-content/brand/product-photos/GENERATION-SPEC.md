# ZUMA product truth for image and video generation (18 Dec 2026)

Every generated image or video of a ZUMA vial must match the REAL product in `2026-12-first-order/` (the founders' photos of order #1).
When a render, an older reference or the vial-label spec disagrees with these photos, the photos win.

## How to prompt (every time)

1. Attach references in this order and name each one by number in the prompt:
   - 1: `2026-12-first-order/06-lineup-sofa.jpg`: the lineup, straight on. Gives the real caps, sizes and labels.
   - 2: `2026-12-first-order/08-in-hand.jpg`: KLOW and RT-3 close up. Gives the label detail and the powder colours.
   - 3: the Rev 4 label art for each product in the shot (`packaging/print-pack-vial-labels/art/zuma-label-NN-art.png`). Gives the exact words.
   - 4 and up: the scene or mood references.
2. Say "match images 1 and 2 exactly: cap colour, crimp colour, vial size, label colours and every word".
3. Spell out every word on each label (lists below), and say "no other text, no invented words".
4. Say how many vials there are and which ones, left to right.
5. Check every result against the list at the bottom before it is shown or used.

## The vials as they really are

| | KLOW | RT-3 | BAC water |
|---|---|---|---|
| Vial | 3 mL clear glass, about 16 mm wide, about 35 mm tall with the cap | 3 mL clear glass, same as KLOW | 10 mL clear glass, about 1.4 times taller and wider than the 3 mL |
| Cap | **bright red** flip-off cap | **black** flip-off cap | **royal blue** flip-off cap |
| Crimp ring under the cap | silver aluminium | **copper / rose-gold** | silver aluminium |
| Contents | **lilac-blue powder cake** at the bottom (it holds GHK-Cu) | **white powder cake** at the bottom | **clear liquid**, about two thirds full |
| Label colour | coral body (Dermal), pale pink top band | light sky-blue body (Metabolic) | silver-grey body (Laboratory supplies) |

All three labels share one layout. It wraps most of the way round and leaves clear glass above it and a band of the powder or liquid showing below it.
- Top band: the crest and the word "zuma" in Oxblood.
- Body: the research line, the big product name, then the amount.
- A small panel on the right: the crest, "EST. 2026", a form line and a storage line.
- A small blank white lot box on the left edge.
- Base band: Oxblood with light text, the research-use line.

### Words on each label (spell exactly)

- **KLOW:** "zuma", "DERMAL RESEARCH", "KLOW", "80 MG", "GHK-CU + BPC + TB + KPV". Right panel: "EST. 2026", "LYOPHILIZED POWDER", "STORE −20 °C, DARK". Base band: "LABORATORY RESEARCH USE ONLY · NOT FOR HUMAN OR VETERINARY USE".
- **RT-3:** "zuma", "METABOLIC RESEARCH", "RT-3", "10 MG", "RETATRUTIDE". Right panel and base band as KLOW.
- **BAC water:** "zuma", "LABORATORY SUPPLIES", "BAC WATER", "10 ML", "BACTERIOSTATIC WATER · 0.9% BENZYL ALCOHOL". Right panel: "EST. 2026", "STERILE SOLUTION", "STORE 20–25 °C". Base band as KLOW.
- **Other products:** copy the words from their Rev 4 label art. Until each has been photographed, assume its cap and crimp may differ from the renders, and say so when you show the result.

## Common mistakes to reject

- Oxblood caps on every vial. That is what the site renders show, but it is wrong for the real product.
- RT-3 with a silver crimp, or KLOW with a white powder.
- The BAC water the same size as the 3 mL vials.
- Invented or garbled words, or an extra line of text.
- Hands that look wrong. Keep hands out unless asked, or keep them simple.
- Any dosing, syringe, injection or human-use scene.

## Check every result

1. The cap and crimp colours match the table.
2. The vial sizes are right, with the 10 mL clearly bigger.
3. The powder colours are right: lilac-blue for KLOW, white for RT-3, clear liquid for BAC water.
4. Every word is spelled exactly, with nothing extra.
5. The label colours are right: coral, sky-blue, silver-grey.

## Generation budget rule (founders, 18 Dec 2026)

- Images on Higgsfield's **unlimited image bundle** in the founders' logged-in browser tab are free and may be made without asking. Use only models and settings the browser shows as unlimited. Stay well clear of anything that spends credits.
- **Anything else needs a founder's permission for that specific generation:** credit-priced images, every video, and anything through the API or CLI.
