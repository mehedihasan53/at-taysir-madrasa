import {NextResponse} from 'next/server';
import {sessionUser} from '@/lib/access';
import {originalResultHtml} from '@/lib/original-result-html.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Frame-Options':'SAMEORIGIN','Content-Security-Policy':"frame-ancestors 'self'",'X-Content-Type-Options':'nosniff'};
export async function GET(req){
 try {
  const user=await sessionUser(req.cookies.get('madrasa_session')?.value);
  if(!user)return NextResponse.redirect(new URL('/login',req.url),{headers});
  return new Response(originalResultHtml,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
 } catch {return new Response('Authentication unavailable. Please try again.',{status:503,headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});}
}
