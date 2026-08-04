import CONFIG from './config.js';

const STORAGE_KEYS = {
    FAVORITES: 'weather_app_favorites',
    THEME: 'weather_app_theme',
    UNIT: 'weather_app_unit',
    CACHE_PREFIX: 'weather_cache_'
};

/**
 * StorageManager deals with localStorage queries, favorites management,
 * cache handling with expiration times, and theme/unit preferences.
 */
const StorageManager = {
    /**
     * Retrieve list of favorite cities.
     * Each city is stored as an object: { name, country, lat, lon }
     * @returns {Array<Object>} The array of favorite city objects.
     */
    getFavorites() {
        const favs = localStorage.getItem(STORAGE_KEYS.FAVORITES);
        return favs ? JSON.parse(favs) : [];
    },

    /**
     * Adds a city to the favorite list.
     * @param {Object} cityObj - City details containing name, country, lat, lon.
     * @returns {boolean} True if added, false if already exists.
     */
    addFavorite(cityObj) {
        if (!cityObj || !cityObj.name) return false;
        
        const favs = this.getFavorites();
        // Check if already in favorites by name or close coordinates
        const exists = favs.some(f => 
            f.name.toLowerCase() === cityObj.name.toLowerCase() && 
            f.country.toLowerCase() === cityObj.country.toLowerCase()
        );

        if (!exists) {
            favs.push({
                name: cityObj.name,
                country: cityObj.country,
                lat: cityObj.lat,
                lon: cityObj.lon
            });
            localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(favs));
            return true;
        }
        return false;
    },

    /**
     * Removes a city from favorites.
     * @param {string} name - City name.
     * @param {string} country - Country code.
     */
    removeFavorite(name, country) {
        let favs = this.getFavorites();
        favs = favs.filter(f => !(
            f.name.toLowerCase() === name.toLowerCase() && 
            f.country.toLowerCase() === country.toLowerCase()
        ));
        localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(favs));
    },

    /**
     * Check if a city is in favorites.
     * @param {string} name - City name.
     * @param {string} country - Country code.
     * @returns {boolean} True if favorite.
     */
    isFavorite(name, country) {
        const favs = this.getFavorites();
        return favs.some(f => 
            f.name.toLowerCase() === name.toLowerCase() && 
            f.country.toLowerCase() === country.toLowerCase()
        );
    },

    /**
     * Fetch a cached weather/forecast entry.
     * @param {string} key - Unique cache key.
     * @returns {Object|null} Cached data or null if missing or expired.
     */
    getCache(key) {
        const cached = localStorage.getItem(STORAGE_KEYS.CACHE_PREFIX + key);
        if (!cached) return null;

        try {
            const entry = JSON.parse(cached);
            const age = Date.now() - entry.timestamp;
            if (age < CONFIG.CACHE_DURATION) {
                return entry.data;
            } else {
                // Remove expired cache
                this.removeCache(key);
            }
        } catch (e) {
            console.error('Failed to parse cache entry:', e);
            this.removeCache(key);
        }
        return null;
    },

    /**
     * Store a response in the cache with a timestamp.
     * @param {string} key - Unique cache key.
     * @param {Object} data - The API response data to store.
     */
    setCache(key, data) {
        const entry = {
            timestamp: Date.now(),
            data: data
        };
        localStorage.setItem(STORAGE_KEYS.CACHE_PREFIX + key, JSON.stringify(entry));
    },

    /**
     * Evict key from cache.
     * @param {string} key - Unique cache key.
     */
    removeCache(key) {
        localStorage.removeItem(STORAGE_KEYS.CACHE_PREFIX + key);
    },

    /**
     * Purge all cached weather data from localStorage.
     */
    clearAllCache() {
        Object.keys(localStorage).forEach(key => {
            if (key.startsWith(STORAGE_KEYS.CACHE_PREFIX)) {
                localStorage.removeItem(key);
            }
        });
    },

    /**
     * Get preferred theme setting.
     * @returns {string} 'light' or 'dark'. Defaults to 'dark'.
     */
    getTheme() {
        return localStorage.getItem(STORAGE_KEYS.THEME) || 'dark';
    },

    /**
     * Set preferred theme setting.
     * @param {string} theme - 'light' or 'dark'.
     */
    setTheme(theme) {
        localStorage.setItem(STORAGE_KEYS.THEME, theme);
    },

    /**
     * Get preferred unit system ('C' for Celsius, 'F' for Fahrenheit).
     * @returns {string} The active unit.
     */
    getUnit() {
        return localStorage.getItem(STORAGE_KEYS.UNIT) || 'C';
    },

    /**
     * Set preferred unit system.
     * @param {string} unit - 'C' or 'F'.
     */
    setUnit(unit) {
        if (unit === 'C' || unit === 'F') {
            localStorage.setItem(STORAGE_KEYS.UNIT, unit);
        }
    }
};

export default StorageManager;
