-- Bootstrap first admin account (run once in your DB SQL editor)
-- Role model: admin/staff

BEGIN;

INSERT INTO users (
  full_name,
  email,
  username,
  password_hash,
  role,
  position,
  address,
  is_active
)
VALUES (
  'System Administrator',
  'novaaxis2@gmail.com',
  'admin',
  '$2b$10$8tTwpoXUXc4N5YcKvWDWQehxt.52S51ExFHK1sxsY8XXbsm4TJYYe',
  'admin',
  'Administrator',
  'N/A',
  true
)
RETURNING id, email, username, role;

COMMIT;

-- Password for the hash above:
-- ChangeMeNow!123
-- IMPORTANT: change this password immediately after first login.

