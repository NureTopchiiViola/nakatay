package com.nakatay.backend.models;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

@Getter
@Setter
@Entity
@Table(name = "car_trim")
public class CarTrim {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "trim_id")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "model_id", nullable = false)
    private CarModel carModel;

    @Column(name = "trim_name", nullable = false)
    private String trimName;

    @Column(nullable = false)
    private Integer year;

    @Column(nullable = false)
    private String engine;

    @Column(nullable = false)
    private String transmission;

    @Column(name = "price_modifier")
    private BigDecimal priceModifier = BigDecimal.ZERO;

    @OneToMany(mappedBy = "carTrim", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("isMain DESC, sortOrder ASC, id ASC")
    private List<CarMedia> media = new ArrayList<>();

    @Column(name = "is_available", nullable = false)
    private boolean isAvailable = true;

    @Column(name = "visualizer_key")
    private String visualizerKey;

    @Transient
    public List<String> getGalleryUrls() {
        return media == null ? List.of() : media.stream()
                .sorted(Comparator.comparing(CarMedia::isMain).reversed()
                        .thenComparingInt(CarMedia::getSortOrder))
                .map(CarMedia::getImageUrl)
                .toList();
    }

    @Transient
    public String getPrimaryImageUrl() {
        return getGalleryUrls().stream().findFirst().orElse(null);
    }

    public void setGalleryUrls(List<String> galleryUrls) {
        media = new ArrayList<>();
        if (galleryUrls == null) {
            return;
        }
        for (int index = 0; index < galleryUrls.size(); index++) {
            CarMedia image = new CarMedia();
            image.setCarTrim(this);
            image.setImageUrl(galleryUrls.get(index));
            image.setSortOrder(index);
            image.setMain(index == 0);
            media.add(image);
        }
    }
}
