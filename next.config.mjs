const nextConfig={
 poweredByHeader:false,
 async headers(){return [{source:'/:path*',headers:[
  {key:'X-Content-Type-Options',value:'nosniff'},
  {key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
  {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'},
  {key:'Cross-Origin-Opener-Policy',value:'same-origin-allow-popups'}
 ]},{source:'/:path*',headers:[{key:'X-Frame-Options',value:'DENY'}]},{source:'/dashboard/results/original',headers:[{key:'X-Frame-Options',value:'SAMEORIGIN'},{key:'Content-Security-Policy',value:"frame-ancestors 'self'"}]},{source:'/api/:path*',headers:[{key:'Cache-Control',value:'no-store'}]},{source:'/dashboard/:path*',headers:[{key:'Cache-Control',value:'private, no-store'}]}];}
};
export default nextConfig;
