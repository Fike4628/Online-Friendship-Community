-- 004: friends, messages, notifications, groups, events, saved posts, reports,
-- announcements, editable community rules, support requests, settings and account security.
-- Only adds tables, columns and a function; existing data is not changed.

-- Accounts ---------------------------------------------------------------------------
ALTER TABLE users
  -- Increased on password change / "sign out everywhere"; tokens carrying an older value stop working.
  ADD COLUMN token_version integer NOT NULL DEFAULT 0,
  ADD COLUMN suspended_at timestamptz,
  ADD COLUMN suspension_reason varchar(500);

CREATE TABLE user_settings (
  user_id               uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  friend_requests_from  varchar(10) NOT NULL DEFAULT 'everyone' CHECK (friend_requests_from IN ('everyone', 'nobody')),
  messages_from         varchar(10) NOT NULL DEFAULT 'friends'  CHECK (messages_from IN ('friends', 'nobody')),
  notify_friend_requests boolean NOT NULL DEFAULT true,
  notify_reactions       boolean NOT NULL DEFAULT true,
  notify_comments        boolean NOT NULL DEFAULT true,
  notify_groups          boolean NOT NULL DEFAULT true,
  notify_events          boolean NOT NULL DEFAULT true,
  updated_at            timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER user_settings_updated_at BEFORE UPDATE ON user_settings FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Friendships ------------------------------------------------------------------------
-- One row per pair. Declined, cancelled and removed friendships are deleted.
CREATE TABLE friendships (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  requester_id  uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  addressee_id  uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  status        varchar(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  responded_at  timestamptz,
  CONSTRAINT friendships_not_self CHECK (requester_id <> addressee_id)
);
CREATE UNIQUE INDEX friendships_pair_idx ON friendships (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));
CREATE INDEX friendships_addressee_idx ON friendships (addressee_id, status);
CREATE INDEX friendships_requester_idx ON friendships (requester_id, status);

CREATE FUNCTION are_friends(a uuid, b uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM friendships
    WHERE status = 'accepted'
      AND LEAST(requester_id, addressee_id) = LEAST(a, b)
      AND GREATEST(requester_id, addressee_id) = GREATEST(a, b)
  )
$$;

-- Private messages (between friends) -----------------------------------------------------
CREATE TABLE conversations (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_low         uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  user_high        uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at       timestamptz NOT NULL DEFAULT now(),
  last_message_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT conversations_ordered_pair CHECK (user_low < user_high),
  CONSTRAINT conversations_pair_unique UNIQUE (user_low, user_high)
);
CREATE INDEX conversations_low_idx ON conversations (user_low, last_message_at DESC);
CREATE INDEX conversations_high_idx ON conversations (user_high, last_message_at DESC);

CREATE TABLE messages (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id  uuid          NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
  sender_id        uuid          NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  body             varchar(2000) NOT NULL CHECK (length(btrim(body)) >= 1),
  created_at       timestamptz   NOT NULL DEFAULT now(),
  read_at          timestamptz
);
CREATE INDEX messages_conversation_idx ON messages (conversation_id, created_at DESC, id DESC);
CREATE INDEX messages_unread_idx ON messages (conversation_id, sender_id) WHERE read_at IS NULL;

-- Notifications ------------------------------------------------------------------------
CREATE TABLE notifications (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  type         varchar(40) NOT NULL,
  actor_id     uuid        REFERENCES users (id) ON DELETE CASCADE,
  entity_type  varchar(20),
  entity_id    text,
  data         jsonb       NOT NULL DEFAULT '{}',
  read_at      timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC, id DESC);
CREATE INDEX notifications_unread_idx ON notifications (user_id) WHERE read_at IS NULL;

-- Groups -------------------------------------------------------------------------------
CREATE TABLE groups (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         varchar(80)   NOT NULL CHECK (length(btrim(name)) >= 3),
  description  varchar(1000) NOT NULL DEFAULT '',
  category     varchar(40)   NOT NULL,
  privacy      varchar(10)   NOT NULL DEFAULT 'public' CHECK (privacy IN ('public', 'private')),
  owner_id     uuid          NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  created_at   timestamptz   NOT NULL DEFAULT now(),
  updated_at   timestamptz   NOT NULL DEFAULT now(),
  deleted_at   timestamptz,
  deleted_by   uuid          REFERENCES users (id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX groups_name_unique_idx ON groups (lower(name)) WHERE deleted_at IS NULL;
CREATE INDEX groups_created_idx ON groups (created_at DESC) WHERE deleted_at IS NULL;
CREATE TRIGGER groups_updated_at BEFORE UPDATE ON groups FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE group_members (
  group_id    uuid        NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
  user_id     uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role        varchar(10) NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  status      varchar(10) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id),
  CONSTRAINT group_members_owner_active CHECK (role <> 'owner' OR status = 'active')
);
CREATE INDEX group_members_user_idx ON group_members (user_id, status);
CREATE UNIQUE INDEX group_members_one_owner_idx ON group_members (group_id) WHERE role = 'owner';

-- Group discussions reuse posts: a post with a group_id belongs to that group.
ALTER TABLE posts ADD COLUMN group_id uuid REFERENCES groups (id) ON DELETE CASCADE;
CREATE INDEX posts_group_idx ON posts (group_id, created_at DESC, id DESC) WHERE deleted_at IS NULL AND group_id IS NOT NULL;

-- Events -------------------------------------------------------------------------------
CREATE TABLE events (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title         varchar(120)  NOT NULL CHECK (length(btrim(title)) >= 3),
  description   varchar(2000) NOT NULL DEFAULT '',
  location      varchar(200),
  online_url    varchar(500)  CHECK (online_url IS NULL OR online_url ~ '^https://'),
  starts_at     timestamptz   NOT NULL,
  ends_at       timestamptz,
  capacity      integer       CHECK (capacity IS NULL OR capacity BETWEEN 1 AND 10000),
  created_by    uuid          NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  cancelled_at  timestamptz,
  created_at    timestamptz   NOT NULL DEFAULT now(),
  updated_at    timestamptz   NOT NULL DEFAULT now(),
  deleted_at    timestamptz,
  deleted_by    uuid          REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT events_end_after_start CHECK (ends_at IS NULL OR ends_at > starts_at),
  CONSTRAINT events_place CHECK (location IS NOT NULL OR online_url IS NOT NULL)
);
CREATE INDEX events_starts_idx ON events (starts_at) WHERE deleted_at IS NULL;
CREATE TRIGGER events_updated_at BEFORE UPDATE ON events FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE event_attendees (
  event_id    uuid        NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  user_id     uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, user_id)
);
CREATE INDEX event_attendees_user_idx ON event_attendees (user_id);

-- Saved posts --------------------------------------------------------------------------
CREATE TABLE saved_posts (
  user_id     uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  post_id     uuid        NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);
CREATE INDEX saved_posts_user_idx ON saved_posts (user_id, created_at DESC);

-- Reports (complaints about content or members) --------------------------------------------
CREATE TABLE reports (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reporter_id      uuid          REFERENCES users (id) ON DELETE SET NULL,
  target_type      varchar(20)   NOT NULL CHECK (target_type IN ('post', 'comment', 'user', 'group', 'event', 'message')),
  target_id        text          NOT NULL,
  -- Owner of the reported content (or the reported member), for moderation actions.
  target_user_id   uuid          REFERENCES users (id) ON DELETE SET NULL,
  reason           varchar(30)   NOT NULL CHECK (reason IN ('spam', 'harassment', 'hate', 'scam', 'fake_account', 'fake_engagement', 'inappropriate', 'privacy', 'other')),
  details          varchar(1000),
  -- Copy of the reported content when it was reported (it may be edited or deleted later).
  snapshot         jsonb         NOT NULL DEFAULT '{}',
  status           varchar(12)   NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  action_taken     varchar(30),
  resolution_note  varchar(1000),
  resolved_by      uuid          REFERENCES users (id) ON DELETE SET NULL,
  resolved_at      timestamptz,
  created_at       timestamptz   NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX reports_one_open_per_reporter_idx ON reports (reporter_id, target_type, target_id) WHERE status = 'open';
CREATE INDEX reports_status_idx ON reports (status, created_at DESC);

-- Announcements (shown to members) ---------------------------------------------------------
CREATE TABLE announcements (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title       varchar(120)  NOT NULL CHECK (length(btrim(title)) >= 3),
  body        varchar(2000) NOT NULL CHECK (length(btrim(body)) >= 1),
  published   boolean       NOT NULL DEFAULT true,
  created_by  uuid          REFERENCES users (id) ON DELETE SET NULL,
  created_at  timestamptz   NOT NULL DEFAULT now(),
  updated_at  timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX announcements_published_idx ON announcements (created_at DESC) WHERE published;
CREATE TRIGGER announcements_updated_at BEFORE UPDATE ON announcements FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Community rules (editable by admins; shown on the Rules page) --------------------------------
-- No foreign key to users: rule text must survive account clean-up. Changes are in audit_logs.
CREATE TABLE community_rules (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  section     varchar(12)  NOT NULL CHECK (section IN ('condition', 'rule')),
  title       varchar(80)  NOT NULL CHECK (length(btrim(title)) >= 2),
  body        varchar(500) NOT NULL CHECK (length(btrim(body)) >= 2),
  position    integer      NOT NULL DEFAULT 0,
  updated_at  timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX community_rules_order_idx ON community_rules (section, position, id);
CREATE TRIGGER community_rules_updated_at BEFORE UPDATE ON community_rules FOR EACH ROW EXECUTE FUNCTION set_updated_at();

INSERT INTO community_rules (section, title, body, position) VALUES
  ('condition', 'Membership', '100 ETB one-time fee. One account per person, using your real name and active social accounts.', 1),
  ('condition', 'Payments', 'The fee is non-refundable once your membership is activated, or if you are removed for breaking the rules.', 2),
  ('rule', 'Respect', 'Every member must respect other members.', 1),
  ('rule', 'No fraud', 'Scamming, cheating and dishonest activities are strictly prohibited.', 2),
  ('rule', 'Active participation', 'Take part in assigned activities according to your availability and the rules.', 3),
  ('rule', 'No fake engagement', 'No fake accounts, bots or artificial engagement.', 4),
  ('rule', 'Privacy', 'Never share another member''s private information without permission.', 5),
  ('rule', 'No harassment', 'Insults, discrimination, bullying and threatening behaviour are prohibited.', 6),
  ('rule', 'Challenge rules', 'Follow the specific rules of every competition.', 7),
  ('rule', 'Account responsibility', 'You are responsible for your account and everything done with it.', 8),
  ('rule', 'No misleading promotions', 'Do not promote scams, illegal products or misleading opportunities.', 9),
  ('rule', 'Disciplinary action', 'Breaking the rules can lead to a warning, temporary suspension or permanent removal.', 10);

-- Help & support requests ---------------------------------------------------------------
CREATE TABLE support_tickets (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     uuid          REFERENCES users (id) ON DELETE SET NULL,
  name        varchar(100)  NOT NULL,
  contact     varchar(254)  NOT NULL,
  category    varchar(20)   NOT NULL CHECK (category IN ('account', 'payment', 'technical', 'report', 'feedback', 'other')),
  subject     varchar(120)  NOT NULL,
  message     varchar(4000) NOT NULL,
  status      varchar(12)   NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed')),
  reply       varchar(4000),
  replied_by  uuid          REFERENCES users (id) ON DELETE SET NULL,
  replied_at  timestamptz,
  created_at  timestamptz   NOT NULL DEFAULT now(),
  updated_at  timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX support_tickets_status_idx ON support_tickets (status, created_at DESC);
CREATE INDEX support_tickets_user_idx ON support_tickets (user_id, created_at DESC);
CREATE TRIGGER support_tickets_updated_at BEFORE UPDATE ON support_tickets FOR EACH ROW EXECUTE FUNCTION set_updated_at();
