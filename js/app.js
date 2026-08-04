/* ==========================================================================
   SAFE STORAGE WRAPPER (Prevents SecurityError crashes on file:// sandboxes)
   ========================================================================== */
const SafeStorage = {
    _memoryStore: {},
    getItem(key) {
        try {
            return localStorage.getItem(key);
        } catch (e) {
            return this._memoryStore[key] || null;
        }
    },
    setItem(key, value) {
        try {
            localStorage.setItem(key, value);
        } catch (e) {
            this._memoryStore[key] = String(value);
        }
    },
    removeItem(key) {
        try {
            localStorage.removeItem(key);
        } catch (e) {
            delete this._memoryStore[key];
        }
    },
    keys() {
        try {
            return Object.keys(localStorage);
        } catch (e) {
            return Object.keys(this._memoryStore);
        }
    }
};

/* ==========================================================================
   CONFIG MODULE
   ========================================================================== */
const CONFIG = {
    DEFAULT_API_KEY: '79a494a9533080c4f66098ca1ee297cf',
    API_BASE_URL: 'https://api.openweathermap.org/data/2.5',
    GEO_BASE_URL: 'https://api.openweathermap.org/geo/1.0',
    CACHE_DURATION: 10 * 60 * 1000, // 10 minutes

    getApiKey() {
        return SafeStorage.getItem('weather_app_api_key') || this.DEFAULT_API_KEY;
    },
    setApiKey(key) {
        if (key && key.trim()) {
            SafeStorage.setItem('weather_app_api_key', key.trim());
        } else {
            SafeStorage.removeItem('weather_app_api_key');
        }
    },
    hasApiKey() {
        const key = this.getApiKey();
        return typeof key === 'string' && key.trim().length > 0;
    }
};

/* ==========================================================================
   STORAGE MODULE
   ========================================================================== */
const STORAGE_KEYS = {
    FAVORITES: 'weather_app_favorites',
    THEME: 'weather_app_theme',
    UNIT: 'weather_app_unit',
    CACHE_PREFIX: 'weather_cache_'
};

const StorageManager = {
    getFavorites() {
        const favs = SafeStorage.getItem(STORAGE_KEYS.FAVORITES);
        return favs ? JSON.parse(favs) : [];
    },
    addFavorite(cityObj) {
        if (!cityObj || !cityObj.name) return false;
        const favs = this.getFavorites();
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
            SafeStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(favs));
            return true;
        }
        return false;
    },
    removeFavorite(name, country) {
        let favs = this.getFavorites();
        favs = favs.filter(f => !(
            f.name.toLowerCase() === name.toLowerCase() && 
            f.country.toLowerCase() === country.toLowerCase()
        ));
        SafeStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(favs));
    },
    isFavorite(name, country) {
        const favs = this.getFavorites();
        return favs.some(f => 
            f.name.toLowerCase() === name.toLowerCase() && 
            f.country.toLowerCase() === country.toLowerCase()
        );
    },
    getCache(key) {
        const cached = SafeStorage.getItem(STORAGE_KEYS.CACHE_PREFIX + key);
        if (!cached) return null;
        try {
            const entry = JSON.parse(cached);
            const age = Date.now() - entry.timestamp;
            if (age < CONFIG.CACHE_DURATION) {
                return entry.data;
            } else {
                this.removeCache(key);
            }
        } catch (e) {
            console.error('Failed to parse cache entry:', e);
            this.removeCache(key);
        }
        return null;
    },
    setCache(key, data) {
        const entry = {
            timestamp: Date.now(),
            data: data
        };
        SafeStorage.setItem(STORAGE_KEYS.CACHE_PREFIX + key, JSON.stringify(entry));
    },
    removeCache(key) {
        SafeStorage.removeItem(STORAGE_KEYS.CACHE_PREFIX + key);
    },
    clearAllCache() {
        SafeStorage.keys().forEach(key => {
            if (key.startsWith(STORAGE_KEYS.CACHE_PREFIX)) {
                SafeStorage.removeItem(key);
            }
        });
    },
    getTheme() {
        return SafeStorage.getItem(STORAGE_KEYS.THEME) || 'dark';
    },
    setTheme(theme) {
        SafeStorage.setItem(STORAGE_KEYS.THEME, theme);
    },
    getUnit() {
        return SafeStorage.getItem(STORAGE_KEYS.UNIT) || 'C';
    },
    setUnit(unit) {
        if (unit === 'C' || unit === 'F') {
            SafeStorage.setItem(STORAGE_KEYS.UNIT, unit);
        }
    }
};

