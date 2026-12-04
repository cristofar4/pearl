# Pearl: beauty, spun from light

A concept storefront for a fictional cosmetics house. It's a static site: no build step and no framework. Open `index.html` directly or serve the folder.

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

## What makes it different

| Section | The idea |
| --- | --- |
| **Necklace navbar** | The menu is a pearl necklace strung between the logo and the bag. It runs on real rope physics (Verlet integration with constraint solving). You can pluck the string with your cursor, scrolling makes it sway, it draws tighter as you read, and the pearl for the section you're in lights up. On phones it becomes a compact powder case that opens to show a mirror and a palette of links. |
| **Hero** | A real portrait sits in an arched vanity-mirror frame. A live WebGL pearl floats in front of it, raymarched in a fragment shader with thin-film iridescence. |
| **The Nacre Collection** | A sticky scroll scene. One pearl morphs into a lipstick, then an eyeshadow compact (its lid opens), a serum dropper and a perfume bottle. The page dims to night, and an arched photo behind the object crossfades for each chapter. |
| **Shade Lab** | Drag pigments into the well to mix them. The colours blend with a gooey SVG filter, the mix gets a name from its hue, and you see it on lips across six skin tones and four finishes. You can add your custom shade to the bag. |
| **Shop** | Product photos that react to you. Hovering opens an on-model photo through a lens that grows from where your cursor enters. A swatch of the selected shade is painted onto the photo. Cards tilt, filter with FLIP animation and fly into the bag along an arc. |
| **Lookbook** | Each photo is painted onto the page by a bristly brush-stroke SVG mask. Pearl hotspots open shoppable cards that add the exact shade you see. |
| **Texture Lab** | Cream, gloss, shimmer and powder made with SVG lighting filters. Your cursor is the light source. |
| **Love Notes** | Customer notes are handwritten across a lit vanity mirror. |
| **Pearl Society** | An oyster opens when you focus the email field and releases its pearl when you join. |

The script lettering uses Great Vibes and Mrs Saint Delafield. Fraunces and Manrope do the rest. Everything respects `prefers-reduced-motion`.

## Structure

```
index.html
css/styles.css
js/strand.js   necklace navbar physics + compact menu
js/stage.js    WebGL morphing object + scroll choreography
js/main.js     preloader, bag, Shade Lab, cards, lookbook, textures, notes, society
assets/img/    photography (WebP)
```

The bag is kept in `localStorage`. This is a demo storefront: checkout isn't connected to a payment provider.

## Photography

All photos come from [Unsplash](https://unsplash.com) under the [Unsplash License](https://unsplash.com/license), which allows free commercial and non-commercial use. They were resized and converted to WebP. One label was softened (`skin-dropper`), and `card-perfume-detail` is a crop of `card-perfume`. Product and brand names on the site are fictional.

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
| card-brushes | https://images.unsplash.com/photo-1620464003286-a5b0d79f32c2 |
| card-eyeliner | https://images.unsplash.com/photo-1631214524020-7e18db9a8f92 |
| card-liners | https://images.unsplash.com/photo-1597225244660-1cd128c64284 |
| card-serum | https://images.unsplash.com/photo-1617897903246-719242758050 |
| card-nails-dark | https://images.unsplash.com/photo-1604654894610-df63bc536371 |
| card-nails-nude | https://images.unsplash.com/photo-1610992015732-2449b76344bc |
| card-perfume, card-perfume-detail | https://images.unsplash.com/photo-1588405748880-12d1d2a59f75 |
| look-deep | https://images.unsplash.com/photo-1531123897727-8f129e1688ce |
| look-pink | https://images.unsplash.com/photo-1531746020798-e6953c6e8e04 |
| look-lipstick | https://images.unsplash.com/photo-1613255348289-1407e4f2f980 |
| look-flatlay | https://images.unsplash.com/photo-1596462502278-27bfdc403348 |
| look-blue | https://images.unsplash.com/photo-1534528741775-53994a69daeb |
| society-group | https://images.unsplash.com/photo-1607748862156-7c548e7e98f4 |
