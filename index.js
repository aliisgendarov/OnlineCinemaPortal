const API_KEY = "YOUR_API_KEY";

const SERVER_URL = "http://localhost:3000/Films";
const FAVORITES_KEY = "cinema_favorites";
const SLIDE_INTERVAL = 2000;

// ===================== OMDb =====================
function getMovieInfos(movieName) {
    return fetch(`https://www.omdbapi.com/?t=${movieName}&apikey=${API_KEY}&plot=full`)
        .then((response) => response.json());
}

// ===================== OOP: Movie class =====================
class Movie {
    constructor({ id, title, year, genre, rating, poster, description }) {
        this.id = id;
        this.title = title;
        this.year = year;
        this.genre = genre;
        this.rating = rating;
        this.poster = poster;
        this.description = description;
    }

    // Oz serverimizden ve ya localStorage den gelen object
    static fromJSON(obj) {
        return new Movie({
            id: String(obj.id),
            title: obj.title ?? "Untitled",
            year: Number(obj.year) || 0,
            genre: obj.genre ?? "",
            rating: Number(obj.rating) || 0,
            poster: obj.poster ?? "",
            description: obj.description ?? "",
        });
    }

    // OMDb cavabi
    static fromOmdb(data) {
        // N/A nedir? Ai dan arasdirdim bezen api cavabi tapmayanda N/A qaytara bilir yeni not available
        const clean = (value) => (value && value !== "N/A" ? value : "");

        return new Movie({
            id: data.imdbID,
            title: data.Title,
            year: parseInt(data.Year, 10) || 0,
            genre: clean(data.Genre),
            rating: parseFloat(data.imdbRating) || 0,
            poster: clean(data.Poster),
            description: clean(data.Plot),
        });
    }

    get ratingText() {
        return this.rating ? this.rating.toFixed(1) : "N/A";
    }
}

// ===================== DOM =====================
// Top bar / search
const searchForm = document.querySelector("#search-form");
const searchInput = document.querySelector("#search-input");
const searchHint = document.querySelector("#search-hint");
const suggestionsList = document.querySelector("#suggestions");
const favoritesBtn = document.querySelector("#favorites-btn");
const favoritesCount = document.querySelector("#favorites-count");

// Status
const loadingState = document.querySelector("#loading-state");
const errorState = document.querySelector("#error-state");
const errorMessage = document.querySelector("#error-message");
const emptyState = document.querySelector("#empty-state");
const retryBtn = document.querySelector("#retry-btn");

// Featured section
const featured = document.querySelector(".featured");

// Genre filter
const filterBox = document.querySelector("#filter-box");
const filterBtn = document.querySelector("#filter-btn");
const filterLabel = document.querySelector("#filter-label");
const filterPanel = document.querySelector("#filter-panel");
const genreList = document.querySelector("#genre-list");

// Slider
const slider = document.querySelector("#slider");
const track = document.querySelector("#slider-track");
const prevBtn = document.querySelector("#prev-btn");
const nextBtn = document.querySelector("#next-btn");

// Show more (grid)
const moviesGrid = document.querySelector("#movies-grid");
const pagination = document.querySelector("#pagination");
const moreActions = document.querySelector("#more-actions");
const showMoreBtn = document.querySelector("#show-more-btn");
const backSliderBtn = document.querySelector("#back-slider-btn");

// Detail dialog
const movieDialog = document.querySelector("#movie-dialog");
const detailPoster = document.querySelector("#detail-poster");
const detailTitle = document.querySelector("#detail-title");
const detailYear = document.querySelector("#detail-year");
const detailGenre = document.querySelector("#detail-genre");
const detailRating = document.querySelector("#detail-rating");
const detailFavoriteBtn = document.querySelector("#detail-favorite-btn");
const backBtn = document.querySelector("#back-btn");

// Favorites dialog
const favoritesDialog = document.querySelector("#favorites-dialog");
const favoritesList = document.querySelector("#favorites-list");

// Templates
const movieTemplate = document.querySelector("#movie-template");
const favoriteTemplate = document.querySelector("#favorite-template");

