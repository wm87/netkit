CREATE SCHEMA IF NOT EXISTS nk;
CREATE TABLE IF NOT EXISTS nk.permissions(
 role text PRIMARY KEY, rights text[] NOT NULL
);
INSERT INTO nk.permissions VALUES
 ('admin',ARRAY['read','write','audit','manage']),
 ('viewer',ARRAY['read']),('editor',ARRAY['read','write']),('auditor',ARRAY['read','audit'])
 ON CONFLICT DO NOTHING;
GRANT SELECT,UPDATE ON nk.permissions TO netkit_runtime;
CREATE TABLE IF NOT EXISTS nk.accounts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 provider text NOT NULL CHECK(provider IN ('local','ad','oidc')),
 subject text NOT NULL,
 label text NOT NULL,
 password text,
 role text NOT NULL CHECK(role IN ('admin','editor','viewer','auditor')),
 disabled boolean NOT NULL DEFAULT false,
 managed boolean NOT NULL DEFAULT false,
 UNIQUE(provider,subject)
);
ALTER TABLE nk.accounts ADD COLUMN IF NOT EXISTS tenant text NOT NULL DEFAULT '';
ALTER TABLE nk.accounts ADD COLUMN IF NOT EXISTS vrf text NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS nk.history(
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 domain text NOT NULL, entry jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS history_scope ON nk.history(domain,seq DESC);
GRANT SELECT,INSERT ON nk.history TO netkit_runtime;
CREATE TABLE IF NOT EXISTS nk.sessions(
 token text PRIMARY KEY, account uuid NOT NULL REFERENCES nk.accounts(id),
 expires timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expiry ON nk.sessions(expires);
CREATE TABLE IF NOT EXISTS nk.flows(token text PRIMARY KEY, data jsonb NOT NULL, expires timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS nk.inventory(
 singleton boolean PRIMARY KEY CHECK(singleton), revision uuid NOT NULL DEFAULT gen_random_uuid(),plan jsonb NOT NULL
);
ALTER TABLE nk.inventory ALTER COLUMN plan DROP NOT NULL;
INSERT INTO nk.inventory(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS nk.networks(
 id text PRIMARY KEY, seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 domain text NOT NULL, prefix cidr NOT NULL, site_key text NOT NULL,
 vlan text NOT NULL, data jsonb NOT NULL,
 CHECK (data->>'id'=id), CHECK ((data->>'cidr')::cidr=prefix)
);
CREATE INDEX IF NOT EXISTS network_scope_page ON nk.networks(domain,seq);
CREATE INDEX IF NOT EXISTS network_overlap ON nk.networks USING gist(prefix inet_ops);
CREATE INDEX IF NOT EXISTS network_vlan ON nk.networks(domain,site_key,vlan) WHERE vlan<>'';
GRANT SELECT, INSERT, UPDATE, DELETE ON nk.networks TO netkit_runtime;
CREATE TABLE IF NOT EXISTS nk.audit(
 seq bigint PRIMARY KEY, body text NOT NULL, signature text NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS nk.archive(seq bigint PRIMARY KEY REFERENCES nk.audit(seq),version text NOT NULL);
CREATE OR REPLACE FUNCTION nk.guard_audit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'immutable ledger'; END $$;
CREATE OR REPLACE TRIGGER immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON nk.audit FOR EACH STATEMENT EXECUTE FUNCTION nk.guard_audit();
REVOKE ALL ON SCHEMA nk FROM PUBLIC;
GRANT USAGE ON SCHEMA nk TO netkit_runtime;
GRANT SELECT, INSERT, UPDATE ON nk.accounts TO netkit_runtime;
GRANT SELECT,INSERT,DELETE ON nk.sessions,nk.flows TO netkit_runtime;
GRANT SELECT, UPDATE ON nk.inventory TO netkit_runtime;
GRANT SELECT,INSERT ON nk.audit,nk.archive TO netkit_runtime;
