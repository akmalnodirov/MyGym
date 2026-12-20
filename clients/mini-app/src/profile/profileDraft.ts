import type { components } from "../api/generated";

type Profile = components["schemas"]["ProfileResponse"];
type WeightUnit = components["schemas"]["WeightUnit"];
type ExperienceLevel = components["schemas"]["ExperienceLevel"];

/** The Profile form as typed: numbers stay strings until Save, so a half-typed value is kept. */
export interface Draft {
  birthYear: string;
  bodyweight: string;
  preferredUnit: WeightUnit;
  loadingIncrement: string;
  experienceLevel: ExperienceLevel;
  availableDaysPerWeek: string;
  sessionMinutes: string;
  timeZoneId: string;
}

export function toDraft(profile: Profile): Draft {
  return {
    birthYear: profile.birthYear === null ? "" : String(profile.birthYear),
    bodyweight: profile.bodyweight === null ? "" : String(profile.bodyweight),
    preferredUnit: profile.preferredUnit,
    loadingIncrement: String(profile.loadingIncrement),
    experienceLevel: profile.experienceLevel,
    availableDaysPerWeek:
      profile.availableDaysPerWeek === null ? "" : String(profile.availableDaysPerWeek),
    sessionMinutes: profile.sessionMinutes === null ? "" : String(profile.sessionMinutes),
    timeZoneId: profile.timeZoneId,
  };
}
