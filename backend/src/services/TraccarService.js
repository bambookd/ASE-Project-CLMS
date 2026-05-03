const dotEnv = require('dotenv');
dotEnv.config();

const TRACCAR_URL = process.env.TRACCAR_API_URL || 'https://demo.traccar.org/api';
const EMAIL = process.env.TRACCAR_EMAIL;
const PASSWORD = process.env.TRACCAR_PASSWORD;

// Create Basic Auth token from credentials
const base64Credentials = Buffer.from(`${EMAIL}:${PASSWORD}`).toString('base64');
const headers = {
    'Authorization': `Basic ${base64Credentials}`,
    'Accept': 'application/json',
    'Content-Type': 'application/json'
};

class TraccarService {

    /**
     * Get the latest GPS positions of all online devices mapped with their uniqueId.
     * We need to fetch both /devices and /positions because Traccar's positions 
     * only return the internal database deviceId, not the user-facing uniqueId (device_token).
     */
    static async getLatestPositions() {
        if (!EMAIL || !PASSWORD) {
            console.warn('Traccar credentials not configured in .env. Skipping fetch.');
            return [];
        }

        try {
            // 1. Fetch devices to get the uniqueId mapping
            const devicesRes = await fetch(`${TRACCAR_URL}/devices`, { method: 'GET', headers });
            if (!devicesRes.ok) throw new Error(`Devices HTTP Error: ${devicesRes.status}`);
            const devices = await devicesRes.json();

            // 2. Fetch the latest live positions
            const positionsRes = await fetch(`${TRACCAR_URL}/positions`, { method: 'GET', headers });
            if (!positionsRes.ok) throw new Error(`Positions HTTP Error: ${positionsRes.status}`);
            const positions = await positionsRes.json();

            // 3. Map the uniqueId onto the position payload
            return positions.map(pos => {
                const device = devices.find(d => d.id === pos.deviceId);
                return {
                    ...pos,
                    uniqueId: device ? device.uniqueId : null // uniqueId matches backend device_token
                };
            });
        } catch (error) {
            console.error('Error fetching Traccar positions:', error.message);
            throw error;
        }
    }
}

module.exports = TraccarService;
