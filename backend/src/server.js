const http = require('http');
const express = require('express');

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (err, origin) => {
  console.error('Uncaught Exception:', err, 'at:', origin);
});

const cors = require('cors');
require('dotenv').config();
require('./Cron/DeviceHeartbeat').startDeviceHeartbeatMonitor();

const authRoutes = require('./routes/AuthRoute');
const deviceRoutes = require('./routes/DeviceRoute');
const boundaryRoutes = require('./routes/BoundaryRoute');
const alertRoutes = require('./routes/AlertRoute');
const webhookRoutes = require('./routes/WebhookRoute');
const { initializeSocket } = require('./services/SocketService');

const PORT = process.env.PORT || 5000;

const app = express();

app.use(cors());
app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api/devices', deviceRoutes);
app.use('/api/boundaries', boundaryRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/location', webhookRoutes);

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

const server = http.createServer(app);
initializeSocket(server);

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
