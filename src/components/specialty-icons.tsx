import { Activity, Bone, Brain, Ear, Eye, Fingerprint, HeartPulse, Hospital, Microscope, Pill, ScanLine, ShieldPlus, Stethoscope, Syringe, Waves, Wind, Baby, Ribbon, Droplets } from "lucide-react";

const paths: Record<string, string> = {
  Dentistry: "M12 5C8 1 3 3 3 9c0 3 2 4 3 8l1 3c.4 1 2 1 2.3-.3l1-4a1.8 1.8 0 013.4 0l1 4c.3 1.3 2 1.3 2.3.3l1-3c1-4 3-5 3-8 0-6-5-8-9-4zm0 0c1 .8 2 1 3 1",
  Gastroenterology: "M10 3v6c0 1-1 2-2 2H6a3 3 0 000 6h2v4m4-18v5c0 1 1 2 2 2s1-2 3-2c3 0 4 2 4 5 0 4-3 7-7 7h-2",
  Nephrology: "M9 3c-4 0-6 3-6 7 0 4 2 7 5 7 2 0 2-2 1-4-1-2 1-3 2-4 2-2 0-6-2-6zm6 0c4 0 6 3 6 7 0 4-2 7-5 7-2 0-2-2-1-4 1-2-1-3-2-4-2-2 0-6 2-6zM11 11c0 5 1 5 1 9m1-9c0 5-1 5-1 9",
};
const icons = {
  Cardiology: HeartPulse, Neurology: Brain, Orthopaedics: Bone, "General Medicine": Stethoscope, "General Surgery": Syringe,
  Paediatrics: Baby, Dermatology: Fingerprint, "Obstetrics and Gynaecology": Hospital, Radiology: ScanLine, Anaesthesiology: Waves,
  Oncology: Ribbon, Psychiatry: Brain, Ophthalmology: Eye, ENT: Ear, Pulmonology: Wind, "Emergency Medicine": Activity,
  Urology: Droplets, Pathology: Microscope, "Critical Care": ShieldPlus, Endocrinology: Pill,
};
export function SpecialtyIcon({ name, size = 23 }: {name:string;size?:number}) {
  if (Object.hasOwn(paths,name)) return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" fill="none"><path d={paths[name]}/></svg>;
  const Icon = icons[name as keyof typeof icons] ?? Stethoscope;
  return <Icon size={size} strokeWidth={1.65} aria-hidden="true"/>;
}
