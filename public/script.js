
const form = document.getElementById("weatherForm");
const message = document.getElementById("message");
const readingList = document.getElementById("readingList");
const readingsTable = document.getElementById("readingsTable");
let readings = [];

function updateClock() {
    const now = new Date();
    document.getElementById("clockTime").textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    document.getElementById("clockDate").textContent = now.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}
updateClock();
setInterval(updateClock, 1000);

function setView(view) {
    document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.view === view));
    document.querySelectorAll(".view").forEach(section => section.classList.remove("active"));
    document.getElementById(view === "overview" ? "overviewView" : "readingsView").classList.add("active");
    document.getElementById("pageTitle").textContent = view === "overview" ? "Weather Overview" : "Weather Readings";
    if (view === "readings") renderTable();
}

document.querySelectorAll(".nav-item").forEach(button => {
    button.addEventListener("click", () => setView(button.dataset.view));
});
document.getElementById("viewAllButton").addEventListener("click", () => setView("readings"));
document.getElementById("themeButton").addEventListener("click", () => document.body.classList.toggle("dark"));

async function loadReadings() {
    try {
        const response = await fetch("/api/readings");
        const result = await response.json();
        readings = result.data || [];
        renderDashboard();
    } catch (error) {
        readingList.innerHTML = "<p>Unable to load live readings.</p>";
    }
}

function renderDashboard() {
    if (readings.length === 0) return;
    const latest = readings[readings.length - 1];
    document.getElementById("temperatureValue").textContent = latest.temperature.toFixed(1);
    document.getElementById("humidityValue").textContent = latest.humidity.toFixed(1);
    document.getElementById("windValue").textContent = latest.windSpeed.toFixed(1);
    document.getElementById("humidityBar").style.width = `${latest.humidity}%`;
    document.getElementById("windStatus").textContent =
        latest.windSpeed < 12 ? "Calm conditions" : latest.windSpeed < 25 ? "Moderate breeze" : "Strong winds";

    if (readings.length > 1) {
        const previous = readings[readings.length - 2].temperature;
        const difference = latest.temperature - previous;
        document.getElementById("tempTrend").textContent = `${difference >= 0 ? "↑" : "↓"} ${Math.abs(difference).toFixed(1)}°`;
    }

    renderRecent();
    renderTable();
    drawChart(document.getElementById("chartMetric").value);
}

function renderRecent() {
    readingList.replaceChildren();
    readings.slice(-3).reverse().forEach(item => {
        const row = document.createElement("div");
        row.className = "reading-item";

        const badge = document.createElement("div");
        badge.className = "reading-badge";
        badge.textContent = "🌡";

        const details = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = `${item.temperature.toFixed(1)} °C`;
        const meta = document.createElement("small");
        meta.textContent = `${item.humidity.toFixed(1)}% humidity · ${item.windSpeed.toFixed(1)} km/h`;
        details.append(title, meta);

        const remove = document.createElement("button");
        remove.className = "delete-reading";
        remove.textContent = "×";
        remove.title = "Delete reading";
        remove.addEventListener("click", () => deleteReading(item.id));

        row.append(badge, details, remove);
        readingList.appendChild(row);
    });
}

function renderTable() {
    const query = document.getElementById("searchInput").value.trim().toLowerCase();
    const filtered = readings.filter(item =>
        `${item.temperature} ${item.humidity} ${item.windSpeed} ${item.date}`.toLowerCase().includes(query)
    );

    readingsTable.replaceChildren();
    filtered.slice().reverse().forEach(item => {
        const row = document.createElement("tr");
        row.innerHTML = `
            <td>${item.date}</td>
            <td>${item.temperature.toFixed(1)} °C</td>
            <td>${item.humidity.toFixed(1)}%</td>
            <td>${item.windSpeed.toFixed(1)} km/h</td>
            <td><button type="button" data-delete="${item.id}">Delete</button></td>
        `;
        readingsTable.appendChild(row);
    });
    readingsTable.querySelectorAll("[data-delete]").forEach(button => {
        button.addEventListener("click", () => deleteReading(Number(button.dataset.delete)));
    });
}