// Toast
const toast = document.querySelector("#toast");

const detailDescription = document.querySelector("#detail-description");

// ===================== State =====================
let catalog = []; // json serverimizdeki filmler
let visible = [];
let favorites = loadFavorites();
let currentMovie = null; // detail dialoqda acilan film
let lastAction = () => loadFeatured(); // "Try again" duymesi bunu yeniden isledir
let sliderHovered = false;
let selectedGenre = "";
let gridMode = false;
let currentPage = 1;
let renderedSize = 0; // son render zamani 1 sehifede nece film var idi
let openedFromFavorites = false; // detail favoritler siyahisindan acilib?
let searchResults = null; // axtaris neticeleri (null = adi rejim)

// ===================== localStorage =====================
function loadFavorites() {
    const data = localStorage.getItem(FAVORITES_KEY);

    return data ? JSON.parse(data).map(Movie.fromJSON) : [];
}

function saveFavorites() {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
}

const isFavorite = (movie) => favorites.some((fav) => fav.id === movie.id);

function toggleFavorite(movie) {
    if (isFavorite(movie)) {
        favorites = favorites.filter((fav) => fav.id !== movie.id);
        showToast(`"${movie.title}" removed from favorites`, "info");
    }
    else {
        favorites.push(movie);
        showToast(`"${movie.title}" added to favorites`);
    }

    saveFavorites();
    refreshFavoritesUI();
}

function addFavorite(movie) {
    if (isFavorite(movie)) return false;

    favorites.push(movie);
    saveFavorites();
    refreshFavoritesUI();

    return true;
}

// ===================== Server / API =====================
async function fetchCatalog() {
    const response = await fetch(SERVER_URL);

    if (!response.ok) throw new Error(`Server error: ${response.status}`);

    const data = await response.json();

    if (!Array.isArray(data)) throw new Error("Invalid data format");

    // Array in her elementini Movie e cevirib yeni array yaradir
    return data.map(Movie.fromJSON);
}

async function saveToServer(movie) {
    const response = await fetch(SERVER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(movie),
    }).catch(() => null);

    return response ? response.ok : false;
}

// ===================== View states =====================
function setView(state) {
    if (state === "empty" || state === "error") gridMode = false;

    loadingState.hidden = state !== "loading";
    errorState.hidden = state !== "error";
    emptyState.hidden = state !== "empty";
    slider.hidden = state !== "content" || gridMode;
    moviesGrid.hidden = state !== "content" || !gridMode;

    if (moviesGrid.hidden) pagination.hidden = true;

    moreActions.hidden = state !== "content";
    showMoreBtn.hidden = gridMode;
    backSliderBtn.hidden = !gridMode;
}

function showError(message) {
    errorMessage.textContent = message;
    setView("error");
}

// ===================== Cards =====================
function createCard(movie) {
    const card = movieTemplate.content.cloneNode(true).querySelector(".movie-card");
    card.dataset.id = movie.id;

    const img = card.querySelector(".movie-poster");
    if (movie.poster) img.src = movie.poster;
    img.alt = movie.title;

    card.querySelector(".movie-title").textContent = movie.title;
    updateFavoriteButton(card.querySelector(".favorite-btn"), isFavorite(movie));

    return card;
}

function updateFavoriteButton(button, active) {
    button.textContent = active ? "♥" : "♡";
    button.classList.toggle("active", active);
    button.setAttribute("aria-label", active ? "Remove from favorites" : "Add to favorites");
}

// ===================== Slider rendering =====================
function renderSlider(movies) {
    visible = movies;

    if (movies.length === 0) {
        track.replaceChildren();
        moviesGrid.replaceChildren();
        setView("empty");

        return;
    }

    track.replaceChildren(...movies.map(createCard));
    setView("content");
    track.scrollTo({ left: 0, behavior: "instant" });

    if (gridMode) {
        currentPage = 1;
        renderGrid();
    }
}

