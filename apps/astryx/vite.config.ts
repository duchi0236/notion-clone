import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
const target=process.env.CLAWNOTE_API_TARGET||'http://127.0.0.1:32182';
const extraPort=process.env.CLAWNOTE_PREVIEW_PORT||'';
const allowedOrigins=new Set(['http://127.0.0.1:4188','http://localhost:4188','http://127.0.0.1:4190','http://localhost:4190',...(extraPort?[`http://127.0.0.1:${extraPort}`,`http://localhost:${extraPort}`]:[])]);
export default defineConfig({
 plugins:[react(),{name:'clawnote-preview-origin-guard',configureServer(server){server.middlewares.use((req,res,next)=>{
   if(req.url?.startsWith('/api/')&&['POST','PUT','PATCH','DELETE'].includes(req.method||'')){
     if(!allowedOrigins.has(req.headers.origin||'')){res.statusCode=403;res.setHeader('content-type','application/json');res.end(JSON.stringify({error:'Preview requires a same-origin request'}));return;}
   }
   next();
 })}}, {
   name: 'clawnote-public-document-status',
   configureServer(server) {
     server.middlewares.use(async (req, res, next) => {
       const route = (req.url ?? '').split('?')[0];
       const match = route.match(/^\/(?:share|public\/docs)\/([^/]+)\/?$/);
       if (!match || !['GET', 'HEAD'].includes(req.method ?? '')) return next();
       try {
         const status = await fetch(`${target}/api/public/documents/${match[1]}`, {
           method: 'HEAD', signal: AbortSignal.timeout(20000),
         });
         if (status.status !== 404) return next();
         const source = await readFile(path.join(server.config.root, 'index.html'), 'utf8');
         const html = await server.transformIndexHtml(req.url!, source);
         res.writeHead(404, {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
         res.end(req.method === 'HEAD' ? undefined : html);
       } catch { next(); }
     });
   },
 }],
 resolve:{alias:{'@':path.resolve(__dirname,'src'),'next/link':path.resolve(__dirname,'src/platform/Link.tsx')}},
 define:{'process.env.NEXT_PUBLIC_COLLAB':JSON.stringify(process.env.NEXT_PUBLIC_COLLAB||''),'process.env.NEXT_PUBLIC_COLLAB_WS':JSON.stringify(process.env.NEXT_PUBLIC_COLLAB_WS||''),'process.env.NEXT_PUBLIC_COLLAB_WS_URL':JSON.stringify(process.env.NEXT_PUBLIC_COLLAB_WS_URL||''),'process.env.NEXT_PUBLIC_DRAWIO_URL':JSON.stringify(process.env.NEXT_PUBLIC_DRAWIO_URL||'')},
 server:{proxy:Object.fromEntries(['/api','/uploads','/_next','/s/','^/database/[^/?]+/?(?:\\?|$)'].map(key=>[key,{target,changeOrigin:true,timeout:0,proxyTimeout:0,configure(proxy){proxy.on('proxyReq',(upstream,req)=>{
   // Incoming mutations are validated by the origin guard above. Translate
   // that trusted origin to the backend origin; preserve cookies and auth.
   if(req.headers.origin&&allowedOrigins.has(req.headers.origin))upstream.setHeader('origin',target);
   if(req.headers.host)upstream.setHeader('x-clawnote-preview-host',req.headers.host);
 })}}]))},
 build:{outDir:'dist',chunkSizeWarningLimit:2000},
});
