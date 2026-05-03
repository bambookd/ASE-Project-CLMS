const cron = require('node-cron');
const pool = require('../config/db');
const { emitToChildRoom } = require('../services/SocketService');

let heartbeatJob;

const startDeviceHeartbeatMonitor = () => {
  if (heartbeatJob) {
    return heartbeatJob;
  }

  heartbeatJob = cron.schedule('* * * * *', async () => {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const staleDevicesResult = await client.query(
        `
          SELECT id
          FROM children
          WHERE last_heartbeat IS NOT NULL
            AND last_heartbeat < NOW() - INTERVAL '5 minutes'
            AND status NOT IN ('offline', 'lost_signal')
            AND is_protected = TRUE
          FOR UPDATE;
        `
      );

      const alertsToEmit = [];

      for (const row of staleDevicesResult.rows) {
        const childId = row.id;

        await client.query(
          `
            UPDATE children
            SET status = 'offline'
            WHERE id = $1;
          `,
          [childId]
        );

        const alertMessage = `Device for child ${childId} is offline (no heartbeat for over 5 minutes).`;
        const alertInsertResult = await client.query(
          `
            INSERT INTO alerts (child_id, alert_type, message, is_acknowledged)
            VALUES ($1, 'device_offline', $2, FALSE)
            RETURNING id, child_id, alert_type, message, is_acknowledged, timestamp;
          `,
          [childId, alertMessage]
        );

        alertsToEmit.push(alertInsertResult.rows[0]);
      }

      await client.query('COMMIT');

      for (const alert of alertsToEmit) {
        try {
          emitToChildRoom(alert.child_id, 'DEVICE_OFFLINE_ALERT', alert);
        } catch (socketError) {
          console.error('Failed to emit DEVICE_OFFLINE_ALERT:', socketError);
        }
      }
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Device heartbeat rollback failed:', rollbackError);
      }

      console.error('Device heartbeat monitor failed:', error);
    } finally {
      client.release();
    }
  });

  return heartbeatJob;
};

module.exports = {
  startDeviceHeartbeatMonitor,
};
