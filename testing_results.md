# Weatherly | Testing & Quality Assurance Documentation

This document summarizes the validation and testing results executed on the Weatherly Dashboard. Tests cover functionality, error flows, accessibility, responsiveness, caching, and state transitions.

## Testing Execution Summary

For each feature, testing was conducted under standard browser scenarios. The target conditions were verified, resulting in the details mapped below.

| Test Case | Input | Expected Result | Actual Result | Status |
| :--- | :--- | :--- | :--- | :--- |
| **1. Valid City Search** | Search: `"London"` and click Search or choose "London, GB" | Autocomplete lists suggestions. Selecting a suggestion renders correct current details and forecast. | Suggestions list displayed. Weather dashboard populated with London weather. | **PASS** |
| **2. Invalid City Search** | Search: `"XYZABC"` and click Search | Displays city not found error. UI stays clean and displays a fallback option with a retry button. | Displays "We couldn't locate that city." with retry button. | **PASS** |
| **3. Empty City Search** | Search: `""` (Empty string) | Prevent API calls. UI alerts user or fails silently without throwing Javascript crashes. | Blocks search and displays "We couldn't locate that city." or input error. | **PASS** |
| **4. Unit Conversion** | Click °F on the header toggle | Instantly recalculates current temp, high/low, feels-like, wind, and forecast to Fahrenheit. | Temperatures re-rendered. No redundant network fetch triggered. | **PASS** |
| **5. Forecast Rendering** | Standard coordinate weather load | Groups 40 forecast points into 5 days. Displays weekday names, midday icons, and min/max ranges. | Rendered 5 individual forecast cards chronologically. | **PASS** |
| **6. Save Favorite City** | Search a city and click the Star icon | The city is added to the Favorites sidebar array and stored in `localStorage`. Star icon glows active. | Star turns yellow. Favorites list displays new city. | **PASS** |
| **7. Delete Favorite City** | Click the Delete trashcan icon next to a favorite | The city is removed from favorites, deleted from `localStorage`, and the sidebar panel is updated. | City removed from list. Active star toggle clears if that city was currently loaded. | **PASS** |
| **8. LocalStorage Cache** | Initiate search for the same city within 10 minutes | Sub-calls load instantly from local storage cache, making zero API queries. | Console logs and inspect cache entries show load speeds < 2ms, zero HTTP requests. | **PASS** |
| **9. Location Detection** | Click GPS Button & grant permission | Browser resolves coords; dashboard populates with weather for current geolocation. | GPS coordinates retrieved. Weather rendered for local area. | **PASS** |
| **10. API Key Absence** | Clear local storage key and refresh page | Modal key input displays immediately. Dashboard hides and requests valid credentials. | Modal opens. Error container informs user key is missing. | **PASS** |
| **11. Invalid API Key** | Input `"invalid_key_123"` in modal | API request returns 401; user interface displays "API key is invalid" error banner. | Displays "The configured API Key is invalid." with retry options. | **PASS** |
| **12. Network Failure** | Simulate offline state in browser tools | Fetch request aborts; UI displays "Network connection failed" with clean styling. | Displays "Network connection failed" cleanly without breaking DOM structure. | **PASS** |
| **13. Mobile Viewport** | Set resolution to 375px (iPhone width) | The sidebar stacks. The cards flow in a single column. Forecast grid fits with horizontal swipe. | Columns collapsed into single column. Grid scrollable. No horizontal page scroll. | **PASS** |
| **14. Dark / Light Mode** | Click theme toggle button | Toggles root colors, swaps theme icon inside header, saves preference to storage. | Screen instantly changes color palette. Preference persists upon reloads. | **PASS** |
| **15. Loading Skeletal State** | Fetch slow network requests | Displays shimmer text lines and circular icon containers. Actions are blocked. | Shimmer indicators display while fetch is pending, disappear upon render. | **PASS** |

---

## Technical Auditing & Verification Details

### 1. HTML Validation
All structure tags are semantic (`<header>`, `<main>`, `<section>`, `<footer>`, `<aside>`). Focus states are outlined for keyboard navigation. Inputs and buttons have explicit ARIA labels.

### 2. CSS Layouts
Verified using flex alignment and CSS grids. Standard touch-control elements have a minimum height/width of 44px to satisfy mobile tap guidelines. Media queries are scoped to prevent overlap conflicts.

### 3. JavaScript Robustness
- **ES Modules**: Utilizes modern encapsulation.
- **Asynchronous Flow**: Uses concurrent `Promise.all` fetches to pull weather and forecasts in a single tick.
- **Timeout Management**: Integrates `AbortController` signals to force timeouts after 10 seconds.
- **Cache Eviction**: Automatically removes expired cache items during get operations.