/* ==========================================================================
   WEATHER SERVICE MODULE
   ========================================================================== */
class WeatherService {
    async fetchWithTimeout(url, timeoutMs = 10000) {
        const controller = new AbortController();
        const id = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const response = await fetch(url, { signal: controller.signal });
            clearTimeout(id);
            return response;
        } catch (error) {
            clearTimeout(id);
            throw error;
        }
    }

    async getCitySuggestions(query) {
        if (!query || query.trim().length < 2) return [];
        const apiKey = CONFIG.getApiKey();
        if (!apiKey) throw new Error('API_KEY_MISSING');
        const q = query.trim();
        const cacheKey = `geo_${q.toLowerCase().replace(/\s+/g, '_')}`;
        const cachedData = StorageManager.getCache(cacheKey);
        if (cachedData) return cachedData;
        const url = `${CONFIG.GEO_BASE_URL}/direct?q=${encodeURIComponent(q)}&limit=5&appid=${apiKey}`;
        try {
            const response = await this.fetchWithTimeout(url);
            if (!response.ok) {
                let apiMessage = '';
                try {
                    const errJson = await response.json();
                    apiMessage = errJson.message;
                } catch(e) {}
                
                if (response.status === 401) throw new Error(`API_KEY_INVALID: ${apiMessage || 'Unauthorized'}`);
                if (response.status === 429) throw new Error('API_RATE_LIMIT');
                throw new Error(`SERVER_ERROR: ${apiMessage || response.statusText}`);
            }
            const data = await response.json();
            const suggestions = data.map(item => ({
                name: item.name,
                state: item.state || '',
                country: item.country,
                lat: item.lat,
                lon: item.lon
            }));
            StorageManager.setCache(cacheKey, suggestions);
            return suggestions;
        } catch (error) {
            console.error('Error fetching suggestions:', error);
            if (error.name === 'AbortError') throw new Error('TIMEOUT');
            if (error.message.startsWith('API_KEY_MISSING') || error.message.startsWith('API_KEY_INVALID') || error.message.startsWith('API_RATE_LIMIT') || error.message.startsWith('SERVER_ERROR')) {
                throw error;
            }
            throw new Error('NETWORK_FAILURE');
        }
    }

    async resolveCityCoordinates(cityName) {
        const suggestions = await this.getCitySuggestions(cityName);
        if (suggestions.length === 0) throw new Error('CITY_NOT_FOUND');
        return suggestions[0];
    }

    async getWeatherData(lat, lon) {
        const apiKey = CONFIG.getApiKey();
        if (!apiKey) throw new Error('API_KEY_MISSING');
        const latKey = Number(lat).toFixed(2);
        const lonKey = Number(lon).toFixed(2);
        const cacheKey = `weather_data_${latKey}_${lonKey}`;
        const cachedData = StorageManager.getCache(cacheKey);
        if (cachedData) return cachedData;
        const currentUrl = `${CONFIG.API_BASE_URL}/weather?lat=${lat}&lon=${lon}&units=metric&appid=${apiKey}`;
        const forecastUrl = `${CONFIG.API_BASE_URL}/forecast?lat=${lat}&lon=${lon}&units=metric&appid=${apiKey}`;
        try {
            const [currentRes, forecastRes] = await Promise.all([
                this.fetchWithTimeout(currentUrl),
                this.fetchWithTimeout(forecastUrl)
            ]);
            if (!currentRes.ok || !forecastRes.ok) {
                const errRes = !currentRes.ok ? currentRes : forecastRes;
                let apiMessage = '';
                try {
                    const errJson = await errRes.json();
                    apiMessage = errJson.message;
                } catch(e) {}
                
                if (errRes.status === 401) throw new Error(`API_KEY_INVALID: ${apiMessage || 'Unauthorized'}`);
                if (errRes.status === 404) throw new Error('CITY_NOT_FOUND');
                if (errRes.status === 429) throw new Error('API_RATE_LIMIT');
                throw new Error(`SERVER_ERROR: ${apiMessage || errRes.statusText}`);
            }
            const currentRaw = await currentRes.json();
            const forecastRaw = await forecastRes.json();
            const processedData = this.processWeatherData(currentRaw, forecastRaw);
            StorageManager.setCache(cacheKey, processedData);
            return processedData;
        } catch (error) {
            console.error('Error fetching weather data:', error);
            if (error.name === 'AbortError') throw new Error('TIMEOUT');
            if (error.message.startsWith('API_KEY_MISSING') || error.message.startsWith('API_KEY_INVALID') || error.message.startsWith('CITY_NOT_FOUND') || error.message.startsWith('API_RATE_LIMIT') || error.message.startsWith('SERVER_ERROR')) {
                throw error;
            }
            throw new Error('NETWORK_FAILURE');
        }
    }

    processWeatherData(current, forecast) {
        const currentWeather = {
            name: current.name || 'Unknown Location',
            country: current.sys ? current.sys.country : '',
            lat: current.coord.lat,
            lon: current.coord.lon,
            temp: current.main.temp,
            feelsLike: current.main.feels_like,
            tempMin: current.main.temp_min,
            tempMax: current.main.temp_max,
            humidity: current.main.humidity,
            pressure: current.main.pressure,
            visibility: current.visibility ? current.visibility / 1000 : null,
            windSpeed: current.wind ? current.wind.speed : 0,
            conditionCode: current.weather && current.weather[0] ? current.weather[0].id : 800,
            conditionText: current.weather && current.weather[0] ? current.weather[0].description : 'Clear Sky',
            icon: current.weather && current.weather[0] ? current.weather[0].icon : '01d',
            sunrise: current.sys ? current.sys.sunrise * 1000 : null,
            sunset: current.sys ? current.sys.sunset * 1000 : null,
            timezone: current.timezone || 0,
            dt: current.dt * 1000
        };

        const groupedForecast = {};
        const forecastList = forecast.list || [];

        forecastList.forEach(item => {
            const targetLocalTime = new Date((item.dt + forecast.city.timezone) * 1000);
            const year = targetLocalTime.getUTCFullYear();
            const month = String(targetLocalTime.getUTCMonth() + 1).padStart(2, '0');
            const day = String(targetLocalTime.getUTCDate()).padStart(2, '0');
            const dateStr = `${year}-${month}-${day}`;

            if (!groupedForecast[dateStr]) {
                groupedForecast[dateStr] = [];
            }
            groupedForecast[dateStr].push(item);
        });

        const dailyForecast = [];
        Object.keys(groupedForecast).forEach(dateKey => {
            const dayData = groupedForecast[dateKey];
            let maxTemp = -Infinity;
            let minTemp = Infinity;
            dayData.forEach(item => {
                if (item.main.temp > maxTemp) maxTemp = item.main.temp;
                if (item.main.temp < minTemp) minTemp = item.main.temp;
            });

            let middayItem = dayData[0];
            let minDiff = Infinity;
            dayData.forEach(item => {
                const itemTime = new Date((item.dt + forecast.city.timezone) * 1000);
                const hours = itemTime.getUTCHours();
                const diff = Math.abs(hours - 12);
                if (diff < minDiff) {
                    minDiff = diff;
                    middayItem = item;
                }
            });

            const middayDate = new Date((middayItem.dt + forecast.city.timezone) * 1000);
            dailyForecast.push({
                dateStr: dateKey,
                dayOfWeek: middayDate.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }).toUpperCase(),
                formattedDate: middayDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
                tempMin: minTemp,
                tempMax: maxTemp,
                conditionCode: middayItem.weather[0].id,
                conditionText: middayItem.weather[0].description,
                icon: middayItem.weather[0].icon
            });
        });

        const hourlyForecast = [];
        const first8Hours = forecastList.slice(0, 8);
        first8Hours.forEach(item => {
            const itemTime = new Date((item.dt + forecast.city.timezone) * 1000);
            hourlyForecast.push({
                timeStr: itemTime.toLocaleTimeString('en-US', {
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true,
                    timeZone: 'UTC'
                }),
                temp: item.main.temp,
                conditionCode: item.weather[0].id,
                conditionText: item.weather[0].description,
                icon: item.weather[0].icon
            });
        });

        dailyForecast.sort((a, b) => a.dateStr.localeCompare(b.dateStr));
        const finalForecast = dailyForecast.slice(0, 5);

        return {
            current: currentWeather,
            hourly: hourlyForecast,
            forecast: finalForecast
        };
    }
}

