import { redirect } from 'next/navigation';
import { APP_ROUTES } from '@/constants/routes';

export default function TablesRedirectPage() {
  redirect(APP_ROUTES.OWNER_TABLES);
}
