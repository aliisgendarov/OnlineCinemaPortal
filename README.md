# 🎬 CinemaHub: Online Cinema Portal

A simple movie catalog website. Users can search for movies, filter them by genre, view details, and save favorites.

## Features

- Featured movies slider with "Show more" grid and pagination
- Search by movie name (minimum 3 characters) with suggestions
- If a movie is not found on the server, it is searched in the OMDb API and saved
- Genre filter
- Movie details popup (year, genre, rating)
- Add/remove favorites (button or drag & drop), saved in `localStorage`
- Loading, error, and "No movies found" messages
- Shareable link: `?movie=<id>` opens the movie details automatically

## Technologies

HTML, CSS, JavaScript (ES6 modules), json-server, OMDb API

## How to run

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the JSON server:
   ```bash
   npx json-server --watch db.json --port 3000
   ```
3. Open `index.html` with Live Server (VS Code).

Add your own OMDb API key to `API_KEY` in `index.js` (get one at https://www.omdbapi.com/apikey.aspx).

## Project structure

```
├── index.html
├── style.css
├── index.js
├── db.json
├── package.json
└── README.md
```

## Concepts used

- **OOP:** `Movie` class
- **Array methods:** `map`, `filter`, `find`, `some`
- **JSON & fetch:** loading data from json-server and OMDb
- **Error handling:** `.catch()` and `response.ok`
- **DOM & Events:** dynamic cards, dialogs, click/input/submit events
- **BOM:** `localStorage`, `URLSearchParams`, `history.replaceState`
- **ES6:** modules, arrow functions, `async/await`