// Kataloqu secilmis janra gore gosterir
function renderCatalog() {
    searchResults = null;
    renderSlider(filterByGenre(catalog));
}

function showSearchResults(movies) {
    searchResults = movies;
    gridMode = true;
    currentPage = 1;

    renderSlider(movies);
}

// ===================== Slider behaviour =====================
function slide(direction) {
    const card = track.querySelector(".movie-card");
    if (!card) return;

    const gap = parseFloat(getComputedStyle(track).columnGap) || 16; // css de kartlar arasinda yazdiqimiz gapi oxuyur
    const step = card.offsetWidth + gap;
    const max = track.scrollWidth - track.clientWidth; // butun ekranin umumi eninden gorunen hisseni cixiriq

    if (direction > 0) {
        if (track.scrollLeft >= max) track.scrollTo({ left: 0 });
        else track.scrollBy({ left: step });
    }
    else {
        if (track.scrollLeft <= 0) track.scrollTo({ left: max });
        else track.scrollBy({ left: -step });
    }
}

function startAutoSlide() {
    setInterval(() => {
        const dialogOpen = document.querySelector("dialog[open]");

        // slider.hidden yukleme, error ve ya grid halinda
        if (sliderHovered || dialogOpen || document.hidden || slider.hidden) return;

        slide(1);
    }, SLIDE_INTERVAL);
}

// ===================== Genre filter =====================
function getGenres(movie) {
    return movie.genre.split(",").map((g) => g.trim()).filter(Boolean);
}

function filterByGenre(movies) {
    if (!selectedGenre) return movies;

    return movies.filter((m) => getGenres(m).includes(selectedGenre));
}

function renderGenreList() {
    // Set tekrar janrlari silir, sonra elifba sirasi ile duzuruk
    const genres = [...new Set(catalog.flatMap(getGenres))].sort();

    genreList.replaceChildren(
        ...["", ...genres].map((genre) => {
            const li = document.createElement("li");
            const button = document.createElement("button");

            button.type = "button";
            button.dataset.genre = genre;
            button.textContent = genre || "All";
            button.classList.toggle("active", genre === selectedGenre);

            li.append(button);

            return li;
        })
    );
}

function toggleFilterPanel(open = filterPanel.hidden) {
    if (open) renderGenreList(); // her acilanda yeni kataloqa gore janrlar yenilenir

    filterPanel.hidden = !open;
}

function selectGenre(genre) {
    selectedGenre = genre;

    filterLabel.textContent = genre ? `: ${genre}` : "";
    filterBtn.classList.toggle("active", Boolean(genre));

    toggleFilterPanel(false);
    renderCatalog();
}

// ===================== Detail dialog =====================
function openDetail(movie) {
    currentMovie = movie;

    if (movie.poster) detailPoster.src = movie.poster;
    else detailPoster.removeAttribute("src");

    detailPoster.alt = movie.title;
    detailTitle.textContent = movie.title;
    detailYear.textContent = movie.year || "N/A";
    detailGenre.textContent = movie.genre || "N/A";
    detailRating.textContent = movie.ratingText;
    detailDescription.textContent = movie.description || "No description available.";

    updateDetailFavoriteButton();

    backBtn.hidden = !openedFromFavorites;

    if (!movieDialog.open) movieDialog.showModal();

    setUrlMovieId(movie.id);
}

function updateDetailFavoriteButton() {
    if (!currentMovie) return;

    const active = isFavorite(currentMovie);
    detailFavoriteBtn.textContent = active ? "♥ Remove from favorites" : "♡ Add to favorites";
    detailFavoriteBtn.classList.toggle("active", active);
}

function setUrlMovieId(id) {
    const url = new URL(window.location.href);

    if (id) url.searchParams.set("movie", id);
    else url.searchParams.delete("movie");

    history.replaceState(null, "", url); // her defe yeni sehifede acmasin yeni sehifeni yenilemesin deye
}

function openMovieFromUrl() {
    const id = new URLSearchParams(window.location.search).get("movie");

    if (!id) return;

    const movie = [...visible, ...catalog, ...favorites].find((m) => m.id === id);

    if (movie) openDetail(movie);
}