function drawChart(metric) {
    const canvas = document.getElementById("trendChart");
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0) return;
    const scale = window.devicePixelRatio || 1;
    canvas.width = rect.width * scale;
    canvas.height = rect.height * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    const width = rect.width;
    const height = rect.height;
    const padding = { top: 18, right: 12, bottom: 28, left: 38 };
    const data = readings.slice(-20).map(item => item[metric]);
    if (data.length === 0) return;

    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;
    const points = data.map((value, index) => ({
        x: padding.left + (data.length === 1 ? chartWidth / 2 : index * chartWidth / (data.length - 1)),
        y: padding.top + (1 - (value - min) / range) * chartHeight
    }));

    ctx.clearRect(0, 0, width, height);
    ctx.font = "10px DM Sans";
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue("--muted");
    ctx.textAlign = "right";
    for (let i = 0; i <= 4; i++) {
        const y = padding.top + i * chartHeight / 4;
        ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue("--line");
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(width - padding.right, y);
        ctx.stroke();
        const label = max - i * range / 4;
        ctx.fillText(label.toFixed(metric === "temperature" ? 1 : 0), padding.left - 8, y + 3);
    }

    const gradient = ctx.createLinearGradient(0, padding.top, 0, height - padding.bottom);
    gradient.addColorStop(0, "rgba(23,107,74,.22)");
    gradient.addColorStop(1, "rgba(23,107,74,0)");
    ctx.beginPath();
    ctx.moveTo(points[0].x, height - padding.bottom);
    points.forEach(point => ctx.lineTo(point.x, point.y));
    ctx.lineTo(points[points.length - 1].x, height - padding.bottom);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.beginPath();
    points.forEach((point, index) => index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
    ctx.strokeStyle = "#176b4a";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    points.forEach((point, index) => {
        if (index === points.length - 1) {
            ctx.beginPath();
            ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
            ctx.fillStyle = "#176b4a";
            ctx.fill();
        }
    });
}

document.getElementById("chartMetric").addEventListener("change", event => drawChart(event.target.value));
document.getElementById("searchInput").addEventListener("input", renderTable);
document.getElementById("refreshButton").addEventListener("click", loadReadings);
window.addEventListener("resize", () => drawChart(document.getElementById("chartMetric").value));

form.addEventListener("submit", async event => {
    event.preventDefault();
    const data = {
        temperature: document.getElementById("temperature").value,
        humidity: document.getElementById("humidity").value,
        windSpeed: document.getElementById("windSpeed").value
    };

    try {
        const response = await fetch("/api/readings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data)
        });
        const result = await response.json();
        message.textContent = result.message;
        message.style.color = response.ok ? "#176b4a" : "#b94b4b";
        if (response.ok) {
            form.reset();
            await loadReadings();
        }
    } catch (error) {
        message.textContent = "Unable to connect to the server.";
        message.style.color = "#b94b4b";
    }
});

async function deleteReading(id) {
    try {
        const response = await fetch(`/api/readings/${id}`, { method: "DELETE" });
        const result = await response.json();
        message.textContent = result.message;
        message.style.color = response.ok ? "#176b4a" : "#b94b4b";
        await loadReadings();
    } catch (error) {
        message.textContent = "Unable to delete the reading.";
        message.style.color = "#b94b4b";
    }
}

function connectLiveStream() {
    const stream = new EventSource("/api/stream");
    stream.onmessage = event => {
        const payload = JSON.parse(event.data);
        if (payload.type === "reading" || payload.type === "delete") loadReadings();
    };
    stream.onerror = () => {
        document.querySelector(".live-pill").innerHTML = "<span></span> Reconnecting";
        setTimeout(() => document.querySelector(".live-pill").innerHTML = "<span></span> Live", 3000);
    };
}

loadReadings();
connectLiveStream();