/* ==========================================================================
   UI MANAGER MODULE
   ========================================================================== */
class UIManager {
    constructor() {
        this.cacheDOM();
        this.currentWeatherData = null;
        this.map = null;
        this.marker = null;
        this.baseLayer = null;
        this.weatherLayer = null;
        this.activeMapLayerType = 'temp_new';
    }

    cacheDOM() {
        this.body = document.body;
        this.dashboard = document.getElementById('weather-dashboard');
        this.skeleton = document.getElementById('weather-skeleton');
        this.loadingOverlay = document.getElementById('loading-overlay');
        this.errorContainer = document.getElementById('error-container');
        this.errorMessage = document.getElementById('error-message');
        
        this.searchInput = document.getElementById('input-search');
        this.searchSuggestions = document.getElementById('search-suggestions');
        this.suggestionsList = document.getElementById('suggestions-list');
        
        this.themeIcon = document.getElementById('theme-icon');
        this.unitToggle = document.getElementById('toggle-unit');
        this.unitC = document.getElementById('unit-c');
        this.unitF = document.getElementById('unit-f');
        
        this.favoritesContainer = document.getElementById('favorites-container');
        this.btnFavoriteToggle = document.getElementById('btn-fav-toggle');
        
        this.cityName = document.getElementById('current-city-name');
        this.dateString = document.getElementById('current-date-string');
        this.currentTemp = document.getElementById('current-temp');
        this.conditionText = document.getElementById('current-condition-text');
        this.currentIconBox = document.getElementById('current-icon-box');
        this.tempMax = document.getElementById('current-temp-max');
        this.tempMin = document.getElementById('current-temp-min');
        this.feelsLike = document.getElementById('current-feels-like');
        
        this.valHumidity = document.getElementById('val-humidity');
        this.valWind = document.getElementById('val-wind');
        this.valPressure = document.getElementById('val-pressure');
        this.valVisibility = document.getElementById('val-visibility');
        this.valSunrise = document.getElementById('val-sunrise');
        this.valSunset = document.getElementById('val-sunset');
        
        this.forecastContainer = document.getElementById('forecast-container');
        this.hourlyForecastContainer = document.getElementById('hourly-forecast-container');
        
        this.modalSettings = document.getElementById('modal-key-settings');
        this.modalInputKey = document.getElementById('input-api-key');
        
        this.btnMapTemp = document.getElementById('btn-map-temp');
        this.btnMapPrecip = document.getElementById('btn-map-precipitation');
        this.btnMapClouds = document.getElementById('btn-map-clouds');
        this.btnMapWind = document.getElementById('btn-map-wind');
        this.btnMapPressure = document.getElementById('btn-map-pressure');
    }

