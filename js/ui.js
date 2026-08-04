import StorageManager from './storage.js';

/**
 * UIManager orchestrates DOM updates, loading/error state displays,
 * unit scaling calculations, custom weather icon rendering, and modal visibility.
 */
class UIManager {
    constructor() {
        this.cacheDOM();
        this.currentWeatherData = null; // Store fetched data locally for unit-toggle conversions
        
        // Leaflet Map state variables
        this.map = null;
        this.marker = null;
        this.baseLayer = null;
        this.weatherLayer = null;
        this.activeMapLayerType = 'temp_new'; // default overlay
    }

    /**
     * Cache all interactive DOM elements to optimize performance.
     */
    cacheDOM() {
        // Layout Elements
        this.body = document.body;
        this.dashboard = document.getElementById('weather-dashboard');
        this.skeleton = document.getElementById('weather-skeleton');
        this.loadingOverlay = document.getElementById('loading-overlay');
        this.errorContainer = document.getElementById('error-container');
        this.errorMessage = document.getElementById('error-message');
        
        // Search & Autocomplete
        this.searchInput = document.getElementById('input-search');
        this.searchSuggestions = document.getElementById('search-suggestions');
        this.suggestionsList = document.getElementById('suggestions-list');
        
        // Header Controls
        this.themeIcon = document.getElementById('theme-icon');
        this.unitToggle = document.getElementById('toggle-unit');
        this.unitC = document.getElementById('unit-c');
        this.unitF = document.getElementById('unit-f');
        
        // Favorites
        this.favoritesContainer = document.getElementById('favorites-container');
        this.btnFavoriteToggle = document.getElementById('btn-fav-toggle');
        
        // Weather Hero Card Elements
        this.cityName = document.getElementById('current-city-name');
        this.dateString = document.getElementById('current-date-string');
        this.currentTemp = document.getElementById('current-temp');
        this.conditionText = document.getElementById('current-condition-text');
        this.currentIconBox = document.getElementById('current-icon-box');
        this.tempMax = document.getElementById('current-temp-max');
        this.tempMin = document.getElementById('current-temp-min');
        this.feelsLike = document.getElementById('current-feels-like');
        
        // Detail Grid Values
        this.valHumidity = document.getElementById('val-humidity');
        this.valWind = document.getElementById('val-wind');
        this.valPressure = document.getElementById('val-pressure');
        this.valVisibility = document.getElementById('val-visibility');
        this.valSunrise = document.getElementById('val-sunrise');
        this.valSunset = document.getElementById('val-sunset');
        
        // Forecast & Hourly
        this.forecastContainer = document.getElementById('forecast-container');
        this.hourlyForecastContainer = document.getElementById('hourly-forecast-container');
        
        // Settings Modal
        this.modalSettings = document.getElementById('modal-key-settings');
        this.modalInputKey = document.getElementById('input-api-key');
        
        // Map Control Buttons
        this.btnMapTemp = document.getElementById('btn-map-temp');
        this.btnMapPrecip = document.getElementById('btn-map-precipitation');
        this.btnMapClouds = document.getElementById('btn-map-clouds');
        this.btnMapWind = document.getElementById('btn-map-wind');
        this.btnMapPressure = document.getElementById('btn-map-pressure');
    }

    /**
     * Shows the loading skeletons while loading data.
     */
    showLoading() {
        this.dashboard.classList.add('hidden');
        this.errorContainer.classList.add('hidden');
        this.loadingOverlay.style.display = 'flex';
        this.skeleton.classList.remove('hidden');
    }

    /**
     * Hides all loading skeletons and indicators.
     */
    hideLoading() {
        this.loadingOverlay.style.display = 'none';
        this.skeleton.classList.add('hidden');
    }

