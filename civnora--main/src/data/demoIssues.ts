import { CityRecord, DepartmentRecord } from '../types';

export const HERO_BANNER_IMAGE = '/src/assets/images/civic_hero_banner_1797785920392.jpg';

export const DEFAULT_DEPARTMENTS: DepartmentRecord[] = [
  { departmentId: 'road-maintenance', name: 'Road Maintenance', code: 'ROADS', city: 'Pune', slaHours: 48, active: true },
  { departmentId: 'sanitation', name: 'Sanitation', code: 'SAN', city: 'Pune', slaHours: 24, active: true },
  { departmentId: 'electrical-maintenance', name: 'Electrical Maintenance', code: 'ELEC', city: 'Pune', slaHours: 24, active: true },
  { departmentId: 'water-supply', name: 'Water Supply', code: 'WATER', city: 'Pune', slaHours: 12, active: true },
  { departmentId: 'drainage', name: 'Drainage', code: 'DRAIN', city: 'Pune', slaHours: 36, active: true },
  { departmentId: 'public-works', name: 'Public Works', code: 'PWD', city: 'Pune', slaHours: 72, active: true },
];

export const DEFAULT_CITIES: CityRecord[] = [
  { cityId: 'pune', name: 'Pune', state: 'Maharashtra', country: 'India', latitude: 18.5204, longitude: 73.8567, active: true },
  { cityId: 'mumbai', name: 'Mumbai', state: 'Maharashtra', country: 'India', latitude: 19.076, longitude: 72.8777, active: true },
  { cityId: 'bengaluru', name: 'Bengaluru', state: 'Karnataka', country: 'India', latitude: 12.9716, longitude: 77.5946, active: true },
];
