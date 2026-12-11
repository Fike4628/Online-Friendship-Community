-- 003: independent phone and email verification.
--
-- Until now an account verified one contact at registration (users.contact_verified_at).
-- From here on the phone number and the email address are verified separately, each with
-- its own one-time code. Existing data is kept: the old verification time is copied to the
-- contact it was sent to.
--
-- The phone number column keeps its existing name, users.phone (Ethiopian mobile number,
-- stored as +2519XXXXXXXX or +2517XXXXXXXX).

-- Users ---------------------------------------------------------------------------
ALTER TABLE users
  ADD COLUMN phone_verified_at timestamptz,
  ADD COLUMN email_verified_at timestamptz;

-- At registration the code went to the email address when there was one, otherwise to the phone.
UPDATE users SET email_verified_at = contact_verified_at
  WHERE contact_verified_at IS NOT NULL AND email IS NOT NULL;
UPDATE users SET phone_verified_at = contact_verified_at
  WHERE contact_verified_at IS NOT NULL AND email IS NULL AND phone IS NOT NULL;

ALTER TABLE users
  -- Derived from the timestamps, so the flag and the time can never disagree.
  ADD COLUMN phone_verified boolean GENERATED ALWAYS AS (phone_verified_at IS NOT NULL) STORED,
  ADD COLUMN email_verified boolean GENERATED ALWAYS AS (email_verified_at IS NOT NULL) STORED,
  ADD CONSTRAINT users_phone_verified_needs_phone CHECK (phone_verified_at IS NULL OR phone IS NOT NULL),
  ADD CONSTRAINT users_email_verified_needs_email CHECK (email_verified_at IS NULL OR email IS NOT NULL);

-- Verification challenges ------------------------------------------------------------
-- The registration code table becomes the shared table for both kinds of challenge.
ALTER TABLE verification_codes RENAME TO verifications;
ALTER TABLE verifications RENAME COLUMN channel TO verification_type;
ALTER TABLE verifications RENAME COLUMN code_hash TO otp_hash;
ALTER TABLE verifications RENAME COLUMN consumed_at TO verified_at;

DROP INDEX verification_codes_user_idx;
-- Newest challenge per user and type (cooldown, resend, verify).
CREATE INDEX verifications_user_type_idx ON verifications (user_id, verification_type, created_at DESC, id DESC);
-- Sends per destination per hour (limits SMS/email flooding of one number or address).
CREATE INDEX verifications_destination_idx ON verifications (destination, created_at DESC);

-- NOT VALID: checked for every new or changed row; older rows are left as they are.
ALTER TABLE verifications
  ADD CONSTRAINT verifications_attempts_range CHECK (attempts BETWEEN 0 AND 20) NOT VALID,
  ADD CONSTRAINT verifications_expiry_after_creation CHECK (expires_at > created_at) NOT VALID,
  ADD CONSTRAINT verifications_destination_format CHECK (
    (verification_type = 'phone' AND destination ~ '^\+251[79][0-9]{8}$')
    OR (verification_type = 'email' AND destination ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' AND destination = lower(destination))
  ) NOT VALID,
  ADD CONSTRAINT verifications_otp_hash_format CHECK (otp_hash ~ '^[a-f0-9]{64}$') NOT VALID;
