-- CarePoint patient-doctor communication, persistent messages and call audit.
-- Safe to apply once; this migration does not alter or delete existing clinical records.

CREATE TABLE conversations (
    conversation_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    patient_id BIGINT NOT NULL REFERENCES patients(patient_id) ON DELETE RESTRICT,
    doctor_id BIGINT NOT NULL REFERENCES doctors(doctor_id) ON DELETE RESTRICT,
    appointment_id BIGINT REFERENCES appointments(appointment_id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_conversation_patient_doctor UNIQUE(patient_id, doctor_id)
);

CREATE TABLE messages (
    message_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    conversation_id BIGINT NOT NULL REFERENCES conversations(conversation_id) ON DELETE CASCADE,
    sender_user_id BIGINT NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 4000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    delivered_at TIMESTAMPTZ,
    read_at TIMESTAMPTZ
);

CREATE TABLE doctor_call_availability (
    doctor_id BIGINT PRIMARY KEY REFERENCES doctors(doctor_id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'available'
        CHECK(status IN ('available','busy','unavailable')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE call_sessions (
    call_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    conversation_id BIGINT NOT NULL REFERENCES conversations(conversation_id) ON DELETE CASCADE,
    initiator_user_id BIGINT NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    recipient_user_id BIGINT NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    mode VARCHAR(10) NOT NULL CHECK(mode IN ('voice','video')),
    status VARCHAR(20) NOT NULL DEFAULT 'ringing'
        CHECK(status IN ('ringing','accepted','rejected','missed','ended','failed')),
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    accepted_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    duration_seconds INTEGER CHECK(duration_seconds IS NULL OR duration_seconds >= 0),
    end_reason VARCHAR(40),
    CHECK(initiator_user_id <> recipient_user_id)
);

CREATE TABLE call_events (
    event_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    call_id BIGINT NOT NULL REFERENCES call_sessions(call_id) ON DELETE CASCADE,
    actor_user_id BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
    event_type VARCHAR(30) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_conversations_patient_updated ON conversations(patient_id, updated_at DESC);
CREATE INDEX idx_conversations_doctor_updated ON conversations(doctor_id, updated_at DESC);
CREATE INDEX idx_messages_conversation_created ON messages(conversation_id, created_at, message_id);
CREATE INDEX idx_messages_unread ON messages(conversation_id, created_at) WHERE read_at IS NULL;
CREATE INDEX idx_calls_recipient_status ON call_sessions(recipient_user_id, status, started_at DESC);
CREATE INDEX idx_call_events_call_created ON call_events(call_id, created_at);

CREATE UNIQUE INDEX uq_conversation_one_active_call
    ON call_sessions(conversation_id)
    WHERE status IN ('ringing','accepted');

CREATE TRIGGER trg_conversations_updated_at
    BEFORE UPDATE ON conversations
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE FUNCTION set_call_availability_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END; $$;

CREATE TRIGGER trg_doctor_call_availability_updated_at
    BEFORE UPDATE ON doctor_call_availability
    FOR EACH ROW EXECUTE FUNCTION set_call_availability_updated_at();
