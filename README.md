# PEARL: The Art of Beauty

A luxury makeup website built from the PEARL design: espresso, champagne and pearl, Didone and Garamond type, with live WebGL pearls and silk. It's a static site with no build step and no framework.

## Run it

Serve the folder over HTTP:

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

Opening `index.html` straight from disk works too.

## The liquid pearl navigation

The navbar is the signature piece.

- **Desktop:** each link is a pearl on a gold thread.
  - Scroll down and the six pearls run together like mercury into a single pearl, which shows the name of the section you're in.
  - Reach for the nav and the drop splits back into six. The pearls lean toward your cursor, and a bead of liquid follows it along the thread, merging with each pearl it passes.
  - The current section's pearl is larger and glows. Clicking a pearl makes it pulse.
- **Mobile:**
  - At the top of the page, the drop rests in the header.
  - Scroll and it falls to your thumb, with a liquid tail.
  - Tap it and a string of pearls rises out of it and curves into a column of links. Drag your finger over them and they swell under it.

The pearls are metaballs drawn in a single fragment shader. A summed field gives the silhouette, a height field derived from it gives a sphere-like surface, and a nacre shader gives the shine: soft key light, tight specular, rose-gold rim and a thin-film shimmer. Without WebGL, CSS pearls stand in.

## What else moves

| Where | What happens |
| --- | --- |
| **Loader** | The word PEARL fills with pearl light while a bead runs along the thread. Then the page opens like a curtain and the word flies across it to become the hero title. |
| **Hero** | The photo wipes in. The letters of PEARL rise one by one with a moving pearl sheen, and the swash draws itself. Real-time 3D pearls with depth of field float over the scene, shy away from your cursor, scatter when you click and sparkle. The photo and the letters lean with your cursor. Scroll and the photo pushes in while the letters of PEARL fan apart. |
| **Silk** | Satin ribbons drawn in a shader flow between the hero and the collections, and along the footer. They twist, fold, catch the light and reach toward your cursor. |
| **Our Collections** | The stage scales up out of the dark as you arrive. The 1 / 4 slider moves a camera across the product photo to each product, with a light sweep, a motion blur and a progress ring, while each title's letters whip out and the next title sweeps in. You can use the arrows, click, swipe or the keyboard. |
| **Makeup Studio** | The photo wipes in and drifts. The three look cards rise at three different depths as you scroll. They widen on hover, tilt toward your cursor and open a look viewer with step-by-step notes and a "Book this look" button. |
| **Book a Session** | The panel opens out of a smaller rounded window as it scrolls in. Loose powder lifts off the brush in the photo, more when you hover; your cursor kicks up powder too. The glass card has a rotating light border. Booking opens a form with services, dates and times. |
| **About Pearl** | The silhouette opens in a circle; "Our Story" unfolds. |
| **Shop and bag** | "Shop" opens a product panel. Adding to the bag sends a pearl flying into it. The bag is kept in `localStorage`. |
| **Search** | Press `/` or the search icon to search products, looks and sections. |
| **Footer** | The signature, links and newsletter rise into place one after another. |

Across the whole page:

- **Smooth scrolling.** On desktop, the mouse wheel and trackpad glide with inertia. Every in-page link and search result eases to its section.
- **Speed.** Images lean slightly with the speed of your scroll and settle when you stop. The silk ripples faster and the nearer pearls trail behind.
- **Headings.** Headings arrive letter by letter, and section labels draw their rule.
- **Hover.** The letters of links and buttons roll up on hover, and their twins roll in.
- **Progress.** A brighter strand runs along the nav thread to show how far down the page you are. A ring closes around the fused pearl (and around the mobile pearl).

Everything respects `prefers-reduced-motion`: animation becomes instant and the ambient motion stops.

This is a demo storefront. Checkout, booking and the newsletter are not connected to a payment provider or a server: nothing is charged, sent or stored except the bag in your own browser.

## Structure

```
index.html
css/styles.css
js/gl.js         small WebGL helpers and the shared nacre shader
js/motion.js     smooth scrolling, scroll choreography, letter reveals, rolling hover text
js/pearlnav.js   the liquid pearl navigation (desktop + mobile)
js/scene.js      hero pearls, silk ribbons, powder particles
js/main.js       loader, cursor, reveals, slider, looks, booking, shop, bag, search
assets/img/      photography (WebP)
promo/           the promo film: composition, renderer, score, mixer (see promo/README.md)
```

## Photography

All photos are cut from the PEARL design mockup supplied by its owner. They were cleaned (the navigation text baked into the hero was removed), upscaled 2x and sharpened. For sharper images, replace the files in `assets/img/` with the original high-resolution photos, keeping the same names.
