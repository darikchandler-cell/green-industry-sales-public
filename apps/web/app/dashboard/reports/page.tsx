import { redirect } from 'next/navigation';

// Redirect old reports page to the new consolidated insights page
export default function ReportsPage() {
  redirect('/dashboard/insights');
}
