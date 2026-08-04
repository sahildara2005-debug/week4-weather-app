import CONFIG from './config.js';
import StorageManager from './storage.js';

/**
 * Handles all communications with the OpenWeatherMap API.
 * Includes caching and robust error mapping.
 */
class WeatherService {
    /**
     * Helper to perform fetch requests with a timeout.
     * @param {string} url - The URL to fetch.
     * @param {number} timeoutMs - Timeout limit in ms.
     * @returns {Promise<Response>}
     */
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

    /**
     * Retrieves city suggestions from the OpenWeatherMap Geocoding API.
     * @param {string} query - The search query.
     * @returns {Promise<Array<Object>>} Array of city suggestion objects.
     */
    async getCitySuggestions(query) {
        if (!query || query.trim().length < 2) return [];
        
        const apiKey = CONFIG.getApiKey();
        if (!apiKey) {
            throw new Error('API_KEY_MISSING');
        }

        const q = query.trim();
        const cacheKey = `geo_${q.toLowerCase().replace(/\s+/g, '_')}`;
        
        // Try reading autocomplete recommendations from cache
        const cachedData = StorageManager.getCache(cacheKey);
        if (cachedData) {
            return cachedData;
        }

        const url = `${CONFIG.GEO_BASE_URL}/direct?q=${encodeURIComponent(q)}&limit=5&appid=${apiKey}`;
        
        try {
            const response = await this.fetchWithTimeout(url);
            
            if (!response.ok) {
                if (response.status === 401) throw new Error('API_KEY_INVALID');
                if (response.status === 429) throw new Error('API_RATE_LIMIT');
                throw new Error('SERVER_ERROR');
            }

            const data = await response.json();
            
            // Format and deduplicate locations if needed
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
            console.error('Error fetching city suggestions:', error);
            if (error.name === 'AbortError') throw new Error('TIMEOUT');
            if (['API_KEY_MISSING', 'API_KEY_INVALID', 'API_RATE_LIMIT', 'SERVER_ERROR'].includes(error.message)) {
                throw error;
            }
            throw new Error('NETWORK_FAILURE');
        }
    }

    /**
     * Resolves coordinates from a simple text search (returns the top result).
     * Used as a fallback when search is triggered without selecting a suggestion.
     * @param {string} cityName - The city name text to look up.
     * @returns {Promise<Object>} Coordinate object { lat, lon, name, country }
     */
    async resolveCityCoordinates(cityName) {
        const suggestions = await this.getCitySuggestions(cityName);
        if (suggestions.length === 0) {
            throw new Error('CITY_NOT_FOUND');
        }
        return suggestions[0];
    }

    /**
     * Fetches current weather and 5-day forecast by coordinates.
     * Combines them into a single clean structured response.
     * @param {number} lat - Latitude.
     * @param {number} lon - Longitude.
     * @returns {Promise<Object>} Combined weather and forecast object.
     */
    async getWeatherData(lat, lon) {
        const apiKey = CONFIG.getApiKey();
        if (!apiKey) {
            throw new Error('API_KEY_MISSING');
        }

        // Cache coordinates keys by rounding to 2 decimals
        const latKey = Number(lat).toFixed(2);
        const lonKey = Number(lon).toFixed(2);
        const cacheKey = `weather_data_${latKey}_${lonKey}`;

        // Attempt cache read
        const cachedData = StorageManager.getCache(cacheKey);
        if (cachedData) {
            return cachedData;
        }

        const currentUrl = `${CONFIG.API_BASE_URL}/weather?lat=${lat}&lon=${lon}&units=metric&appid=${apiKey}`;
        const forecastUrl = `${CONFIG.API_BASE_URL}/forecast?lat=${lat}&lon=${lon}&units=metric&appid=${apiKey}`;

        try {
            // Fetch concurrently
            const [currentRes, forecastRes] = await Promise.all([
                this.fetchWithTimeout(currentUrl),
                this.fetchWithTimeout(forecastUrl)
            ]);

            if (!currentRes.ok || !forecastRes.ok) {
                const errRes = !currentRes.ok ? currentRes : forecastRes;
                if (errRes.status === 401) throw new Error('API_KEY_INVALID');
                if (errRes.status === 404) throw new Error('CITY_NOT_FOUND');
                if (errRes.status === 429) throw new Error('API_RATE_LIMIT');
                throw new Error('SERVER_ERROR');
            }

            const currentRaw = await currentRes.json();
            const forecastRaw = await forecastRes.json();

            const processedData = this.processWeatherData(currentRaw, forecastRaw);
            
            // Cache the processed result
            StorageManager.setCache(cacheKey, processedData);
            return processedData;
        } catch (error) {
            console.error('Error fetching weather details:', error);
            if (error.name === 'AbortError') throw new Error('TIMEOUT');
            if (['API_KEY_MISSING', 'API_KEY_INVALID', 'CITY_NOT_FOUND', 'API_RATE_LIMIT', 'SERVER_ERROR'].includes(error.message)) {
                throw error;
            }
            throw new Error('NETWORK_FAILURE');
        }
    }

    /**
     * Formats raw API responses into a clean structured format for UI consumption.
     * @param {Object} current - Raw response from Current Weather API.
     * @param {Object} forecast - Raw response from 5-Day Forecast API.
     * @returns {Object} Processed weather and forecast data.
     */
    processWeatherData(current, forecast) {
        // Process Current Weather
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
            visibility: current.visibility ? current.visibility / 1000 : null, // Convert meters to km
            windSpeed: current.wind ? current.wind.speed : 0,
            conditionCode: current.weather && current.weather[0] ? current.weather[0].id : 800,
            conditionText: current.weather && current.weather[0] ? current.weather[0].description : 'Clear Sky',
            icon: current.weather && current.weather[0] ? current.weather[0].icon : '01d',
            sunrise: current.sys ? current.sys.sunrise * 1000 : null,
            sunset: current.sys ? current.sys.sunset * 1000 : null,
            timezone: current.timezone || 0,
            dt: current.dt * 1000
        };

        // Process 5-day Forecast
        const groupedForecast = {};
        const forecastList = forecast.list || [];

        forecastList.forEach(item => {
            // Apply city offset to shift the UTC timestamp into local target time before grouping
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
            
            // Gather true min/max temps for this day
            let maxTemp = -Infinity;
            let minTemp = Infinity;
            dayData.forEach(item => {
                if (item.main.temp > maxTemp) maxTemp = item.main.temp;
                if (item.main.temp < minTemp) minTemp = item.main.temp;
            });

            // Midday representative condition (closest to 12 PM target city local time)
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

        // Process Hourly Forecast (next 24 hours in 3-hour chunks)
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

        // Sort days chronologically
        dailyForecast.sort((a, b) => a.dateStr.localeCompare(b.dateStr));
        
        // Return 5 days (excluding today if it is incomplete and we have enough future data, 
        // but slicing the first 5 is the safest default)
        const finalForecast = dailyForecast.slice(0, 5);

        return {
            current: currentWeather,
            hourly: hourlyForecast,
            forecast: finalForecast
        };
    }
}

export default WeatherService;
