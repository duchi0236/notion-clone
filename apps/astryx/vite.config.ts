import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
const target='http://127.0.0.1:32182';
export default defineConfig({
 plugins:[react(),{name:'clawnote-preview-origin-guard',configureServer(server){server.middlewares.use((req,res,next)=>{
   if(req.url?.startsWith('/api/')&&['POST','PUT','PATCH','DELETE'].includes(req.method||'')){
     const allowed=new Set(['http://127.0.0.1:4188','http://localhost:4188']);
     if(!allowed.has(req.headers.origin||'')){res.statusCode=403;res.setHeader('content-type','application/json');res.end(JSON.stringify({error:'Preview requires a same-origin request'}));return;}
   }
   next();
 })}}],
 resolve:{alias:{'@':path.resolve(__dirname,'src'),'next/link':path.resolve(__dirname,'src/platform/Link.tsx')}},
 define:{'process.env.NEXT_PUBLIC_COLLAB':JSON.stringify(process.env.NEXT_PUBLIC_COLLAB||''),'process.env.NEXT_PUBLIC_COLLAB_WS':JSON.stringify(process.env.NEXT_PUBLIC_COLLAB_WS||''),'process.env.NEXT_PUBLIC_COLLAB_WS_URL':JSON.stringify(process.env.NEXT_PUBLIC_COLLAB_WS_URL||''),'process.env.NEXT_PUBLIC_DRAWIO_URL':JSON.stringify(process.env.NEXT_PUBLIC_DRAWIO_URL||'')},
 server:{proxy:Object.fromEntries(['/api','/uploads','/_next','/account','/login','/share','/s/'].map(key=>[key,{target,changeOrigin:true,configure(proxy){proxy.on('proxyReq',(upstream,req)=>{
   // Incoming mutations are validated by the origin guard above. Translate
   // that trusted origin to the backend origin; preserve cookies and auth.
   if(req.headers.origin&&['http://127.0.0.1:4188','http://localhost:4188'].includes(req.headers.origin))upstream.setHeader('origin',target);
 })}}]))},
 build:{outDir:'dist',chunkSizeWarningLimit:2000,rollupOptions:{output:{manualChunks(id){
  if(id.includes('node_modules/react')||id.includes('node_modules/react-dom')||id.includes('node_modules/scheduler'))return 'react';
  if(id.includes('node_modules/@tiptap')||id.includes('node_modules/prosemirror')||id.includes('node_modules/lowlight'))return 'tiptap';
  if(id.includes('node_modules/mermaid')||id.includes('node_modules/cytoscape')||id.includes('node_modules/dagre')||id.includes('node_modules/khroma'))return 'mermaid';
  if(id.includes('node_modules/lucide-react'))return 'icons';
  if(id.includes('node_modules/@astryx')||id.includes('/node_modules/astryx'))return 'astryx';
}}}},
});
