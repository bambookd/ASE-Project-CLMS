const pool = require('../config/db');
const { emitToChildRoom } = require('../services/SocketService');

const getFirstDefined = (...values) => values.find((value) => value !== undefined && value !== null && value !== '');

const toNumberOrNaN = (value) => {
  if (value === undefined || value === null || value === '') {
    return Number.NaN;
  }

  return Number(value);
};

const toIntegerOrNaN = (value) => {
  const num = toNumberOrNaN(value);
  return Number.isInteger(num) ? num : Number.NaN;
};

const handleLocationWebhook = async (req, res) => {
  let client;

  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const query = req.query && typeof req.query === 'object' ? req.query : {};

    const rawChildId = getFirstDefined(query.child_id, query.childId, body.child_id, body.childId, body.child?.id);
    const rawLatitude = getFirstDefined(
      query.latitude,
      query.lat,
      body.latitude,
      body.lat,
      body.position?.latitude,
      body.position?.lat
    );
    const rawLongitude = getFirstDefined(
      query.longitude,
      query.lng,
      query.lon,
      body.longitude,
      body.lng,
      body.lon,
      body.position?.longitude,
      body.position?.lng,
      body.position?.lon
    );
    const rawAccuracyMeters = getFirstDefined(
      query.accuracy_meters,
      query.accuracy,
      body.accuracy_meters,
      body.accuracy,
      body.position?.accuracy,
      body.position?.attributes?.accuracy
    );
    const rawBatteryLevel = getFirstDefined(
      query.battery_level,
      query.battery,
      body.battery_level,
      body.battery,
      body.batteryLevel,
      body.attributes?.batteryLevel,
      body.position?.attributes?.batteryLevel
    );
    const rawDeviceToken = getFirstDefined(
      query.device_token,
      query.uniqueId,
      body.device_token,
      body.deviceToken,
      body.uniqueId,
      body.device?.uniqueId,
      body.position?.deviceUniqueId
    );

    if (rawLatitude === undefined || rawLongitude === undefined) {
      return res.status(400).json({
        message: 'latitude and longitude are required.',
      });
    }

    const explicitChildId = toIntegerOrNaN(rawChildId);
    const latitude = toNumberOrNaN(rawLatitude);
    const longitude = toNumberOrNaN(rawLongitude);
    const hasAccuracyMeters = rawAccuracyMeters !== undefined && rawAccuracyMeters !== null;
    const hasBatteryLevel = rawBatteryLevel !== undefined && rawBatteryLevel !== null;
    const accuracyMeters = hasAccuracyMeters ? toIntegerOrNaN(rawAccuracyMeters) : null;
    const batteryLevel = hasBatteryLevel ? toIntegerOrNaN(rawBatteryLevel) : null;
    const deviceToken = String(rawDeviceToken || '').trim();

    if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
      return res.status(400).json({
        message: 'Invalid payload. latitude and longitude must be numbers.',
      });
    }

    if (Number.isNaN(explicitChildId) && !deviceToken) {
      return res.status(400).json({
        message: 'Invalid payload. Provide child_id/childId or a valid device token (device_token/uniqueId).',
      });
    }

    if (!Number.isNaN(explicitChildId) && !Number.isInteger(explicitChildId)) {
      return res.status(400).json({
        message: 'Invalid payload. child_id must be an integer when provided.',
      });
    }

    if (hasAccuracyMeters && (!Number.isInteger(accuracyMeters) || accuracyMeters < 0)) {
      return res.status(400).json({
        message: 'Invalid payload. accuracy_meters must be a non-negative integer when provided.',
      });
    }

    if (hasBatteryLevel && (!Number.isInteger(batteryLevel) || batteryLevel < 0 || batteryLevel > 100)) {
      return res.status(400).json({
        message: 'Invalid payload. battery_level must be an integer between 0 and 100 when provided.',
      });
    }

    client = await pool.connect();
    await client.query('BEGIN');

    let childId = explicitChildId;

    if (Number.isNaN(childId) && deviceToken) {
      const childLookup = await client.query(
        `
          SELECT id
          FROM children
          WHERE device_token = $1
          LIMIT 1;
        `,
        [deviceToken]
      );

      if (childLookup.rowCount > 0) {
        childId = Number(childLookup.rows[0].id);
      }
    }

    if (!Number.isInteger(childId)) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        message: 'Unable to map incoming location to a child. Verify device token and child configuration.',
      });
    }

    const updateChildQuery = hasBatteryLevel
      ? `
        UPDATE children
        SET last_heartbeat = NOW(), battery_level = $2
        WHERE id = $1
        RETURNING id, name, battery_level, last_heartbeat, is_protected, status;
      `
      : `
        UPDATE children
        SET last_heartbeat = NOW()
        WHERE id = $1
        RETURNING id, name, battery_level, last_heartbeat, is_protected, status;
      `;

    const updateChildValues = hasBatteryLevel ? [childId, batteryLevel] : [childId];
    const childUpdateResult = await client.query(updateChildQuery, updateChildValues);

    if (childUpdateResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        message: `Child with id ${childId} not found.`,
      });
    }

    const insertLocationQuery = `
      INSERT INTO Location_History (child_id, latitude, longitude, accuracy_meters, geom)
      VALUES ($1, $2, $3, $4, ST_SetSRID(ST_MakePoint($3::numeric, $2::numeric), 4326))
      RETURNING id, child_id, latitude, longitude, accuracy_meters, timestamp;
    `;

    const locationValues = [childId, latitude, longitude, hasAccuracyMeters ? accuracyMeters : null];
    const locationResult = await client.query(insertLocationQuery, locationValues);
    const savedLocation = locationResult.rows[0];

    const safeZoneResult = await client.query(
      `
        SELECT id, child_id, zone_type, polygon_geom, center_point, radius_meters, created_at
        FROM Safe_Zones
        WHERE child_id = $1 AND active = true
        ORDER BY created_at DESC, id DESC
        LIMIT 1;
      `,
      [childId]
    );

    let generatedAlert = null;
    let isInsideSafeZone = true;
    const childInfo = childUpdateResult.rows[0];
    console.log(`[DEBUG-MONITOR] Child ${childId} | Protected: ${childInfo.is_protected} | Current Status: ${childInfo.status}`);

    if (safeZoneResult.rowCount > 0 && childInfo.is_protected) {
      const safeZone = safeZoneResult.rows[0];
      console.log(`[DEBUG-MONITOR] Monitoring via Zone ${safeZone.id} (${safeZone.zone_type}) for Child ${childId}`);

      if (safeZone.zone_type === 'polygon') {
        const polygonCheckResult = await client.query(
          `
            SELECT ST_Contains(
              $1::geometry,
              ST_SetSRID(ST_MakePoint($2::float8, $3::float8), 4326)
            ) AS is_inside;
          `,
          [safeZone.polygon_geom, longitude, latitude]
        );
        isInsideSafeZone = Boolean(polygonCheckResult.rows[0]?.is_inside);
        console.log(`[DEBUG-MONITOR] Polygon Result: Inside = ${isInsideSafeZone}`);
      } else if (safeZone.zone_type === 'radius') {
        const radiusCheckResult = await client.query(
          `
            SELECT ST_Distance(
              $1::geography,
              ST_SetSRID(ST_MakePoint($2::float8, $3::float8), 4326)::geography
            ) AS distance,
            ST_DWithin(
              $1::geography,
              ST_SetSRID(ST_MakePoint($2::float8, $3::float8), 4326)::geography,
              $4
            ) AS is_inside;
          `,
          [safeZone.center_point, longitude, latitude, safeZone.radius_meters]
        );
        isInsideSafeZone = Boolean(radiusCheckResult.rows[0]?.is_inside);
        const distanceVal = radiusCheckResult.rows[0]?.distance;
        console.log(`[DEBUG-MONITOR] Radius Result: Distance = ${distanceVal}m, Allowed = ${safeZone.radius_meters}m, Inside = ${isInsideSafeZone}`);
      }

      const previousStatus = String(childInfo.status || '').toLowerCase();
      const newStatus = isInsideSafeZone ? 'safe' : 'danger';
      const childName = childInfo.name || `Child ${childId}`;
      await client.query(
        `
          UPDATE children
          SET status = $1
          WHERE id = $2;
        `,
        [newStatus, childId]
      );

      if (!isInsideSafeZone && previousStatus !== 'danger') {
        console.log(`[!!! ALERT TRIGGERED !!!] Child ${childId} is OUTSIDE. Message: Bao An left safe zone.`);
        const alertMessage = `Child ${childName} has exit the safe zone`;
        const alertInsertResult = await client.query(
          `
            INSERT INTO Alerts (child_id, alert_type, message, acknowledged, is_acknowledged)
            VALUES ($1, 'zone_exit', $2, FALSE, FALSE)
            RETURNING id, child_id, alert_type, message, is_acknowledged, timestamp;
          `,
          [childId, alertMessage]
        );

        generatedAlert = alertInsertResult.rows[0];
        console.log(`[DATABASE-SUCCESS] Alert stored with ID: ${generatedAlert.id}`);
      } else {
        console.log(`[STILL SAFE] Child ${childId} is within bounds. No alert generated.`);
      }
    } else {
      if (safeZoneResult.rowCount === 0) console.log(`[DEBUG-MONITOR] No active zone to monitor for child ${childId}`);
      if (!childInfo.is_protected) console.log(`[DEBUG-MONITOR] Monitoring skipped: Protect Mode is OFF for child ${childId}`);
    }

    await client.query('COMMIT');

    const currentBatteryLevel = childUpdateResult.rows[0].battery_level;
    const finalStatus = safeZoneResult.rowCount > 0 && childInfo.is_protected ? (isInsideSafeZone ? 'safe' : 'danger') : 'safe';

    emitToChildRoom(childId, 'NEW_LOCATION', {
      id: savedLocation.id,
      child_id: savedLocation.child_id,
      latitude: savedLocation.latitude,
      longitude: savedLocation.longitude,
      accuracy_meters: savedLocation.accuracy_meters,
      battery_level: currentBatteryLevel,
      status: finalStatus,
      timestamp: savedLocation.timestamp,
    });

    if (generatedAlert) {
      emitToChildRoom(childId, 'SAFE_ZONE_ALERT', generatedAlert);
    }

    return res.status(201).json({
      message: 'Location received and processed successfully.',
      data: {
        location: savedLocation,
        battery_level: currentBatteryLevel,
        status: finalStatus,
        alert: generatedAlert,
      },
    });
  } catch (error) {
    if (client) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Rollback failed:', rollbackError);
      }
    }

    console.error('Error processing location webhook:', error);
    return res.status(500).json({
      message: 'Internal server error.',
    });
  } finally {
    if (client) {
      client.release();
    }
  }
};

module.exports = {
  handleLocationWebhook,
};