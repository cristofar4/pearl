# LAPIS: colour is the statement

A concept storefront for a fictional colour cosmetics house. It's a static site with no build step and no framework.

The art direction is the idea: **every photograph on the page is black and white until you add colour.** Colour appears only through your hands: painting, choosing a shade, or bringing a look to the centre of the screen. The palette is ink, bone and lapis ultramarine, the pigment Egypt ground into eye colour.

## Run it

Serve the folder over HTTP. The WebGL effects read the photos as textures, which browsers only allow over HTTP:

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

You can also open `index.html` straight from disk. The hero and try-on still work, but they use simpler fallbacks.

## What happens on the page

| Section | The idea |
| --- | --- |
| **Hero: paint her face** | A black-and-white portrait over a live WebGL fluid simulation (advection, vorticity confinement, pressure projection). Your cursor is a brush that pushes liquid pigment around the screen. Wherever the pigment lands on the photo, the photo turns to colour, with a wet stain at the edge of the paint. On load, an invisible artist paints her lips. |
| **Lipstick navbar** | The menu button is a chrome-and-lacquer lipstick. Its bullet twists up as you read down the page. It also takes the colour of the section you're in: in the try-on, the shade you picked; in the shop, the product you hover. As you scroll down, the logo and links step aside and the lipstick stays as a floating pill. |
| **Painted menu** | Opening the menu drags a giant bristle brush across the screen in ultramarine. Each link gets its own brush-stroke swatch on hover and previews a photo. |
| **Manifesto** | The sentence fills in word by word as you read it. Small photos sit inline in the text. |
| **Try on** | Eight shades shown as lipsticks; the chosen one twists up out of its case. The shade is swept across real lips from left to right, the way a bullet is applied, on three models with different skin tones. A WebGL shader recolours by luminance so lip texture and shine survive, with matte, satin and gloss finishes. Hold to compare with bare lips. |
| **Shop** | The collection as a typographic index. Each row is wiped with its own shade under a rough brush edge, and the product photo follows your cursor, leaning with your speed. |
| **Lookbook** | Scrolling down moves a film strip sideways. Each look turns to colour as it reaches the centre. |
| **Ritual** | A small oval frame opens until the photo fills the screen, turning to colour as it opens. |
| **Footer** | The signature "colour, always" writes itself in script. |

Everything respects `prefers-reduced-motion`. With reduced motion, the hero uses a calm 2D brush, scroll scenes are still driven by your own scroll, and there are no autonomous animations.

## Structure

```
index.html
css/styles.css
js/fluid.js       hero fluid simulation + colour reveal (2D brush fallback)
js/tryon.js       lip recolouring shader, sweep, finishes (CSS fallback)
js/lip-masks.js   the three lip masks inlined, so the fallback works from disk
js/main.js        preloader, cursor, lipstick nav, menu, scroll scenes, shop, bag
assets/img/       photography (WebP)
assets/tryon/     try-on portraits and their hand-made lip masks
```

The bag is kept in `localStorage`. This is a demo storefront: checkout isn't connected to a payment provider, and the Atelier form doesn't send or store your email.

## Photography

All photos come from [Unsplash](https://unsplash.com) under the [Unsplash License](https://unsplash.com/license), which allows free commercial and non-commercial use. They were resized and converted to WebP.

- One label was softened (`skin-dropper`).
- `look-deep` was lightly colour-balanced.
- The try-on portraits are crops: `ava` from `hero-red-lips`, `noor` from `look-pink`, `amara` from `look-deep`.

Product and brand names on the site are fictional.

| File | Source |
| --- | --- |
| hero-red-lips | https://images.unsplash.com/photo-1616683693504-3ea7e9ad6fec |
| lips-artist | https://images.unsplash.com/photo-1487412947147-5cebf100ffc2 |
| eyes-palette | https://images.unsplash.com/photo-1596704017254-9b121068fb31 |
| skin-dropper | https://images.unsplash.com/photo-1515377905703-c4788e51af15 |
| card-lipstick-pink | https://images.unsplash.com/photo-1591360236480-4ed861025fa1 |
| card-lipstick-nude | https://images.unsplash.com/photo-1625093742435-6fa192b6fb10 |
| card-blush | https://images.unsplash.com/photo-1503236823255-94609f598e71 |
| card-powder | https://images.unsplash.com/photo-1515688594390-b649af70d282 |
| card-eyeliner | https://images.unsplash.com/photo-1631214524020-7e18db9a8f92 |
| card-serum | https://images.unsplash.com/photo-1617897903246-719242758050 |
| card-nails-dark | https://images.unsplash.com/photo-1604654894610-df63bc536371 |
| card-perfume | https://images.unsplash.com/photo-1588405748880-12d1d2a59f75 |
| look-deep | https://images.unsplash.com/photo-1531123897727-8f129e1688ce |
| look-pink | https://images.unsplash.com/photo-1531746020798-e6953c6e8e04 |
| look-lipstick | https://images.unsplash.com/photo-1613255348289-1407e4f2f980 |
| look-blue | https://images.unsplash.com/photo-1534528741775-53994a69daeb |