// ===================== Favorites UI =====================
function renderFavorites() {
    favoritesList.replaceChildren(
        ...favorites.map((movie) => {
            const item = favoriteTemplate.content.cloneNode(true).querySelector(".favorite-item");
            item.dataset.id = movie.id;

            const img = item.querySelector(".favorite-poster");
            if (movie.poster) img.src = movie.poster;
            img.alt = movie.title;

            item.querySelector(".favorite-title").textContent = movie.title;
            item.querySelector(".favorite-year").textContent = movie.year || "";
            item.querySelector(".favorite-genre").textContent = movie.genre;
            item.querySelector(".favorite-rating").textContent = movie.ratingText;

            return item;
        })
    );
}

function refreshFavoritesUI() {
    favoritesCount.textContent = favorites.length;

    featured.querySelectorAll(".movie-card").forEach((card) => {
        const movie = visible.find((m) => m.id === card.dataset.id);

        if (movie) {
            updateFavoriteButton(card.querySelector(".favorite-btn"), isFavorite(movie));
        }
    });

    updateDetailFavoriteButton();
    renderFavorites();
}

// ===================== Loading / searching =====================
async function loadFeatured() {
    lastAction = loadFeatured;
    setView("loading");

    const movies = await fetchCatalog().catch(() => null);

    if (!movies) {
        showError("Connection to the JSON server could not be established.");

        return;
    }

    catalog = movies;
    renderCatalog();
    openMovieFromUrl();
}

async function runSearch(query) {
    lastAction = () => runSearch(query);
    setView("loading");

    const movies = await fetchCatalog().catch(() => null);

    if (movies) catalog = movies;

    const needle = query.toLowerCase();

    // a. Ad tam eynidirse -> birbasa dialog
    const exactMovie = catalog.find((m) => m.title.toLowerCase() === needle);

    if (exactMovie) {
        if (searchResults) gridMode = false;
        renderCatalog();
        openDetail(exactMovie);

        return;
    }

    // b. Adi bu sozle baslayan filmler -> grid (Show more kimi), dialog yox
    const partialMatches = catalog.filter((m) =>
        m.title.toLowerCase().startsWith(needle)
    );

    if (partialMatches.length > 0) {
        showSearchResults(partialMatches);

        return;
    }

    // 2) Serverde yoxdursa OMDb API
    const data = await getMovieInfos(query).catch(() => null);

    if (!data) {
        showError("Something went wrong while searching. Please try again.");

        return;
    }

    if (data.Response !== "True") {
        renderSlider([]); // "No movies found"

        return;
    }

    const movie = Movie.fromOmdb(data);

    // 3) Tapilani oz serverimize yaz (tekrar yazmiriq)
    if (!catalog.some((m) => m.id === movie.id)) {
        const saved = await saveToServer(movie);
        if (saved) catalog.push(movie);
    }

    if (searchResults) gridMode = false;
    searchResults = null;
    renderSlider(catalog.length > 0 ? filterByGenre(catalog) : [movie]);
    openDetail(movie);
}

function showAllMovies() {
    gridMode = false;

    if (catalog.length > 0) {
        lastAction = loadFeatured;
        renderCatalog();
    }
    else {
        loadFeatured();
    }
}

// ===================== Search suggestions =====================
function hideSuggestions() {
    suggestionsList.hidden = true;
    suggestionsList.replaceChildren();
}

function renderSuggestions() {
    const query = searchInput.value.trim().toLowerCase();

    if (query === "") {
        hideSuggestions();

        return;
    }

    const matches = catalog
        .filter((m) => m.title.toLowerCase().startsWith(query))
        .slice(0, 6);

    if (matches.length === 0) {
        hideSuggestions();

        return;
    }

    suggestionsList.replaceChildren(
        ...matches.map((movie) => {
            const li = document.createElement("li");
            li.dataset.id = movie.id;

            const title = document.createElement("span");
            title.textContent = movie.title;

            const year = document.createElement("span");
            year.className = "suggestion-year";
            year.textContent = movie.year || "";

            li.append(title, year);

            return li;
        })
    );

    suggestionsList.hidden = false;
}

