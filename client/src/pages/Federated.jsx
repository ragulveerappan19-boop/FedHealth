import React, { useEffect, useState } from "react";
import Layout from "../components/Layout.jsx";
import api from "../api/axios.js";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { useAuth } from "../context/AuthContext.jsx";

export default function Federated() {
  const { user } = useAuth();
  const [localStatus, setLocalStatus] = useState(null);
  const [globalModel, setGlobalModel] = useState(null);
  const [history, setHistory] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [readiness, setReadiness] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadAll = async () => {
    try {
      const [ls, gm, hist, hosp, ready] = await Promise.all([
        api.get("/federated/local-status"),
        api.get("/federated/global-model"),
        api.get("/federated/history"),
        api.get("/federated/hospitals"),
        api.get("/federated/round-readiness"),
      ]);
      setLocalStatus(ls.data);
      setGlobalModel(gm.data);
      setHistory(hist.data);
      setHospitals(hosp.data);
      setReadiness(ready.data);
    } catch (e) {
      setError(e.response?.data?.message || "Failed to load federated learning status");
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const trainLocal = async () => {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const { data } = await api.post("/federated/train-local");
      setMessage(data.message);
      loadAll();
    } catch (e) {
      setError(e.response?.data?.message || "Local training failed");
    } finally {
      setBusy(false);
    }
  };

  const aggregate = async () => {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const { data } = await api.post("/federated/aggregate");
      setMessage(data.message);
      loadAll();
    } catch (e) {
      setError(e.response?.data?.message || "Aggregation failed");
    } finally {
      setBusy(false);
    }
  };

  const chartData = history.map((h) => ({
    round: `R${h.round}`,
    accuracy: h.metrics?.averageAccuracy ? +(h.metrics.averageAccuracy * 100).toFixed(2) : 0,
    loss: h.metrics?.averageTrainingLoss ? +h.metrics.averageTrainingLoss.toFixed(3) : 0,
    hospitals: h.contributingHospitals?.length || 0,
  }));

  const hasOwnHospitalTrainedThisRound = readiness?.hospitals?.find(
    (h) => h.id === user?.hospital?.id
  )?.trained;

  return (
    <Layout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800">Federated Learning Monitor</h1>
        <p className="text-slate-500 text-sm">
          Simulates the full federated learning pipeline: local training at your hospital → sending only model
          weight updates → server-side FedAvg aggregation → distribution of an improved global model.
        </p>
      </div>

      {message && <div className="bg-teal-50 text-teal-700 text-sm rounded-lg px-3 py-2 mb-4">{message}</div>}
      {error && <div className="bg-red-50 text-red-700 text-sm rounded-lg px-3 py-2 mb-4">{error}</div>}

      {readiness && (
        <div className="card mb-6 bg-slate-50 border-slate-200">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-semibold text-slate-700">
              Round {readiness.targetRound} Readiness — {readiness.trainedCount} of {readiness.totalHospitals} hospitals trained
            </h2>
            {readiness.readyToAggregate ? (
              <span className="badge bg-teal-50 text-teal-700">Ready to aggregate</span>
            ) : (
              <span className="badge bg-amber-50 text-amber-700">Waiting on local training</span>
            )}
          </div>
          <p className="text-xs text-slate-500 mb-3">
            Aggregation combines whichever hospitals have trained locally for this round — it doesn't require
            every hospital, but at least one must go first. The order matters: Train Local Model → Aggregate Global Model.
          </p>
          <div className="flex flex-wrap gap-2">
            {readiness.hospitals.map((h) => (
              <span
                key={h.id}
                className={`badge ${h.trained ? "bg-teal-50 text-teal-700" : "bg-slate-100 text-slate-400"}`}
              >
                {h.trained ? "✓" : "○"} {h.name}
                {h.id === user?.hospital?.id ? " (you)" : ""}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <div className="card">
          <h2 className="font-semibold text-slate-700 mb-3">1. Local Model Training (This Hospital)</h2>
          <p className="text-sm text-slate-500 mb-3">
            Trains a model using only this hospital's own patient records. Raw patient data is never transmitted —
            only the resulting weight vectors leave this step. Do this first, for every hospital you want to
            include in the round.
          </p>
          <button className="btn-primary" onClick={trainLocal} disabled={busy}>
            {busy ? "Working..." : hasOwnHospitalTrainedThisRound ? "Re-train Local Model" : "Train Local Model"}
          </button>
          {hasOwnHospitalTrainedThisRound && (
            <p className="text-xs text-teal-600 mt-2">✓ This hospital has already trained for round {readiness?.targetRound}.</p>
          )}

          {localStatus?.updates?.length > 0 && (
            <div className="mt-4">
              <div className="text-xs font-medium text-slate-500 mb-2">Recent local training rounds</div>
              <ul className="divide-y divide-slate-100 text-sm">
                {localStatus.updates.slice(0, 5).map((u) => (
                  <li key={u._id} className="py-2 flex justify-between">
                    <span>Round {u.round}</span>
                    <span className="text-slate-500">{u.numSamples} samples</span>
                    <span className="text-slate-500">
                      {u.performanceMetric?.accuracy ? (u.performanceMetric.accuracy * 100).toFixed(1) + "%" : "—"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="card">
          <h2 className="font-semibold text-slate-700 mb-3">2. Model Aggregation (Federated Server)</h2>
          <p className="text-sm text-slate-500 mb-3">
            Combines the weight updates submitted by all participating hospitals for the current round using
            sample-weighted FedAvg, producing an improved global model. Only do this after at least one hospital
            has trained locally for this round.
          </p>
          <button
            className="btn-secondary"
            onClick={aggregate}
            disabled={busy || (readiness && !readiness.readyToAggregate)}
            title={
              readiness && !readiness.readyToAggregate
                ? "No hospital has trained locally for this round yet"
                : ""
            }
          >
            {busy ? "Working..." : "Aggregate Global Model"}
          </button>
          {readiness && !readiness.readyToAggregate && (
            <p className="text-xs text-amber-600 mt-2">
              Disabled — no hospital has run "Train Local Model" for round {readiness.targetRound} yet.
            </p>
          )}

          {globalModel && (
            <div className="mt-4 text-sm space-y-1">
              <div>
                <span className="text-slate-400">Current round: </span>
                <span className="font-medium text-slate-700">#{globalModel.round}</span>
              </div>
              <div>
                <span className="text-slate-400">Contributing hospitals: </span>
                <span className="font-medium text-slate-700">
                  {globalModel.contributingHospitals?.map((h) => h.name).join(", ") || "—"}
                </span>
              </div>
              <div>
                <span className="text-slate-400">Total training samples used: </span>
                <span className="font-medium text-slate-700">{globalModel.totalSamples}</span>
              </div>
              <div>
                <span className="text-slate-400">Avg. accuracy: </span>
                <span className="font-medium text-slate-700">
                  {globalModel.metrics?.averageAccuracy ? (globalModel.metrics.averageAccuracy * 100).toFixed(1) + "%" : "—"}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="card mb-6">
        <h2 className="font-semibold text-slate-700 mb-3">Global Model Performance Across Rounds</h2>
        {chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="round" />
              <YAxis yAxisId="left" />
              <YAxis yAxisId="right" orientation="right" />
              <Tooltip />
              <Legend />
              <Line yAxisId="left" type="monotone" dataKey="accuracy" name="Avg Accuracy (%)" stroke="#2b90ff" strokeWidth={2} />
              <Line yAxisId="right" type="monotone" dataKey="loss" name="Avg Training Loss" stroke="#f59e0b" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <p className="text-sm text-slate-400">No federated rounds completed yet.</p>
        )}
      </div>

      <div className="card">
        <h2 className="font-semibold text-slate-700 mb-3">Participating Hospitals (Federated Server View)</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-slate-400">
            <tr>
              <th className="py-2">Hospital</th>
              <th className="py-2">Location</th>
              <th className="py-2">Local Training Rounds</th>
              <th className="py-2">Last Trained</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {hospitals.map((h) => (
              <tr key={h._id}>
                <td className="py-2 font-medium text-slate-700">{h.name}</td>
                <td className="py-2 text-slate-500">{h.location || "—"}</td>
                <td className="py-2 text-slate-500">{h.stats?.totalLocalTrainingRounds || 0}</td>
                <td className="py-2 text-slate-500">
                  {h.stats?.lastTrainedAt ? new Date(h.stats.lastTrainedAt).toLocaleString() : "Never"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Layout>
  );
}
