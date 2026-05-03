CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS users (
	id SERIAL PRIMARY KEY,
	email VARCHAR(255) UNIQUE,
	password_hash VARCHAR(255),
	role VARCHAR(50),
	mfa_enabled BOOLEAN,
	created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT users_role_check CHECK (role IN ('parent', 'admin') OR role IS NULL)
);

CREATE TABLE IF NOT EXISTS children (
	id SERIAL PRIMARY KEY,
	parent_id INT REFERENCES users(id) ON DELETE CASCADE,
	name VARCHAR(100) NOT NULL,
	device_token VARCHAR(255) UNIQUE NOT NULL,
	battery_level INT,
	last_heartbeat TIMESTAMP,
	status VARCHAR(50),
	is_protected BOOLEAN DEFAULT FALSE,
	created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS location_history (
	id SERIAL PRIMARY KEY,
	child_id INT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
	latitude DECIMAL(10, 8) NOT NULL,
	longitude DECIMAL(11, 8) NOT NULL,
	accuracy_meters INT,
	timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
	geom GEOMETRY(Point, 4326) NOT NULL
);

CREATE TABLE IF NOT EXISTS safe_zones (
	id SERIAL PRIMARY KEY,
	child_id INT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
	zone_type VARCHAR(50) NOT NULL,
	polygon_geom GEOMETRY(Polygon, 4326),
	center_point GEOMETRY(Point, 4326),
	radius_meters INT,
	created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT safe_zones_zone_type_check CHECK (zone_type IN ('polygon', 'radius')),
	CONSTRAINT safe_zones_shape_check CHECK (
		(zone_type = 'polygon' AND polygon_geom IS NOT NULL)
		OR
		(zone_type = 'radius' AND center_point IS NOT NULL AND radius_meters IS NOT NULL)
	)
);

CREATE TABLE IF NOT EXISTS alerts (
	id SERIAL PRIMARY KEY,
	child_id INT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
	alert_type VARCHAR(50) NOT NULL,
	message TEXT,
	is_acknowledged BOOLEAN DEFAULT FALSE,
	acknowledged BOOLEAN DEFAULT FALSE,
	location JSONB,
	timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE alerts
	ADD COLUMN IF NOT EXISTS acknowledged BOOLEAN DEFAULT FALSE;

ALTER TABLE alerts
	ADD COLUMN IF NOT EXISTS location JSONB;

CREATE INDEX IF NOT EXISTS idx_children_parent_id ON children(parent_id);
CREATE INDEX IF NOT EXISTS idx_location_history_child_id ON location_history(child_id);
CREATE INDEX IF NOT EXISTS idx_location_history_timestamp ON location_history(timestamp);
CREATE INDEX IF NOT EXISTS idx_location_history_geom ON location_history USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_safe_zones_child_id ON safe_zones(child_id);
CREATE INDEX IF NOT EXISTS idx_safe_zones_polygon_geom ON safe_zones USING GIST (polygon_geom);
CREATE INDEX IF NOT EXISTS idx_safe_zones_center_point ON safe_zones USING GIST (center_point);
CREATE INDEX IF NOT EXISTS idx_alerts_child_id ON alerts(child_id);
CREATE INDEX IF NOT EXISTS idx_alerts_timestamp ON alerts(timestamp);