// ===================== Toast =====================
let toastTimer;

function showToast(message, type = "success") {
    clearTimeout(toastTimer);

    toast.textContent = message;
    toast.dataset.type = type;

    if (!toast.matches(":popover-open")) toast.showPopover();

    toastTimer = setTimeout(() => toast.hidePopover(), 2500);
}

// ===================== Show more (2 row grid + pagination) =====================
// CSS de grid-template-columns nece sutundursa, JS onu oxuyur
function getColumns() {
    return getComputedStyle(moviesGrid).gridTemplateColumns.split(" ").length;
}

function renderGrid() {
    const size = getColumns() * 2;

    // Umumi sehife sayı
    let pages = Math.ceil(visible.length / size);
    if (pages < 1) pages = 1;

    if (currentPage > pages) currentPage = pages;

    renderedSize = size;

    const start = (currentPage - 1) * size;
    const end = start + size;
    const pageMovies = visible.slice(start, end);

    moviesGrid.replaceChildren(...pageMovies.map(createCard));

    renderPagination(pages);
}

function renderPagination(pages) {
    pagination.hidden = pages <= 1;

    const createButton = (label, page, { disabled = false, active = false } = {}) => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.dataset.page = page;
        button.disabled = disabled;
        button.classList.toggle("active", active);

        return button;
    };

    const buttons = [createButton("‹", currentPage - 1, { disabled: currentPage === 1 })];

    for (let page = 1; page <= pages; page++) {
        buttons.push(createButton(page, page, { active: page === currentPage }));
    }

    buttons.push(createButton("›", currentPage + 1, { disabled: currentPage === pages }));

    pagination.replaceChildren(...buttons);
}

// ===================== Events: search =====================
searchForm.addEventListener("submit", (event) => {
    event.preventDefault();

    hideSuggestions();

    const query = searchInput.value.trim();

    if (query === "") {
        searchHint.hidden = true;
        showAllMovies();

        return;
    }

    if (query.length <= 2) {
        searchHint.hidden = false;

        return;
    }

    searchHint.hidden = true;

    runSearch(query);
});

searchInput.addEventListener("input", () => {
    const query = searchInput.value.trim();

    if (query.length > 2) searchHint.hidden = true;
    if (query === "") showAllMovies();

    renderSuggestions();
});

searchInput.addEventListener("focus", renderSuggestions);

suggestionsList.addEventListener("click", (event) => {
    const li = event.target.closest("li");
    if (!li) return;

    const movie = catalog.find((m) => m.id === li.dataset.id);
    if (!movie) return;

    searchInput.value = movie.title;
    searchHint.hidden = true;
    hideSuggestions();
    openDetail(movie);
});

retryBtn.addEventListener("click", () => lastAction());

// ===================== Events: filter =====================
filterBtn.addEventListener("click", () => toggleFilterPanel());

genreList.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-genre]");
    if (!button) return;

    selectGenre(button.dataset.genre);
});

// Bos yere klik edende suggestions ve filter paneli baglansin
document.addEventListener("click", (event) => {
    if (!searchForm.contains(event.target)) hideSuggestions();

    if (!filterPanel.hidden && !filterBox.contains(event.target)) {
        toggleFilterPanel(false);
    }
});

// ===================== Events: slider =====================
prevBtn.addEventListener("click", () => slide(-1));
nextBtn.addEventListener("click", () => slide(1));

slider.addEventListener("mouseenter", () => { sliderHovered = true; });
slider.addEventListener("mouseleave", () => { sliderHovered = false; });

// Slider ve grid kartlarina klik (event delegation)
featured.addEventListener("click", (event) => {
    const card = event.target.closest(".movie-card");
    if (!card) return;

    const movie = visible.find((m) => m.id === card.dataset.id);
    if (!movie) return;

    if (event.target.closest(".favorite-btn")) toggleFavorite(movie);
    else openDetail(movie);
});

