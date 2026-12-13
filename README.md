# Imprint · The Halftone Press

Imprint turns a photograph into a one-ink print. Light and dark areas become dots, diagonal lines, or scattered stipple marks. Move the comparison divider to see what the screen keeps, then take the print into a design or illustration tool as an editable SVG.

![Imprint with a vermilion halftone proof of the Goldstone antenna](assets/preview.jpg)

## Run locally

Open the project folder in a terminal and start Python’s built-in web server.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000) in a modern browser. On Windows, use `py` in place of `python3`. Imprint uses plain HTML, CSS and JavaScript with no package installation or build step.

## Pull a proof

1. Start with the Goldstone sample, or open or drop a JPEG, PNG, WebP, AVIF or GIF on the proof sheet. Files can be up to 32 MiB and 64 megapixels. Animated images are treated as a single still.
2. Choose dots, lines, or stipple. Adjust spacing for a finer or coarser screen. Contrast changes the separation between light and dark tones.
3. Choose an ink and paper. Open **Compare** and drag the divider, or focus it and use the arrow keys.
4. Download a PNG with a 3,000-pixel long edge or an SVG made of editable vector shapes. Choose **Transparent** paper to export the ink by itself.

The browser decodes the source image and does all the rendering locally. Image files are held in memory for the current session.

## How the screen works

The renderer normalizes the source to a 1,000-pixel long edge while preserving the aspect ratio. It builds a summed-area table of image darkness so each mark can average its surrounding pixels with four lookups. Dots use a 15-degree grid and vary in area. The line screen traces the upper and lower edges of variable-width diagonal bands. Stipple uses a seeded distribution, so a given image and set of controls always yields the same marks.

The preview and both export formats share the same geometry. The PNG rasterizes that geometry onto a larger canvas. The SVG writes the circles and paths directly.

## Publish on GitHub Pages

Upload the contents of this folder to your repository, keeping `assets/` and `src/` intact. In the repository’s **Settings → Pages**, choose **Deploy from a branch**, select your main branch and **/ (root)**, then save. All asset paths are relative so the site also works under a repository subpath. [GitHub Pages setup guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Sample photograph

[70m Antenna at Goldstone, California (PIA10953)](https://www.jpl.nasa.gov/images/pia10953-70m-antenna-at-goldstone-california/). Courtesy NASA/JPL. The bundled photograph is cropped and follows the [JPL Image Use Policy](https://www.jpl.nasa.gov/jpl-image-use-policy/).
