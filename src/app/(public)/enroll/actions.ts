"use server";

import { submitEnrollment } from "@/lib/enrollment";

export async function enroll(_state: { submitted: boolean; error: string }, form: FormData) {
  try {
    const error = await submitEnrollment(form);
    return { submitted: !error, error };
  } catch {
    return { submitted: false, error: "We could not save your profile right now. Please try again." };
  }
}
