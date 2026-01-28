const API_KEY = '670cb6a83186b69ed882c59ac20995b2';
const BASE_URL = 'https://api.openweathermap.org/data/2.5';

async function init() {
    getLocation();
}

async function getLocation() {
    showLoader(true);
    if(!navigator.geolocation) {
        fallback("London");
        return;
    }
    navigator.geolocation.getCurrentPosition(
        pos => fetchWeather(pos.coords.latitude, pos.coords.longitude),
        err => fallback("London")
    );
}

async function searchCity() {
    const query = document.getElementById('searchInput').value;
    if(!query) return;
    showLoader(true);
    document.getElementById('searchModal').style.display = 'none';
    
    try {
        const geo = await fetch(`https://api.openweathermap.org/geo/1.0/direct?q=${query}&limit=1&appid=${API_KEY}`);
        const data = await geo.json();
        if(data.length > 0) fetchWeather(data[0].lat, data[0].lon, data[0].name);
        else throw new Error();
    } catch(e) { showLoader(false); alert("City not found"); }
}

async function fallback(city) {
    showLoader(true);
    try {
        const geo = await fetch(`https://api.openweathermap.org/geo/1.0/direct?q=${city}&limit=1&appid=${API_KEY}`);
        const data = await geo.json();
        if(data.length > 0) fetchWeather(data[0].lat, data[0].lon, data[0].name);
        else fallback("New York");
    } catch(e) { showLoader(false); }
}

async function fetchWeather(lat, lon, cityName = null) {
    try {
        // Current
        const cur = await fetch(`${BASE_URL}/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`);
        const curData = await cur.json();

        // Forecast (using cnt=40 to get ~5 days, OWM returns 3-hour steps)
        const fore = await fetch(`${BASE_URL}/forecast?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric&cnt=40`);
        const foreData = await fore.json();

        render(curData, foreData, cityName);
    } catch(e) { showLoader(false); console.error(e); }
}

function render(cur, fore, cityName) {
    const isDay = (Date.now()/1000) > cur.sys.sunrise && (Date.now()/1000) < cur.sys.sunset;
    const code = cur.weather[0].id;

    // 1. Background & Theme
    const bg = document.getElementById('appBg');
    const body = document.body;
    
    // Apple-inspired Theme Mapping
    if(!isDay) {
        bg.style.backgroundImage = 'var(--bg-night)';
        body.className = 'dark-mode';
    } else if(code >= 200 && code < 600) {
        bg.style.backgroundImage = 'var(--bg-rain)';
        body.className = 'dark-mode';
    } else if(code === 800) {
        bg.style.backgroundImage = 'var(--bg-sunny)';
        body.className = 'light-mode'; // White text for bright bg
    } else {
        bg.style.backgroundImage = 'var(--bg-cloudy)';
        body.className = 'dark-mode';
    }

    // 2. Header
    document.getElementById('headerLoc').textContent = cityName || `${cur.name}, ${cur.sys.country}`;
    document.getElementById('temp').textContent = Math.round(cur.main.temp);
    document.getElementById('condition').textContent = cur.weather[0].description;
    document.getElementById('tempMax').textContent = Math.round(cur.main.temp_max);
    document.getElementById('tempMin').textContent = Math.round(cur.main.temp_min);

    // 3. Hourly
    const hStrip = document.getElementById('hourlyStrip');
    hStrip.innerHTML = '';
    fore.list.slice(0, 8).forEach((h, i) => {
        const time = new Date(h.dt * 1000).getHours();
        const pill = document.createElement('div');
        pill.className = 'hour-pill';
        pill.innerHTML = `
            <div style="font-size:0.8rem">${time === 0 ? '12 AM' : (time > 12 ? time-12+' PM' : time+' AM')}</div>
            <div style="font-size:1.5rem">${getIcon(h.weather[0].id, isDay)}</div>
            <div style="font-weight:600">${Math.round(h.main.temp)}°</div>
        `;
        if(i===0) pill.style.background = 'rgba(255,255,255,0.3)';
        hStrip.appendChild(pill);
    });

    // 4. Bento Grid Details
    // Sun Dial
    const now = Date.now() / 1000;
    const sunPerc = Math.max(0, Math.min(100, ((now - cur.sys.sunrise) / (cur.sys.sunset - cur.sys.sunrise)) * 100));
    document.getElementById('sunPos').style.left = `${sunPerc}%`;
    document.getElementById('sunRise').textContent = formatTime(cur.sys.sunrise);
    document.getElementById('sunSet').textContent = formatTime(cur.sys.sunset);
    
    // Wind
    document.getElementById('windSpeed').textContent = Math.round(cur.wind.speed * 3.6); // km/h
    document.getElementById('windArrow').style.transform = `translate(-50%, -100%) rotate(${cur.wind.deg}deg)`;

    // Humidity
    document.getElementById('humidity').textContent = `${cur.main.humidity}%`;
    // Simple dew point estimation (just for visual completeness)
    const dew = Math.round(cur.main.temp - ((100 - cur.main.humidity) / 5));
    document.getElementById('dewPoint').textContent = `${dew}°`;

    // Visibility
    document.getElementById('visibility').textContent = (cur.visibility / 1000).toFixed(1);

    // 5. 10-Day Forecast (Grouped)
    const fList = document.getElementById('forecastList');
    fList.innerHTML = '';
    const days = {};
    
    fore.list.forEach(item => {
        const date = new Date(item.dt * 1000).toLocaleDateString('en-US', {weekday:'short'});
        if(!days[date]) days[date] = { temps:[], pop:0, code: item.weather[0].id };
        days[date].temps.push(item.main.temp);
        if(item.pop > days[date].pop) days[date].pop = item.pop;
        // Prioritize severe weather for icon
        if(item.weather[0].id >= 200 && item.weather[0].id < 600) days[date].code = item.weather[0].id;
    });

    // Display first 7-10 days
    Object.keys(days).slice(0, 10).forEach(day => {
        const d = days[day];
        const max = Math.round(Math.max(...d.temps));
        const min = Math.round(Math.min(...d.temps));
        const pop = Math.round(d.pop * 100);
        
        const row = document.createElement('div');
        row.className = 'forecast-row';
        row.innerHTML = `
            <div class="f-day">${day}</div>
            <div class="f-visuals">
                <div class="f-icon">${getIcon(d.code, true)}</div>
                <div class="f-bar-container">
                    <div class="f-bar-fill" style="width: ${pop}%"></div>
                </div>
            </div>
            <div class="f-temp">
                ${max}° <span class="f-low">${min}°</span>
            </div>
        `;
        fList.appendChild(row);
    });

    showLoader(false);
}

function getIcon(code, isDay) {
    if (code >= 200) return '⛈️';
    if (code >= 300) return '🌧️';
    if (code >= 500) return '🌧️';
    if (code >= 600) return '❄️';
    if (code >= 700) return '🌫️';
    if (code === 800) return isDay ? '☀️' : '🌙';
    return '☁️';
}

function formatTime(t) {
    return new Date(t*1000).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
}

function showLoader(show) {
    document.getElementById('loader').classList.toggle('active', show);
}

function openSearch() {
    document.getElementById('searchModal').style.display = 'flex';
    document.getElementById('searchInput').focus();
}

document.getElementById('searchInput').addEventListener('keypress', (e) => {
    if(e.key === 'Enter') searchCity();
});
document.getElementById('searchModal').addEventListener('click', (e) => {
    if(e.target.id === 'searchModal') e.target.style.display = 'none';
});

init();