// ===================== Events: show more =====================
showMoreBtn.addEventListener("click", () => {
    gridMode = true;
    currentPage = 1;

    setView("content"); // grid gorunmelidir ki, sutun sayini oxuya bilek
    renderGrid();
});

backSliderBtn.addEventListener("click", () => {
    gridMode = false;
    sliderHovered = false;

    if (searchResults) {
        // axtarisdan cixib butun kataloqa qayit
        searchHint.hidden = true;
        searchInput.value = "";
        renderCatalog();
    }
    else {
        setView("content");
        track.scrollTo({ left: 0, behavior: "instant" });
    }
});

pagination.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-page]");
    if (!button || button.disabled) return;

    currentPage = Number(button.dataset.page);
    renderGrid();
});

// Ekran olcusu deyisib sutun sayi deyisibse, sehifeleme yeniden hesablanir
window.addEventListener("resize", () => {
    if (gridMode && !moviesGrid.hidden && getColumns() * 2 !== renderedSize) {
        renderGrid();
    }
});

// ===================== Events: dialogs =====================
// Detail dialoqdaki favorite duymesi
detailFavoriteBtn.addEventListener("click", () => {
    if (currentMovie) toggleFavorite(currentMovie);
});

movieDialog.addEventListener("close", () => {
    currentMovie = null;
    openedFromFavorites = false;
    backBtn.hidden = true;
    setUrlMovieId(null);
});

backBtn.addEventListener("click", () => {
    movieDialog.close();
    renderFavorites();
    favoritesDialog.showModal();
});

favoritesBtn.addEventListener("click", () => {
    renderFavorites();
    favoritesDialog.showModal();
});

favoritesList.addEventListener("click", (event) => {
    const item = event.target.closest(".favorite-item");
    if (!item) return;

    const movie = favorites.find((m) => m.id === item.dataset.id);
    if (!movie) return;

    openedFromFavorites = true;
    favoritesDialog.close();
    openDetail(movie);
});

document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.querySelectorAll("[data-close]").forEach((btn) =>
        btn.addEventListener("click", () => dialog.close())
    );

    dialog.addEventListener("click", (event) => {
        if (event.target !== dialog) return;

        const rect = dialog.getBoundingClientRect();
        const outside =
            event.clientX < rect.left || event.clientX > rect.right ||
            event.clientY < rect.top || event.clientY > rect.bottom;

        if (outside) dialog.close();
    });
});

// ===================== Drag & Drop =====================
const isMovieDrag = (event) => event.dataTransfer.types.includes("text/plain");

featured.addEventListener("dragstart", (event) => {
    const card = event.target.closest(".movie-card");
    if (!card) return;

    event.dataTransfer.setData("text/plain", card.dataset.id);

    card.classList.add("dragging");
    sliderHovered = true;
});

featured.addEventListener("dragend", (event) => {
    event.target.closest(".movie-card")?.classList.remove("dragging");
    favoritesBtn.classList.remove("drag-over");

    sliderHovered = false;
});

favoritesBtn.addEventListener("dragover", (event) => {
    if (!isMovieDrag(event)) return;

    event.preventDefault();

    favoritesBtn.classList.add("drag-over");
});

favoritesBtn.addEventListener("dragleave", (event) => {
    if (!favoritesBtn.contains(event.relatedTarget)) {
        favoritesBtn.classList.remove("drag-over");
    }
});

favoritesBtn.addEventListener("drop", (event) => {
    if (!isMovieDrag(event)) return;

    event.preventDefault();
    favoritesBtn.classList.remove("drag-over");

    const id = event.dataTransfer.getData("text/plain");
    const movie = [...visible, ...catalog].find((m) => m.id === id);

    if (!movie) return;

    if (addFavorite(movie)) {
        showToast(`"${movie.title}" added to favorites`);
    }
    else {
        showToast(`"${movie.title}" is already in favorites`, "info");
    }
});

// ===================== Init =====================
refreshFavoritesUI();
loadFeatured();
startAutoSlide();