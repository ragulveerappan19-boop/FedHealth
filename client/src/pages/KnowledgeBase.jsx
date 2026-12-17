import React, { useEffect, useState } from "react";
import Layout from "../components/Layout.jsx";
import api from "../api/axios.js";

export default function KnowledgeBase() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(null);

  useEffect(() => {
    api
      .get("/knowledge-base")
      .then((res) => setEntries(res.data))
      .finally(() => setLoading(false));
  }, []);

  const aiGeneratedCount = entries.filter((e) => e.source === "ai_generated").length;

  return (
    <Layout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800">Clinical Knowledge Base</h1>
        <p className="text-slate-500 text-sm">
          Reference data used to generate Treatment Recommendations and Precaution Measures.
          {aiGeneratedCount > 0 && (
            <span className="ml-2 badge bg-violet-50 text-violet-700">
              {aiGeneratedCount} AI-generated {aiGeneratedCount === 1 ? "entry" : "entries"}
            </span>
          )}
        </p>
      </div>

      {loading ? (
        <div className="text-slate-500">Loading...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {entries.map((e) => (
            <div key={e._id} className="card cursor-pointer" onClick={() => setExpanded(expanded === e._id ? null : e._id)}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="font-semibold text-slate-700">{e.disease}</h2>
                  {e.source === "ai_generated" ? (
                    <span className="badge bg-violet-50 text-violet-700 text-[10px]">✨ AI-generated</span>
                  ) : (
                    <span className="badge bg-slate-100 text-slate-500 text-[10px]">Curated</span>
                  )}
                </div>
                <span className="text-slate-400 text-sm">{expanded === e._id ? "▲" : "▼"}</span>
              </div>
              <p className="text-sm text-slate-500 mt-1">{e.diseaseInfo}</p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {e.commonSymptoms?.map((s) => (
                  <span key={s} className="badge bg-slate-100 text-slate-600">{s.replace(/_/g, " ")}</span>
                ))}
              </div>
              {expanded === e._id && (
                <div className="mt-3 pt-3 border-t border-slate-100 space-y-2 text-sm">
                  <div>
                    <span className="font-medium text-slate-600">Treatment: </span>
                    <span className="text-slate-500">{e.treatmentInfo}</span>
                  </div>
                  <div>
                    <span className="font-medium text-slate-600">Guidelines: </span>
                    <span className="text-slate-500">{e.guidelines}</span>
                  </div>
                  {e.precautionMeasures && (
                    <div>
                      <span className="font-medium text-slate-600">Precaution Measures: </span>
                      <span className="text-slate-500">{e.precautionMeasures}</span>
                    </div>
                  )}
                  {e.source === "ai_generated" && e.aiGenerationNote && (
                    <div className="text-xs text-violet-600 italic pt-1 border-t border-slate-50">
                      {e.aiGenerationNote}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Layout>
  );
}
