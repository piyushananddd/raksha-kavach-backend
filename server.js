const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3000;// Aapka local server port

// Middleware
app.use(cors());
app.use(bodyParser.json());

// Global variable data store karne ke liye (Temporary)
// let latestSensorData = {
//     ldrValue: 0,
//     vehicleCount: 0,
//     humanCount: 0,
//      sosCount: 0,
//     status: "Waiting for ESP32...",
//     sosTriggered: false,
//     lastHumanUpdate: Date.now()

let savedData = { sosCount: 0 };

try {
    savedData = JSON.parse(
        fs.readFileSync("./data.json", "utf8")
    );
} catch (err) {
    console.log("No saved data found");
}

let latestSensorData = {
    ldrValue: 0,
     ldr1: 0,
    ldr2: 0,
    vehicleCount: 0,
    humanCount: 0,
    sosCount: savedData.sosCount || 0,
    status: "Waiting for ESP32...",
    sosTriggered: false,
    lastHumanUpdate: Date.now(),
lastEspUpdate: Date.now()

};

// 1. API Endpoint: Jaha ESP32 data POST karega
app.post('/api/sensor-data', (req, res) => {
    latestSensorData.lastEspUpdate = Date.now();
    const { ldr1, ldr2, vehicleCount } = req.body;

    if (
        ldr1 === undefined ||
        ldr2 === undefined ||
        vehicleCount === undefined
    ) {
        return res.status(400).json({ error: "Invalid Data received" });
    }

    latestSensorData.ldr1 = ldr1;
    latestSensorData.ldr2 = ldr2;
    latestSensorData.ldrValue = Math.min(ldr1, ldr2);
    latestSensorData.vehicleCount = vehicleCount;

    // Safety Logic: Agar light kam hai (LDR low) aur gaadi paas hai (Distance low)
    if ((ldr1 < 300 || ldr2 < 300) && vehicleCount > 0) {
        latestSensorData.status = "Unsafe - Low Light & Vehicle Nearby";
        // Yahan aap apna Telegram Alert logic bhi daal sakte hain
    } else if (ldr1 < 300 || ldr2 < 300) {
        latestSensorData.status = "Alert - Poorly Lit Area";
    } else {
        latestSensorData.status = "Safe";
    }

    console.log("Data Received from ESP32:", latestSensorData);

    res.status(200).json({
        message: "Data received successfully",
        status: latestSensorData.status,
        sosState: latestSensorData.sosTriggered
    });
});

// 2. API Endpoint: Jaha se aapki Frontend Website data GET karegi
app.get('/api/dashboard', (req, res) => {
    res.status(200).json(latestSensorData);
});

app.post('/api/human-count', (req, res) => {

    const { humans } = req.body;

    latestSensorData.humanCount = humans;
    latestSensorData.lastHumanUpdate = Date.now();

    console.log("Human Count:", humans);

    res.status(200).json({
        success: true
    });
});

app.post('/api/toggle-sos', (req, res) => {
    const { action } = req.body;

    if (action === "ON") {
        latestSensorData.sosCount++;
        fs.writeFileSync(
            "./data.json",
            JSON.stringify(
                {
                    sosCount: latestSensorData.sosCount
                },
                null,
                2
            )
        );
        latestSensorData.sosTriggered = true;
        latestSensorData.status = "CRITICAL EMERGENCY - SOS ACTIVATED";

        setTimeout(() => {
            latestSensorData.sosTriggered = false;
            latestSensorData.status = "Safe";

            console.log("SOS Auto OFF after 10 seconds");
        }, 10000);
    } else {
        latestSensorData.sosTriggered = false;
    }

    console.log("SOS State:", latestSensorData.sosTriggered);

    res.status(200).json({
        success: true,
        sosState: latestSensorData.sosTriggered
    });
});
setInterval(() => {
    const now = Date.now();

    // Human detector timeout
    if (now - latestSensorData.lastHumanUpdate > 5000) {
        latestSensorData.humanCount = 0;
    }

    // ESP timeout
    if (now - latestSensorData.lastEspUpdate > 10000) {
        latestSensorData.vehicleCount = 0;
        latestSensorData.status = "Waiting for ESP32...";
    }

}, 1000);
// Server Start
app.listen(PORT, () => {
    console.log(`Raksha Kavach Server running on http://localhost:${PORT}`);
});