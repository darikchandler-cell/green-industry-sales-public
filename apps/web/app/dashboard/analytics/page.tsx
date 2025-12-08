import { redirect } from 'next/navigation';

// Redirect old analytics page to the new consolidated insights page
export default function AnalyticsPage() {
  redirect('/dashboard/insights');
}