    showLoading() {
        this.dashboard.classList.add('hidden');
        this.errorContainer.classList.add('hidden');
        this.loadingOverlay.style.display = 'flex';
        this.skeleton.classList.remove('hidden');
    }

    hideLoading() {
        this.loadingOverlay.style.display = 'none';
        this.skeleton.classList.add('hidden');
    }

    showError(errorType) {
        this.hideLoading();
        this.dashboard.classList.add('hidden');
        this.errorContainer.classList.remove('hidden');

        let msg = 'An unexpected error occurred. Please check your connection and try again.';
        
        if (errorType.startsWith('API_KEY_INVALID')) {
            const detail = errorType.split(': ')[1] || '';
            msg = `The configured API Key is invalid or not yet active. (Details: ${detail}). Note that new keys can take up to 2 hours to activate.`;
        } else if (errorType.startsWith('SERVER_ERROR')) {
            const detail = errorType.split(': ')[1] || '';
            msg = `OpenWeatherMap server returned an error: ${detail}.`;
        } else {
            switch (errorType) {
                case 'API_KEY_MISSING':
                    msg = 'OpenWeatherMap API Key is missing. Click the Settings gear in the header to configure it.';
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
        }
        this.errorMessage.textContent = msg;
    }

    formatTemp(celsius, unit, includeSymbol = true) {
        if (unit === 'F') {
            const fahrenheit = (celsius * 9) / 5 + 32;
            return `${Math.round(fahrenheit)}${includeSymbol ? '°F' : '°'}`;
        }
        return `${Math.round(celsius)}${includeSymbol ? '°C' : '°'}`;
    }

    formatWind(speedMs, unit) {
        if (unit === 'F') {
            const mph = speedMs * 2.237;
            return `${mph.toFixed(1)} mph`;
        }
        return `${speedMs.toFixed(1)} m/s`;
    }

    formatVisibility(visibilityKm, unit) {
        if (visibilityKm === null) return 'N/A';
        if (unit === 'F') {
            const miles = visibilityKm * 0.6214;
            return `${miles.toFixed(1)} mi`;
        }
        return `${visibilityKm.toFixed(1)} km`;
    }

    getWeatherIconHTML(code) {
        if (code >= 200 && code < 300) {
            return `<div class="wi-thunderstorm" role="img" aria-label="Thunderstorm">
                        <div class="wi-thunderstorm-cloud"></div>
                        <div class="wi-lightning"></div>
                    </div>`;
        } else if (code >= 300 && code < 600) {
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
            return `<div class="wi-mist" role="img" aria-label="Mist">
                        <div class="wi-mist-line"></div>
                        <div class="wi-mist-line"></div>
                        <div class="wi-mist-line"></div>
                    </div>`;
        } else if (code === 800) {
            return `<div class="wi-clear" role="img" aria-label="Clear Sky"></div>`;
        } else {
            return `<div class="wi-clouds" role="img" aria-label="Cloudy"></div>`;
        }
    }

    updateBackgroundTheme(code, iconName) {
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

    renderWeather(data) {
        this.hideLoading();
        this.currentWeatherData = data;
        this.errorContainer.classList.add('hidden');
        this.dashboard.classList.remove('hidden');

        if (this.map) {
            setTimeout(() => {
                this.map.invalidateSize();
            }, 100);
        }

        const current = data.current;
        const activeUnit = StorageManager.getUnit();

        this.cityName.textContent = `${current.name}, ${current.country}`;
        
        const localTimeShifted = new Date(current.dt + current.timezone * 1000);
        this.dateString.textContent = localTimeShifted.toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
            timeZone: 'UTC'
        });

        this.currentTemp.textContent = this.formatTemp(current.temp, activeUnit, false);
        this.conditionText.textContent = current.conditionText;
        this.currentIconBox.innerHTML = this.getWeatherIconHTML(current.conditionCode);
        
        this.tempMax.textContent = this.formatTemp(current.tempMax, activeUnit);
        this.tempMin.textContent = this.formatTemp(current.tempMin, activeUnit);
        this.feelsLike.textContent = this.formatTemp(current.feelsLike, activeUnit);

        this.valHumidity.textContent = `${current.humidity}%`;
        this.valWind.textContent = this.formatWind(current.windSpeed, activeUnit);
        this.valPressure.textContent = `${current.pressure} hPa`;
        this.valVisibility.textContent = this.formatVisibility(current.visibility, activeUnit);

        const formatSunTime = (timestampMs) => {
            if (!timestampMs) return 'N/A';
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

        const isFav = StorageManager.isFavorite(current.name, current.country);
        if (isFav) {
            this.btnFavoriteToggle.classList.add('active');
        } else {
            this.btnFavoriteToggle.classList.remove('active');
        }

        this.updateBackgroundTheme(current.conditionCode, current.icon);
        this.renderHourlyForecast(data.hourly, activeUnit);
        this.renderForecast(data.forecast, activeUnit);
        this.updateMap(current.lat, current.lon);
    }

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

    refreshTemperatures() {
        if (!this.currentWeatherData) return;
        const data = this.currentWeatherData;
        const activeUnit = StorageManager.getUnit();

        this.currentTemp.textContent = this.formatTemp(data.current.temp, activeUnit, false);
        this.tempMax.textContent = this.formatTemp(data.current.tempMax, activeUnit);
        this.tempMin.textContent = this.formatTemp(data.current.tempMin, activeUnit);
        this.feelsLike.textContent = this.formatTemp(data.current.feelsLike, activeUnit);

        this.valWind.textContent = this.formatWind(data.current.windSpeed, activeUnit);
        this.valVisibility.textContent = this.formatVisibility(data.current.visibility, activeUnit);

        this.renderHourlyForecast(data.hourly, activeUnit);
        this.renderForecast(data.forecast, activeUnit);
    }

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

    initMap(lat, lon) {
        const activeTheme = StorageManager.getTheme();
        this.map = L.map('map', { zoomControl: true }).setView([lat, lon], 5);
        
        const tileUrl = activeTheme === 'dark' 
            ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' 
            : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
            
        this.baseLayer = L.tileLayer(tileUrl, {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
            subdomains: 'abcd',
            maxZoom: 20
        }).addTo(this.map);

        this.marker = L.marker([lat, lon]).addTo(this.map);
        this.updateWeatherMapOverlay();
    }

    updateMap(lat, lon) {
        if (!this.map) {
            this.initMap(lat, lon);
            return;
        }

        const activeTheme = StorageManager.getTheme();
        this.marker.setLatLng([lat, lon]);
        this.map.setView([lat, lon], 5);

        const tileUrl = activeTheme === 'dark' 
            ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' 
            : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
        this.baseLayer.setUrl(tileUrl);

        setTimeout(() => {
            this.map.invalidateSize();
        }, 100);
    }

    updateWeatherMapOverlay() {
        if (!this.map) return;
        const apiKey = localStorage.getItem('weather_app_api_key') || '';
        if (!apiKey) return;

        if (this.weatherLayer) {
            this.map.removeLayer(this.weatherLayer);
        }

        const overlayUrl = `https://tile.openweathermap.org/map/${this.activeMapLayerType}/{z}/{x}/{y}.png?appid=${apiKey}`;
        this.weatherLayer = L.tileLayer(overlayUrl, {
            maxZoom: 18,
            opacity: 0.75,
            attribution: 'Map data &copy; <a href="https://openweathermap.org">OpenWeatherMap</a>'
        }).addTo(this.map);
    }

    setMapWeatherLayer(layerType) {
        this.activeMapLayerType = layerType;
        this.updateWeatherMapOverlay();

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

    openSettingsModal() {
        this.modalInputKey.value = SafeStorage.getItem('weather_app_api_key') || '';
        this.modalSettings.classList.add('active');
        this.modalInputKey.focus();
    }

    closeSettingsModal() {
        this.modalSettings.classList.remove('active');
    }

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

    updateThemeUI(theme) {
        const root = document.documentElement;
        if (theme === 'light') {
            root.classList.remove('dark-theme');
            root.classList.add('light-theme');
            this.themeIcon.innerHTML = `
                <path d="M12 7c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zM2 13h2c.55 0 1-.45 1-1s-.45-1-1-1H2c-.55 0-1 .45-1 1s.45 1 1 1zm18 0h2c.55 0 1-.45 1-1s-.45-1-1-1h-2c-.55 0-1 .45-1 1s.45 1 1 1zM11 2v2c0 .55.45 1 1 1s1-.45 1-1V2c0-.55-.45-1-1-1s-1 .45-1 1zm0 18v2c0 .55.45 1 1 1s1-.45 1-1v-2c0-.55-.45-1-1-1s-1 .45-1 1zM5.99 4.58c-.39-.39-1.03-.39-1.41 0s-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41L5.99 4.58zm12.37 12.37c-.39-.39-1.03-.39-1.41 0s-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41l-1.06-1.06zm1.06-12.37c-.39-.39-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06c.39-.39.39-1.03 0-1.41zm-12.37 12.37c-.39-.39-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06c.39-.39.39-1.03 0-1.41z"/>
            `;
        } else {
            root.classList.remove('light-theme');
            root.classList.add('dark-theme');
            this.themeIcon.innerHTML = `
                <path class="moon-path" d="M12.3 22h-.1c-5.5 0-10-4.5-10-10 0-4.8 3.5-8.9 8.2-9.8.6-.1 1.2.3 1.3.9.1.6-.2 1.2-.8 1.4-3.4 1-5.7 4.1-5.7 7.6 0 4.4 3.6 8 8 8 3.5 0 6.6-2.3 7.6-5.7.2-.6.8-.9 1.4-.8.6.1 1 .7.9 1.3-.9 4.7-5 8.1-9.8 8.1z"/>
            `;
        }
    }
}

/* ==========================================================================
   MAIN CONTROLLER LOGIC
   ========================================================================== */
const weatherService = new WeatherService();
const ui = new UIManager();

let currentCityCoords = null;
let activeSuggestionIndex = -1;

function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

async function loadWeatherByCoordinates(lat, lon, triggerAutoSave = true) {
    ui.showLoading();
    ui.hideSuggestions();
    activeSuggestionIndex = -1;

    try {
        const weatherData = await weatherService.getWeatherData(lat, lon);
        currentCityCoords = {
            name: weatherData.current.name,
            country: weatherData.current.country,
            lat: lat,
            lon: lon
        };

        ui.renderWeather(weatherData);

        if (triggerAutoSave) {
            SafeStorage.setItem('weather_app_last_city', JSON.stringify(currentCityCoords));
        }
    } catch (error) {
        ui.showError(error.message);
    }
}

async function loadWeatherByCityName(cityName) {
    if (!cityName || cityName.trim().length === 0) {
        ui.showError('CITY_NOT_FOUND');
        return;
    }
    ui.showLoading();
    ui.hideSuggestions();
    try {
        const resolved = await weatherService.resolveCityCoordinates(cityName);
        await loadWeatherByCoordinates(resolved.lat, resolved.lon);
    } catch (error) {
        ui.showError(error.message);
    }
}

function triggerGeolocation() {
    if (!navigator.geolocation) {
        ui.showError('GEOLOCATION_UNSUPPORTED');
        return;
    }
    ui.showLoading();
    navigator.geolocation.getCurrentPosition(
        (position) => {
            loadWeatherByCoordinates(position.coords.latitude, position.coords.longitude);
        },
        (error) => {
            console.error('Geolocation failed:', error);
            ui.showError('GEOLOCATION_DENIED');
        },
        { enableHighAccuracy: true, timeout: 8000 }
    );
}

const handleAutocompleteSearch = debounce(async (query) => {
    if (!query || query.trim().length < 2) {
        ui.hideSuggestions();
        activeSuggestionIndex = -1;
        return;
    }
    try {
        const suggestions = await weatherService.getCitySuggestions(query);
        ui.renderSuggestions(suggestions);
        activeSuggestionIndex = -1;
    } catch (error) {
        console.error('Autocomplete error:', error);
        ui.hideSuggestions();
    }
}, 300);

function handleAutocompleteKeydown(e) {
    const list = ui.suggestionsList;
    const items = list.querySelectorAll('.autocomplete-item');
    if (items.length === 0) return;

    if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeSuggestionIndex = (activeSuggestionIndex + 1) % items.length;
        updateSuggestionFocus(items);
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeSuggestionIndex = (activeSuggestionIndex - 1 + items.length) % items.length;
        updateSuggestionFocus(items);
    } else if (e.key === 'Enter') {
        if (activeSuggestionIndex > -1) {
            e.preventDefault();
            const activeItem = items[activeSuggestionIndex];
            ui.searchInput.value = activeItem.dataset.name;
            loadWeatherByCoordinates(activeItem.dataset.lat, activeItem.dataset.lon);
        }
    } else if (e.key === 'Escape') {
        ui.hideSuggestions();
        activeSuggestionIndex = -1;
    }
}

function updateSuggestionFocus(items) {
    items.forEach((item, index) => {
        if (index === activeSuggestionIndex) {
            item.classList.add('selected');
            item.scrollIntoView({ block: 'nearest' });
            ui.searchInput.setAttribute('aria-activedescendant', item.id);
        } else {
            item.classList.remove('selected');
        }
    });
}

async function shareWeather() {
    if (!ui.currentWeatherData) return;
    const current = ui.currentWeatherData.current;
    const activeUnit = StorageManager.getUnit();
    const tempText = ui.formatTemp(current.temp, activeUnit);
    const feelsLikeText = ui.formatTemp(current.feelsLike, activeUnit);
    const summaryText = `Weather in ${current.name}, ${current.country}:\n${tempText}, ${current.conditionText}\nFeels Like: ${feelsLikeText}\nHumidity: ${current.humidity}%\nWind Speed: ${ui.formatWind(current.windSpeed, activeUnit)}\nShared via Weatherly.`;
    
    if (navigator.share) {
        try {
            await navigator.share({
                title: `Weather in ${current.name}`,
                text: summaryText,
                url: window.location.href
            });
        } catch (err) {
            if (err.name !== 'AbortError') {
                console.error('Share failed:', err);
                copyToClipboard(summaryText);
            }
        }
    } else {
        copyToClipboard(summaryText);
    }
}

function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        const btn = document.getElementById('btn-share');
        const oldHTML = btn.innerHTML;
        btn.innerHTML = `<svg viewBox="0 0 24 24"><path fill="#10b981" d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>`;
        setTimeout(() => { btn.innerHTML = oldHTML; }, 2000);
    }).catch(err => {
        console.error('Clipboard copy failed:', err);
        alert('Failed to copy weather data to clipboard.');
    });
}

