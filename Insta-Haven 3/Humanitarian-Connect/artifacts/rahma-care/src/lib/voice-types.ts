export type VoiceUrgency = "critical" | "high" | "medium" | "low";

export type VoiceNeedType =
  | "food"
  | "water"
  | "shelter"
  | "medical"
  | "cash"
  | "hygiene"
  | "baby_supplies"
  | "disability_support"
  | "other";

export type VoiceGovernorate =
  | ""
  | "North Gaza"
  | "Gaza City"
  | "Central Gaza"
  | "Khan Yunis"
  | "Rafah";

export interface VoiceExtraction {
  summary: string;
  location: string;
  governorate: VoiceGovernorate;
  neighborhood: string;
  needTypes: VoiceNeedType[];
  urgencyLevel: VoiceUrgency;
  familyAdults: number;
  familyChildren: number;
  familyElderly: number;
  hasInjured: boolean;
  hasMedicalEmergency: boolean;
  language: "ar" | "en";
}

export interface VoiceIntakeRecord {
  id: string;
  publicToken: string;
}

export interface VoiceIntakeSubmitResult {
  trackingCode: string;
  trackUrl: string;
}
