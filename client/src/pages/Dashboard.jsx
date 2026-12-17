import React, { useEffect, useState } from "react";
import Layout from "../components/Layout.jsx";
import api from "../api/axios.js";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { Link } from "react-router-dom";

const COLORS = ["#2b90ff", "#0d9488", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#22c55e", "#06b6d4", "#eab308", "#6366f1"];

export default function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/dashboard/summary");
        setSummary(data);
      } catch (e) {
        setErr(e.response?.data?.message || "Failed to load dashboard");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <Layout>
        <div className="text-slate-500">Loading dashboard...</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800">Clinical Decision Support Dashboard</h1>
        <p className="text-slate-500 text-sm mt-1">{summary?.hospital?.name}</p>
      </div>

      {err && <div className="bg-red-50 text-red-700 text-sm rounded-lg px-3 py-2 mb-4">{err}</div>}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <StatCard label="Total Patients" value={summary?.totalPatients ?? 0} icon="🧑‍⚕️" />
        <StatCard label="Total Analyses Run" value={summary?.totalAnalyses ?? 0} icon="🔬" />
        <StatCard label="Global Model Round" value={summary?.currentGlobalModelRound ?? 0} icon="🌐" />
        <StatCard
          label="Last Aggregated"
          value={summary?.globalModelLastAggregated ? new Date(summary.globalModelLastAggregated).toLocaleDateString() : "Never"}
          icon="🕒"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <h2 className="font-semibold text-slate-700 mb-3">Predicted Disease Breakdown (This Hospital)</h2>
          {summary?.diseaseBreakdown?.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={summary.diseaseBreakdown}
                  dataKey="count"
                  nameKey="disease"
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  label={(d) => d.disease}
                >
                  {summary.diseaseBreakdown.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-slate-400">No analyses have been run yet. Analyse a patient case to see insights here.</p>
          )}
        </div>

        <div className="card">
          <h2 className="font-semibold text-slate-700 mb-3">Recent Analyses</h2>
          {summary?.recentAnalyses?.length ? (
            <ul className="divide-y divide-slate-100">
              {summary.recentAnalyses.map((a) => (
                <li key={a._id} className="py-3 flex items-center justify-between">
                  <div>
                    <div className="font-medium text-slate-700">{a.patient?.name || "Unknown patient"}</div>
                    <div className="text-xs text-slate-400">
                      {a.patient?.age}y, {a.patient?.gender} • {new Date(a.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="badge bg-brand-50 text-brand-700">{a.prediction?.predictedDisease}</span>
                    <div className="text-xs text-slate-400 mt-1">
                      {(a.prediction?.confidenceScore * 100).toFixed(1)}% confidence
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-400">No recent analyses.</p>
          )}
        </div>
      </div>

      <div className="mt-6 flex gap-3">
        <Link to="/patients" className="btn-primary">
          + Register / Analyse Patient
        </Link>
        <Link to="/federated" className="btn-secondary">
          View Federated Learning Status
        </Link>
      </div>
    </Layout>
  );
}

function StatCard({ label, value, icon }) {
  return (
    <div className="card flex items-center gap-4">
      <div className="text-3xl">{icon}</div>
      <div>
        <div className="text-xs text-slate-400 uppercase tracking-wide">{label}</div>
        <div className="text-xl font-bold text-slate-800">{value}</div>
      </div>
    </div>
  );
}