function handleFavoriteToggle() {
    if (!ui.currentWeatherData || !currentCityCoords) return;
    const name = currentCityCoords.name;
    const country = currentCityCoords.country;

    if (StorageManager.isFavorite(name, country)) {
        StorageManager.removeFavorite(name, country);
    } else {
        StorageManager.addFavorite(currentCityCoords);
    }
    
    ui.renderFavorites();
    if (StorageManager.isFavorite(name, country)) {
        ui.btnFavoriteToggle.classList.add('active');
    } else {
        ui.btnFavoriteToggle.classList.remove('active');
    }
}

function setupEventListeners() {
    document.getElementById('btn-search').addEventListener('click', () => {
        loadWeatherByCityName(ui.searchInput.value);
    });
    ui.searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && activeSuggestionIndex === -1) {
            loadWeatherByCityName(ui.searchInput.value);
        } else {
            handleAutocompleteKeydown(e);
        }
    });
    ui.searchInput.addEventListener('input', (e) => {
        handleAutocompleteSearch(e.target.value);
    });
    ui.suggestionsList.addEventListener('click', (e) => {
        const item = e.target.closest('.autocomplete-item');
        if (item) {
            ui.searchInput.value = item.dataset.name;
            loadWeatherByCoordinates(item.dataset.lat, item.dataset.lon);
        }
    });
    document.addEventListener('click', (e) => {
        if (!ui.searchInput.contains(e.target) && !ui.searchSuggestions.contains(e.target)) {
            ui.hideSuggestions();
        }
    });

    document.getElementById('btn-location').addEventListener('click', triggerGeolocation);

    document.getElementById('unit-c').addEventListener('click', () => {
        StorageManager.setUnit('C');
        ui.updateUnitToggleState('C');
        ui.refreshTemperatures();
    });
    document.getElementById('unit-f').addEventListener('click', () => {
        StorageManager.setUnit('F');
        ui.updateUnitToggleState('F');
        ui.refreshTemperatures();
    });
    ui.unitC.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            ui.unitC.click();
        }
    });
    ui.unitF.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            ui.unitF.click();
        }
    });

    document.getElementById('btn-theme-toggle').addEventListener('click', () => {
        const current = StorageManager.getTheme();
        const next = current === 'dark' ? 'light' : 'dark';
        StorageManager.setTheme(next);
        ui.updateThemeUI(next);
        if (currentCityCoords) {
            ui.updateMap(currentCityCoords.lat, currentCityCoords.lon);
        }
    });

    document.getElementById('btn-map-temp').addEventListener('click', () => { ui.setMapWeatherLayer('temp_new'); });
    document.getElementById('btn-map-precipitation').addEventListener('click', () => { ui.setMapWeatherLayer('precipitation_new'); });
    document.getElementById('btn-map-clouds').addEventListener('click', () => { ui.setMapWeatherLayer('clouds_new'); });
    document.getElementById('btn-map-wind').addEventListener('click', () => { ui.setMapWeatherLayer('wind_new'); });
    document.getElementById('btn-map-pressure').addEventListener('click', () => { ui.setMapWeatherLayer('pressure_new'); });

    document.getElementById('btn-settings').addEventListener('click', () => { ui.openSettingsModal(); });
    document.getElementById('modal-btn-close').addEventListener('click', () => ui.closeSettingsModal());
    document.getElementById('btn-modal-cancel').addEventListener('click', () => ui.closeSettingsModal());
    ui.modalSettings.addEventListener('click', (e) => {
        if (e.target === ui.modalSettings) ui.closeSettingsModal();
    });

    document.getElementById('btn-modal-save').addEventListener('click', () => {
        const key = ui.modalInputKey.value;
        if (!key || key.trim().length === 0) {
            alert('Please input a valid key.');
            return;
        }
        CONFIG.setApiKey(key);
        ui.closeSettingsModal();
        StorageManager.clearAllCache();
        bootstrapApp();
    });

    document.getElementById('modal-btn-close').addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            ui.closeSettingsModal();
        }
    });

    ui.favoritesContainer.addEventListener('click', (e) => {
        const item = e.target.closest('.favorite-item');
        const trashBtn = e.target.closest('.btn-remove-favorite');
        if (trashBtn) {
            e.stopPropagation();
            const parent = trashBtn.closest('.favorite-item');
            const name = parent.dataset.name;
            const country = parent.dataset.country;
            StorageManager.removeFavorite(name, country);
            ui.renderFavorites();
            if (ui.currentWeatherData && 
                ui.currentWeatherData.current.name.toLowerCase() === name.toLowerCase() &&
                ui.currentWeatherData.current.country.toLowerCase() === country.toLowerCase()) {
                ui.btnFavoriteToggle.classList.remove('active');
            }
        } else if (item) {
            loadWeatherByCoordinates(item.dataset.lat, item.dataset.lon);
        }
    });

    ui.btnFavoriteToggle.addEventListener('click', handleFavoriteToggle);
    document.getElementById('btn-share').addEventListener('click', shareWeather);
    document.getElementById('btn-retry').addEventListener('click', () => { bootstrapApp(); });
}

function bootstrapApp() {
    const activeTheme = StorageManager.getTheme();
    ui.updateThemeUI(activeTheme);
    const activeUnit = StorageManager.getUnit();
    ui.updateUnitToggleState(activeUnit);
    ui.renderFavorites();

    if (!CONFIG.hasApiKey()) {
        ui.showError('API_KEY_MISSING');
        ui.openSettingsModal();
        return;
    }

    const lastCityString = SafeStorage.getItem('weather_app_last_city');
    if (lastCityString) {
        try {
            const lastCity = JSON.parse(lastCityString);
            loadWeatherByCoordinates(lastCity.lat, lastCity.lon, false);
            return;
        } catch (e) {
            console.error('Failed to restore last location:', e);
        }
    }
    loadWeatherByCoordinates(28.6139, 77.2090, false);
}

window.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    bootstrapApp();
});
