"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { fetchMe, logoutAccount, type UserPublic } from "@/lib/api/auth";
import {
  createChatSession,
  getChatSessionDetail,
  listChatSessions,
  type ChatMessagePublic,
  type ChatSessionPublic,
  type CitationPublic,
} from "@/lib/api/chat";
import { ApiRequestError } from "@/lib/api/client";
import {
  deleteDocument,
  listDocuments,
  retryDocument,
  uploadPdfDocument,
  type DocumentPublic,
} from "@/lib/api/documents";
import {
  createOrganizationWorkspace,
  listWorkspaces,
  type WorkspaceDetail,
} from "@/lib/api/workspaces";
import { streamWorkspaceChatMessage } from "@/lib/sse/chat-stream";

export default function ConsolePage(): React.JSX.Element {
  const router = useRouter();
  const [user, setUser] = useState<UserPublic | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceDetail[]>([]);
  const [activeWsId, setActiveWsId] = useState<string>("");
  const [orgName, setOrgName] = useState("");
  const [docs, setDocs] = useState<DocumentPublic[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sessions, setSessions] = useState<ChatSessionPublic[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessagePublic[]>([]);
  const [streamingText, setStreamingText] = useState("");
  const [streamingStage, setStreamingStage] = useState<string | null>(null);
  const [streamingCitations, setStreamingCitations] = useState<CitationPublic[]>([]);
  const [question, setQuestion] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadWorkspaceData = useCallback(async (wsId: string) => {
    if (!wsId) return;
    const [docList, chatList] = await Promise.all([
      listDocuments(wsId),
      listChatSessions(wsId),
    ]);
    setDocs(docList);
    setSessions(chatList);
    if (chatList.length > 0) {
      setActiveSessionId(chatList[0].id);
      const detail = await getChatSessionDetail(wsId, chatList[0].id);
      setMessages(detail.messages);
    } else {
      setActiveSessionId("");
      setMessages([]);
    }
  }, []);

  useEffect(() => {
    async function init(): Promise<void> {
      try {
        const me = await fetchMe();
        setUser(me.user);
        const wsList = await listWorkspaces();
        setWorkspaces(wsList);
        if (wsList.length > 0) {
          setActiveWsId(wsList[0].id);
          await loadWorkspaceData(wsList[0].id);
        }
      } catch {
        router.push("/login");
      }
    }
    void init();
  }, [loadWorkspaceData, router]);

  const activeWorkspace = workspaces.find((w) => w.id === activeWsId) ?? null;

  async function handleCreateOrg(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!orgName.trim()) return;
    setError(null);
    try {
      const created = await createOrganizationWorkspace({ name: orgName.trim() });
      setWorkspaces((prev) => [...prev, created]);
      setActiveWsId(created.id);
      setOrgName("");
      await loadWorkspaceData(created.id);
      setNotice(`Workspace organisasi "${created.name}" berhasil dibuat.`);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Gagal membuat workspace.");
    }
  }

  async function handleUpload(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!activeWsId || !selectedFile) return;
    setError(null);
    setBusy(true);
    try {
      await uploadPdfDocument(activeWsId, selectedFile);
      setSelectedFile(null);
      await loadWorkspaceData(activeWsId);
      setNotice("Dokumen PDF berhasil diunggah ke antrean ingesti.");
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Gagal mengunggah PDF.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAsk(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!activeWsId || !question.trim()) return;
    setError(null);
    setBusy(true);
    setStreamingText("");
    setStreamingCitations([]);

    try {
      let sid = activeSessionId;
      if (!sid) {
        const created = await createChatSession(activeWsId, question.slice(0, 60));
        sid = created.id;
        setActiveSessionId(sid);
        setSessions((prev) => [created, ...prev]);
      }

      const q = question.trim();
      setQuestion("");

      await streamWorkspaceChatMessage(activeWsId, sid, q, (ev) => {
        if (ev.event === "stage") {
          setStreamingStage(ev.data.stage);
        } else if (ev.event === "token") {
          setStreamingText((prev) => prev + ev.data.delta);
        } else if (ev.event === "citations") {
          setStreamingCitations(ev.data.citations);
        } else if (ev.event === "abstention") {
          setStreamingText(ev.data.message);
        } else if (ev.event === "error") {
          setError(ev.data.message);
        }
      });

      setStreamingStage(null);
      const detail = await getChatSessionDetail(activeWsId, sid);
      setMessages(detail.messages);
      setStreamingText("");
      setStreamingCitations([]);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Gagal memproses pertanyaan.");
    } finally {
      setBusy(false);
    }
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F5F7FA] text-sm text-brand-muted">
        Memuat konsol PasalAI...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F5F7FA]">
      <header className="border-b border-brand-border bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="text-base font-semibold text-[#172B4D]">
              PasalAI
            </Link>
            <Badge tone="info">Konsol Verifikasi Phase 2–4</Badge>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-[#172B4D]">{user.full_name}</span>
            <Button
              variant="secondary"
              onClick={() => void logoutAccount().then(() => router.push("/login"))}
            >
              Keluar
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {notice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
            {error}
          </div>
        )}

        <Card className="p-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium uppercase tracking-wide text-brand-muted">
                Workspace Aktif ({activeWorkspace?.type ?? "-"} ·{" "}
                {activeWorkspace?.my_role ?? "-"})
              </label>
              <select
                value={activeWsId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setActiveWsId(nextId);
                  void loadWorkspaceData(nextId);
                }}
                className="rounded-lg border border-brand-border bg-white px-3 py-2 text-sm text-[#172B4D]"
              >
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name} ({ws.type} - {ws.my_role})
                  </option>
                ))}
              </select>
            </div>

            <form onSubmit={(e) => void handleCreateOrg(e)} className="flex gap-2">
              <input
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Nama workspace organisasi baru..."
                className="rounded-lg border border-brand-border px-3 py-2 text-sm"
              />
              <Button type="submit" className="bg-[#2563EB]">
                Buat Organisasi
              </Button>
            </form>
          </div>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5 space-y-4">
            <h2 className="text-base font-semibold text-[#172B4D]">
              Dokumen PDF Workspace
            </h2>

            <form onSubmit={(e) => void handleUpload(e)} className="flex flex-wrap gap-2">
              <input
                type="file"
                accept="application/pdf"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="text-sm"
              />
              <Button type="submit" disabled={!selectedFile || busy} className="bg-[#2563EB]">
                Unggah PDF
              </Button>
            </form>

            {docs.length === 0 ? (
              <p className="text-sm text-brand-muted">
                Belum ada dokumen di workspace ini.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {docs.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-border bg-[#F5F7FA] p-3 text-sm"
                  >
                    <div>
                      <div className="font-medium text-[#172B4D]">{doc.title}</div>
                      <div className="text-xs text-brand-muted">
                        {doc.page_count} hal · {doc.chunk_count} chunks · Status:{" "}
                        <strong>{doc.status}</strong>
                      </div>
                      {doc.failure_message && (
                        <div className="mt-1 text-xs text-rose-700">
                          {doc.failure_message}
                        </div>
                      )}
                    </div>
                    <div className="flex gap-2">
                      {doc.status === "FAILED" && (
                        <Button
                          variant="secondary"
                          onClick={() =>
                            void retryDocument(activeWsId, doc.id).then(() =>
                              loadWorkspaceData(activeWsId)
                            )
                          }
                        >
                          Retry
                        </Button>
                      )}
                      {activeWorkspace?.my_role !== "WORKSPACE_MEMBER" && (
                        <Button
                          variant="secondary"
                          onClick={() =>
                            void deleteDocument(activeWsId, doc.id).then(() =>
                              loadWorkspaceData(activeWsId)
                            )
                          }
                        >
                          Hapus
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#172B4D]">
                Asisten AI Terverifikasi ({sessions.length} sesi)
              </h2>
              <Button
                variant="secondary"
                onClick={() => {
                  setActiveSessionId("");
                  setMessages([]);
                }}
              >
                Sesi Baru
              </Button>
            </div>

            <div className="max-h-96 space-y-3 overflow-y-auto rounded-lg border border-brand-border bg-[#F5F7FA] p-3">
              {messages.length === 0 && !streamingText && (
                <p className="text-sm text-brand-muted">
                  Ajukan pertanyaan terkait dokumen yang berstatus INDEXED.
                </p>
              )}
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={
                    m.role === "USER"
                      ? "ml-auto max-w-[85%] rounded-lg bg-[#2563EB] p-3 text-sm text-white"
                      : "mr-auto max-w-[90%] rounded-lg border border-brand-border bg-white p-3 text-sm text-[#172B4D]"
                  }
                >
                  <p className="whitespace-pre-wrap">{m.content}</p>
                  {m.citations.length > 0 && (
                    <div className="mt-2 space-y-1 border-t border-brand-border pt-2 text-xs text-brand-muted">
                      {m.citations.map((c) => (
                        <div key={`${m.id}-${c.marker}`}>
                          [{c.marker}] {c.document_title ?? c.document_id} · Hal.{" "}
                          {c.page_number} ({c.verification_status}): &ldquo;
                          {c.source_excerpt.slice(0, 120)}...&rdquo;
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {(streamingStage || streamingText) && (
                <div className="mr-auto max-w-[90%] rounded-lg border border-brand-border bg-white p-3 text-sm text-[#172B4D]">
                  {streamingStage && (
                    <div className="mb-1 text-xs font-medium text-[#2563EB]">
                      Tahap: {streamingStage}
                    </div>
                  )}
                  <p className="whitespace-pre-wrap">{streamingText}</p>
                  {streamingCitations.length > 0 && (
                    <div className="mt-2 text-xs text-brand-muted">
                      Sitasi terverifikasi: {streamingCitations.length}
                    </div>
                  )}
                </div>
              )}
            </div>

            <form onSubmit={(e) => void handleAsk(e)} className="flex gap-2">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Tanyakan isi dokumen regulasi atau SOP..."
                className="flex-1 rounded-lg border border-brand-border px-3 py-2 text-sm"
              />
              <Button type="submit" disabled={busy || !question.trim()} className="bg-[#2563EB]">
                Tanya
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </main>
  );
}
