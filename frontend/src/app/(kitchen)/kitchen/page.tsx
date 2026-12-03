import { redirect } from 'next/navigation';
import { APP_ROUTES } from '@/constants/routes';

export default function KitchenRedirectPage() {
  redirect(APP_ROUTES.KITCHEN_DASHBOARD);
}
