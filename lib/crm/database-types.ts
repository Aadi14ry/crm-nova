export type ServiceType = 'CV' | 'Loksewa form 2026' | 'Documentation' | 'Visa Prep' | 'Interview Coaching' | '-';
export type ProfileStatus = 'Progress' | 'Ready';
export type PaymentStatus = 'Yes' | 'No';
export type AppliedStatus = 'Yes' | 'No';

export interface DatabaseRecord {
  id: string;
  serialNumber: number;
  name: string;
  email: string;
  address: string;
  contact: string;
  service: ServiceType;
  profileStatus: ProfileStatus;
  paymentStatus: PaymentStatus;
  applied: AppliedStatus;
  joinedDate: string;
  avatarUrl?: string;
  clientImageCount?: number;
}
