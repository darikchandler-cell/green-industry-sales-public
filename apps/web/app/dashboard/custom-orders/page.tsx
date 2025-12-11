import { redirect } from 'next/navigation';

// Redirect to orders page with custom orders filter
export default function CustomOrdersPage() {
  redirect('/dashboard/orders?orderSource=custom');
}
