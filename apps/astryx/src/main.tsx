import {useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Theme} from '@astryxdesign/core/theme';
import {InternationalizationProvider} from '@astryxdesign/core/i18n';
import {clawnoteTheme} from './theme/clawnote';
import zhCN from '@astryxdesign/core/locales/zh-CN.generated.js';
import ClawNotePro from './components/clawnote/pro/ClawNotePro';
import { WorkspaceAccessKeys, WorkspaceFiles } from './components/clawnote/pro/WorkspaceUtilities';
import { AccountPage } from './components/clawnote/routes/AccountPage';
import { DatabasePage } from './components/clawnote/routes/DatabasePage';
import { DatabaseRecordPage } from './components/clawnote/routes/DatabaseRecordPage';
import { LoginPage } from './components/clawnote/routes/LoginPage';
import { ResetPasswordPage } from './components/clawnote/routes/ResetPasswordPage';
import { SharedDocumentPage } from './components/clawnote/routes/SharedDocumentPage';
import { VerifyEmailPage } from './components/clawnote/routes/VerifyEmailPage';
import { WorkspaceSettingsPage } from './components/clawnote/routes/WorkspaceSettingsPage';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import '@astryxdesign/theme-neutral/theme.css';
import './app/globals.css';
import './styles/clawnote-product.css';
import './styles/clawnote-assets.css';
import './styles/notion-document.css';
import '../docs/design/ui-tokens.css';
import './styles/clawnote-astryx.css';
import './styles/clawnote-modules.css';
import './styles/clawnote-workbench.css';
import './styles/clawnote-standards.css';
import './styles/clawnote-mobile.css';
import './styles/clawnote-routes.css';
try{document.documentElement.classList.toggle('dark',localStorage.getItem('clawnote.theme')==='dark');document.documentElement.classList.toggle('glass',localStorage.getItem('clawnote.glass')!=='0')}catch{}
try{
 const saved=JSON.parse(localStorage.getItem('clawnote.astryx.appearance')||'null');
 if(saved){const s=document.documentElement.style;
  if(Number.isFinite(saved.blur))s.setProperty('--cn-user-glass-blur',`${Math.min(40,Math.max(0,saved.blur))}px`);
  if(Number.isFinite(saved.alpha))s.setProperty('--cn-user-glass-alpha',String(Math.min(.95,Math.max(.45,saved.alpha))));
  if(Number.isFinite(saved.radius))s.setProperty('--cn-user-control-radius',`${Math.min(16,Math.max(4,saved.radius))}px`);
 }
}catch{}
const screens = {
  '/files': WorkspaceFiles, '/tokens': WorkspaceAccessKeys, '/login': LoginPage, '/account': AccountPage,
  '/reset-password': ResetPasswordPage, '/verify-email': VerifyEmailPage,
  '/settings': WorkspaceSettingsPage, '/database': DatabasePage,
};
function routeContent(path: string) {
 const share = path.match(/^\/(share|public\/docs)\/([^/]+)$/);
 const record = path.match(/^\/database\/rows\/([^/]+)$/);
 try {
  if (share) return <SharedDocumentPage documentId={decodeURIComponent(share[2])} advanced={share[1] === 'public/docs'} />;
  if (record) return <DatabaseRecordPage rowId={decodeURIComponent(record[1])} />;
 } catch (error) {
  if (!(error instanceof URIError)) throw error;
  if (share) return <SharedDocumentPage documentId={share[2]} advanced={false} />;
  if (record) return <DatabaseRecordPage rowId={record[1]} />;
 }
 const Screen = Object.hasOwn(screens, path) ? screens[path as keyof typeof screens] : ClawNotePro;
 return <Screen />;
}
function App(){
 const [mode,setMode]=useState<'light'|'dark'>(()=>document.documentElement.classList.contains('dark')?'dark':'light');
 useEffect(()=>{const observer=new MutationObserver(()=>setMode(document.documentElement.classList.contains('dark')?'dark':'light'));observer.observe(document.documentElement,{attributes:true,attributeFilter:['class']});return()=>observer.disconnect()},[]);
 const route = window.location.pathname.replace(/\/+$/, '');
 return <Theme theme={clawnoteTheme} mode={mode}><InternationalizationProvider locale="zh-CN" messages={{'zh-CN':zhCN}}>{routeContent(route)}</InternationalizationProvider></Theme>;
}
createRoot(document.getElementById('root')!).render(<App/>);
