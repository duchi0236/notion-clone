import { Badge } from "@astryxdesign/core/Badge";
import { Card } from "@astryxdesign/core/Card";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import DOMPurify from "dompurify";
import { BookOpen } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { PublicDocumentRenderer } from "@/components/document-mode/PublicDocumentRenderer";
import { isFullHtmlDoc, stripSentinel } from "@/lib/html-doc";
import { formatDate } from "@/lib/utils";
import { apiResult } from "../pro/api";
import { PageIcon } from "../pro/PageIcon";
import { UtilityPage } from "../pro/WorkspaceUtilities";

type PublishedDocument = {
  id: string; title: string; icon?: string | null; coverImage?: string | null;
  updatedAt: string; contentHtml: string;
};

const documentSandbox = "allow-scripts allow-popups allow-forms allow-modals";

function sanitizePublicHtml(html: string) {
  const fragment = DOMPurify.sanitize(html, {
    ADD_TAGS: ["iframe"],
    ADD_ATTR: ["target", "rel", "allow", "allowfullscreen"],
    FORBID_TAGS: ["style", "link", "form"],
    FORBID_ATTR: ["srcdoc", "sandbox"],
    RETURN_DOM_FRAGMENT: true,
  });
  fragment.querySelectorAll("iframe").forEach(frame => {
    frame.setAttribute("sandbox", documentSandbox);
    frame.setAttribute("referrerpolicy", "no-referrer");
  });
  fragment.querySelectorAll('a[target="_blank"]').forEach(link => link.setAttribute("rel", "noopener noreferrer"));
  const wrapper = document.createElement("div");
  wrapper.append(fragment);
  return wrapper.innerHTML;
}

export function SharedDocumentPage({ documentId, advanced }: { documentId: string; advanced: boolean }) {
  const [entry, setEntry] = useState<PublishedDocument | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const request = new AbortController();
    void apiResult<{ document: PublishedDocument }>(`/api/public/documents/${encodeURIComponent(documentId)}`, {
      signal: request.signal, credentials: "omit",
    }).then(result => {
      if (request.signal.aborted) return;
      if (result.ok && result.data?.document) {
        setEntry(result.data.document);
      } else if (!result.ok && result.status === 404) {
        setError("这份文档未公开、已取消分享或已归档。");
      } else setError("暂时无法读取分享内容，请稍后刷新。");
    });
    return () => request.abort();
  }, [documentId]);

  const fullHtml = entry && isFullHtmlDoc(entry.contentHtml);
  const markup = useMemo(() => entry && !fullHtml ? { __html: sanitizePublicHtml(entry.contentHtml) } : null, [entry, fullHtml]);

  return (
    <UtilityPage workbench title={entry?.title || "公开分享"} label="ClawNote · 公开分享" icon={<BookOpen size={16} />}
      backHref={null} className={fullHtml ? "cn-share-page cn-share-html" : "cn-share-page"}>
      {!entry ? <Card padding={5} className="cn-route-surface cn-route-card">
        <Text role={error ? "alert" : "status"} color="secondary">{error || "正在读取公开文档…"}</Text>
      </Card> : fullHtml ? (
        <iframe title={entry.title || "公开文档"} className="cn-shared-html-frame"
          sandbox={documentSandbox} srcDoc={stripSentinel(entry.contentHtml)} />
      ) : (
        <VStack gap={4} as="article" className="cn-route-surface cn-share-paper">
          {entry.coverImage && <img className="cn-share-cover" src={entry.coverImage} alt="" />}
          <HStack gap={2} wrap="wrap" vAlign="center">
            <PageIcon icon={entry.icon ?? "📄"} />
            <Badge label="公开 · 只读" />
            <Text type="supporting" color="secondary">更新于 {formatDate(entry.updatedAt)}</Text>
          </HStack>
          {markup && (advanced
            ? <PublicDocumentRenderer html={markup.__html} />
            : <div className="prose prose-slate max-w-none" dangerouslySetInnerHTML={markup} />)}
        </VStack>
      )}
    </UtilityPage>
  );
}
