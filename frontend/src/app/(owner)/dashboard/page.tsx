import { redirect } from 'next/navigation';
import { APP_ROUTES } from '@/constants/routes';

export default function DashboardRedirectPage() {
  redirect(APP_ROUTES.OWNER_DASHBOARD);
}
