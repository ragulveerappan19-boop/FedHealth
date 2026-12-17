import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import Layout from "../components/Layout.jsx";
import api from "../api/axios.js";

export default function PatientDetail() {
  const { id } = useParams();
  const [patient, setPatient] = useState(null);
  const [analyses, setAnalyses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [analysing, setAnalysing] = useState(false);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState("");
  const [latestResult, setLatestResult] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const [pRes, aRes] = await Promise.all([
        api.get(`/patients/${id}`),
        api.get(`/analysis/patient/${id}`),
      ]);
      setPatient(pRes.data);
      setAnalyses(aRes.data);
    } catch (e) {
      setError(e.response?.data?.message || "Failed to load patient");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const runAnalysis = async () => {
    setAnalysing(true);
    setError("");
    try {
      const { data } = await api.post(`/analysis/${id}`, { notes });
      setLatestResult(data);
      setAnalyses((prev) => [data, ...prev]);
    } catch (e) {
      setError(e.response?.data?.message || "Analysis failed");
    } finally {
      setAnalysing(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="text-slate-500">Loading patient...</div>
      </Layout>
    );
  }

  if (!patient) {
    return (
      <Layout>
        <div className="text-red-600">{error || "Patient not found"}</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <Link to="/patients" className="text-sm text-brand-600 hover:underline">
        ← Back to patients
      </Link>

      <div className="flex items-center justify-between mt-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">{patient.name}</h1>
          <p className="text-slate-500 text-sm">
            {patient.age} yrs • {patient.gender} • Registered {new Date(patient.registrationDate).toLocaleDateString()}
          </p>
        </div>
        <button className="btn-primary" onClick={runAnalysis} disabled={analysing}>
          {analysing ? "Analysing..." : "Analyse Patient Case"}
        </button>
      </div>

      {error && <div className="bg-red-50 text-red-700 text-sm rounded-lg px-3 py-2 mb-4">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <div className="card lg:col-span-1">
          <h2 className="font-semibold text-slate-700 mb-3">Patient Information</h2>
          <dl className="space-y-2 text-sm">
            <Row label="Contact" value={patient.contact || "—"} />
            <Row label="Medical History" value={patient.medicalHistory || "None recorded"} />
            <Row label="Confirmed Diagnosis" value={patient.diagnosis || "Unconfirmed"} />
          </dl>
          <div className="mt-4">
            <div className="text-sm font-medium text-slate-600 mb-2">Symptoms</div>
            <div className="flex flex-wrap gap-1.5">
              {patient.symptoms?.length ? (
                patient.symptoms.map((s) => (
                  <span key={s} className="badge bg-slate-100 text-slate-600">
                    {s.replace(/_/g, " ")}
                  </span>
                ))
              ) : (
                <span className="text-slate-400 text-sm">No symptoms recorded</span>
              )}
            </div>
          </div>
          <div className="mt-4">
            <label className="block text-sm font-medium text-slate-600 mb-1">Analysis notes (optional)</label>
            <textarea
              className="input-field"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any additional clinical observations..."
            />
          </div>
        </div>

        <div className="lg:col-span-2 space-y-6">
          {latestResult ? (
            <AnalysisResult result={latestResult} />
          ) : analyses.length > 0 ? (
            <AnalysisResult result={analyses[0]} />
          ) : (
            <div className="card text-slate-400 text-sm">
              No analysis has been run for this patient yet. Click "Analyse Patient Case" to run Disease Prediction,
              Pattern Recognition, Similar Case Analysis, and get Treatment Guidance.
            </div>
          )}
        </div>
      </div>

      {analyses.length > 1 && (
        <div className="card">
          <h2 className="font-semibold text-slate-700 mb-3">Analysis History</h2>
          <ul className="divide-y divide-slate-100">
            {analyses.map((a) => (
              <li key={a._id} className="py-2 flex items-center justify-between text-sm">
                <span className="text-slate-500">{new Date(a.createdAt).toLocaleString()}</span>
                <span className="badge bg-brand-50 text-brand-700">{a.prediction?.predictedDisease}</span>
                <span className="text-slate-400">{(a.prediction?.confidenceScore * 100).toFixed(1)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Layout>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-slate-400">{label}</dt>
      <dd className="text-slate-700 text-right">{value}</dd>
    </div>
  );
}

function AnalysisResult({ result }) {
  const { prediction, patterns, similarCases, treatmentRecommendation, aiRecommendation, knowledgeGap } = result;
  return (
    <>
      {knowledgeGap?.detected && (
        <div className="card bg-amber-50 border-amber-200">
          <h2 className="font-semibold text-amber-800 mb-2 flex items-center gap-2">
            ⚠️ Knowledge Gap Detected
            {knowledgeGap.addedToKnowledgeBase && (
              <span className="badge bg-amber-100 text-amber-700 text-[10px]">Added to Knowledge Base</span>
            )}
          </h2>
          <p className="text-sm text-amber-800 mb-1">
            {knowledgeGap.reason === "low_confidence"
              ? "The federated model wasn't confident in its prediction for this case."
              : "The federated model's predicted condition has no existing knowledge base entry."}{" "}
            Gemini independently reviewed the symptoms and suggested:
          </p>
          <div className="text-lg font-bold text-amber-900">{knowledgeGap.aiSuggestedDiagnosis}</div>
          <p className="text-xs text-amber-700 mt-1 italic">{knowledgeGap.aiReasoning}</p>
          {knowledgeGap.addedToKnowledgeBase && (
            <p className="text-xs text-amber-600 mt-2">
              This condition, along with its treatment info, guidelines, and precautions, has been saved to the
              Knowledge Base — future patients with this diagnosis will be recognized automatically.
            </p>
          )}
        </div>
      )}

      <div className="card">
        <h2 className="font-semibold text-slate-700 mb-3">🔮 Disease Prediction</h2>
        <div className="flex items-baseline gap-3 mb-3">
          <span className="text-2xl font-bold text-brand-700">{prediction?.predictedDisease}</span>
          <span className="badge bg-brand-50 text-brand-700">
            {(prediction?.confidenceScore * 100).toFixed(1)}% confidence
          </span>
          <span className="text-xs text-slate-400">Global model round #{prediction?.modelVersion}</span>
        </div>
        <div className="space-y-1.5">
          {prediction?.allScores?.slice(0, 5).map((s) => (
            <div key={s.disease} className="flex items-center gap-2 text-sm">
              <span className="w-40 text-slate-500 truncate">{s.disease}</span>
              <div className="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                <div className="bg-brand-500 h-2" style={{ width: `${s.score * 100}%` }} />
              </div>
              <span className="w-12 text-right text-slate-500">{(s.score * 100).toFixed(1)}%</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h2 className="font-semibold text-slate-700 mb-3">🧩 Pattern Recognition</h2>
        {patterns?.length ? (
          <ul className="space-y-3">
            {patterns.map((p, i) => (
              <li key={i} className="border-l-4 border-teal-500 pl-3">
                <div className="font-medium text-slate-700 text-sm">{p.identifiedPattern}</div>
                <div className="text-xs text-slate-500 mt-0.5">{p.description}</div>
                <div className="text-xs text-teal-600 mt-0.5">Confidence: {(p.confidenceScore * 100).toFixed(0)}%</div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-400">No notable clinical patterns identified from historical cases.</p>
        )}
      </div>

      <div className="card">
        <h2 className="font-semibold text-slate-700 mb-3">👥 Similar Case Analysis</h2>
        {similarCases?.length ? (
          <ul className="divide-y divide-slate-100">
            {similarCases.map((c, i) => (
              <li key={i} className="py-2 text-sm text-slate-600 flex justify-between">
                <span>{c.description}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-400">No sufficiently similar historical cases found at this hospital.</p>
        )}
      </div>

      <div className="card bg-teal-50/50 border-teal-100">
        <h2 className="font-semibold text-slate-700 mb-3">💊 Treatment Recommendation</h2>
        <p className="text-sm text-slate-700 mb-2">{treatmentRecommendation?.treatmentDetails}</p>
        <p className="text-xs text-slate-500 italic">{treatmentRecommendation?.guidelines}</p>
        <p className="text-xs text-slate-400 mt-3">
          This is decision-support guidance only and does not replace professional medical judgement.
        </p>
      </div>

      {aiRecommendation?.text && (
        <div className="card bg-brand-50/50 border-brand-100">
          <h2 className="font-semibold text-slate-700 mb-3 flex items-center gap-2">
            ✨ AI-Enhanced Recommendation
            <span className="badge bg-brand-100 text-brand-700 text-[10px]">{aiRecommendation.model}</span>
          </h2>
          <p className="text-sm text-slate-700 whitespace-pre-wrap">{aiRecommendation.text}</p>
          <p className="text-xs text-slate-400 mt-3">
            Generated by Google Gemini, personalized to this patient. Review before acting on it.
          </p>
        </div>
      )}

      {aiRecommendation?.precautionMeasures && (
        <div className="card bg-rose-50/50 border-rose-100">
          <h2 className="font-semibold text-slate-700 mb-3">🛡️ Precaution Measures</h2>
          <p className="text-sm text-slate-700 whitespace-pre-wrap">{aiRecommendation.precautionMeasures}</p>
          <p className="text-xs text-slate-400 mt-3">
            Preventive guidance generated by AI based on the predicted condition — review before sharing with the patient.
          </p>
        </div>
      )}
    </>
  );
}
