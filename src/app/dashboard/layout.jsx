import {requireUser} from '@/lib/require-admin';import DashboardShell from '@/components/DashboardShell';import '@/styles/dashboard.css';
export const dynamic='force-dynamic';
export default async function Layout({children}){const user=await requireUser();return <DashboardShell role={user.role} name={user.name} email={user.email}>{children}</DashboardShell>}