    /**
     * Renders a custom error panel.
     * @param {string} errorType - Friendly error tag to resolve description.
     */
    showError(errorType) {
        this.hideLoading();
        this.dashboard.classList.add('hidden');
        this.errorContainer.classList.remove('hidden');

        let msg = 'An unexpected error occurred. Please check your connection and try again.';
        switch (errorType) {
            case 'API_KEY_MISSING':
                msg = 'OpenWeatherMap API Key is missing. Click the Settings gear in the header to configure it.';
                break;
            case 'API_KEY_INVALID':
                msg = 'The configured API Key is invalid. Please verify and input a valid key.';
                break;
            case 'CITY_NOT_FOUND':
                msg = "We couldn't locate that city. Please verify spelling or try another location.";
                break;
            case 'API_RATE_LIMIT':
                msg = 'API Rate limit exceeded. Please try again in a few moments.';
                break;
            case 'TIMEOUT':
                msg = 'The server request timed out. Please check your internet link and try again.';
                break;
            case 'NETWORK_FAILURE':
                msg = 'Network connection failed. Check your local internet connectivity.';
                break;
            case 'GEOLOCATION_DENIED':
                msg = 'Location detection was blocked. Allow access in your browser or search manually.';
                break;
            case 'GEOLOCATION_UNSUPPORTED':
                msg = 'Your browser does not support automatic location detection.';
                break;
        }
        this.errorMessage.textContent = msg;
    }

    /**
     * Formats temperature values dynamically.
     * @param {number} celsius - Temperature in Celsius.
     * @param {string} unit - Scale indicator ('C' or 'F').
     * @param {boolean} includeSymbol - If true, appends unit sign.
     * @returns {string} Formatted string.
     */
    formatTemp(celsius, unit, includeSymbol = true) {
        if (unit === 'F') {
            const fahrenheit = (celsius * 9) / 5 + 32;
            return `${Math.round(fahrenheit)}${includeSymbol ? '°F' : '°'}`;
        }
        return `${Math.round(celsius)}${includeSymbol ? '°C' : '°'}`;
    }

    /**
     * Formats wind speed values based on units.
     * @param {number} speedMs - Wind speed in meters per second.
     * @param {string} unit - 'C' (metric => m/s) or 'F' (imperial => mph).
     * @returns {string} Formatted wind speed.
     */
    formatWind(speedMs, unit) {
        if (unit === 'F') {
            const mph = speedMs * 2.237;
            return `${mph.toFixed(1)} mph`;
        }
        return `${speedMs.toFixed(1)} m/s`;
    }

    /**
     * Formats visibility values.
     * @param {number|null} visibilityKm - Visibility in km.
     * @param {string} unit - C (metric => km) or F (imperial => mi).
     * @returns {string} Formatted visibility.
     */
    formatVisibility(visibilityKm, unit) {
        if (visibilityKm === null) return 'N/A';
        if (unit === 'F') {
            const miles = visibilityKm * 0.6214;
            return `${miles.toFixed(1)} mi`;
        }
        return `${visibilityKm.toFixed(1)} km`;
    }

    /**
     * Generates pure CSS weather icon components according to condition codes.
     * @param {number} code - OpenWeatherMap condition id.
     * @returns {string} HTML string representing the weather icon.
     */
    getWeatherIconHTML(code) {
        if (code >= 200 && code < 300) {
            // Thunderstorm
            return `<div class="wi-thunderstorm" role="img" aria-label="Thunderstorm">
                        <div class="wi-thunderstorm-cloud"></div>
                        <div class="wi-lightning"></div>
                    </div>`;
        } else if (code >= 300 && code < 600) {
            // Drizzle / Rain
            return `<div class="wi-rain" role="img" aria-label="Rain">
                        <div class="wi-rain-cloud"></div>
                        <div class="wi-rain-drops">
                            <div class="wi-drop"></div>
                            <div class="wi-drop"></div>
                            <div class="wi-drop"></div>
                            <div class="wi-drop"></div>
                            <div class="wi-drop"></div>
                        </div>
                    </div>`;
        } else if (code >= 600 && code < 700) {
            // Snow
            return `<div class="wi-snow" role="img" aria-label="Snow">
                        <div class="wi-snow-cloud"></div>
                        <div class="wi-snowflakes">
                            <div class="wi-flake"></div>
                            <div class="wi-flake"></div>
                            <div class="wi-flake"></div>
                            <div class="wi-flake"></div>
                            <div class="wi-flake"></div>
                        </div>
                    </div>`;
        } else if (code >= 700 && code < 800) {
            // Atmosphere (Mist, Fog, Haze)
            return `<div class="wi-mist" role="img" aria-label="Mist">
                        <div class="wi-mist-line"></div>
                        <div class="wi-mist-line"></div>
                        <div class="wi-mist-line"></div>
                    </div>`;
        } else if (code === 800) {
            // Clear
            return `<div class="wi-clear" role="img" aria-label="Clear Sky"></div>`;
        } else {
            // Clouds (801-804)
            return `<div class="wi-clouds" role="img" aria-label="Cloudy"></div>`;
        }
    }

