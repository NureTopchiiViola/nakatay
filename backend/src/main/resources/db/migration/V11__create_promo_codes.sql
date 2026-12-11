CREATE TABLE promo_codes (
                             id              BIGSERIAL PRIMARY KEY,
                             code            VARCHAR(50)    NOT NULL UNIQUE,
                             discount_type   VARCHAR(20)    NOT NULL,
                             discount_value  NUMERIC(12, 2) NOT NULL CHECK (discount_value > 0),
                             usage_limit     INTEGER                 CHECK (usage_limit IS NULL OR usage_limit > 0),
                             used_count      INTEGER        NOT NULL DEFAULT 0 CHECK (used_count >= 0),
                             expires_at      TIMESTAMPTZ,
                             is_active       BOOLEAN        NOT NULL DEFAULT TRUE,
                             created_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

ALTER TABLE orders
    ADD COLUMN promo_code_id   BIGINT REFERENCES promo_codes (id),
    ADD COLUMN discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0;