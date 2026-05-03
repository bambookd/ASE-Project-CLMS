const pool = require('../config/db');
const TraccarService = require('../services/TraccarService');
const { emitToChildRoom } = require('../services/SocketService');

const DEFAULT_ZONE_EXIT_RESEND_SECONDS = 60;
const parsedZoneExitResendSeconds = Number.parseInt(process.env.ZONE_EXIT_RESEND_SECONDS || '', 10);
const zoneExitResendSeconds = Number.isInteger(parsedZoneExitResendSeconds) && parsedZoneExitResendSeconds > 0
  ? parsedZoneExitResendSeconds
  : DEFAULT_ZONE_EXIT_RESEND_SECONDS;
const ZONE_EXIT_RESEND_INTERVAL_MS = zoneExitResendSeconds * 1000;

const mapDbStatusToChildStatus = (status, hasUnacknowledgedDangerAlert) => {
  if (hasUnacknowledgedDangerAlert) {
    return 'danger';
  }

  if (['offline', 'lost_signal', 'zone_exit'].includes(String(status || '').toLowerCase())) {
    return 'danger';
  }

  return 'safe';
};

const mapDeviceRowToChild = (row) => ({
  id: String(row.id),
  name: row.name || '',
  age: 0,
  deviceId: row.device_token || '',
  avatar: `https://i.pravatar.cc/150?img=${(Number(row.id) % 70) + 1}`,
  status: mapDbStatusToChildStatus(row.status, row.has_unacknowledged_danger_alert),
  battery: Number(row.battery_level ?? 0),
  isProtected: Boolean(row.is_protected),
  lastUpdate: row.last_heartbeat ? new Date(row.last_heartbeat).toISOString() : '',
  currentLocation: {
    id: row.location_id ? String(row.location_id) : `loc-${row.id}`,
    childId: String(row.id),
    latitude: Number(row.latitude ?? 0),
    longitude: Number(row.longitude ?? 0),
    timestamp: row.location_timestamp || row.last_heartbeat || row.created_at || new Date().toISOString(),
    accuracy: Number(row.accuracy_meters ?? 0),
  },
});

const shouldCreateZoneExitAlert = async (childId, wasDangerBefore) => {
  if (!wasDangerBefore) {
    return true;
  }

  const latestAlertResult = await pool.query(
    `
      SELECT timestamp
      FROM alerts
      WHERE child_id = $1
        AND alert_type = 'zone_exit'
      ORDER BY timestamp DESC, id DESC
      LIMIT 1;
    `,
    [childId]
  );

  if (latestAlertResult.rowCount === 0) {
    return true;
  }

  const lastAlertTime = new Date(latestAlertResult.rows[0].timestamp).getTime();
  if (!Number.isFinite(lastAlertTime)) {
    return true;
  }

  return (Date.now() - lastAlertTime) >= ZONE_EXIT_RESEND_INTERVAL_MS;
};

