# WillBiloski.github.io

My portfolio: https://willbiloski.github.io

A diver steps off a sailboat, and scrolling takes him down through my projects, experience, skills, and contact details.

## Edit the text

1. Double-click `edit.command`. The site opens in the browser.
2. Change the words in `content.md` and save. The page updates by itself.
3. Commit and push both `content.md` and `index.html`.

The words in `content.md` replace the ones in `index.html`, so make text changes there. `./edit.command --once` copies them over without opening the site.

## Where things are

- `content.md`: all of the text
- `index.html`: the page. Each `data-text` name matches a box in `content.md`
- `edit.command`: copies the text into the page and shows it as you edit (Python, nothing to install)
- `assets/css/site.css`: layout and colors
- `assets/js/main.js`: scrolling, tabs, and the detail windows
- `assets/js/scene.js`, `sea.js`, `boat.js`, `models.js`, `suit.js`, `life.js`, `lettering.js`, `swim.js`, `animals.js`, `splash.js`, `island.js`, `seafloor.js`: the 3D scene, drawn in code
- `assets/js/winters.js`, `fares.js`, `films.js`: the three charts and their numbers. `chart.js` holds what they share
- `assets/vendor/vendor.js`: [Three.js](https://threejs.org) and [GSAP](https://gsap.com)
