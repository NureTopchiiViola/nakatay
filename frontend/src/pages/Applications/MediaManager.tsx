import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, FormEvent } from 'react';
import {
  MdCloudUpload,
  MdDeleteOutline,
  MdStar,
  MdStarBorder,
  MdViewInAr,
} from 'react-icons/md';
import './MediaManager.css';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png'];
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 МБ за SRS
const ALLOWED_3D_EXTENSIONS = ['.glb', '.gltf'];

export interface GalleryImageItem {
  id: string;
  name: string;
  size: number;
  url: string;
  isMain: boolean;
  file?: File;
}

export interface Model3DItem {
  id: string;
  name: string;
  sourceType: 'file' | 'sketchfab';
  value: string; // ObjectURL або URL/ID Sketchfab
  size?: number;
  file?: File;
}

const DEMO_CARS = [
  { id: 1, label: 'BMW M3 Competition (G80)' },
  { id: 2, label: 'Porsche 911 Carrera S' },
  { id: 3, label: 'Audi RS6 Avant' },
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

export function MediaManager() {
  const [selectedCarId, setSelectedCarId] = useState<number>(DEMO_CARS[0].id);
  const [images, setImages] = useState<GalleryImageItem[]>([]);
  const [models3D, setModels3D] = useState<Model3DItem[]>([]);
  const [sketchfabInput, setSketchfabInput] = useState('');
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [error2D, setError2D] = useState('');
  const [success2D, setSuccess2D] = useState('');
  const [error3D, setError3D] = useState('');
  const [success3D, setSuccess3D] = useState('');

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const model3DInputRef = useRef<HTMLInputElement | null>(null);

  // Очищення ObjectURL при розмонтуванні компонента
  const imagesRef = useRef<GalleryImageItem[]>([]);
  imagesRef.current = images;
  const modelsRef = useRef<Model3DItem[]>([]);
  modelsRef.current = models3D;

  useEffect(() => {
    return () => {
      imagesRef.current.forEach(item => {
        if (item.url.startsWith('blob:')) URL.revokeObjectURL(item.url);
      });
      modelsRef.current.forEach(item => {
        if (item.sourceType === 'file' && item.value.startsWith('blob:')) {
          URL.revokeObjectURL(item.value);
        }
      });
    };
  }, []);

  const clear2DFeedback = () => {
    setError2D('');
    setSuccess2D('');
  };

  const clear3DFeedback = () => {
    setError3D('');
    setSuccess3D('');
  };


  const processImageFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    clear2DFeedback();

    const validItems: GalleryImageItem[] = [];
    const errors: string[] = [];

    Array.from(fileList).forEach(file => {
      if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        errors.push(`«${file.name}»: дозволені лише формати JPEG та PNG.`);
        return;
      }
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        errors.push(`«${file.name}»: розмір перевищує 5 МБ (${formatFileSize(file.size)}).`);
        return;
      }

      validItems.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        name: file.name,
        size: file.size,
        url: URL.createObjectURL(file),
        isMain: false,
        file,
      });
    });

    if (errors.length > 0) {
      setError2D(errors.join(' '));
    }

    if (validItems.length > 0) {
      setImages(prev => {
        const hasMain = prev.some(img => img.isMain);
        const next = validItems.map((item, idx) => ({
          ...item,
          isMain: !hasMain && idx === 0,
        }));
        return [...prev, ...next];
      });
      setSuccess2D(`Додано зображень: ${validItems.length}.`);
    }
  };

  const handleImageInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    processImageFiles(event.target.files);
    event.target.value = '';
  };

  const handleImageDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDraggingImage(false);
    processImageFiles(event.dataTransfer.files);
  };

  const handleSetMainImage = (id: string) => {
    clear2DFeedback();
    setImages(prev =>
      prev.map(item => ({
        ...item,
        isMain: item.id === id,
      })),
    );
    setSuccess2D('Головне фото оновлено.');
  };

  const handleDeleteImage = (id: string) => {
    clear2DFeedback();
    setImages(prev => {
      const target = prev.find(item => item.id === id);
      if (target && target.url.startsWith('blob:')) {
        URL.revokeObjectURL(target.url);
      }

      const remaining = prev.filter(item => item.id !== id);
      if (remaining.length > 0 && !remaining.some(item => item.isMain)) {
        remaining[0] = { ...remaining[0], isMain: true };
      }
      return remaining;
    });
  };

  const handle3DFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;
    clear3DFeedback();

    const validModels: Model3DItem[] = [];
    const errors: string[] = [];

    Array.from(fileList).forEach(file => {
      const lower = file.name.toLowerCase();
      const isValidExt = ALLOWED_3D_EXTENSIONS.some(ext => lower.endsWith(ext));
      if (!isValidExt) {
        errors.push(`«${file.name}»: підтримуються лише файли .glb та .gltf.`);
        return;
      }

      validModels.push({
        id: `3d-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        name: file.name,
        sourceType: 'file',
        value: URL.createObjectURL(file),
        size: file.size,
        file,
      });
    });

    if (errors.length > 0) setError3D(errors.join(' '));
    if (validModels.length > 0) {
      setModels3D(prev => [...prev, ...validModels]);
      setSuccess3D(`Додано 3D-моделей: ${validModels.length}.`);
    }

    event.target.value = '';
  };

  const handleAddSketchfab = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clear3DFeedback();
    const trimmed = sketchfabInput.trim();
    if (!trimmed) {
      setError3D('Введіть посилання або ID моделі Sketchfab.');
      return;
    }

    setModels3D(prev => [
      ...prev,
      {
        id: `sf-${Date.now()}`,
        name: trimmed.length > 36 ? `${trimmed.slice(0, 36)}…` : trimmed,
        sourceType: 'sketchfab',
        value: trimmed,
      },
    ]);
    setSketchfabInput('');
    setSuccess3D('3D-модель Sketchfab додано до списку.');
  };

  const handleDelete3D = (id: string) => {
    clear3DFeedback();
    setModels3D(prev => {
      const target = prev.find(item => item.id === id);
      if (target && target.sourceType === 'file' && target.value.startsWith('blob:')) {
        URL.revokeObjectURL(target.value);
      }
      return prev.filter(item => item.id !== id);
    });
  };

  const handleSaveChanges = () => {
    clear3DFeedback();
    // TODO: замінити на реальний POST/PUT запит до Spring Boot API (FormData)
    // const formData = new FormData();
    // images.forEach(img => { if (img.file) formData.append('images', img.file); });
    const mainImage = images.find(img => img.isMain);
    setSuccess3D(
      `Збережено локально для авто #${selectedCarId}: фото (${images.length}), ` +
      `головне — ${mainImage ? `«${mainImage.name}»` : 'не вибрано'}, 3D-моделей (${models3D.length}).`,
    );
  };

  return (
    <div className="media-manager">
      {/* Блок 2D-зображень */}
      <section className="media-card" aria-labelledby="media-2d-title">
        <div className="media-card-header">
          <h2 id="media-2d-title">2D-галерея автомобіля</h2>
          <label className="media-car-select">
            <span>Автомобіль</span>
            <select
              value={selectedCarId}
              onChange={e => setSelectedCarId(Number(e.target.value))}
            >
              {DEMO_CARS.map(car => (
                <option key={car.id} value={car.id}>
                  {car.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div
          className={`media-dropzone ${isDraggingImage ? 'is-dragging' : ''}`}
          role="button"
          tabIndex={0}
          aria-label="Завантажити 2D-зображення"
          onClick={() => imageInputRef.current?.click()}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              imageInputRef.current?.click();
            }
          }}
          onDragOver={e => {
            e.preventDefault();
            setIsDraggingImage(true);
          }}
          onDragLeave={() => setIsDraggingImage(false)}
          onDrop={handleImageDrop}
        >
          <MdCloudUpload className="media-dropzone-icon" aria-hidden="true" />
          <strong>Перетягніть фото сюди або натисніть для вибору</strong>
          <span>Підтримуються JPEG та PNG, до 5 МБ кожен файл</span>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/jpeg,image/png"
            multiple
            className="media-file-input"
            onChange={handleImageInputChange}
          />
        </div>

        {error2D && (
          <p className="media-alert" role="alert">
            {error2D}
          </p>
        )}
        {success2D && (
          <p className="media-success" role="status">
            {success2D}
          </p>
        )}

        {images.length > 0 ? (
          <div className="media-gallery-grid" aria-label="Прев'ю завантажених зображень">
            {images.map(image => (
              <article
                key={image.id}
                className={`media-item ${image.isMain ? 'is-main' : ''}`}
              >
                <div className="media-preview">
                  <img src={image.url} alt={image.name} />
                  {image.isMain && (
                    <span className="media-main-badge">
                      <MdStar aria-hidden="true" /> Головне фото
                    </span>
                  )}
                </div>

                <div className="media-item-body">
                  <span className="media-item-name" title={image.name}>
                    {image.name}
                  </span>
                  <span className="media-item-meta">
                    {formatFileSize(image.size)}
                  </span>

                  <div className="media-item-actions">
                    <button
                      type="button"
                      className={`media-btn-main ${image.isMain ? 'is-active' : ''}`}
                      disabled={image.isMain}
                      aria-label={
                        image.isMain
                          ? `${image.name} є головним фото`
                          : `Зробити ${image.name} головним фото`
                      }
                      onClick={() => handleSetMainImage(image.id)}
                    >
                      {image.isMain ? (
                        <>
                          <MdStar aria-hidden="true" /> Головне
                        </>
                      ) : (
                        <>
                          <MdStarBorder aria-hidden="true" /> Зробити головним
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      className="media-btn-delete"
                      aria-label={`Видалити ${image.name}`}
                      onClick={() => handleDeleteImage(image.id)}
                    >
                      <MdDeleteOutline aria-hidden="true" /> Видалити
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="media-empty-note">
            Фото ще не завантажені. Додайте перше зображення — воно автоматично стане «Головним фото».
          </p>
        )}
      </section>

      {/* Блок 3D-ресурсів */}
      <section className="media-card" aria-labelledby="media-3d-title">
        <div className="media-card-header">
          <h2 id="media-3d-title">3D-моделі (.glb / .gltf або Sketchfab)</h2>
          <button
            type="button"
            className="promo-cancel-button"
            onClick={() => model3DInputRef.current?.click()}
          >
            + Завантажити файл 3D
          </button>
          <input
            ref={model3DInputRef}
            type="file"
            accept=".glb,.gltf"
            multiple
            className="media-file-input"
            onChange={handle3DFileChange}
          />
        </div>

        <form className="media-3d-row" onSubmit={handleAddSketchfab}>
          <input
            type="text"
            placeholder="Вставте URL або ID моделі на Sketchfab"
            value={sketchfabInput}
            onChange={e => setSketchfabInput(e.target.value)}
            aria-label="Посилання або ID моделі Sketchfab"
          />
          <button type="submit" className="promo-submit-button">
            Додати Sketchfab
          </button>
                  {error3D && (
          <p className="media-alert" role="alert">
            {error3D}
          </p>
        )}
        {success3D && (
          <p className="media-success" role="status">
            {success3D}
          </p>
        )}

        </form>

        {models3D.length > 0 ? (
          <div className="media-gallery-grid" aria-label="Прев'ю 3D-ресурсів">
            {models3D.map(model => (
              <article key={model.id} className="media-item">
                <div className="media-preview">
                  <MdViewInAr className="media-3d-preview-icon" aria-hidden="true" />
                </div>
                <div className="media-item-body">
                  <span className="media-item-name" title={model.name}>
                    {model.name}
                  </span>
                  <span className="media-item-meta">
                    {model.sourceType === 'sketchfab'
                      ? 'Sketchfab посилання / ID'
                      : `3D-файл · ${formatFileSize(model.size ?? 0)}`}
                  </span>
                  <div className="media-item-actions">
                    <span className="media-item-meta">
                      {model.sourceType === 'sketchfab' ? 'Embed' : 'Local'}
                    </span>
                    <button
                      type="button"
                      className="media-btn-delete"
                      aria-label={`Видалити 3D-модель ${model.name}`}
                      onClick={() => handleDelete3D(model.id)}
                    >
                      <MdDeleteOutline aria-hidden="true" /> Видалити
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="media-empty-note">
            3D-ресурси ще не додані.
          </p>
        )}

        <div className="media-footer-actions">
          <button
            type="button"
            className="promo-submit-button"
            onClick={handleSaveChanges}
          >
            Зберегти медіа
          </button>
        </div>
      </section>
    </div>
  );
}
