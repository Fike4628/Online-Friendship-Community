-- 001: accounts, contact verification, membership payments, profiles, audit log.

CREATE EXTENSION IF NOT EXISTS citext;

CREATE TYPE user_role          AS ENUM ('member', 'moderator', 'admin');
CREATE TYPE account_status     AS ENUM ('unverified', 'awaiting_payment', 'payment_pending', 'active', 'suspended');
CREATE TYPE payment_status     AS ENUM ('pending', 'confirmed', 'failed', 'refunded');
CREATE TYPE profile_visibility AS ENUM ('community', 'friends', 'private');
CREATE TYPE contact_channel    AS ENUM ('email', 'phone');

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Accounts --------------------------------------------------------------------
CREATE TABLE users (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name            varchar(100)   NOT NULL CHECK (length(trim(full_name)) >= 2),
  username             citext         NOT NULL UNIQUE CHECK (username ~ '^[A-Za-z0-9_]{3,20}$'),
  email                citext         UNIQUE,
  phone                varchar(13)    UNIQUE CHECK (phone ~ '^\+251[79][0-9]{8}$'),
  password_hash        text           NOT NULL,
  role                 user_role      NOT NULL DEFAULT 'member',
  status               account_status NOT NULL DEFAULT 'unverified',
  contact_verified_at  timestamptz,
  onboarded_at         timestamptz,
  last_login_at        timestamptz,
  created_at           timestamptz    NOT NULL DEFAULT now(),
  updated_at           timestamptz    NOT NULL DEFAULT now(),
  CONSTRAINT users_contact_required CHECK (email IS NOT NULL OR phone IS NOT NULL)
);
CREATE TRIGGER users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE INDEX users_status_idx ON users (status);
CREATE INDEX users_created_at_idx ON users (created_at DESC);

-- Profiles (1:1 with users) ----------------------------------------------------
CREATE TABLE profiles (
  user_id     uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  bio         varchar(160),
  location    varchar(100),
  occupation  varchar(100),
  interests   text[]             NOT NULL DEFAULT '{}',
  visibility  profile_visibility NOT NULL DEFAULT 'friends',
  avatar_url  text,
  cover_url   text,
  updated_at  timestamptz        NOT NULL DEFAULT now(),
  CONSTRAINT profiles_interest_limit CHECK (cardinality(interests) <= 20)
);
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- One-time codes for email / phone verification ---------------------------------
-- Only a keyed hash of the code is stored.
CREATE TABLE verification_codes (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      uuid            NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  channel      contact_channel NOT NULL,
  destination  text            NOT NULL,
  code_hash    text            NOT NULL,
  attempts     smallint        NOT NULL DEFAULT 0,
  expires_at   timestamptz     NOT NULL,
  consumed_at  timestamptz,
  created_at   timestamptz     NOT NULL DEFAULT now()
);
CREATE INDEX verification_codes_user_idx ON verification_codes (user_id, created_at DESC);

-- Membership payments (one-time 100 ETB) ---------------------------------------
CREATE TABLE membership_payments (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference           varchar(32)    NOT NULL UNIQUE,
  user_id             uuid           NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  amount              numeric(10, 2) NOT NULL CHECK (amount > 0),
  currency            char(3)        NOT NULL DEFAULT 'ETB',
  method              varchar(30)    NOT NULL,
  provider            varchar(30)    NOT NULL,
  provider_reference  varchar(100),
  status              payment_status NOT NULL DEFAULT 'pending',
  failure_reason      text,
  confirmed_at        timestamptz,
  created_at          timestamptz    NOT NULL DEFAULT now(),
  updated_at          timestamptz    NOT NULL DEFAULT now()
);
CREATE TRIGGER membership_payments_updated_at BEFORE UPDATE ON membership_payments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE INDEX membership_payments_user_idx ON membership_payments (user_id, created_at DESC);
CREATE INDEX membership_payments_status_idx ON membership_payments (status, created_at DESC);
-- A member can only ever have one confirmed membership payment.
CREATE UNIQUE INDEX membership_payments_one_confirmed ON membership_payments (user_id) WHERE status = 'confirmed';

-- A confirmed payment can only move to 'refunded'; amount and reference never change.
CREATE OR REPLACE FUNCTION protect_confirmed_payment() RETURNS trigger AS $$
BEGIN
  IF OLD.status = 'confirmed' AND (
       NEW.status NOT IN ('confirmed', 'refunded')
    OR NEW.amount IS DISTINCT FROM OLD.amount
    OR NEW.reference IS DISTINCT FROM OLD.reference
    OR NEW.user_id IS DISTINCT FROM OLD.user_id) THEN
    RAISE EXCEPTION 'Confirmed payment % can only be refunded through an audited correction', OLD.reference;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER membership_payments_protect BEFORE UPDATE ON membership_payments
  FOR EACH ROW EXECUTE FUNCTION protect_confirmed_payment();

-- Audit log (append-only) ------------------------------------------------------
CREATE TABLE audit_logs (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id       uuid REFERENCES users (id) ON DELETE SET NULL,
  action         varchar(60)  NOT NULL,
  resource_type  varchar(40)  NOT NULL,
  resource_id    text,
  result         varchar(20)  NOT NULL DEFAULT 'success',
  details        jsonb        NOT NULL DEFAULT '{}',
  ip_address     inet,
  created_at     timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_created_at_idx ON audit_logs (created_at DESC);
CREATE INDEX audit_logs_resource_idx ON audit_logs (resource_type, resource_id);

CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER audit_logs_no_update BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();
