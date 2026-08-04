/**
 * Configuration manager for the Weather Application.
 * Manages API keys, endpoints, and cache settings.
 */
const CONFIG = {
    // Developers can place their API key here for testing,
    // though the UI will prompt users to enter their key which is saved in localStorage.
    DEFAULT_API_KEY: '79a494a9533080c4f66098ca1ee297cf',

    // OpenWeatherMap API Endpoints
    API_BASE_URL: 'https://api.openweathermap.org/data/2.5',
    GEO_BASE_URL: 'https://api.openweathermap.org/geo/1.0',

    // Caching configuration
    CACHE_DURATION: 10 * 60 * 1000, // 10 minutes in milliseconds

    /**
     * Retrieves the API key, searching in localStorage first, then falling back to the default.
     * @returns {string} The active OpenWeatherMap API key.
     */
    getApiKey() {
        return localStorage.getItem('weather_app_api_key') || this.DEFAULT_API_KEY;
    },

    /**
     * Saves the API key to localStorage.
     * @param {string} key - The OpenWeatherMap API key.
     */
    setApiKey(key) {
        if (key && key.trim()) {
            localStorage.setItem('weather_app_api_key', key.trim());
        } else {
            localStorage.removeItem('weather_app_api_key');
        }
    },

    /**
     * Checks if a valid API key exists.
     * @returns {boolean} True if an API key is configured.
     */
    hasApiKey() {
        const key = this.getApiKey();
        return typeof key === 'string' && key.trim().length > 0;
    }
};

export default CONFIG;
