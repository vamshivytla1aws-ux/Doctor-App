import EnrollmentDirectory from "@/components/enrollment-directory";

export default function EnrollmentsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  return <EnrollmentDirectory directory="inbox" searchParams={searchParams}/>;
}
