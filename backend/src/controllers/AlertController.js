const pool = require('../config/db');

const mapAlertTypeToFrontendType = () => 'geofence';

const mapAlertRowToFrontendAlert = (row) => ({
  id: String(row.id),
  childId: String(row.child_id),
  type: mapAlertTypeToFrontendType(row.alert_type),
  message: row.message || '',
  location: {
    latitude: Number(row.location?.latitude ?? 0),
    longitude: Number(row.location?.longitude ?? 0),
  },
  timestamp: row.timestamp,
  acknowledged: Boolean(row.acknowledged),
});

const getAlerts = async (req, res) => {
  const parentId = req.user.id;

  try {
    const result = await pool.query(
      `
        SELECT
          a.id,
          a.child_id,
          a.alert_type,
          a.message,
          COALESCE(a.is_acknowledged, FALSE) AS acknowledged,
          a.timestamp,
          CASE
            WHEN lh.latitude IS NOT NULL AND lh.longitude IS NOT NULL THEN
              jsonb_build_object('latitude', lh.latitude, 'longitude', lh.longitude)
            ELSE
              jsonb_build_object('latitude', 0, 'longitude', 0)
          END AS location
        FROM alerts a
        INNER JOIN children c
          ON c.id = a.child_id
        LEFT JOIN LATERAL (
          SELECT latitude, longitude
          FROM location_history lh
          WHERE lh.child_id = a.child_id
            AND lh.timestamp <= a.timestamp
          ORDER BY lh.timestamp DESC
          LIMIT 1
        ) lh ON TRUE
        WHERE c.parent_id = $1
        ORDER BY a.timestamp DESC, a.id DESC;
      `,
      [parentId]
    );

    return res.status(200).json({
      data: result.rows.map(mapAlertRowToFrontendAlert),
    });
  } catch (error) {
    console.error('Error fetching alerts:', error);
    return res.status(500).json({
      message: 'Internal server error.',
    });
  }
};

const acknowledgeAlert = async (req, res) => {
  const parentId = req.user.id;
  const alertId = Number(req.params.id);

  if (!Number.isInteger(alertId)) {
    return res.status(400).json({
      message: 'id must be an integer.',
    });
  }

  try {
    const result = await pool.query(
      `
        WITH updated_alert AS (
          UPDATE alerts a
          SET
            is_acknowledged = TRUE
          FROM children c
          WHERE a.id = $1
            AND c.id = a.child_id
            AND c.parent_id = $2
          RETURNING a.id, a.child_id, a.alert_type, a.message, a.timestamp, a.is_acknowledged
        )
        SELECT
          ua.id,
          ua.child_id,
          ua.alert_type,
          ua.message,
          COALESCE(ua.is_acknowledged, FALSE) AS acknowledged,
          ua.timestamp,
          CASE
            WHEN lh.latitude IS NOT NULL AND lh.longitude IS NOT NULL THEN
              jsonb_build_object('latitude', lh.latitude, 'longitude', lh.longitude)
            ELSE
              jsonb_build_object('latitude', 0, 'longitude', 0)
          END AS location
        FROM updated_alert ua
        LEFT JOIN LATERAL (
          SELECT latitude, longitude
          FROM location_history lh
          WHERE lh.child_id = ua.child_id
            AND lh.timestamp <= ua.timestamp
          ORDER BY lh.timestamp DESC
          LIMIT 1
        ) lh ON TRUE;
      `,
      [alertId, parentId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: 'Alert not found.',
      });
    }

    return res.status(200).json({
      message: 'Alert acknowledged successfully.',
      data: mapAlertRowToFrontendAlert(result.rows[0]),
    });
  } catch (error) {
    console.error('Error acknowledging alert:', error);
    return res.status(500).json({
      message: 'Internal server error.',
    });
  }
};

module.exports = {
  getAlerts,
  acknowledgeAlert,
};
