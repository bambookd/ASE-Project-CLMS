const pool = require('../config/db');

const EARTH_RADIUS_METERS = 6371000;

const toRadians = (value) => (value * Math.PI) / 180;

const haversineDistanceMeters = (lat1, lng1, lat2, lng2) => {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2
    + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(a));
};

const mapBoundaryRowToSafeZone = (row) => {
  const centerGeoJson = row.center_geojson ? JSON.parse(row.center_geojson) : null;
  const polygonGeoJson = row.polygon_geojson ? JSON.parse(row.polygon_geojson) : null;

  let latitude = 0;
  let longitude = 0;
  let radius = 0;
  let shape;
  let points;
  let width;
  let height;

  if (row.zone_type === 'radius' && centerGeoJson?.coordinates?.length >= 2) {
    longitude = Number(centerGeoJson.coordinates[0]);
    latitude = Number(centerGeoJson.coordinates[1]);
    radius = Number(row.radius_meters ?? 0);
    shape = 'circle';
  }

  if (row.zone_type === 'polygon' && Array.isArray(polygonGeoJson?.coordinates?.[0])) {
    const ring = polygonGeoJson.coordinates[0];
    const rawPoints = ring
      .filter((point) => Array.isArray(point) && point.length >= 2)
      .map((point) => [Number(point[1]), Number(point[0])]) // Convert to [lat, lng]
      .filter((point) => !Number.isNaN(point[0]) && !Number.isNaN(point[1]));

    if (rawPoints.length > 0) {
      const lats = rawPoints.map((p) => p[0]);
      const lngs = rawPoints.map((p) => p[1]);

      const minLng = Math.min(...lngs);
      const maxLng = Math.max(...lngs);
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);

      longitude = (minLng + maxLng) / 2;
      latitude = (minLat + maxLat) / 2;
      radius = 0;
      shape = 'polygon';
      points = rawPoints;
    }
  }

  return {
    id: String(row.id),
    childId: String(row.child_id),
    name: row.name || 'Safe Zone',
    latitude,
    longitude,
    radius,
    shape,
    points,
    width,
    height,
    active: row.active !== false,
    createdAt: row.created_at,
  };
};

const parsePolygonCoordinatesToWkt = (coordinates) => {
  if (!Array.isArray(coordinates) || coordinates.length < 3) {
    return null;
  }

  const points = coordinates.map((point) => {
    if (!Array.isArray(point) || point.length < 2) {
      return null;
    }

    // Input points are [lat, lng] from frontend
    const latVal = Number(point[0]);
    const lngVal = Number(point[1]);

    if (Number.isNaN(lngVal) || Number.isNaN(latVal)) {
      return null;
    }

    // PostGIS WKT uses X Y (Lng Lat)
    return `${lngVal} ${latVal}`;
  });

  if (points.some((p) => p === null)) {
    return null;
  }

  const sortedPoints = [...points];
  if (sortedPoints[0] !== sortedPoints[sortedPoints.length - 1]) {
    sortedPoints.push(sortedPoints[0]);
  }

  return `POLYGON((${sortedPoints.join(', ')}))`;
};

const ensureChildOwnership = async (client, childId, parentId) => {
  const ownershipResult = await client.query(
    `
      SELECT id
      FROM children
      WHERE id = $1
        AND parent_id = $2
      LIMIT 1;
    `,
    [childId, parentId]
  );

  return ownershipResult.rowCount > 0;
};

const getBoundaryByChildId = async (req, res) => {
  const childId = Number(req.params.childId);
  const parentId = req.user.id;

  if (!Number.isInteger(childId)) {
    return res.status(400).json({
      message: 'childId must be an integer.',
    });
  }

  const client = await pool.connect();

  try {
    const hasOwnership = await ensureChildOwnership(client, childId, parentId);

    if (!hasOwnership) {
      return res.status(403).json({
        message: 'Forbidden. You do not have access to this child.',
      });
    }

    const boundaryResult = await client.query(
      `
        SELECT
          sz.id,
          sz.child_id,
          sz.name,
          sz.zone_type,
          ST_AsGeoJSON(sz.polygon_geom) AS polygon_geojson,
          ST_AsGeoJSON(sz.center_point) AS center_geojson,
          sz.radius_meters,
          sz.active,
          sz.created_at
        FROM safe_zones sz
        JOIN children c ON c.id = sz.child_id
        WHERE sz.child_id = $1 AND c.parent_id = $2
        ORDER BY sz.created_at DESC;
      `,
      [childId, parentId]
    );

    return res.status(200).json({
      data: boundaryResult.rows.map(mapBoundaryRowToSafeZone),
    });
  } catch (error) {
    console.error('Error fetching boundaries:', error);
    return res.status(500).json({
      message: 'Internal server error.',
    });
  } finally {
    client.release();
  }
};

