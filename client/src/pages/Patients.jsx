import React, { useEffect, useState } from "react";
import Layout from "../components/Layout.jsx";
import api from "../api/axios.js";
import { Link } from "react-router-dom";

const SYMPTOM_OPTIONS = [
  "fever", "cough", "fatigue", "shortness_of_breath", "chest_pain", "headache",
  "sore_throat", "runny_nose", "body_ache", "nausea", "vomiting", "diarrhea",
  "abdominal_pain", "loss_of_appetite", "excessive_thirst", "frequent_urination",
  "blurred_vision", "weight_loss", "joint_pain", "skin_rash", "itching",
  "dizziness", "palpitations", "high_blood_pressure_history", "sweating",
  "swelling", "numbness", "confusion", "chills", "wheezing",
];

export default function Patients() {
  const [patients, setPatients] = useState([]);
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [diseases, setDiseases] = useState([]);

  const [form, setForm] = useState({
    name: "",
    age: "",
    gender: "male",
    contact: "",
    medicalHistory: "",
    symptoms: [],
    diagnosis: "",
  });

  const loadPatients = async (q = "") => {
    setLoading(true);
    try {
      const { data } = await api.get("/patients", { params: q ? { q } : {} });
      setPatients(data);
    } catch (e) {
      setError(e.response?.data?.message || "Failed to load patients");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPatients();
    api.get("/patients/diseases/supported").then((res) => setDiseases(res.data)).catch(() => {});
  }, []);

  const toggleSymptom = (s) => {
    setForm((f) => ({
      ...f,
      symptoms: f.symptoms.includes(s) ? f.symptoms.filter((x) => x !== s) : [...f.symptoms, s],
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.post("/patients", { ...form, age: Number(form.age) });
      setForm({ name: "", age: "", gender: "male", contact: "", medicalHistory: "", symptoms: [], diagnosis: "" });
      setShowForm(false);
      loadPatients(query);
    } catch (e) {
      setError(e.response?.data?.message || "Failed to register patient");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Patients</h1>
          <p className="text-slate-500 text-sm">Manage patient records for your hospital only.</p>
        </div>
        <button className="btn-primary" onClick={() => setShowForm((s) => !s)}>
          {showForm ? "Cancel" : "+ Register Patient"}
        </button>
      </div>

      {error && <div className="bg-red-50 text-red-700 text-sm rounded-lg px-3 py-2 mb-4">{error}</div>}

      {showForm && (
        <form onSubmit={handleSubmit} className="card mb-6 space-y-4">
          <h2 className="font-semibold text-slate-700">Register / Enter Symptoms and Medical History</h2>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Name</label>
              <input
                className="input-field"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Age</label>
              <input
                type="number"
                className="input-field"
                value={form.age}
                onChange={(e) => setForm({ ...form, age: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Gender</label>
              <select className="input-field" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Contact</label>
              <input
                className="input-field"
                value={form.contact}
                onChange={(e) => setForm({ ...form, contact: e.target.value })}
              />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-slate-600 mb-1">Medical History</label>
              <input
                className="input-field"
                value={form.medicalHistory}
                onChange={(e) => setForm({ ...form, medicalHistory: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-600 mb-2">Symptoms</label>
            <div className="flex flex-wrap gap-2">
              {SYMPTOM_OPTIONS.map((s) => (
                <button
                  type="button"
                  key={s}
                  onClick={() => toggleSymptom(s)}
                  className={`text-xs px-3 py-1.5 rounded-full border transition ${
                    form.symptoms.includes(s)
                      ? "bg-brand-600 border-brand-600 text-white"
                      : "bg-white border-slate-300 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {s.replace(/_/g, " ")}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-600 mb-1">
              Confirmed Diagnosis (optional — used as a training label for federated learning)
            </label>
            <select className="input-field" value={form.diagnosis} onChange={(e) => setForm({ ...form, diagnosis: e.target.value })}>
              <option value="">Unconfirmed / none yet</option>
              {diseases.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? "Saving..." : "Save Patient"}
          </button>
        </form>
      )}

      <div className="card mb-4">
        <div className="flex gap-2">
          <input
            className="input-field"
            placeholder="Search by patient name..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && loadPatients(query)}
          />
          <button className="btn-secondary" onClick={() => loadPatients(query)}>
            Search
          </button>
        </div>
      </div>

      <div className="card p-0 overflow-hidden">
        {loading ? (
          <div className="p-5 text-slate-500">Loading patients...</div>
        ) : patients.length === 0 ? (
          <div className="p-5 text-slate-500">No patients registered yet.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-left">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Age / Gender</th>
                <th className="px-4 py-3">Symptoms</th>
                <th className="px-4 py-3">Diagnosis</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {patients.map((p) => (
                <tr key={p._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-700">{p.name}</td>
                  <td className="px-4 py-3 text-slate-500">{p.age} / {p.gender}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {p.symptoms?.slice(0, 3).map((s) => s.replace(/_/g, " ")).join(", ")}
                    {p.symptoms?.length > 3 ? ` +${p.symptoms.length - 3} more` : ""}
                  </td>
                  <td className="px-4 py-3">
                    {p.diagnosis ? (
                      <span className="badge bg-teal-50 text-teal-700">{p.diagnosis}</span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link to={`/patients/${p._id}`} className="text-brand-600 font-medium hover:underline">
                      View / Analyse →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Layout>
  );
}
