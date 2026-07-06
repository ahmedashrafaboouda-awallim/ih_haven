export interface PrioritizationInput {
  urgencyLevel: string;
  needTypes: string[];
  familySize: number;
  childrenCount: number;
  elderlyCount: number;
  disabilityCount: number;
  hasPregnancy: boolean;
  hasChronicIllness: boolean;
  shelterCondition?: string | null;
}

export interface PrioritizationResult {
  score: number;
  level: "low" | "medium" | "high" | "critical";
  reasons: string[];
}

const NEED_TYPE_WEIGHTS: Record<string, number> = {
  medical: 20,
  shelter: 18,
  water: 15,
  food: 12,
  disability_support: 14,
  baby_supplies: 10,
  cash: 8,
  hygiene: 6,
  other: 3,
};

const URGENCY_WEIGHTS: Record<string, number> = {
  critical: 30,
  high: 20,
  medium: 10,
  low: 5,
};

export function computePriority(input: PrioritizationInput): PrioritizationResult {
  let score = 0;
  const reasons: string[] = [];

  const urgencyScore = URGENCY_WEIGHTS[input.urgencyLevel] ?? 5;
  score += urgencyScore;
  if (input.urgencyLevel === "critical") {
    reasons.push("Applicant reported critical urgency");
  } else if (input.urgencyLevel === "high") {
    reasons.push("Applicant reported high urgency");
  }

  for (const needType of input.needTypes) {
    const w = NEED_TYPE_WEIGHTS[needType] ?? 3;
    score += w;
  }

  if (input.needTypes.includes("medical")) {
    reasons.push("Medical need identified");
  }
  if (input.needTypes.includes("shelter")) {
    reasons.push("Shelter need identified");
  }
  if (input.needTypes.includes("water")) {
    reasons.push("Water shortage reported");
  }
  if (input.needTypes.includes("disability_support")) {
    reasons.push("Disability support needed");
  }

  if (input.disabilityCount > 0) {
    const disabilityBonus = Math.min(input.disabilityCount * 8, 20);
    score += disabilityBonus;
    reasons.push(`${input.disabilityCount} person(s) with disability in household`);
  }

  if (input.hasPregnancy) {
    score += 15;
    reasons.push("Pregnant woman or infant in household");
  }

  if (input.hasChronicIllness) {
    score += 12;
    reasons.push("Chronic illness present in household");
  }

  if (input.elderlyCount > 0) {
    const elderlyBonus = Math.min(input.elderlyCount * 5, 15);
    score += elderlyBonus;
    reasons.push(`${input.elderlyCount} elderly person(s) in household`);
  }

  if (input.childrenCount > 0) {
    const childBonus = Math.min(input.childrenCount * 3, 12);
    score += childBonus;
    if (input.childrenCount >= 3) {
      reasons.push(`${input.childrenCount} children in household`);
    }
  }

  if (input.familySize >= 8) {
    score += 10;
    reasons.push("Large family size");
  } else if (input.familySize >= 5) {
    score += 5;
  }

  if (input.shelterCondition) {
    const condition = input.shelterCondition.toLowerCase();
    if (condition.includes("tent") || condition.includes("خيمة")) {
      score += 10;
      reasons.push("Living in tent / temporary shelter");
    } else if (condition.includes("street") || condition.includes("شارع") || condition.includes("displaced")) {
      score += 15;
      reasons.push("Displaced / no shelter");
    } else if (condition.includes("damaged") || condition.includes("destroyed") || condition.includes("مهدم")) {
      score += 12;
      reasons.push("Damaged or destroyed shelter");
    }
  }

  const clampedScore = Math.min(score, 100);

  let level: PrioritizationResult["level"];
  if (clampedScore >= 70) {
    level = "critical";
  } else if (clampedScore >= 50) {
    level = "high";
  } else if (clampedScore >= 30) {
    level = "medium";
  } else {
    level = "low";
  }

  return { score: clampedScore, level, reasons };
}