const upsertBoundaryByChildId = async (req, res) => {
  const childId = Number(req.params.childId);
  const parentId = req.user.id;

  if (!Number.isInteger(childId)) {
    return res.status(400).json({
      message: 'childId must be an integer.',
    });
  }

  const { id, name, active, zone_type: zoneType, center_lng: rawCenterLng, center_lat: rawCenterLat, radius_meters: rawRadiusMeters, wkt, coordinates } = req.body;

  if (!['radius', 'polygon'].includes(zoneType)) {
    return res.status(400).json({
      message: "zone_type must be either 'radius' or 'polygon'.",
    });
  }

  let polygonWkt = null;
  let centerLng = null;
  let centerLat = null;
  let radiusMeters = null;

  if (zoneType === 'radius') {
    centerLng = Number(rawCenterLng);
    centerLat = Number(rawCenterLat);
    radiusMeters = Number(rawRadiusMeters);
  }

  if (zoneType === 'polygon') {
    polygonWkt = typeof wkt === 'string' && wkt.trim() ? wkt.trim() : parsePolygonCoordinatesToWkt(coordinates);
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    console.log(`[DEBUG-BACKEND] upsertBoundaryByChildId: childId=${childId}, parentId=${parentId}, zoneType=${zoneType}`);
    console.log(`[DEBUG-BACKEND] Request Body:`, req.body);

    const hasOwnership = await ensureChildOwnership(client, childId, parentId);

    if (!hasOwnership) {
      await client.query('ROLLBACK');
      return res.status(403).json({
        message: 'Forbidden. You do not have access to this child.',
      });
    }

    if (zoneType === 'radius') {
      if (Number.isNaN(centerLng) || Number.isNaN(centerLat) || !Number.isInteger(radiusMeters) || radiusMeters <= 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          message: 'For radius zones, valid center coordinates and a positive radius are required.',
        });
      }
    } else if (zoneType === 'polygon') {
      if (!polygonWkt) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          message: 'For polygon zones, valid coordinates are required to form a closed shape.',
        });
      }
    }

    let result;
    if (id) {
      // Update existing zone
      if (zoneType === 'radius') {
        result = await client.query(
          `
            UPDATE safe_zones
            SET name = $1, active = $2, center_point = ST_SetSRID(ST_MakePoint($3, $4), 4326), radius_meters = $5, polygon_geom = NULL, zone_type = 'radius'
            WHERE id = $6 AND child_id = $7
            RETURNING id, child_id, name, zone_type, ST_AsGeoJSON(center_point) AS center_geojson, radius_meters, active, created_at;
          `,
          [name || 'Safe Zone', active !== false, centerLng, centerLat, radiusMeters, id, childId]
        );
      } else {
        result = await client.query(
          `
            UPDATE safe_zones
            SET name = $1, active = $2, polygon_geom = ST_GeomFromText($3, 4326), center_point = NULL, radius_meters = NULL, zone_type = 'polygon'
            WHERE id = $4 AND child_id = $5
            RETURNING id, child_id, name, zone_type, ST_AsGeoJSON(polygon_geom) AS polygon_geojson, active, created_at;
          `,
          [name || 'Safe Zone', active !== false, polygonWkt, id, childId]
        );
      }
    } else {
      // Insert new zone
      if (zoneType === 'radius') {
        const insertValues = [childId, name || 'Safe Zone', centerLng, centerLat, radiusMeters, active !== false];
        console.log(`[DEBUG-BACKEND] Executing RADIUS insert with values:`, insertValues);
        result = await client.query(
          `
            INSERT INTO safe_zones (child_id, name, zone_type, center_point, radius_meters, active)
            VALUES ($1, $2, 'radius', ST_SetSRID(ST_MakePoint($3, $4), 4326), $5, $6)
            RETURNING id, child_id, name, zone_type, ST_AsGeoJSON(center_point) AS center_geojson, radius_meters, active, created_at;
          `,
          insertValues
        );
      } else {
        const insertValues = [childId, name || 'Safe Zone', polygonWkt, active !== false];
        console.log(`[DEBUG-BACKEND] Executing POLYGON insert with values:`, insertValues);
        result = await client.query(
          `
            INSERT INTO safe_zones (child_id, name, zone_type, polygon_geom, active)
            VALUES ($1, $2, 'polygon', ST_GeomFromText($3, 4326), $4)
            RETURNING id, child_id, name, zone_type, ST_AsGeoJSON(polygon_geom) AS polygon_geojson, active, created_at;
          `,
          insertValues
        );
      }
    }

    // If this zone is being set active, ensure it's the only active zone for this child.
    // Do this before commit so the change is atomic.
    const newZoneId = result && result.rows && result.rows[0] ? result.rows[0].id : null;
    const willBeActive = active !== false;
    if (newZoneId && willBeActive) {
      try {
        await client.query(
          `
            UPDATE safe_zones
            SET active = FALSE
            WHERE child_id = $1 AND id != $2 AND active = TRUE;
          `,
          [childId, newZoneId]
        );
        console.log(`[SAFE ZONE] Deactivated other zones for child ${childId}, kept ${newZoneId} active.`);
      } catch (deactivateErr) {
        console.error('Failed to deactivate other safe zones:', deactivateErr);
        // Rollback to avoid partial state
        await client.query('ROLLBACK');
        return res.status(500).json({ message: 'Failed to enforce single active safe zone.' });
      }
    }

    await client.query('COMMIT');

    if (!result || result.rowCount === 0) {
      console.error(`Boundary operation failed for child ${childId}: No rows affected.`);
      return res.status(404).json({ message: 'Zone not found or operation failed.' });
    }

    const logAction = id ? 'UPDATED' : 'CREATED';
    console.log(`[SAFE ZONE ${logAction}] Child ID: ${childId}, Zone Name: ${name || 'Default'}, Type: ${zoneType}`);

    return res.status(id ? 200 : 201).json({
      message: id ? 'Safe zone updated successfully.' : 'Safe zone saved successfully.',
      data: mapBoundaryRowToSafeZone(result.rows[0]),
    });
  } catch (error) {
    if (client) await client.query('ROLLBACK');
    console.error('Error in upsertBoundaryByChildId:', error);
    return res.status(500).json({
      message: 'Internal server error: ' + error.message,
    });
  } finally {
    client.release();
  }
};

