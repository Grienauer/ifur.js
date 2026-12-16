<div align="center">

# iFur.js

**Give any element a fur you can pet.**

A tiny, dependency-free JavaScript library that grows realistic, strokeable fur on any `<div>`.
Run your mouse or finger over it and the hair bends, wobbles and stays a little combed, just like the real thing.

<img src="docs/preview.png" alt="iFur.js – gray-blue fur box and ginger fur circle, freshly stroked" width="580">

![size](https://img.shields.io/badge/gzip-~8_KB-7d8a9b)
![dependencies](https://img.shields.io/badge/dependencies-0-7d8a9b)
![license](https://img.shields.io/badge/license-MIT-7d8a9b)

</div>

---

## Features

- 🐈 **Realistic strands.** Thousands of curved hairs with natural grain, swirls and tone variation.
- 🖐️ **Physics, not a filter.** Hair follows the stroke direction, springs back and wobbles.
- 🧠 **Fur memory.** Stroked areas stay slightly combed and relax slowly, like real fur.
- 🌀 **Hangs over the edge.** Hair grows out of the element's shape and pokes over the rim. Any `border-radius` works, including circles.
- 📱 **Mouse, touch and pen.** It uses Pointer Events.
- 💤 **Zero idle cost.** Rendering stops when nothing moves.
- 👀 **Three views.** Fur lying flat, hanging on a wall, or seen from straight above with the hair standing up.
- 📲 **Device motion.** On phones and tablets the hair hangs toward the real ground, swings when you move and gets tousled when you shake.
- 🌱 **Growing fur.** Optionally start with bare skin and let the hair sprout on load.
- 🪟 **Window motion.** On desktop the hair swings when you drag the browser window, and shaking the window tousles it.
- ♿ **Respects reduced motion.** It follows the OS setting automatically.
- 📦 **Tiny.** One file, no dependencies, about 8 KB gzipped.

## Quick start

```html
<div class="pet-me"></div>

<script src="https://cdn.jsdelivr.net/gh/Grienauer/ifur.js/ifur.js"></script>
<script>
  iFur(document.querySelector('.pet-me'));
</script>
```

```css
.pet-me {
  width: 340px;
  height: 240px;
  border-radius: 18px;
  touch-action: none;   /* lets you pet it on touch screens instead of scrolling */
}
```

That's it. The element now has fur.

You can also download [`ifur.js`](ifur.js) and include it locally. With CommonJS bundlers:

```js
const iFur = require('./ifur.js');
```

## Options

Pass an options object as the second argument. Every option is optional.

```js
iFur(element, {
  color: '#c8834a',
  length: 20,
  angle: 60
});
```

| Option      | Default   | Description |
|-------------|-----------|-------------|
| `color`     | `#7d8a9b` | Base fur color (hex). Undercoat and tip tones are derived from it. |
| `length`    | `16`      | Hair length in px. |
| `spacing`   | `3.2`     | Distance between hair roots in px. Smaller means denser fur but more work. |
| `width`     | `1.1`     | Hair thickness in px. |
| `angle`     | `90`      | Grain direction in degrees (`0` = right, `90` = down). |
| `swirl`     | `0.35`    | How much the grain wanders. `0` means perfectly combed. |
| `overhang`  | `1`       | How much the hair sticks out over the edge. `0` means none. |
| `radius`    | `38`      | Brush radius of the cursor in px. |
| `strength`  | `1`       | How strongly a stroke moves the hair. |
| `stiffness` | `0.035`   | How fast hair springs back, from `0.01` (floppy) to `0.1` (stiff). |
| `damping`   | `0.9`     | Wobble decay from `0` to `1`. Higher means it wobbles longer. |
| `memory`    | `0.35`    | How much of a stroke stays visible, from `0` to `1`. |
| `view`      | `'lying'` | `'lying'`, `'hanging'` or `'top'`. See [Views](#views). |
| `gravity`   | `1`       | How strongly gravity acts on the hair. |
| `motion`    | `true`    | React to device tilt and movement on phones and tablets. |
| `sway`      | `1`       | How much the hair swings when the device moves. |
| `shake`     | `true`    | Shaking the device or the browser window tousles the fur. |
| `windowMotion` | `true` | Moving the browser window swings the hair (desktop). |
| `grow`      | `false`   | On load, show bare skin first and let the hair grow. See [Growing fur](#growing-fur). |
| `growDuration` | `2600` | Time in ms until the fur is fully grown. |
| `skin`      | `#d9a99b` | Skin color under the fur, visible while it grows. |
| `reducedMotion` | `'gentle'` | What happens when the user prefers reduced motion: `'gentle'`, `'static'` or `'ignore'`. See [Reduced motion](#reduced-motion). |

Global defaults live in `iFur.defaults`, so you can change them once for every instance:

```js
iFur.defaults.color = '#2b2b2e';   // every fur is black from now on
```

## API

`iFur(element, options)` returns an instance:

```js
const fur = iFur(el);

fur.set({ color: '#f1e6d6', length: 24 });  // change options live
fur.grow();                                 // replay the growing animation
fur.destroy();                              // remove fur and all listeners
```

## Growing fur

```js
iFur(el, { grow: true });
```

The element first shows bare, slightly mottled skin with tiny follicles. Then the hair sprouts, patch by patch, and grows to full length while the undercoat thickens. Change the timing with `growDuration` and the skin color with `skin`. Call `fur.grow()` to replay it at any time.

With reduced motion enabled, the animation is skipped and the finished fur appears right away.

## Views

```js
iFur(el, { view: 'hanging' });
```

| `view`      | Looks like |
|-------------|------------|
| `'lying'`   | The default. A pelt lying flat, with the hair lying along its grain. |
| `'hanging'` | Fur on a wall. Gravity pulls the hair down, and hair at the top edge drapes over. On a phone it hangs toward the real ground when you tilt the device. |
| `'top'`     | Looking straight down onto the fur. The hair stands up toward you and looks short and plush. Stroking presses it flat. Pressed hair stays exactly where you left it, with no wobble afterwards, and slowly stands up again over about a minute. |

## Device motion

On phones and tablets iFur.js uses the motion sensors:

- **Tilt.** Gravity pulls the hair toward the real ground. This is strongest in `'hanging'` view and subtle in the others.
- **Move.** The hair lags behind and swings, like real fur.
- **Shake.** The fur gets tousled and slowly combs itself back over time.

**iOS needs permission.** Safari only gives motion data after the user allows it in response to a tap. iFur.js asks automatically on the first tap on the fur. To ask with your own button instead:

```js
if (iFur.needsMotionPermission()) {
  button.addEventListener('click', () => iFur.requestMotion());
}
```

`iFur.requestMotion()` returns a promise that resolves to `true` when access was granted.

**HTTPS is required.** Browsers only provide motion sensors on secure pages (`https://` or `localhost`).

To turn motion off, use `motion: false`. To keep tilt but not shake, use `shake: false`.

## Window motion

On desktop, iFur.js notices when you drag the browser window. The hair lags behind and swings, as if you moved a real pelt. Shake the window back and forth hard and the fur gets tousled.

This works by checking the window position about 30 times per second. That check only runs while at least one fur instance exists, and it pauses while the tab is hidden. To turn it off, use `windowMotion: false`. Reduced motion turns it off, too.

## Reduced motion

iFur.js follows the OS setting *Reduce motion* (`prefers-reduced-motion`) automatically and reacts live when it changes. The `reducedMotion` option decides what happens for those users:

| `reducedMotion` | Behavior |
|-----------------|----------|
| `'gentle'`      | The default. Stroking still works, but the hair glides calmly into place with no wobble, bounce or inertia. Device tilt, window and device swing, and shake are off. |
| `'static'`      | The fur is a still image. Nothing moves, not even when stroked. |
| `'ignore'`      | Always full motion. Only use this if the motion is essential to your page. |

`'gentle'` is the default because the remaining movement happens only under the user's own finger, as direct feedback to what they do. Movement they didn't start, like wobbling, swinging and shaking, is removed. This follows WCAG 2.3.3, *Animation from Interactions*.

## Color ideas

| Fur        | `color`   |
|------------|-----------|
| Gray-blue  | `#7d8a9b` |
| Ginger     | `#c8834a` |
| Cream      | `#e3cfae` |
| Black      | `#2b2b2e` |
| White      | `#efece6` |
| Brown tabby | `#8a6a4f` |

## Good to know

- **Don't clip the overhang.** The hair is drawn slightly outside the element. If the element or one of its parents has `overflow: hidden`, the outer hair gets cut off. Leave some space around furry elements.
- **Positioning.** If the element is `position: static`, iFur.js switches it to `relative` so it can place its canvas.
- **Content on top.** The fur canvas is inserted as the element's first child and ignores pointer events. To put text or buttons on the fur, give them `position: relative`.
- **Performance.** Denser and longer fur means more strands. For very large areas, raise `spacing` a bit.
- **Resizing** is automatic, through `ResizeObserver`.

## How it works

1. Hair roots are scattered on a jittered grid inside the element's shape. Every hair gets a grain direction from a smooth swirl field, plus a little random variation. Near the edge, hair turns outward, so it hangs over the rim.
2. A coarse physics grid stores a bend vector and a velocity for each cell. Your pointer movement pulls nearby cells toward the stroke direction. A damped spring pulls them back toward a slowly decaying "combed" rest state, shifted by gravity. Device acceleration adds inertia, and shaking adds random kicks that the fur remembers for a while.
3. Each frame, every hair is drawn as a quadratic curve from root to tip, bent by the grid. Hairs are batched by tone into a few canvas paths, which keeps drawing fast.

iFur.js is the web sibling of the **iFur** iPhone and iPad app, which has GPU-simulated fur that you can pet and that purrs.

## Browser support

iFur.js works in all modern browsers: Chrome, Edge, Firefox and Safari, on desktop and mobile. It uses Canvas 2D, Pointer Events and `ResizeObserver`. Device motion is available in mobile Safari (iOS 13 and later, after permission) and in Chrome or Firefox on Android.

## License

[MIT](LICENSE) © 2026 [Nico Grienauer](https://grienauer.com)
