
const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

// Store weather readings temporarily
let weatherData = [];
let nextId = 1;
const clients = new Set();

function broadcast(type, data = null) {
    const payload = `data: ${JSON.stringify({ type, data })}\n\n`;
    for (const client of clients) {
        client.write(payload);
    }
}

const seedTemperatures = [24.8, 25.2, 24.9, 25.6, 26.1, 25.8, 26.4, 26.0, 25.5, 25.9];
seedTemperatures.forEach((temperature, index) => {
    const date = new Date(Date.now() - (seedTemperatures.length - index) * 5 * 60 * 1000);
    weatherData.push({
        id: nextId++,
        temperature,
        humidity: 58 + (index % 5) * 2,
        windSpeed: 8 + (index % 4) * 2.4,
        date: date.toLocaleString()
    });
});

// 1. Middleware: Request logger
app.use((req, res, next) => {
    console.log(`${req.method} ${req.url}`);
    next();
});

// 2. Middleware: Parse form and JSON data
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// 3. Serve static files
app.use(express.static(path.join(__dirname, "public")));

// 4. GET route: Home page
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/api/stream", (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();
    res.write(`data: ${JSON.stringify({ type: "connected" })}\n\n`);

    clients.add(res);
    req.on("close", () => clients.delete(res));
});

app.get("/api/stats", (req, res) => {
    if (weatherData.length === 0) {
        return res.json({
            success: true,
            data: { temperature: null, humidity: null, windSpeed: null, count: 0 }
        });
    }

    const sum = weatherData.reduce((totals, item) => ({
        temperature: totals.temperature + item.temperature,
        humidity: totals.humidity + item.humidity,
        windSpeed: totals.windSpeed + item.windSpeed
    }), { temperature: 0, humidity: 0, windSpeed: 0 });

    res.json({
        success: true,
        data: {
            temperature: sum.temperature / weatherData.length,
            humidity: sum.humidity / weatherData.length,
            windSpeed: sum.windSpeed / weatherData.length,
            count: weatherData.length
        }
    });
});

// 5. GET route: Display all weather records
app.get("/api/readings", (req, res) => {
    res.json({
        success: true,
        count: weatherData.length,
        data: weatherData
    });
});

// 6. POST route: Add weather reading
app.post("/api/readings", (req, res) => {
    const { temperature, humidity, windSpeed } = req.body;

    // Server-side validation
    if (
        temperature === undefined ||
        humidity === undefined ||
        windSpeed === undefined ||
        temperature === "" ||
        humidity === "" ||
        windSpeed === ""
    ) {
        return res.status(400).json({
            success: false,
            message: "All fields are required!"
        });
    }

    const temp = Number(temperature);
    const hum = Number(humidity);
    const wind = Number(windSpeed);

    if (
        !Number.isFinite(temp) ||
        !Number.isFinite(hum) ||
        !Number.isFinite(wind)
    ) {
        return res.status(400).json({
            success: false,
            message: "Please enter valid numbers."
        });
    }

    if (temp < -50 || temp > 60) {
        return res.status(400).json({
            success: false,
            message: "Temperature must be between -50 and 60."
        });
    }

    if (hum < 0 || hum > 100) {
        return res.status(400).json({
            success: false,
            message: "Humidity must be between 0 and 100."
        });
    }

    if (wind < 0 || wind > 300) {
        return res.status(400).json({
            success: false,
            message: "Wind speed must be between 0 and 300."
        });
    }

    const reading = {
        id: nextId++,
        temperature: temp,
        humidity: hum,
        windSpeed: wind,
        date: new Date().toLocaleString()
    };

    weatherData.push(reading);
    broadcast("reading", reading);

    res.status(201).json({
        success: true,
        message: "Weather reading added successfully!",
        data: reading
    });
});

// 7. PUT route: Update weather reading
app.put("/api/readings/:id", (req, res) => {
    const id = Number(req.params.id);

    const reading = weatherData.find(item => item.id === id);

    if (!reading) {
        return res.status(404).json({
            success: false,
            message: "Weather reading not found."
        });
    }

    const { temperature, humidity, windSpeed } = req.body;

    if (
        temperature === undefined ||
        humidity === undefined ||
        windSpeed === undefined ||
        temperature === "" ||
        humidity === "" ||
        windSpeed === ""
    ) {
        return res.status(400).json({
            success: false,
            message: "All fields are required!"
        });
    }

    const temp = Number(temperature);
    const hum = Number(humidity);
    const wind = Number(windSpeed);

    if (
        !Number.isFinite(temp) ||
        !Number.isFinite(hum) ||
        !Number.isFinite(wind) ||
        temp < -50 || temp > 60 ||
        hum < 0 || hum > 100 ||
        wind < 0 || wind > 300
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid weather values."
        });
    }

    reading.temperature = temp;
    reading.humidity = hum;
    reading.windSpeed = wind;
    reading.date = new Date().toLocaleString();
    broadcast("reading", reading);

    res.json({
        success: true,
        message: "Weather reading updated successfully!",
        data: reading
    });
});

// 8. DELETE route: Delete weather reading
app.delete("/api/readings/:id", (req, res) => {
    const id = Number(req.params.id);

    const index = weatherData.findIndex(item => item.id === id);

    if (index === -1) {
        return res.status(404).json({
            success: false,
            message: "Weather reading not found."
        });
    }

    weatherData.splice(index, 1);
    broadcast("delete", { id });

    res.json({
        success: true,
        message: "Weather reading deleted successfully!"
    });
});

// 9. Handle unknown routes
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Page or API route not found."
    });
});

// 10. Centralized error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);

    res.status(500).json({
        success: false,
        message: "Internal Server Error!"
    });
});

setInterval(() => {
    const latest = weatherData[weatherData.length - 1];
    const baseTemperature = latest ? latest.temperature : 25;
    const baseHumidity = latest ? latest.humidity : 60;
    const baseWind = latest ? latest.windSpeed : 10;

    const reading = {
        id: nextId++,
        temperature: Number((baseTemperature + (Math.random() - 0.5) * 0.8).toFixed(1)),
        humidity: Number(Math.max(0, Math.min(100, baseHumidity + (Math.random() - 0.5) * 3)).toFixed(1)),
        windSpeed: Number(Math.max(0, Math.min(300, baseWind + (Math.random() - 0.5) * 2)).toFixed(1)),
        date: new Date().toLocaleString()
    };

    weatherData.push(reading);
    if (weatherData.length > 100) weatherData.shift();
    broadcast("reading", reading);
}, 5000);

// Start server
app.listen(PORT, () => {
    console.log(`Weather Station running at http://localhost:${PORT}`);
});
