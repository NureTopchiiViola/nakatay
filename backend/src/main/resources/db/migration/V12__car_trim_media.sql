CREATE TABLE car_trim_media (
    id BIGSERIAL PRIMARY KEY,
    trim_id BIGINT NOT NULL REFERENCES car_trim(trim_id) ON DELETE CASCADE,
    image_url VARCHAR(1000) NOT NULL,
    cloudinary_public_id VARCHAR(255) UNIQUE,
    is_main BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order INTEGER NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

WITH ordered_gallery AS (
    SELECT trim_id,
           image_url,
           ROW_NUMBER() OVER (PARTITION BY trim_id ORDER BY ctid) - 1 AS sort_order
    FROM car_trim_gallery
)
INSERT INTO car_trim_media (trim_id, image_url, is_main, sort_order)
SELECT trim_id, image_url, sort_order = 0, sort_order
FROM ordered_gallery;

DROP TABLE car_trim_gallery;

CREATE INDEX idx_car_trim_media_trim_order
    ON car_trim_media (trim_id, is_main DESC, sort_order, id);