const deleteBoundaryByChildId = async (req, res) => {
  const childId = Number(req.params.childId);
  const parentId = req.user.id;

  if (!Number.isInteger(childId)) {
    return res.status(400).json({
      message: 'childId must be an integer.',
    });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const hasOwnership = await ensureChildOwnership(client, childId, parentId);

    if (!hasOwnership) {
      await client.query('ROLLBACK');
      return res.status(403).json({
        message: 'Forbidden. You do not have access to this child.',
      });
    }

    const deleteResult = await client.query(
      `
        DELETE FROM safe_zones sz
        USING children c
        WHERE sz.child_id = $1 AND c.id = sz.child_id AND c.parent_id = $2
        RETURNING sz.id;
      `,
      [childId, parentId]
    );

    await client.query('COMMIT');

    if (deleteResult.rowCount === 0) {
      return res.status(404).json({
        message: 'No safe zone found for this child.',
      });
    }

    return res.status(200).json({
      message: 'Safe zone deleted successfully.',
      data: {
        childId: String(childId),
      },
    });
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Boundary delete rollback failed:', rollbackError);
    }

    console.error('Error deleting boundary:', error);
    return res.status(500).json({
      message: 'Internal server error.',
    });
  } finally {
    client.release();
  }
};

const deleteSafeZoneById = async (req, res) => {
  const childId = Number(req.params.childId);
  const zoneId = Number(req.params.zoneId);
  const parentId = req.user.id;

  if (!Number.isInteger(childId) || !Number.isInteger(zoneId)) {
    return res.status(400).json({
      message: 'childId and zoneId must be integers.',
    });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const hasOwnership = await ensureChildOwnership(client, childId, parentId);

    if (!hasOwnership) {
      await client.query('ROLLBACK');
      return res.status(403).json({
        message: 'Forbidden. You do not have access to this child.',
      });
    }

    const deleteResult = await client.query(
      `
        DELETE FROM safe_zones sz
        USING children c
        WHERE sz.id = $1 AND sz.child_id = $2 AND c.id = sz.child_id AND c.parent_id = $3
        RETURNING sz.id;
      `,
      [zoneId, childId, parentId]
    );

    await client.query('COMMIT');

    if (deleteResult.rowCount === 0) {
      return res.status(404).json({
        message: 'Safe zone not found or already deleted.',
      });
    }

    return res.status(200).json({
      message: 'Safe zone deleted successfully.',
      data: {
        id: String(zoneId),
        childId: String(childId),
      },
    });
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (err) {
      console.error('Delete zone rollback failed:', err);
    }
    console.error('Error deleting zone:', error);
    return res.status(500).json({
      message: 'Internal server error.',
    });
  } finally {
    client.release();
  }
};

module.exports = {
  getBoundaryByChildId,
  upsertBoundaryByChildId,
  deleteBoundaryByChildId,
  deleteSafeZoneById,
};