const evaluateProtectedLivePosition = async (childRow, livePos) => {
  if (!childRow || !livePos || !childRow.is_protected) {
    return {
      nextStatus: childRow?.status,
      generatedAlert: null,
    };
  }

  const childId = Number(childRow.id);

  if (!Number.isInteger(childId)) {
    return {
      nextStatus: childRow.status,
      generatedAlert: null,
    };
  }

  const latitude = Number(livePos.latitude);
  const longitude = Number(livePos.longitude);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return {
      nextStatus: childRow.status,
      generatedAlert: null,
    };
  }

  const activeZoneResult = await pool.query(
    `
      SELECT id, zone_type, polygon_geom, center_point, radius_meters
      FROM safe_zones
      WHERE child_id = $1
        AND active = TRUE
      ORDER BY created_at DESC, id DESC
      LIMIT 1;
    `,
    [childId]
  );

  if (activeZoneResult.rowCount === 0) {
    return {
      nextStatus: childRow.status,
      generatedAlert: null,
    };
  }

  const activeZone = activeZoneResult.rows[0];
  let isInsideSafeZone = true;

  if (activeZone.zone_type === 'polygon') {
    const polygonCheck = await pool.query(
      `
        SELECT ST_Contains(
          $1::geometry,
          ST_SetSRID(ST_MakePoint($2::float8, $3::float8), 4326)
        ) AS is_inside;
      `,
      [activeZone.polygon_geom, longitude, latitude]
    );

    isInsideSafeZone = Boolean(polygonCheck.rows[0]?.is_inside);
  } else if (activeZone.zone_type === 'radius') {
    const radiusCheck = await pool.query(
      `
        SELECT ST_DWithin(
          $1::geography,
          ST_SetSRID(ST_MakePoint($2::float8, $3::float8), 4326)::geography,
          $4
        ) AS is_inside;
      `,
      [activeZone.center_point, longitude, latitude, activeZone.radius_meters]
    );

    isInsideSafeZone = Boolean(radiusCheck.rows[0]?.is_inside);
  }

  const previousStatus = String(childRow.status || '').toLowerCase();
  const nextStatus = isInsideSafeZone ? 'safe' : 'danger';
  const childName = childRow.name || `Child ${childId}`;

  if (previousStatus !== nextStatus) {
    await pool.query(
      `
        UPDATE children
        SET status = $1
        WHERE id = $2;
      `,
      [nextStatus, childId]
    );
  }

  let generatedAlert = null;

  const shouldInsertZoneExitAlert = !isInsideSafeZone && await shouldCreateZoneExitAlert(childId, previousStatus === 'danger');

  if (shouldInsertZoneExitAlert) {
    const alertMessage = `Child ${childName} has exit the safe zone`;
    const alertInsert = await pool.query(
      `
        INSERT INTO alerts (child_id, alert_type, message, acknowledged, is_acknowledged)
        VALUES ($1, 'zone_exit', $2, FALSE, FALSE)
        RETURNING id, child_id, alert_type, message, is_acknowledged, timestamp;
      `,
      [childId, alertMessage]
    );

    generatedAlert = alertInsert.rows[0] || null;
  }

  return {
    nextStatus,
    generatedAlert,
  };
};

const getDevices = async (req, res) => {
  try {
    const parentId = req.user.id;

    const result = await pool.query(
      `
        SELECT
          c.id,
          c.name,
          c.device_token,
          c.battery_level,
          c.last_heartbeat,
          c.status,
          c.is_protected,
          c.created_at,
          lh.id AS location_id,
          lh.latitude,
          lh.longitude,
          lh.accuracy_meters,
          lh.timestamp AS location_timestamp,
          EXISTS (
            SELECT 1
            FROM alerts a
            WHERE a.child_id = c.id
              AND COALESCE(a.is_acknowledged, FALSE) = FALSE
              AND a.alert_type IN ('zone_exit', 'device_offline')
          ) AS has_unacknowledged_danger_alert
        FROM children c
        LEFT JOIN LATERAL (
          SELECT id, latitude, longitude, accuracy_meters, timestamp
          FROM location_history lh
          WHERE lh.child_id = c.id
          ORDER BY timestamp DESC
          LIMIT 1
        ) lh ON TRUE
        WHERE c.parent_id = $1
        ORDER BY id ASC;
      `,
      [parentId]
    );

    let deviceRows = result.rows;

    try {
      // Fetch LIVE positions from Traccar
      const liveTraccarPositions = await TraccarService.getLatestPositions();
      const alertsToEmit = [];

      // Merge live data over the historical DB data
      deviceRows = await Promise.all(deviceRows.map(async (row) => {
        // Match Traccar's uniqueId with the database's device_token
        const livePos = liveTraccarPositions.find(p => p.uniqueId === row.device_token);

        if (livePos) {
          row.latitude = livePos.latitude;
          row.longitude = livePos.longitude;
          row.accuracy_meters = livePos.accuracy;
          row.location_timestamp = livePos.deviceTime;

          const batteryLevel = Number(livePos.attributes?.batteryLevel);
          if (Number.isFinite(batteryLevel)) {
            row.battery_level = batteryLevel;
          }

          // Keep heartbeat fresh when Traccar live data is available.
          await pool.query(
            `
              UPDATE children
              SET
                last_heartbeat = NOW(),
                battery_level = COALESCE($2, battery_level)
              WHERE id = $1;
            `,
            [row.id, Number.isFinite(batteryLevel) ? batteryLevel : null]
          );

          const evaluation = await evaluateProtectedLivePosition(row, livePos);
          if (evaluation.nextStatus) {
            row.status = evaluation.nextStatus;
          }

          if (evaluation.generatedAlert) {
            alertsToEmit.push(evaluation.generatedAlert);
          }

          row.last_heartbeat = new Date().toISOString();

          if (livePos.attributes && livePos.attributes.batteryLevel) {
            row.battery_level = livePos.attributes.batteryLevel;
          }
        }
        return row;
      }));

      for (const alert of alertsToEmit) {
        try {
          emitToChildRoom(alert.child_id, 'SAFE_ZONE_ALERT', alert);
        } catch (socketError) {
          console.error('Failed to emit SAFE_ZONE_ALERT:', socketError);
        }
      }
    } catch (traccarError) {
      console.warn('Failed to fetch live data from Traccar. Falling back to DB historical data.');
    }

    return res.status(200).json({
      data: deviceRows.map(mapDeviceRowToChild),
    });
  } catch (error) {
    console.error('Error fetching devices:', error);
    return res.status(500).json({
      message: 'Internal server error.',
    });
  }
};

