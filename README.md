# Weatherly | Premium Weather Dashboard

Weatherly is a complete, responsive, and visually stunning weather dashboard built with HTML5, vanilla CSS3 (utilizing modern glassmorphism, responsive CSS grid layouts, and tailored HSL color schemas), and modular JavaScript ES6+. It connects with the **OpenWeatherMap API** to fetch real-time weather and forecast data, featuring dynamically changing themes based on the weather, responsive layout shifting, caching, favorite cities storage, and autocomplete searching.

## Features

- 🌤️ **Real-Time Weather Metrics**: Displays temperature, condition description, highs/lows, feels-like, wind speed, humidity, pressure, visibility, sunrise, and sunset times.
- 📅 **5-Day Forecast**: Visualizes a clean daily weather breakdown calculated using targeted midday weather statuses for representing conditions.
- 🔍 **Autocomplete Search System**: Implements a debounced city input query resolving names into locations via the OpenWeatherMap Geocoding API.
- ⭐ **Favorites Panel**: Save favorite locations using `localStorage`. Quickly reload locations or delete entries using the interactive sidebar panel.
- 🔄 **Celsius & Fahrenheit Toggling**: Client-side temperature and unit conversion to instant updates without triggering redundant network calls.
- ⚡ **Local Storage Cache**: Prevents duplicate server queries by caching results locally. Stores queries with a 10-minute cache expiration duration.
- 📍 **Browser Geolocation**: Features one-click location queries using the HTML5 Geolocation API, handling user rejection or timeouts gracefully.
- 🌓 **Theme Toggler**: Allows transitioning between premium Dark and Light theme presets, saving user preferences automatically.
- 📱 **Fluid Responsive Layout**: Shuts out horizontal scrollings by reorganizing sections from double columns on laptops into stack panels on tablet/mobile screens.
- ⏳ **Loading Skeleton Animations**: Displays custom-shimmering skeleton overlays during loading.
- 🔗 **Browser Share Integration**: Shares a summarized weather report using the browser's Web Share API (with clipboard copy fallback).

---

## Technology Stack

- **Core Structure**: HTML5 (Semantic and ARIA-accessible markup)
- **Styling Layer**: Vanilla CSS3 Custom Variables (HSL colors, Glassmorphism gradients, pure CSS weather icon rendering animations, CSS Grid / Flexbox, Media Queries)
- **Engine Logic**: JavaScript ES6+ (Modular imports, Async/Await Fetch calls, AbortController timeout limits, DOM caching, Debounce handlers)
- **API Provider**: OpenWeatherMap API (Current Weather, 5-Day Forecast, Geocoding API)

---

## Project Structure

```text
week4-weather-app/
│
├── index.html                  # Semantic application layout & settings modal
│
├── css/
│   ├── style.css               # Design system tokens, glass utilities, elements
│   ├── weather-icons.css       # Pure CSS/SVG animated weather icon components
│   └── responsive.css          # Media queries and touch targets for mobile viewporting
│
├── js/
│   ├── app.js                  # Main controller, event listeners, search flow
│   ├── weatherService.js       # Asynchronous API fetch layers and cache wrappers
│   ├── ui.js                   # DOM updates, layouts, conversion updates, modals
│   ├── storage.js              # LocalStorage handling: favorites, cache, units, theme
│   └── config.js               # API endpoints, cache settings, API key resolution
│
├── assets/                     # Dynamic artifacts, media, or branding assets
│
├── README.md                   # Full codebase description & usage guides
├── .env.example                # Sample environment instructions for developers
└── .gitignore                  # Prevents committing API keys or environment states
```

---

## API Configuration

To pull real weather records:
1. Register on the [OpenWeatherMap Portal](https://openweathermap.org/).
2. Navigate to your profile area and generate a free API Key.
3. The dashboard is configured to read keys locally. When launching the page for the first time, click **Configure API Key** (or the Settings icon in the header) and enter your key. It is securely saved inside your local browser cache (`localStorage`).

### Important Developer Note on Security
> [!WARNING]
> Because this is a frontend-only application running in the client browser, API requests are made directly from the user's browser. As a result, the API key is visible inside browser networking logs. 
> For **production systems**, always route API queries through a backend proxy server to fully secure keys and implement request limits.

---

## Component Architecture & Data Flow

```text
       [ USER VIEW ]
             │
      (Search / Location)
             │
         [ app.js ]
             │
   (Queries cache or initiates API) ──> [ storage.js ] (localStorage cache)
             │
      [ weatherService.js ]
             │
        [ Fetch API ] <──> [ OpenWeatherMap Server ]
             │
     (JSON Processed Data)
             │
         [ ui.js ]
             │
   (Dynamic weather background + CSS Icons render)
             │
       [ USER VIEW ]
```

---

## Installation & How to Run

1. Clone or download this project repository.
2. Open `index.html` directly in your browser, or spin up a local development server for module support:
   ```bash
   # Using VS Code: Right click index.html and select "Open with Live Server"
   # Or using Node.js:
   npx serve .
   ```
3. Open `http://localhost:3000` (or similar) in your browser.
4. Set your OpenWeatherMap API Key in the settings dialog.

---

## Future Improvements

- Add air quality indexes (AQI).
- Add support for weather radar/maps using OpenWeatherMap Map layer overlays.
- Set up automated timezone translations for local clocks of searched cities.

---

## Author

**Sahil**  
*Front-End Integration Project — Weather Application*
