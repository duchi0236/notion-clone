const fs=require('fs'),ts=require('typescript');
const files=['src/components/database/DatabaseGalleryPicker.tsx','src/components/clawnote/assets/AssetLibrary.tsx','src/components/editor/extensions/DrawioBlock.tsx','src/components/editor/extensions/HtmlBlock.tsx','src/components/editor/extensions/SvgBlock.tsx'];
for(const file of files){let s=fs.readFileSync(file,'utf8');const ast=ts.createSourceFile(file,s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);const edits=[];let count=0;
 function visit(n){if(ts.isJsxElement(n)&&n.openingElement.tagName.getText(ast)==='div'){
  const opening=n.openingElement.getText(ast);if(opening.includes('cn-asset-overlay')||opening.includes('fixed inset-0 z-[100]')){
   let parent=n;while(parent&&!ts.isFunctionDeclaration(parent))parent=parent.parent;const busy=parent?.name?.text==='AssetDetails';
   const width=file.includes('extensions')?1100:680;const label=file.includes('Database')?'插入数据库画廊':file.includes('Drawio')?'编辑绘图':file.includes('Svg')?'编辑 SVG':file.includes('Html')?'编辑 HTML':busy?'素材详情':'选择素材';
   edits.push([n.openingElement.getStart(ast),n.openingElement.end,`<Dialog isOpen onOpenChange={open=>{if(!open${busy?' && !busy':''})onClose()}} width={${width}} maxHeight="90dvh" padding={0} aria-label="${label}">`]);edits.push([n.closingElement.getStart(ast),n.closingElement.end,'</Dialog>']);count++;
   function clean(child){if(ts.isJsxAttribute(child)&&['role','aria-modal'].includes(child.name.getText(ast)))edits.push([child.getStart(ast),child.end,'']);ts.forEachChild(child,clean)}n.children.forEach(clean);
  }
 }
 if(ts.isCallExpression(n)&&n.expression.getText(ast)==='useModalA11y')edits.push([n.getStart(ast),n.end,'useRef<HTMLDivElement>(null)']);
 ts.forEachChild(n,visit)}visit(ast);
 if(count){for(const[a,b,c]of edits.sort((a,b)=>b[0]-a[0]))s=s.slice(0,a)+c+s.slice(b);s=s.replace('"use client";','"use client";\nimport {Dialog} from "@astryxdesign/core/Dialog";');if(!/import \{[^}]*\buseRef\b[^}]*\} from ["']react/.test(s))s=s.replace('"use client";','"use client";\nimport {useRef} from "react";');fs.writeFileSync(file,s);console.log(file,count)}
}
