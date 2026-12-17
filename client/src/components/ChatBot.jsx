import React, { useEffect, useRef, useState } from "react";
import api from "../api/axios.js";

const STARTER_PROMPTS = [
  "What is FedHealth and how does it protect patient privacy?",
  "How do I run a federated learning round?",
  "Why isn't my model accuracy 100%?",
  "How do I analyse a patient case?",
];

export default function ChatBot() {
  const [open, setOpen] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content:
        "Hi! I'm the FedHealth assistant. Ask me anything about how this site works — federated learning, disease prediction, the dashboard, or how to get started.",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const scrollRef = useRef(null);

  useEffect(() => {
    api
      .get("/chatbot/status")
      .then((res) => setConfigured(res.data.configured))
      .catch(() => setConfigured(true)); // fail open, let the ask call surface the real error
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, loading]);

  const send = async (text) => {
    const question = (text ?? input).trim();
    if (!question || loading) return;

    setError("");
    const nextMessages = [...messages, { role: "user", content: question }];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);

    try {
      const { data } = await api.post("/chatbot/ask", {
        message: question,
        history: nextMessages.slice(-8),
      });
      setMessages((prev) => [...prev, { role: "assistant", content: data.reply }]);
    } catch (e) {
      const msg = e.response?.data?.message || "Sorry, I couldn't reach the assistant right now.";
      setError(msg);
      setMessages((prev) => [...prev, { role: "assistant", content: msg }]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <>
      {/* Floating launcher button */}
      <button
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full bg-brand-600 hover:bg-brand-700 text-white shadow-lg flex items-center justify-center text-2xl transition"
        aria-label="Open FedHealth assistant"
      >
        {open ? "✕" : "💬"}
      </button>

      {open && (
        <div className="fixed bottom-24 right-6 z-50 w-96 max-w-[calc(100vw-2rem)] h-[520px] max-h-[70vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
          <div className="bg-brand-600 text-white px-4 py-3 flex items-center gap-2">
            <span className="text-lg">🩺</span>
            <div>
              <div className="font-semibold text-sm leading-tight">FedHealth Assistant</div>
              <div className="text-xs text-brand-100 leading-tight">Ask me how the site works</div>
            </div>
          </div>

          {!configured && (
            <div className="bg-amber-50 text-amber-700 text-xs px-3 py-2 border-b border-amber-100">
              AI assistant not yet configured — ask your admin to set GEMINI_API_KEY on the server.
            </div>
          )}

          <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-3 bg-slate-50">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] text-sm rounded-2xl px-3 py-2 whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-brand-600 text-white rounded-br-sm"
                      : "bg-white border border-slate-200 text-slate-700 rounded-bl-sm"
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-white border border-slate-200 text-slate-400 text-sm rounded-2xl rounded-bl-sm px-3 py-2">
                  Thinking...
                </div>
              </div>
            )}

            {messages.length === 1 && (
              <div className="flex flex-wrap gap-1.5 pt-2">
                {STARTER_PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => send(p)}
                    className="text-xs bg-white border border-slate-200 hover:border-brand-400 hover:text-brand-600 text-slate-500 rounded-full px-3 py-1.5 transition"
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-slate-200 p-2 flex items-end gap-2 bg-white">
            <textarea
              className="flex-1 resize-none text-sm border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-500 max-h-24"
              rows={1}
              placeholder="Ask about FedHealth..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button
              onClick={() => send()}
              disabled={loading || !input.trim()}
              className="btn-primary px-3 py-2 text-sm"
            >
              Send
            </button>
          </div>
        </div>
      )}
    </>
  );
}
