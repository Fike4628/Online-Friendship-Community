-- 002: member feed — posts, post images, reactions, comments.

CREATE TYPE post_visibility AS ENUM ('public', 'friends', 'private');
CREATE TYPE reaction_type   AS ENUM ('like', 'love', 'laugh', 'wow', 'support');

-- Posts -------------------------------------------------------------------------
-- Deleting a post sets deleted_at (soft delete) so moderators can review and restore it.
CREATE TABLE posts (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id   uuid            NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  body        text            NOT NULL DEFAULT '' CHECK (length(body) <= 5000),
  visibility  post_visibility NOT NULL DEFAULT 'public',
  edited_at   timestamptz,
  deleted_at  timestamptz,
  deleted_by  uuid REFERENCES users (id) ON DELETE SET NULL,
  created_at  timestamptz     NOT NULL DEFAULT now(),
  updated_at  timestamptz     NOT NULL DEFAULT now()
);
CREATE TRIGGER posts_updated_at BEFORE UPDATE ON posts FOR EACH ROW EXECUTE FUNCTION set_updated_at();
-- Feed pages are read newest-first by (created_at, id).
CREATE INDEX posts_feed_idx   ON posts (created_at DESC, id DESC) WHERE deleted_at IS NULL;
CREATE INDEX posts_author_idx ON posts (author_id, created_at DESC) WHERE deleted_at IS NULL;

-- Post images -------------------------------------------------------------------
-- Files live in server/uploads/posts under a random name; only the name is stored.
CREATE TABLE post_media (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id      uuid        NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  storage_key  varchar(80) NOT NULL UNIQUE CHECK (storage_key ~ '^[a-f0-9-]{36}\.webp$'),
  mime_type    varchar(30) NOT NULL CHECK (mime_type IN ('image/webp')),
  width        integer     NOT NULL CHECK (width > 0),
  height       integer     NOT NULL CHECK (height > 0),
  size_bytes   integer     NOT NULL CHECK (size_bytes > 0),
  position     smallint    NOT NULL CHECK (position BETWEEN 0 AND 3),
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, position)
);

-- Reactions: one per member per post ------------------------------------------------
CREATE TABLE reactions (
  post_id     uuid          NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  user_id     uuid          NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  type        reaction_type NOT NULL,
  created_at  timestamptz   NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);
CREATE INDEX reactions_user_idx ON reactions (user_id);

-- Comments --------------------------------------------------------------------
CREATE TABLE comments (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id     uuid        NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  author_id   uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  body        text        NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 1000),
  deleted_at  timestamptz,
  deleted_by  uuid REFERENCES users (id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER comments_updated_at BEFORE UPDATE ON comments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE INDEX comments_post_idx ON comments (post_id, created_at, id) WHERE deleted_at IS NULL;