    /**
     * Maps weather conditions to dynamic background styling classes on <body>.
     * @param {number} code - Weather condition code.
     * @param {string} iconName - Weather icon string (ends in 'd' or 'n').
     */
    updateBackgroundTheme(code, iconName) {
        // Clear old weather classes
        this.body.className = this.body.className
            .split(' ')
            .filter(c => !c.startsWith('weather-bg-'))
            .join(' ');

        const isNight = iconName.endsWith('n');
        
        let bgClass = 'weather-bg-clouds';
        if (code >= 200 && code < 300) bgClass = 'weather-bg-thunderstorm';
        else if (code >= 300 && code < 600) bgClass = 'weather-bg-rain';
        else if (code >= 600 && code < 700) bgClass = 'weather-bg-snow';
        else if (code >= 700 && code < 800) bgClass = 'weather-bg-mist';
        else if (code === 800) bgClass = isNight ? 'weather-bg-clear-night' : 'weather-bg-clear-day';

        this.body.classList.add(bgClass);
    }

    /**
     * Renders loaded current weather and details into DOM.
     * @param {Object} data - Clean combined weather and forecast data.
     */
    renderWeather(data) {
        this.hideLoading();
        this.currentWeatherData = data;
        this.errorContainer.classList.add('hidden');
        this.dashboard.classList.remove('hidden');

        // Leaflet Map invalidateSize bug prevention
        // Since dashboard was hidden, map might render incorrectly. Force invalidateSize on display.
        if (this.map) {
            setTimeout(() => {
                this.map.invalidateSize();
            }, 100);
        }

        const current = data.current;
        const activeUnit = StorageManager.getUnit();

        // Location & Time
        this.cityName.textContent = `${current.name}, ${current.country}`;
        
        // Calculate date string matching target location time (accounting for shifted offset)
        const localTimeShifted = new Date(current.dt + current.timezone * 1000);
        this.dateString.textContent = localTimeShifted.toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
            timeZone: 'UTC' // Prevent double-shifting based on developer host OS timezone
        });

        // Current Temp details
        this.currentTemp.textContent = this.formatTemp(current.temp, activeUnit, false);
        this.conditionText.textContent = current.conditionText;
        
        // Render Custom CSS Icon
        this.currentIconBox.innerHTML = this.getWeatherIconHTML(current.conditionCode);
        
        // Temperature Highs and Lows
        this.tempMax.textContent = this.formatTemp(current.tempMax, activeUnit);
        this.tempMin.textContent = this.formatTemp(current.tempMin, activeUnit);
        this.feelsLike.textContent = this.formatTemp(current.feelsLike, activeUnit);

        // Core Metrics Grid
        this.valHumidity.textContent = `${current.humidity}%`;
        this.valWind.textContent = this.formatWind(current.windSpeed, activeUnit);
        this.valPressure.textContent = `${current.pressure} hPa`;
        this.valVisibility.textContent = this.formatVisibility(current.visibility, activeUnit);

        // Sun rise and set
        const formatSunTime = (timestampMs) => {
            if (!timestampMs) return 'N/A';
            // Offset shift sunrise/sunset to local target time
            const sunShifted = new Date(timestampMs + current.timezone * 1000);
            return sunShifted.toLocaleTimeString('en-US', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
                timeZone: 'UTC'
            });
        };
        this.valSunrise.textContent = formatSunTime(current.sunrise);
        this.valSunset.textContent = formatSunTime(current.sunset);

        // Toggle favorite star highlight state
        const isFav = StorageManager.isFavorite(current.name, current.country);
        if (isFav) {
            this.btnFavoriteToggle.classList.add('active');
        } else {
            this.btnFavoriteToggle.classList.remove('active');
        }

        // Apply Dynamic theme styling depending on weather status
        this.updateBackgroundTheme(current.conditionCode, current.icon);

        // Render hourly forecast carousel
        this.renderHourlyForecast(data.hourly, activeUnit);

        // Render 5-day forecast panel
        this.renderForecast(data.forecast, activeUnit);

        // Update / Initialize Leaflet map radar
        this.updateMap(current.lat, current.lon);
    }

    /**
     * Render the 5-day forecast cards.
     * @param {Array<Object>} forecast - Processed forecast items.
     * @param {string} unit - 'C' or 'F'.
     */
    renderForecast(forecast, unit) {
        this.forecastContainer.innerHTML = '';
        
        forecast.forEach(day => {
            const card = document.createElement('div');
            card.className = 'forecast-card';
            card.innerHTML = `
                <span class="forecast-day">${day.dayOfWeek}</span>
                <span class="forecast-date">${day.formattedDate}</span>
                <div class="weather-icon-wrapper">
                    ${this.getWeatherIconHTML(day.conditionCode)}
                </div>
                <div class="forecast-temps">
                    <span class="temp-max-val">${this.formatTemp(day.tempMax, unit)}</span>
                    <span class="temp-min-val">${this.formatTemp(day.tempMin, unit)}</span>
                </div>
                <span class="forecast-cond">${day.conditionText}</span>
            `;
            this.forecastContainer.appendChild(card);
        });
    }

    /**
     * Refreshes the display of temperatures instantly when the unit is toggled.
     * Prevents making another API request.
     */
    refreshTemperatures() {
        if (!this.currentWeatherData) return;
        const data = this.currentWeatherData;
        const current = data.current;
        const activeUnit = StorageManager.getUnit();

        // Current weather
        this.currentTemp.textContent = this.formatTemp(current.temp, activeUnit, false);
        this.tempMax.textContent = this.formatTemp(current.tempMax, activeUnit);
        this.tempMin.textContent = this.formatTemp(current.tempMin, activeUnit);
        this.feelsLike.textContent = this.formatTemp(current.feelsLike, activeUnit);

        // Metrics conversions
        this.valWind.textContent = this.formatWind(current.windSpeed, activeUnit);
        this.valVisibility.textContent = this.formatVisibility(current.visibility, activeUnit);

        // Hourly
        this.renderHourlyForecast(data.hourly, activeUnit);

        // Forecast
        this.renderForecast(data.forecast, activeUnit);
    }

    /**
     * Render the 24-hour hourly forecast carousel cards.
     * @param {Array<Object>} hourly - Processed hourly forecast data.
     * @param {string} unit - 'C' or 'F'.
     */
    renderHourlyForecast(hourly, unit) {
        this.hourlyForecastContainer.innerHTML = '';
        
        hourly.forEach(item => {
            const card = document.createElement('div');
            card.className = 'hourly-card';
            card.innerHTML = `
                <span class="hourly-time">${item.timeStr}</span>
                <div class="weather-icon-wrapper">
                    ${this.getWeatherIconHTML(item.conditionCode)}
                </div>
                <span class="hourly-temp">${this.formatTemp(item.temp, unit)}</span>
            `;
            this.hourlyForecastContainer.appendChild(card);
        });
    }

    /**
     * Initializes the Leaflet map and configures layers.
     * @param {number} lat - Latitude.
     * @param {number} lon - Longitude.
     */
    initMap(lat, lon) {
        const activeTheme = StorageManager.getTheme();
        
        // Setup Map Center & Zoom
        this.map = L.map('map', { zoomControl: true }).setView([lat, lon], 5);
        
        // Base tile layer depending on active theme (CartoDB Dark Matter / Positron)
        const tileUrl = activeTheme === 'dark' 
            ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' 
            : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
            
        this.baseLayer = L.tileLayer(tileUrl, {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
            subdomains: 'abcd',
            maxZoom: 20
        }).addTo(this.map);

        // Add standard marker
        this.marker = L.marker([lat, lon]).addTo(this.map);

        // Add weather overlay layer (from OpenWeatherMap)
        this.updateWeatherMapOverlay();
    }

    /**
     * Updates coordinates, moves marker, updates theme tiles, and triggers size recalculation.
     * @param {number} lat - Latitude.
     * @param {number} lon - Longitude.
     */
    updateMap(lat, lon) {
        if (!this.map) {
            this.initMap(lat, lon);
            return;
        }

        const activeTheme = StorageManager.getTheme();
        
        // Update marker & view
        this.marker.setLatLng([lat, lon]);
        this.map.setView([lat, lon], 5);

        // Refresh base tiles theme matching
        const tileUrl = activeTheme === 'dark' 
            ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' 
            : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
        this.baseLayer.setUrl(tileUrl);

        // Refresh size
        setTimeout(() => {
            this.map.invalidateSize();
        }, 100);
    }

    /**
     * Updates the active weather map overlay tile layer from OpenWeatherMap.
     */
    updateWeatherMapOverlay() {
        if (!this.map) return;

        // Retrieve API Key
        const apiKey = localStorage.getItem('weather_app_api_key') || '';
        if (!apiKey) return;

        // Evict old weather layer if exists
        if (this.weatherLayer) {
            this.map.removeLayer(this.weatherLayer);
        }

        // Add OWM Tile Overlay
        const overlayUrl = `https://tile.openweathermap.org/map/${this.activeMapLayerType}/{z}/{x}/{y}.png?appid=${apiKey}`;
        
        this.weatherLayer = L.tileLayer(overlayUrl, {
            maxZoom: 18,
            opacity: 0.75,
            attribution: 'Map data &copy; <a href="https://openweathermap.org">OpenWeatherMap</a>'
        }).addTo(this.map);
    }

    /**
     * Swaps the active weather layer overlay.
     * @param {string} layerType - Overlay layer type.
     */
    setMapWeatherLayer(layerType) {
        this.activeMapLayerType = layerType;
        this.updateWeatherMapOverlay();

        // Update active class indicators
        const buttons = [
            { id: 'btn-map-temp', type: 'temp_new' },
            { id: 'btn-map-precipitation', type: 'precipitation_new' },
            { id: 'btn-map-clouds', type: 'clouds_new' },
            { id: 'btn-map-wind', type: 'wind_new' },
            { id: 'btn-map-pressure', type: 'pressure_new' }
        ];

        buttons.forEach(btnInfo => {
            const btnEl = document.getElementById(btnInfo.id);
            if (!btnEl) return;
            if (btnInfo.type === this.activeMapLayerType) {
                btnEl.classList.add('active');
            } else {
                btnEl.classList.remove('active');
            }
        });
    }

    /**
     * Render suggestions dropdown list.
     * @param {Array<Object>} suggestions - Autocomplete recommendations.
     */
    renderSuggestions(suggestions) {
        this.suggestionsList.innerHTML = '';
        if (suggestions.length === 0) {
            this.hideSuggestions();
            return;
        }

        suggestions.forEach((item, index) => {
            const li = document.createElement('li');
            li.className = 'autocomplete-item';
            li.setAttribute('role', 'option');
            li.setAttribute('id', `suggestion-${index}`);
            li.dataset.lat = item.lat;
            li.dataset.lon = item.lon;
            li.dataset.name = item.name;
            li.dataset.country = item.country;

            const sub = item.state ? `${item.state}, ${item.country}` : item.country;
            li.innerHTML = `
                <span class="city-name">${item.name}</span>
                <span class="region-country">${sub}</span>
            `;
            this.suggestionsList.appendChild(li);
        });

        this.searchSuggestions.style.display = 'block';
    }

    hideSuggestions() {
        this.searchSuggestions.style.display = 'none';
        this.suggestionsList.innerHTML = '';
    }

    /**
     * Populate favorites sidebar panel.
     */
    renderFavorites() {
        const favorites = StorageManager.getFavorites();
        this.favoritesContainer.innerHTML = '';

        if (favorites.length === 0) {
            this.favoritesContainer.innerHTML = `
                <div class="empty-favorites">
                    No favorite cities saved yet.<br>Click the star icon to add one!
                </div>`;
            return;
        }

        favorites.forEach(fav => {
            const item = document.createElement('div');
            item.className = 'favorite-item';
            item.dataset.lat = fav.lat;
            item.dataset.lon = fav.lon;
            item.dataset.name = fav.name;
            item.dataset.country = fav.country;

            item.innerHTML = `
                <div class="favorite-item-info">
                    <span class="favorite-item-name">${fav.name}</span>
                    <span class="favorite-item-country">${fav.country}</span>
                </div>
                <button class="btn-remove-favorite" title="Remove Favorite" aria-label="Remove ${fav.name} from Favorites">
                    <svg viewBox="0 0 24 24">
                        <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/>
                    </svg>
                </button>
            `;
            this.favoritesContainer.appendChild(item);
        });
    }

    /**
     * Toggle Settings Modal.
     */
    openSettingsModal() {
        const currentKey = StorageManager.getTheme(); // wait, api key is loaded from local storage via config
        this.modalInputKey.value = localStorage.getItem('weather_app_api_key') || '';
        this.modalSettings.classList.add('active');
        this.modalInputKey.focus();
    }

    closeSettingsModal() {
        this.modalSettings.classList.remove('active');
    }

    /**
     * Change unit toggle active state.
     * @param {string} unit - 'C' or 'F'.
     */
    updateUnitToggleState(unit) {
        if (unit === 'F') {
            this.unitF.classList.add('active');
            this.unitF.setAttribute('aria-checked', 'true');
            this.unitC.classList.remove('active');
            this.unitC.setAttribute('aria-checked', 'false');
        } else {
            this.unitC.classList.add('active');
            this.unitC.setAttribute('aria-checked', 'true');
            this.unitF.classList.remove('active');
            this.unitF.setAttribute('aria-checked', 'false');
        }
    }

    /**
     * Toggle theme icon paths/styles dynamically.
     * @param {string} theme - 'light' or 'dark'.
     */
    updateThemeUI(theme) {
        const root = document.documentElement;
        if (theme === 'light') {
            root.classList.remove('dark-theme');
            root.classList.add('light-theme');
            // Swap SVG content of Theme control to Sun icon
            this.themeIcon.innerHTML = `
                <path d="M12 7c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zM2 13h2c.55 0 1-.45 1-1s-.45-1-1-1H2c-.55 0-1 .45-1 1s.45 1 1 1zm18 0h2c.55 0 1-.45 1-1s-.45-1-1-1h-2c-.55 0-1 .45-1 1s.45 1 1 1zM11 2v2c0 .55.45 1 1 1s1-.45 1-1V2c0-.55-.45-1-1-1s-1 .45-1 1zm0 18v2c0 .55.45 1 1 1s1-.45 1-1v-2c0-.55-.45-1-1-1s-1 .45-1 1zM5.99 4.58c-.39-.39-1.03-.39-1.41 0s-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41L5.99 4.58zm12.37 12.37c-.39-.39-1.03-.39-1.41 0s-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41l-1.06-1.06zm1.06-12.37c-.39-.39-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06c.39-.39.39-1.03 0-1.41zm-12.37 12.37c-.39-.39-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06c.39-.39.39-1.03 0-1.41z"/>
            `;
        } else {
            root.classList.remove('light-theme');
            root.classList.add('dark-theme');
            // Swap SVG back to Moon icon
            this.themeIcon.innerHTML = `
                <path class="moon-path" d="M12.3 22h-.1c-5.5 0-10-4.5-10-10 0-4.8 3.5-8.9 8.2-9.8.6-.1 1.2.3 1.3.9.1.6-.2 1.2-.8 1.4-3.4 1-5.7 4.1-5.7 7.6 0 4.4 3.6 8 8 8 3.5 0 6.6-2.3 7.6-5.7.2-.6.8-.9 1.4-.8.6.1 1 .7.9 1.3-.9 4.7-5 8.1-9.8 8.1z"/>
            `;
        }
    }
}

export default UIManager;
