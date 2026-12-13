CREATE TABLE ebs_participants (
  instance_id text NOT NULL, user_id text NOT NULL,
  email text NOT NULL, name text NOT NULL,
  status text NOT NULL CHECK (status IN ('accepted','pending','removed','presenter')),
  route text NOT NULL CHECK (route IN ('individual','school','presenter')),
  approved_by text, approved_at timestamptz,
  mentor_name text NOT NULL DEFAULT '', mentor_email text NOT NULL DEFAULT '',
  research_document_url text, note text NOT NULL DEFAULT '',
  welcome_sent_at timestamptz, welcome_sent_by text,
  version integer NOT NULL DEFAULT 1,
  mentor_version integer, document_version integer,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(instance_id,user_id),
  CHECK ((welcome_sent_at IS NULL) = (welcome_sent_by IS NULL))
);
CREATE INDEX ebs_participant_status ON ebs_participants(instance_id,status);
CREATE UNIQUE INDEX ebs_participant_email ON ebs_participants(instance_id,lower(email));
CREATE FUNCTION ebs_doc_id(text) RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT substring($1 from '^https://docs[.]google[.]com/document/(?:u/[0-9]+/)?d/([a-zA-Z0-9_-]+)')
$$;
CREATE UNIQUE INDEX ebs_participant_doc ON ebs_participants(instance_id,ebs_doc_id(research_document_url));
CREATE FUNCTION ebs_participant_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.welcome_sent_at IS NOT NULL AND
     (NEW.welcome_sent_at,NEW.welcome_sent_by) IS DISTINCT FROM (OLD.welcome_sent_at,OLD.welcome_sent_by)
  THEN RAISE EXCEPTION 'Welcome already recorded'; END IF;
  NEW.version := OLD.version + 1;
  IF (NEW.mentor_name,NEW.mentor_email) IS DISTINCT FROM (OLD.mentor_name,OLD.mentor_email)
  THEN NEW.mentor_version := NEW.version; ELSE NEW.mentor_version := OLD.mentor_version; END IF;
  IF NEW.research_document_url IS DISTINCT FROM OLD.research_document_url
  THEN NEW.document_version := NEW.version; ELSE NEW.document_version := OLD.document_version; END IF;
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END;
$$;
CREATE TRIGGER participant_version BEFORE UPDATE ON ebs_participants
  FOR EACH ROW EXECUTE FUNCTION ebs_participant_version();
CREATE TABLE ebs_participant_invites (
  instance_id text NOT NULL, email text NOT NULL CHECK(email=lower(email)),
  status text NOT NULL CHECK(status IN ('accepted','pending','presenter')),
  route text NOT NULL CHECK(route IN ('individual','school','presenter')),
  created_by text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  claimed_by_user text, claimed_at timestamptz, PRIMARY KEY(instance_id,email)
);
CREATE TABLE ebs_participant_events (
  id bigserial PRIMARY KEY, instance_id text NOT NULL, actor text NOT NULL,
  subject text NOT NULL, action text NOT NULL, before jsonb, after jsonb,
  at timestamptz NOT NULL DEFAULT now(), run_ref text, row_version integer
);
CREATE INDEX ebs_events_subject ON ebs_participant_events(instance_id,subject,id);
CREATE FUNCTION ebs_events_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Participant events cannot be changed'; END;
$$;
CREATE TRIGGER participant_events_guard BEFORE UPDATE OR DELETE OR TRUNCATE
  ON ebs_participant_events FOR EACH STATEMENT EXECUTE FUNCTION ebs_events_immutable();
REVOKE ALL ON ebs_participants,ebs_participant_invites,ebs_participant_events FROM PUBLIC;
