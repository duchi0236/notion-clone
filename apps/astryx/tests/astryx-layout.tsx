// Isolated, in-memory fixtures. No backend calls or user-document mutations.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Theme } from '@astryxdesign/core/theme';
import { Stack } from '@astryxdesign/core/Stack';
import { Search, ChevronRight, FileText } from 'lucide-react';
import { clawnoteTheme } from '../src/theme/clawnote';
import { UIButton } from '../src/components/clawnote/ui/controls';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import '@astryxdesign/theme-neutral/theme.css';
import '../src/app/globals.css';
import '../src/styles/clawnote-product.css';
import '../src/styles/clawnote-assets.css';
import '../src/styles/notion-document.css';
import '../docs/design/ui-tokens.css';
import '../src/styles/clawnote-astryx.css';
import '../src/styles/clawnote-modules.css';
import '../src/styles/clawnote-workbench.css';
import '../src/styles/clawnote-standards.css';
import '../src/styles/clawnote-mobile.css';

function Fixtures() {
  const [clicks, setClicks] = useState(0);
  const [submits, setSubmits] = useState(0);
  return <Theme theme={clawnoteTheme} mode="light">
    <main className="claw-product" style={{ padding: 24, overflow: 'auto' }}>
      <h1>共享按钮布局回归（隔离测试）</h1>
      <Stack gap={4} style={{ width: 280, marginTop: 24 }}>
        <UIButton data-case="legacy" className="gap-2 justify-start" title="有浮层的图文按钮" onClick={() => setClicks(n => n + 1)}><Search size={16} /><span>搜索文档</span><ChevronRight size={14} /></UIButton>
        <UIButton data-case="slots" className="justify-start gap-2" label="搜索文档" icon={<Search size={16} />} endContent={<ChevronRight size={14} />} />
        <UIButton data-case="icon" label="仅图标" icon={<Search size={16} />} isIconOnly style={{ width: 32 }} />
        <UIButton data-case="vertical" className="flex-col gap-1" style={{ height: 56 }}><FileText size={16} /><span>文档</span></UIButton>
        <UIButton data-case="rich" className="justify-start gap-2" style={{ height: 'auto', padding: 12 }}>
          <FileText size={16} /><span style={{ display: 'grid', minWidth: 0, textAlign: 'left', whiteSpace: 'normal' }}><strong>带两行说明的入口</strong><span>这里是较长的中文说明，必须自然换行，同时保持图标和文字的布局稳定。</span></span>
        </UIButton>
        <UIButton data-case="long" className="justify-start gap-2" label="很长的文档标题LongUnbrokenDocumentNameThatMustNotWidenTheSidebar" icon={<FileText size={16} />} />
        <UIButton data-case="disabled" disabled label="不可执行" onClick={() => setClicks(n => n + 100)} />
        <form onSubmit={event => { event.preventDefault(); setSubmits(n => n + 1); }}><UIButton data-case="submit" type="submit" label="提交测试" /></form>
        <output data-case="counts">{clicks}/{submits}</output>
      </Stack>
    </main>
  </Theme>;
}
createRoot(document.getElementById('root')!).render(<Fixtures />);
