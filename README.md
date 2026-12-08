# The Turning Year

Day 7 of [Advent of AI Slop](https://advent-of-slop.quesma.com): "Seasonal foliage". One fractal tree, copied and
mirrored around a glowing seed into a mandala, goes once around the year in 80 seconds:

- **Spring**, the opening: pale buds and pink blossoms, five-fold like a flower.
- **Summer**, the fullness: deep green and gold, eight-fold like a sun.
- **Autumn**, the letting go: crimson and amber, and the leaves let go one by one and spiral away.
- **Winter**, the stillness: bare branches of light with frost on the twigs, six-fold like a snowflake, under
  falling snow.

The mandala breathes, once every ten seconds. Move the pointer and the branches lean and open. Click to plant a
new seed: every tree has its own character, some curl into spirals, some open like stars. Scroll, drag or use the
arrow keys to move through the year, and space to stay in one season. **Sound** is off until asked for: a slow
drone whose chord changes with the seasons, and a bell for each new seed, made with WebAudio.

Everything is drawn on a 2D canvas: the tree in `src/main.ts`, the seasons and their colors in `src/season.ts`, the
sound in `src/sound.ts`. The glow is the light layer drawn again, shrunk and blurred, on top of itself.

For screenshots: `#y=2.3&seed=42&still&grown&clean` sets the time of year (0 spring to 4), the tree, stops time,
skips the growing and hides the hint.

## Sources

- Font: [Cormorant Garamond](https://fonts.google.com/specimen/Cormorant+Garamond) by Christian Thalmann, SIL Open
  Font License, bundled through [`@fontsource/cormorant-garamond`](https://fontsource.org/fonts/cormorant-garamond).
- No pictures or sounds are downloaded.

## How it was made

- Model: Claude Opus 5.5 (`claude-opus-5-5`).
- Agent: Claude Code, working in the repository and checking its own screenshots of each season in headless Chrome.
- Tokens: roughly 120,000 (an estimate; this session did not report an exact total).

## Commands

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build
```
