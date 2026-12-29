CREATE TABLE transfer_sessions (
    id TEXT PRIMARY KEY,
    receiver_token_hash TEXT NOT NULL,
    sender_token_hash TEXT,
    pairing_code TEXT,
    pairing_code_hash TEXT,
    pairing_expires_at INTEGER,
    status TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    paired_at INTEGER,
    expires_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX idx_pairing_code ON transfer_sessions(pairing_code_hash);
CREATE INDEX idx_session_expiry ON transfer_sessions(expires_at);
CREATE INDEX idx_receiver_token ON transfer_sessions(receiver_token_hash);
CREATE INDEX idx_sender_token ON transfer_sessions(sender_token_hash);

CREATE TABLE pairing_requests (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    sender_name TEXT,
    status TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    FOREIGN KEY(session_id) REFERENCES transfer_sessions(id)
);

CREATE INDEX idx_pairing_session ON pairing_requests(session_id, status);

CREATE TABLE transfer_files (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    object_key TEXT NOT NULL UNIQUE,
    filename TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    mime_type TEXT,
    status TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    FOREIGN KEY(session_id) REFERENCES transfer_sessions(id)
);

CREATE INDEX idx_files_session ON transfer_files(session_id, status, created_at);
CREATE INDEX idx_files_expiry ON transfer_files(expires_at);

CREATE TABLE security_events (
    id TEXT PRIMARY KEY,
    session_id TEXT,
    event_type TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    metadata TEXT
);

CREATE INDEX idx_security_events_created ON security_events(created_at);

CREATE TABLE pairing_failures (
    id TEXT PRIMARY KEY,
    ip_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE INDEX idx_pairing_failures_ip ON pairing_failures(ip_hash, created_at);
