TRUNCATE TABLE alerts, location_history, safe_zones, children, users RESTART IDENTITY CASCADE;

INSERT INTO users (email, password_hash, role, mfa_enabled)
VALUES
  ('linh.nguyen@clms.vn', '$2b$10$4293Qj6Zh9iJTlc807oBCe57SmjAyWsjSaiCp90Zdou.GfNlhxWeG', 'parent', FALSE), -- Password: password123
  ('admin.hcm@clms.vn', '$2b$10$4293Qj6Zh9iJTlc807oBCe57SmjAyWsjSaiCp90Zdou.GfNlhxWeG', 'admin', TRUE), -- Password: password123
  ('hiuu.nguyen@clms.vn', '$2b$10$4293Qj6Zh9iJTlc807oBCe57SmjAyWsjSaiCp90Zdou.GfNlhxWeG', 'parent', FALSE); -- Password: password123