const createDevice = async (req, res) => {
  try {
    const parentId = req.user.id;
    const { name, device_token: rawDeviceToken } = req.body;

    const deviceToken = String(rawDeviceToken || '').trim();

    if (!name || !deviceToken) {
      return res.status(400).json({
        message: 'name and device_token are required.',
      });
    }

    // Save to local DB
    const insertResult = await pool.query(
      `
        INSERT INTO children (parent_id, name, device_token, status, last_heartbeat)
        VALUES ($1, $2, $3, 'active', NOW())
        RETURNING id, name, device_token, battery_level, last_heartbeat, status, created_at;
      `,
      [parentId, name, deviceToken]
    );

    const createdChild = mapDeviceRowToChild({
      ...insertResult.rows[0],
      has_unacknowledged_danger_alert: false,
      location_id: null,
      latitude: null,
      longitude: null,
      accuracy_meters: null,
      location_timestamp: null,
    });

    return res.status(201).json({
      message: 'Device created successfully.',
      data: createdChild,
    });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({
        message: 'device_token already exists.',
      });
    }

    console.error('Error creating device:', error);
    return res.status(500).json({
      message: 'Internal server error.',
    });
  }
};

const toggleProtection = async (req, res) => {
  const client = await pool.connect();

  try {
    const childId = Number(req.params.id);
    const { isProtected } = req.body;
    const parentId = req.user.id;

    if (!Number.isInteger(childId)) {
      return res.status(400).json({
        message: 'id must be an integer.',
      });
    }

    if (typeof isProtected !== 'boolean') {
      return res.status(400).json({
        message: 'isProtected must be a boolean.',
      });
    }

    await client.query('BEGIN');

    const childResult = await client.query(
      `
        SELECT id, parent_id, status, is_protected, battery_level, last_heartbeat, created_at, name, device_token
        FROM children
        WHERE id = $1
          AND parent_id = $2
        FOR UPDATE;
      `,
      [childId, parentId]
    );

    if (childResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        message: 'Device not found or not owned by user.',
      });
    }

    const childRow = childResult.rows[0];

    const updateProtectionResult = await client.query(
      `
        UPDATE children
        SET is_protected = $1
        WHERE id = $2
        RETURNING id, name, device_token, battery_level, last_heartbeat, status, is_protected, created_at;
      `,
      [isProtected, childId]
    );

    let generatedAlert = null;

    if (isProtected) {
      const latestLocationResult = await client.query(
        `
          SELECT id, latitude, longitude, accuracy_meters, timestamp
          FROM location_history
          WHERE child_id = $1
          ORDER BY timestamp DESC, id DESC
          LIMIT 1;
        `,
        [childId]
      );

      const activeZoneResult = await client.query(
        `
          SELECT id, zone_type, polygon_geom, center_point, radius_meters
          FROM safe_zones
          WHERE child_id = $1
            AND active = TRUE
          ORDER BY created_at DESC, id DESC
          LIMIT 1;
        `,
        [childId]
      );

      let latestLocation = latestLocationResult.rowCount > 0 ? latestLocationResult.rows[0] : null;

      if (!latestLocation && childRow.device_token) {
        try {
          const liveTraccarPositions = await TraccarService.getLatestPositions();
          const livePos = liveTraccarPositions.find((pos) => pos.uniqueId === childRow.device_token);

          if (livePos && Number.isFinite(Number(livePos.latitude)) && Number.isFinite(Number(livePos.longitude))) {
            const liveLocationInsert = await client.query(
              `
                INSERT INTO location_history (child_id, latitude, longitude, accuracy_meters, geom)
                VALUES ($1, $2, $3, $4, ST_SetSRID(ST_MakePoint($3::numeric, $2::numeric), 4326))
                RETURNING id, latitude, longitude, accuracy_meters, timestamp;
              `,
              [
                childId,
                Number(livePos.latitude),
                Number(livePos.longitude),
                Number.isInteger(Number(livePos.accuracy)) ? Number(livePos.accuracy) : null,
              ]
            );

            latestLocation = liveLocationInsert.rows[0];
          }
        } catch (traccarError) {
          console.warn('Failed to fetch live Traccar location during protection toggle.');
        }
      }

      if (latestLocation && activeZoneResult.rowCount > 0) {
        const activeZone = activeZoneResult.rows[0];

        let isInsideSafeZone = true;

        if (activeZone.zone_type === 'polygon') {
          const polygonCheck = await client.query(
            `
              SELECT ST_Contains(
                $1::geometry,
                ST_SetSRID(ST_MakePoint($2::float8, $3::float8), 4326)
              ) AS is_inside;
            `,
            [activeZone.polygon_geom, latestLocation.longitude, latestLocation.latitude]
          );

          isInsideSafeZone = Boolean(polygonCheck.rows[0]?.is_inside);
        } else if (activeZone.zone_type === 'radius') {
          const radiusCheck = await client.query(
            `
              SELECT ST_DWithin(
                $1::geography,
                ST_SetSRID(ST_MakePoint($2::float8, $3::float8), 4326)::geography,
                $4
              ) AS is_inside;
            `,
            [activeZone.center_point, latestLocation.longitude, latestLocation.latitude, activeZone.radius_meters]
          );

          isInsideSafeZone = Boolean(radiusCheck.rows[0]?.is_inside);
        }

        const previousStatus = String(childRow.status || '').toLowerCase();
        const nextStatus = isInsideSafeZone ? 'safe' : 'danger';
        const childName = childRow.name || `Child ${childId}`;

        await client.query(
          `
            UPDATE children
            SET status = $1
            WHERE id = $2;
          `,
          [nextStatus, childId]
        );

        const shouldInsertZoneExitAlert = !isInsideSafeZone
          && await shouldCreateZoneExitAlert(childId, previousStatus === 'danger');

        if (shouldInsertZoneExitAlert) {
          const alertMessage = `Child ${childName} has exit the safe zone`;
          const alertInsert = await client.query(
            `
              INSERT INTO alerts (child_id, alert_type, message, acknowledged, is_acknowledged)
              VALUES ($1, 'zone_exit', $2, FALSE, FALSE)
              RETURNING id, child_id, alert_type, message, is_acknowledged, timestamp;
            `,
            [childId, alertMessage]
          );

          generatedAlert = alertInsert.rows[0];
        }
      }
    } else {
      await client.query(
        `
          UPDATE children
          SET status = 'safe'
          WHERE id = $1;
        `,
        [childId]
      );
    }

    await client.query('COMMIT');

    const updatedChild = updateProtectionResult.rows[0];

    if (generatedAlert) {
      emitToChildRoom(childId, 'SAFE_ZONE_ALERT', generatedAlert);
    }

    return res.status(200).json({
      message: `Protection ${isProtected ? 'enabled' : 'disabled'} successfully.`,
      data: mapDeviceRowToChild(updatedChild),
      alert: generatedAlert,
    });
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Toggle protection rollback failed:', rollbackError);
    }

    console.error('Error toggling protection:', error);
    return res.status(500).json({
      message: 'Internal server error.',
    });
  } finally {
    client.release();
  }
};

module.exports = {
  getDevices,
  createDevice,
  toggleProtection,
};
