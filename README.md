# How games work

An interactive field guide to game development concepts: engine architecture, the game loop, rendering, simulation systems, code patterns, player experience and mobile optimization. Every section has a live demo you can play with, built with three.js and canvas.

It distils five books: *Game Engine Architecture* (Jason Gregory), *Game Programming Patterns* (Robert Nystrom), *Designing Games* (Tynan Sylvester), *The Art of Game Design* (Jesse Schell) and a game optimization quick reference. The text is a plain-language summary, not quotes from the books.

## Run it

It's a static site with no build step. Open it through any web server, for example:

```
python3 -m http.server 8000
```

then visit http://localhost:8000. Opening `index.html` straight from disk won't work, because browsers block ES modules on `file://`.

## Layout

- `index.html`: the page, its text and styles
- `js/main.js`: diagrams and tables that aren't animated
- `js/d3.js`: the 3D demos (three.js)
- `js/d2.js`: the 2D canvas demos
- `js/core.js`: starts and stops demos as they scroll into and out of view
- `js/glossary.js`: the glossary terms
- `js/whatif.js`: the "What if" questions under each topic
- `vendor/`: three.js r170 and the meshoptimizer simplifier (both MIT)
- `models/`: CC0 glTF models stored as base64 JavaScript modules

## Credits

- "Robot Expressive" by Tomás Laulhé (Quaternius), CC0, with modifications by Don McCurdy
- "Suzanne" glTF by UX3D, CC0
- three.js (MIT), meshoptimizer (MIT)
