export interface CarDetailsData {
  id: number;
  carModelId?: number;
  brand: string;
  modelName: string;
  trimName: string;
  year: number;
  engine: string;
  transmission: string;
  bodyType: string;
  price: number;
  galleryUrls: string[];
}