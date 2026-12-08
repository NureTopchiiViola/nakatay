CREATE TABLE reviews (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    car_model_id BIGINT NOT NULL REFERENCES car_model(model_id) ON DELETE CASCADE,
    order_id BIGINT REFERENCES orders(id) ON DELETE SET NULL,
    test_drive_id BIGINT REFERENCES test_drives(id) ON DELETE SET NULL,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_reviews_user_id ON reviews (user_id);
CREATE INDEX idx_reviews_car_model_id ON reviews (car_model_id);
CREATE INDEX idx_reviews_order_id ON reviews (order_id);
CREATE INDEX idx_reviews_test_drive_id ON reviews (test_drive_id);
