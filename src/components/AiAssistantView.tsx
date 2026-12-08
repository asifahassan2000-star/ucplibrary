import React, { useEffect, useState } from 'react';
import { Bot, Compass, SearchCode, Send, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import type { BookWithAvailability, UserRecord } from '../types/library';
import { RecommendationsView, SmartSearchView } from './DiscoveryViews';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  citedBooks?: BookWithAvailability[];
  timestamp: string;
}

const SUGGESTED_QUESTIONS = [
  'Find First Year Physics books and shelf locations.',
  'Find Second Year English books currently available on shelf.',
  'Find reference books for BS Computer Science or ADP Artificial Intelligence.',
  'What are my current borrowing limits, loan duration, and PKR overdue fine rules?',
];

export const AiAssistantView: React.FC<{ user: UserRecord }> = ({ user }) => {
  const [aiTab, setAiTab] = useState<'assistant' | 'smart-search' | 'recommendations'>('assistant');
  const storageKey = `ucp_pgc_ai_chat_${user.id}`;
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? (JSON.parse(saved) as ChatMessage[]) : [];
    } catch {
      return [];
    }
  });
  const [catalog, setCatalog] = useState<BookWithAvailability[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.books(false).then((res) => setCatalog(res.books)).catch(() => {});
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-24)));
    } catch {
      // ignore storage errors
    }
  }, [messages, storageKey]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    setError(null);
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);

    try {
      const res = await api.aiAssistant(
        trimmed,
        messages.map((m) => ({ role: m.role, text: m.text }))
      );
      const citedBooks = catalog.filter((b) => res.citedBookIds.includes(b.id));
      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: res.answer,
        citedBooks,
        timestamp: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages([...nextHistory, assistantMsg]);
    } catch (err) {
      setError((err as Error).message || 'Unable to reach UCP–PGC AI Library Assistant.');
    } finally {
      setSending(false);
    }
  };

  const academicContextSummary =
    user.programme
      ? `${user.programme}${user.semester ? ` · ${user.semester}` : ''}`
      : user.collegeClass
        ? `${user.collegeClass}${user.subjectGroup ? ` · ${user.subjectGroup}` : ''}`
        : user.designation || user.department;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#DCE1E8] rounded-sm p-2 inline-flex flex-wrap items-center gap-1.5 text-xs">
        <button
          onClick={() => setAiTab('assistant')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xs font-medium transition-colors ${
            aiTab === 'assistant' ? 'bg-[#0A1931] text-white' : 'text-[#737D8A] hover:text-[#0A1931]'
          }`}
        >
          <Bot className="w-3.5 h-3.5" />
          AI Reference Assistant
        </button>
        <button
          onClick={() => setAiTab('smart-search')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xs font-medium transition-colors ${
            aiTab === 'smart-search' ? 'bg-[#0A1931] text-white' : 'text-[#737D8A] hover:text-[#0A1931]'
          }`}
        >
          <SearchCode className="w-3.5 h-3.5" />
          Smart Book Search
        </button>
        <button
          onClick={() => setAiTab('recommendations')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xs font-medium transition-colors ${
            aiTab === 'recommendations' ? 'bg-[#0A1931] text-white' : 'text-[#737D8A] hover:text-[#0A1931]'
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          Personalized Recommendations
        </button>
      </div>

      {aiTab === 'smart-search' ? (
        <SmartSearchView />
      ) : aiTab === 'recommendations' ? (
        <RecommendationsView user={user} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <aside className="lg:col-span-4 bg-white border border-[#DCE1E8] rounded-sm p-5 space-y-5">
            <div className="border-b border-[#EEF1F5] pb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#0A1931]">Reference Desk Prompts</h3>
                <p className="text-xs text-[#737D8A]">Grounded in permitted UCP &amp; PGC library holdings</p>
              </div>
              {messages.length > 0 && (
                <button
                  onClick={() => setMessages([])}
                  aria-label="Clear conversation history"
                  className="p-1.5 text-[#737D8A] hover:text-[#C8102E] border border-[#E2E8F0] rounded-xs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="space-y-2">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  onClick={() => sendMessage(q)}
                  disabled={sending}
                  className="w-full text-left p-3 text-xs text-[#1E293B] bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-sm leading-relaxed transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="border-t border-[#EEF1F5] pt-3 text-xs text-[#737D8A] space-y-1">
              <p className="font-medium text-[#0A1931]">Session Context</p>
              <p className="text-[#183B65] font-medium">
                [{user.institution}] {user.memberCategory}
              </p>
              <p>{academicContextSummary}</p>
              <p>Department: {user.department}</p>
              <p className="pt-1">Responses strictly respect institutional access rules, PKR policies, shelf locations, and live copy counts.</p>
            </div>
          </aside>

          <section className="lg:col-span-8 bg-white border border-[#DCE1E8] rounded-sm flex flex-col h-[640px]">
            <div className="px-5 py-3.5 border-b border-[#EEF1F5] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#0A1931]">UCP–PGC AI Library Assistant</h3>
                <p className="text-xs text-[#737D8A]">English scholarly guidance backed by live institutional inventory</p>
              </div>
              <span className="text-xs font-mono text-[#183B65] tabular-nums">{messages.length} messages</span>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-2">
                  <p className="text-sm font-semibold text-[#0A1931]">Consult the UCP–PGC Reference Desk</p>
                  <p className="text-xs text-[#737D8A] leading-relaxed">
                    Ask about UCP Undergraduate/ADP textbooks, PGC First Year or Second Year books, shelf locations, call numbers, borrowing quotas, or PKR overdue fine rules.
                  </p>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-sm px-4 py-3 text-xs leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-[#0A1931] text-white'
                          : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#1E293B]'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                      {msg.citedBooks && msg.citedBooks.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] space-y-1.5">
                          <p className="text-[11px] font-semibold text-[#183B65]">Referenced Campus Holdings</p>
                          {msg.citedBooks.map((b) => (
                            <div key={b.id} className="bg-white border border-[#E2E8F0] rounded-xs px-2.5 py-1.5 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-medium text-[#0A1931] truncate">
                                  [{b.institutionCodes.join('+')}] {b.title}
                                </p>
                                <p className="text-[11px] font-mono text-[#737D8A]">
                                  {b.callNumber} · {b.shelfLocation}
                                </p>
                              </div>
                              <span
                                className={`text-[11px] font-mono shrink-0 ${
                                  b.availableCopies > 0 ? 'text-[#16A34A]' : 'text-[#D97706]'
                                }`}
                              >
                                {b.availableCopies}/{b.totalCopies} avail
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-[#737D8A] mt-1">{msg.timestamp}</span>
                  </div>
                ))
              )}

              {sending && (
                <div className="text-xs text-[#183B65] font-medium">Reviewing UCP–PGC catalog and lending rules...</div>
              )}
            </div>

            {error && (
              <div className="mx-5 mb-2 bg-red-50 border border-[#C8102E]/30 text-[#C8102E] text-xs px-3 py-2 rounded-sm">
                {error}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="p-4 border-t border-[#EEF1F5] flex items-center gap-3"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about UCP or PGC holdings, shelf locations, or PKR lending policies..."
                aria-label="Message AI Library Assistant"
                className="flex-1 px-3.5 py-2 text-xs border border-[#CBD5E1] rounded-sm bg-white text-[#1E293B] focus:outline-none focus:border-[#183B65]"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#0A1931] hover:bg-[#183B65] disabled:opacity-50 text-white rounded-sm whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
};
