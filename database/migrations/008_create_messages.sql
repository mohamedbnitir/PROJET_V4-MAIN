-- 008_create_messages.sql - Messagerie interne liee aux documents et workflows

CREATE TABLE IF NOT EXISTS conversations (
  id          UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
  subject     VARCHAR(200) NOT NULL,
  document_id UUID         REFERENCES documents(id) ON DELETE SET NULL,
  created_by  UUID         REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS conversation_participants (
  conversation_id UUID        NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id         UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (conversation_id, user_id)
);

CREATE TABLE IF NOT EXISTS internal_messages (
  id              UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID        NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       UUID        NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  body            TEXT        NOT NULL,
  read_by         UUID[]      NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_conversations_updated_at      ON conversations(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_document_id     ON conversations(document_id);
CREATE INDEX IF NOT EXISTS idx_conv_participants_user_id     ON conversation_participants(user_id);
CREATE INDEX IF NOT EXISTS idx_internal_messages_conv_id     ON internal_messages(conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_internal_messages_sender_id   ON internal_messages(sender_id);

DROP TRIGGER IF EXISTS trg_conversations_updated_at ON conversations;
CREATE TRIGGER trg_conversations_updated_at
  BEFORE UPDATE ON conversations FOR EACH ROW EXECUTE FUNCTION set_updated_at();
