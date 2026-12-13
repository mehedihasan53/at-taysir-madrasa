import 'server-only';import {cache} from 'react';import {cookies} from 'next/headers';import {redirect} from 'next/navigation';import {sessionUser} from './access';
export const requireUser=cache(async()=>{const user=await sessionUser((await cookies()).get('madrasa_session')?.value);if(!user)redirect('/login');return user});
export async function requireAdmin(){const user=await requireUser();if(!['admin','super_admin'].includes(user.role))redirect('/dashboard');return user}
